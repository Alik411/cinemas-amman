import Link from 'next/link'
import { getLocale, getTranslations } from 'next-intl/server'
import { createClient } from '@/lib/supabase/server'
import { toJordanDate } from '@/lib/utils'
import { getUpcomingEvents, addDays, EVENT_CATEGORIES } from '@/lib/events'
import Header from '@/components/Header'
import ChatBot from '@/components/ChatBot'
import EventCard from '@/components/EventCard'

export async function generateMetadata() {
  const locale = await getLocale()
  return locale === 'ar'
    ? {
        title: 'فعاليات عمّان: مسرح وموسيقى وكوميديا | سينما عمّان',
        description: 'المسرحيات والحفلات وعروض الكوميديا والفعاليات الثقافية في عمّان هذا الشهر.',
        alternates: { canonical: 'https://www.cineamman.com/events' },
      }
    : {
        title: 'Events in Amman: Theatre, Music & Comedy | CineAmman',
        description: "Plays, concerts, stand-up comedy and cultural events on in Amman this month, with dates, times and booking links.",
        alternates: { canonical: 'https://www.cineamman.com/events' },
      }
}

export default async function EventsPage({
  searchParams,
}: {
  searchParams: Promise<{ category?: string }>
}) {
  const { category: categoryParam } = await searchParams
  const locale = await getLocale()
  const t = await getTranslations()
  const supabase = await createClient()
  const today = toJordanDate()
  const category = EVENT_CATEGORIES.includes(categoryParam as never) ? categoryParam : undefined

  const allEvents = await getUpcomingEvents(supabase, today, addDays(today, 60))
  const events = category ? allEvents.filter(e => e.category === category) : allEvents
  const presentCategories = EVENT_CATEGORIES.filter(c => allEvents.some(e => e.category === c))

  const chip = (active: boolean) =>
    `text-xs px-3 py-1.5 rounded-full border transition-colors ${
      active
        ? 'border-amber-400 bg-amber-400/10 text-amber-400'
        : 'border-zinc-700 text-zinc-300 hover:border-zinc-500'
    }`

  return (
    <div className="min-h-screen bg-zinc-950 text-white">
      <Header locale={locale} />
      <main className="max-w-7xl mx-auto px-4 py-8">
        <h1 className="text-2xl sm:text-3xl font-bold mb-1">{t('events.title')}</h1>
        <p className="text-zinc-400 text-sm mb-6">{t('events.subtitle')}</p>

        {presentCategories.length > 1 && (
          <div className="flex flex-wrap gap-2 mb-6">
            <Link href="/events" className={chip(!category)}>{t('events.all')}</Link>
            {presentCategories.map(c => (
              <Link key={c} href={`/events?category=${c}`} className={chip(category === c)}>
                {t(`events.categories.${c}`)}
              </Link>
            ))}
          </div>
        )}

        {events.length === 0 ? (
          <p className="text-zinc-500 text-center py-16">{t('events.none')}</p>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4">
            {events.map(e => (
              <EventCard
                key={e.id}
                event={e}
                locale={locale}
                categoryLabel={t(`events.categories.${e.category}`)}
              />
            ))}
          </div>
        )}
      </main>
      <footer className="text-center text-xs text-zinc-600 py-6 px-4">
        {t('events.disclaimer')}
      </footer>
      <ChatBot locale={locale} />
    </div>
  )
}
