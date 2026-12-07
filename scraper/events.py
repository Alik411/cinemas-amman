"""
Events scrapers (plays, concerts, comedy, etc.) for non-cinema venues.

Each venue in the `cinemas` table with venue_type != 'cinema' is dispatched
here by run_events_venue(). Results go to the `events` and `event_dates`
tables, and a row is written to `scraper_logs` like the film scrapers.
"""

import asyncio
import json
import random
import re
import time
from datetime import datetime, timedelta, timezone

from playwright.async_api import async_playwright

MONTHS = {m: i + 1 for i, m in enumerate(
    ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec']
)}

CATEGORIES = ['theatre', 'music', 'comedy', 'film', 'kids', 'talk', 'exhibition', 'other']

USER_AGENT = (
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 '
    '(KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36'
)


def _jordan_today() -> datetime:
    return datetime.now(timezone.utc) + timedelta(hours=3)


def _parse_day_month(label: str, today: datetime) -> str | None:
    """'24 Nov Tue' -> '2026-11-24' (rolls into next year when needed)."""
    m = re.search(r'(\d{1,2})\s+([A-Za-z]{3})', label)
    if not m:
        return None
    day, mon = int(m.group(1)), MONTHS.get(m.group(2).lower())
    if not mon:
        return None
    year = today.year
    try:
        d = today.replace(year=year, month=mon, day=day)
    except ValueError:
        return None
    if d.date() < (today - timedelta(days=30)).date():
        d = d.replace(year=year + 1)
    return d.strftime('%Y-%m-%d')


def _to_24h(t: str) -> str | None:
    try:
        return datetime.strptime(t.strip().upper().replace(' ', ''), '%I:%M%p').strftime('%H:%M')
    except ValueError:
        return None


def _slug(text: str) -> str:
    text = text.lower().strip()
    text = re.sub(r'[^\w\s-]', '', text)
    text = re.sub(r'[\s_-]+', '-', text)
    return text.strip('-')


# ─────────────────────────────────────────────────────────────────────────────
# The Rainbow Theater (therainbowtheater.com) — JavaScript app, so Playwright
# ─────────────────────────────────────────────────────────────────────────────

async def scrape_rainbow(venue: dict) -> list[dict]:
    """
    Returns a list of raw events:
      {source_event_id, raw_title, page_text, image_url, source_url,
       dates: [{event_date, start_time}]}
    Times differ per date, so each date tab is clicked and read separately.
    """
    base = 'https://www.therainbowtheater.com'
    today = _jordan_today()
    events: list[dict] = []

    async with async_playwright() as p:
        browser = await p.chromium.launch(headless=True, args=['--no-sandbox', '--disable-dev-shm-usage'])
        context = await browser.new_context(user_agent=USER_AGENT, locale='en-US', timezone_id='Asia/Amman')
        page = await context.new_page()
        try:
            await page.goto(base + '/', timeout=60_000, wait_until='domcontentloaded')
            await page.wait_for_selector('a[href*="/events/"]', timeout=20_000)
            hrefs = await page.eval_on_selector_all(
                'a[href*="/events/"]', 'els => els.map(e => e.getAttribute("href"))'
            )
            ids: dict[str, str] = {}
            for h in hrefs:
                m = re.search(r'/events/(\d+)/([^?#]*)', h or '')
                if m and m.group(1) not in ids:
                    ids[m.group(1)] = f'{base}/events/{m.group(1)}/{m.group(2)}'
            print(f'  >> Found {len(ids)} event(s) on Rainbow homepage')

            for event_id, url in ids.items():
                await asyncio.sleep(random.uniform(1, 2))
                await page.goto(url, timeout=60_000, wait_until='domcontentloaded')
                try:
                    await page.wait_for_selector('.date-lists li', timeout=15_000)
                except Exception:
                    print(f'  WARN No date list on event {event_id}, skipping')
                    continue

                raw_title = (await page.title() or '').strip()
                image_url = await page.evaluate(
                    '() => { const i = [...document.images].map(i => i.src)'
                    '.find(s => s.includes("/uploads/")); return i || null }'
                )
                page_text = await page.evaluate('() => document.body.innerText')
                # Drop the long purchase-terms boilerplate
                cut = re.search(r'PURCHASE TERMS', page_text)
                if cut:
                    page_text = page_text[:cut.start()]

                dates: list[dict] = []
                tabs = await page.query_selector_all('.date-lists li')
                for tab in tabs:
                    label = (await tab.inner_text()).replace('\n', ' ')
                    event_date = _parse_day_month(label, today)
                    if not event_date:
                        continue
                    await tab.click()
                    await asyncio.sleep(1.2)
                    body = await page.evaluate('() => document.body.innerText')
                    times = sorted({t for t in (
                        _to_24h(x) for x in re.findall(r'\b\d{1,2}:\d{2}\s?[AP]M\b', body)
                    ) if t})
                    if times:
                        dates += [{'event_date': event_date, 'start_time': t} for t in times]
                    else:
                        dates.append({'event_date': event_date, 'start_time': None})

                events.append({
                    'source_event_id': event_id,
                    'raw_title': raw_title,
                    'page_text': page_text[:4000],
                    'image_url': image_url,
                    'source_url': url,
                    'booking_url': url + ('&' if '?' in url else '?') + 'bookNow=yes',
                    'dates': dates,
                })
                print(f'  >> {raw_title}: {len(dates)} date/time(s)')
        finally:
            await browser.close()
    return events


