import Link from 'next/link'
import { getTranslations } from 'next-intl/server'
import EventCard from './EventCard'
import type { EventWithDetails } from '@/types/database'

export default async function EventsStrip({ events, locale }: { events: EventWithDetails[]; locale: string }) {
  if (events.length === 0) return null
  const t = await getTranslations()
  return (
    <section className="mt-12">
      <div className="flex items-baseline justify-between mb-4">
        <h2 className="text-xl font-bold">{t('events.thisWeek')}</h2>
        <Link href="/events" className="text-sm text-amber-400 hover:text-amber-300">
          {t('events.seeAll')}
        </Link>
      </div>
      <div className="flex gap-4 overflow-x-auto pb-2 snap-x">
        {events.slice(0, 8).map(e => (
          <div key={e.id} className="w-60 shrink-0 snap-start">
            <EventCard event={e} locale={locale} categoryLabel={t(`events.categories.${e.category}`)} />
          </div>
        ))}
      </div>
    </section>
  )
}
