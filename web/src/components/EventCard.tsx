import Link from 'next/link'
import { CalendarDays, MapPin } from 'lucide-react'
import PosterPlaceholder from './PosterPlaceholder'
import { formatTime12h } from '@/lib/utils'
import type { EventWithDetails } from '@/types/database'

interface EventCardProps {
  event: EventWithDetails
  locale: string
  categoryLabel: string
}

export function shortDate(dateStr: string, locale: string): string {
  const d = new Date(`${dateStr}T12:00:00`)
  return d.toLocaleDateString(locale === 'ar' ? 'ar-JO' : 'en-GB', {
    weekday: 'short', day: 'numeric', month: 'short',
  })
}

export default function EventCard({ event, locale, categoryLabel }: EventCardProps) {
  const isAr = locale === 'ar'
  const title = isAr && event.title_ar ? event.title_ar : event.title_en
  const venue = isAr ? event.cinemas?.name_ar : event.cinemas?.name_en
  const dates = [...(event.event_dates ?? [])].sort((a, b) =>
    (a.event_date + (a.start_time ?? '')).localeCompare(b.event_date + (b.start_time ?? '')))
  const next = dates[0]
  const uniqueDays = new Set(dates.map(d => d.event_date))
  const moreDays = uniqueDays.size - 1

  return (
    <Link href={`/events/${event.slug}`} className="group block">
      <div className="bg-zinc-900 rounded-xl overflow-hidden border border-zinc-800 hover:border-amber-500/50 transition-all duration-200 hover:scale-[1.02] h-full">
        <div className="relative aspect-[16/10] w-full bg-zinc-800">
          {event.image_url ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={event.image_url} alt={title} loading="lazy" className="absolute inset-0 w-full h-full object-cover" />
          ) : (
            <PosterPlaceholder title={title} className="absolute inset-0" />
          )}
          <span className="absolute top-2 left-2 rtl:left-auto rtl:right-2 bg-black/70 text-xs text-amber-300 px-2 py-0.5 rounded-full">
            {categoryLabel}
          </span>
        </div>
        <div className="p-3">
          <h3 className="font-semibold text-white text-sm leading-tight line-clamp-2 mb-2">{title}</h3>
          {next && (
            <p className="flex items-center gap-1.5 text-xs text-amber-400 mb-1">
              <CalendarDays size={12} className="shrink-0" />
              <span>
                {shortDate(next.event_date, locale)}
                {next.start_time ? ` · ${formatTime12h(next.start_time)}` : ''}
                {moreDays > 0 ? (isAr ? ` · +${moreDays} أيام` : ` · +${moreDays} more`) : ''}
              </span>
            </p>
          )}
          {venue && (
            <p className="flex items-center gap-1.5 text-xs text-zinc-400 truncate">
              <MapPin size={12} className="shrink-0" />
              {venue}
            </p>
          )}
        </div>
      </div>
    </Link>
  )
}