# ─────────────────────────────────────────────────────────────────────────────
# Claude: clean titles, classify and describe (only from what the page says)
# ─────────────────────────────────────────────────────────────────────────────

async def describe_event_with_claude(anthropic_client, raw_title: str, page_text: str, venue_name: str) -> dict:
    prompt = f"""This is an event listing from {venue_name} in Amman, Jordan.

Page title: {raw_title}
Page text:
{page_text}

Return a JSON object with exactly these keys:
- title_en: the English title (transliterate if the title is only in Arabic)
- title_ar: the Arabic title (translate or transliterate if only in English)
- category: exactly one of {json.dumps(CATEGORIES)}
- description_en: 1-2 neutral sentences in English describing the event, using only facts on the page (type of show, performer). No invented plot or praise.
- description_ar: the same in Arabic

Return ONLY the JSON object."""
    try:
        resp = await anthropic_client.messages.create(
            model='claude-sonnet-5-5',
            max_tokens=800,
            system='You are a data extraction assistant. Return only valid JSON.',
            messages=[{'role': 'user', 'content': prompt}],
        )
        raw = ''.join(b.text for b in resp.content if b.type == 'text').strip()
        raw = re.sub(r'^```(?:json)?\s*', '', raw)
        raw = re.sub(r'\s*```$', '', raw)
        data = json.loads(raw)
        if data.get('category') not in CATEGORIES:
            data['category'] = 'other'
        return data
    except Exception as e:
        print(f'  WARN Claude event description failed for "{raw_title}": {e}')
        return {'title_en': raw_title, 'title_ar': None, 'category': 'other',
                'description_en': None, 'description_ar': None}


# ─────────────────────────────────────────────────────────────────────────────
# Save
# ─────────────────────────────────────────────────────────────────────────────

async def save_events(supabase, anthropic_client, venue: dict, raw_events: list[dict]) -> tuple[int, int]:
    """Upserts events and replaces their upcoming dates. Returns (new_events, dates_saved)."""
    today_str = _jordan_today().strftime('%Y-%m-%d')
    existing = supabase.table('events').select('id, source_event_id, title_en') \
        .eq('venue_id', venue['id']).execute().data or []
    by_source = {r['source_event_id']: r for r in existing}

    new_events = 0
    dates_saved = 0
    for ev in raw_events:
        if not ev['dates']:
            continue
        known = by_source.get(ev['source_event_id'])
        if known:
            event_id = known['id']
            supabase.table('events').update({
                'image_url': ev['image_url'],
                'source_url': ev['source_url'],
                'booking_url': ev['booking_url'],
                'updated_at': datetime.now(timezone.utc).isoformat(),
            }).eq('id', event_id).execute()
        else:
            info = await describe_event_with_claude(
                anthropic_client, ev['raw_title'], ev['page_text'], venue['name_en'])
            base_slug = _slug(info.get('title_en') or '') or 'event'
            row = {
                'venue_id': venue['id'],
                'source_event_id': ev['source_event_id'],
                'slug': f"{base_slug}-{venue['slug']}-{ev['source_event_id']}",
                'title_en': info.get('title_en') or ev['raw_title'],
                'title_ar': info.get('title_ar'),
                'category': info.get('category', 'other'),
                'description_en': info.get('description_en'),
                'description_ar': info.get('description_ar'),
                'image_url': ev['image_url'],
                'source_url': ev['source_url'],
                'booking_url': ev['booking_url'],
            }
            res = supabase.table('events').insert(row).execute()
            event_id = res.data[0]['id']
            new_events += 1
            print(f'  OK New event: {row["title_en"]} ({row["category"]})')

        # Replace upcoming dates with what the site shows now
        supabase.table('event_dates').delete().eq('event_id', event_id) \
            .gte('event_date', today_str).execute()
        rows = [
            {'event_id': event_id, 'event_date': d['event_date'], 'start_time': d['start_time']}
            for d in ev['dates'] if d['event_date'] >= today_str
        ]
        if rows:
            supabase.table('event_dates').insert(rows).execute()
            dates_saved += len(rows)
    return new_events, dates_saved


EVENT_SCRAPERS = {
    'therainbowtheater.com': scrape_rainbow,
}


async def run_events_venue(supabase, anthropic_client, venue: dict) -> None:
    start = time.time()
    url = venue.get('scraper_url', '')
    scraper = next((fn for host, fn in EVENT_SCRAPERS.items() if host in url), None)

    def log(status: str, dates: int = 0, new: int = 0, error: str | None = None):
        supabase.table('scraper_logs').insert({
            'cinema_id': venue['id'],
            'status': status,
            'showtimes_found': dates,
            'movies_found': new,
            'error_message': error,
            'duration_ms': int((time.time() - start) * 1000),
        }).execute()

    if not scraper:
        print(f'  WARN No events scraper for {url}')
        log('failed', error=f'No events scraper written for {url}')
        return
    try:
        raw_events = await scraper(venue)
        if not raw_events:
            log('partial', error='No events found')
            return
        new, dates = await save_events(supabase, anthropic_client, venue, raw_events)
        print(f'  OK Saved {len(raw_events)} event(s), {dates} date/time(s), {new} new')
        log('success', dates, new)
    except Exception as e:
        err = str(e).encode('ascii', errors='replace').decode('ascii')
        print(f'  ERR events scraper for {venue["name_en"]}: {err}')
        log('failed', error=err[:500])
