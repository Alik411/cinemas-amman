import Link from 'next/link'
import { notFound } from 'next/navigation'
import { getLocale, getTranslations } from 'next-intl/server'
import { ArrowLeft, MapPin, Ticket, CalendarDays } from 'lucide-react'
import { createClient } from '@/lib/supabase/server'
import { toJordanDate, formatTime12h } from '@/lib/utils'
import Header from '@/components/Header'
import ChatBot from '@/components/ChatBot'
import PosterPlaceholder from '@/components/PosterPlaceholder'
import { shortDate } from '@/components/EventCard'
import type { EventWithDetails } from '@/types/database'

async function loadEvent(slug: string) {
  const supabase = await createClient()
  const { data } = await supabase
    .from('events')
    .select('*, cinemas(name_en, name_ar, slug, address_en, address_ar, google_maps_url), event_dates(id, event_date, start_time)')
    .eq('slug', slug)
    .single()
  return data as EventWithDetails | null
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params
  const event = await loadEvent(slug)
  if (!event) return {}
  const venue = event.cinemas?.name_en ?? 'Amman'
  return {
    title: `${event.title_en} at ${venue}: Dates & Tickets | CineAmman`,
    description: event.description_en ?? `${event.title_en} at ${venue}, Amman. Dates, times and booking.`,
    alternates: { canonical: `https://www.cineamman.com/events/${slug}` },
    openGraph: {
      title: event.title_ar ? `${event.title_en} | ${event.title_ar}` : event.title_en,
      description: event.description_ar ?? event.description_en ?? undefined,
      images: event.image_url ? [{ url: event.image_url }] : [],
    },
  }
}

export default async function EventPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params
  const event = await loadEvent(slug)
  if (!event) notFound()

  const locale = await getLocale()
  const t = await getTranslations()
  const isAr = locale === 'ar'
  const today = toJordanDate()

  const title = isAr && event.title_ar ? event.title_ar : event.title_en
  const description = isAr ? event.description_ar ?? event.description_en : event.description_en
  const venueName = isAr ? event.cinemas?.name_ar : event.cinemas?.name_en
  const address = isAr ? event.cinemas?.address_ar : event.cinemas?.address_en

  // Group upcoming times by date
  const byDate = new Map<string, string[]>()
  for (const d of [...event.event_dates].sort((a, b) =>
    (a.event_date + (a.start_time ?? '')).localeCompare(b.event_date + (b.start_time ?? '')))) {
    if (d.event_date < today) continue
    if (!byDate.has(d.event_date)) byDate.set(d.event_date, [])
    if (d.start_time) byDate.get(d.event_date)!.push(d.start_time)
  }

  const jsonLd = {
    '@context': 'https://schema.org',
    '@graph': Array.from(byDate.entries()).map(([date, times]) => ({
      '@type': 'Event',
      name: event.title_en,
      alternateName: event.title_ar ?? undefined,
      startDate: times[0] ? `${date}T${times[0].slice(0, 5)}:00+03:00` : date,
      eventAttendanceMode: 'https://schema.org/OfflineEventAttendanceMode',
      eventStatus: 'https://schema.org/EventScheduled',
      image: event.image_url ? [event.image_url] : undefined,
      description: event.description_en ?? undefined,
      location: {
        '@type': 'Place',
        name: event.cinemas?.name_en,
        address: event.cinemas?.address_en ?? 'Amman, Jordan',
      },
      offers: event.booking_url ? { '@type': 'Offer', url: event.booking_url } : undefined,
    })),
  }

  return (
    <div className="min-h-screen bg-zinc-950 text-white">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }} />
      <Header locale={locale} />
      <main className="max-w-5xl mx-auto px-4 py-8">
        <Link href="/events" className="inline-flex items-center gap-1.5 text-zinc-400 hover:text-white text-sm mb-6 transition-colors">
          <ArrowLeft size={16} className={isAr ? 'rotate-180' : ''} />
          {t('events.backToEvents')}
        </Link>

        <div className="grid md:grid-cols-[1.2fr_1fr] gap-8">
          <div className="relative aspect-[16/10] w-full rounded-xl overflow-hidden bg-zinc-800">
            {event.image_url ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={event.image_url} alt={title} className="absolute inset-0 w-full h-full object-cover" />
            ) : (
              <PosterPlaceholder title={title} className="absolute inset-0" />
            )}
          </div>

          <div>
            <span className="inline-block text-xs text-amber-300 border border-amber-400/40 px-2 py-0.5 rounded-full mb-3">
              {t(`events.categories.${event.category}`)}
            </span>
            <h1 className="text-2xl sm:text-3xl font-bold mb-2">{title}</h1>
            {isAr ? (
              event.title_en !== title && <p className="text-zinc-400 mb-3">{event.title_en}</p>
            ) : (
              event.title_ar && <p className="text-zinc-400 mb-3" dir="rtl">{event.title_ar}</p>
            )}
            {description && <p className="text-zinc-300 text-sm leading-relaxed mb-4">{description}</p>}

            {venueName && (
              <div className="flex items-start gap-2 text-sm text-zinc-300 mb-4">
                <MapPin size={16} className="text-amber-400 shrink-0 mt-0.5" />
                <div>
                  {event.cinemas?.slug ? (
                    <Link href={`/cinemas/${event.cinemas.slug}`} className="hover:text-white underline-offset-2 hover:underline">{venueName}</Link>
                  ) : venueName}
                  {address && <p className="text-zinc-500 text-xs">{address}</p>}
                </div>
              </div>
            )}

            {event.booking_url && (
              <a
                href={event.booking_url}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 bg-amber-500 hover:bg-amber-400 text-black font-semibold text-sm px-4 py-2 rounded-lg transition-colors"
              >
                <Ticket size={16} />
                {t('events.book')}
              </a>
            )}
          </div>
        </div>

        <h2 className="text-xl font-bold mt-10 mb-4 flex items-center gap-2">
          <CalendarDays size={20} className="text-amber-400" />
          {t('events.datesAndTimes')}
        </h2>
        {byDate.size === 0 ? (
          <p className="text-zinc-500">{t('events.noDates')}</p>
        ) : (
          <div className="grid sm:grid-cols-2 gap-3">
            {Array.from(byDate.entries()).map(([date, times]) => (
              <div key={date} className="bg-zinc-900 border border-zinc-800 rounded-lg px-4 py-3 flex items-center justify-between gap-3">
                <span className="text-sm text-zinc-200">{shortDate(date, locale)}</span>
                <div className="flex flex-wrap gap-1.5 justify-end">
                  {times.length === 0 ? (
                    <span className="text-xs text-zinc-500">{t('events.timeTbc')}</span>
                  ) : times.map(tm => (
                    <span key={tm} className="text-xs bg-amber-500/20 text-amber-400 px-2 py-0.5 rounded font-medium">
                      {formatTime12h(tm)}
                    </span>
                  ))}
                </div>
              </div>
            ))}
          </div>
        )}
        <p className="text-xs text-zinc-600 mt-8">{t('events.disclaimer')}</p>
      </main>
      <ChatBot locale={locale} />
    </div>
  )
}
