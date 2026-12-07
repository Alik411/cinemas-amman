'use client'

import { useState } from 'react'
import Link from 'next/link'
import { useTranslations } from 'next-intl'
import { Film } from 'lucide-react'
import MovieCard from '@/components/MovieCard'
import { formatTime12h } from '@/lib/utils'
import type { Movie, Showtime, Cinema } from '@/types/database'

interface MovieWithShowtimes {
  movie: Movie
  showtimes: Showtime[]
}

interface MoviesSectionProps {
  moviesWithShowtimes: MovieWithShowtimes[]
  cinemas: Cinema[]
  locale: string
  selectedDate: string
  availableDates: string[]
  today: string
}

// Format a YYYY-MM-DD date into a short label for the date strip
function formatDateTab(dateStr: string, today: string, locale: string): { day: string; num: string } {
  if (dateStr === today) {
    return { day: locale === 'ar' ? 'اليوم' : 'Today', num: '' }
  }
  const d = new Date(dateStr + 'T12:00:00')
  const dayName = d.toLocaleDateString(locale === 'ar' ? 'ar-JO' : 'en-GB', { weekday: 'short' })
  const dayNum  = d.toLocaleDateString(locale === 'ar' ? 'ar-JO' : 'en-GB', { day: 'numeric' })
  return { day: dayName, num: dayNum }
}

export default function MoviesSection({
  moviesWithShowtimes,
  cinemas,
  locale,
  selectedDate,
  availableDates,
  today,
}: MoviesSectionProps) {
  const t = useTranslations('home')
  const [cinemaFilter, setCinemaFilter] = useState('')
  const [typeFilter,   setTypeFilter]   = useState('')

  const filtered = moviesWithShowtimes
    .map(({ movie, showtimes }) => {
      let times = showtimes
      if (cinemaFilter) times = times.filter(s => s.cinema_id === cinemaFilter)
      if (typeFilter)   times = times.filter(s => s.screen_type === typeFilter)
      return { movie, showtimes: times }
    })
    .filter(({ showtimes }) => showtimes.length > 0)

  const isToday = selectedDate === today

  return (
    <>
      {/* ── Date strip ──────────────────────────────────────────────────── */}
      {availableDates.length > 1 && (
        <div className="flex gap-2 overflow-x-auto pb-1 mb-6 scrollbar-hide -mx-1 px-1">
          {availableDates.map(date => {
            const { day, num } = formatDateTab(date, today, locale)
            const isSelected = date === selectedDate
            return (
              <Link
                key={date}
                href={date === today ? '/' : `/?date=${date}`}
                className={`flex-shrink-0 flex flex-col items-center px-4 py-2 rounded-xl text-sm font-medium transition-colors border ${
                  isSelected
                    ? 'bg-amber-500 text-black border-amber-500'
                    : 'bg-zinc-900 text-zinc-300 border-zinc-800 hover:border-amber-500/50 hover:text-white'
                }`}
              >
                <span className="text-xs opacity-80">{day}</span>
                {num && <span className="font-bold">{num}</span>}
              </Link>
            )
          })}
        </div>
      )}

      {/* ── Filters ─────────────────────────────────────────────────────── */}
      <div className="flex flex-wrap gap-3 mb-6">
        <label className="sr-only" htmlFor="cinema-filter">{t('filterByCinema')}</label>
        <select
          id="cinema-filter"
          value={cinemaFilter}
          onChange={e => setCinemaFilter(e.target.value)}
          className="bg-zinc-800 border border-zinc-700 text-zinc-300 text-sm rounded-lg px-3 py-2 focus:outline-none focus:border-amber-500"
        >
          <option value="">{t('filterByCinema')}</option>
          {cinemas.map(c => (
            <option key={c.id} value={c.id}>
              {locale === 'ar' ? c.name_ar : c.name_en}
            </option>
          ))}
        </select>

        <label className="sr-only" htmlFor="type-filter">{t('filterByType')}</label>
        <select
          id="type-filter"
          value={typeFilter}
          onChange={e => setTypeFilter(e.target.value)}
          className="bg-zinc-800 border border-zinc-700 text-zinc-300 text-sm rounded-lg px-3 py-2 focus:outline-none focus:border-amber-500"
        >
          <option value="">{t('filterByType')}</option>
          <option value="2D">2D</option>
          <option value="3D">3D</option>
          <option value="IMAX">IMAX</option>
          <option value="4DX">4DX</option>
          <option value="Taj Class">Taj Class</option>
        </select>

        {(cinemaFilter || typeFilter) && (
          <button
            onClick={() => { setCinemaFilter(''); setTypeFilter('') }}
            className="text-xs text-zinc-400 hover:text-white px-3 py-2 rounded-lg border border-zinc-700 hover:border-zinc-500 transition-colors"
          >
            {locale === 'ar' ? 'مسح الفلاتر' : 'Clear filters'}
          </button>
        )}
      </div>

      {/* ── Now Showing ─────────────────────────────────────────────────── */}
      <section>
        <h2 className="text-xl font-bold mb-4 flex items-center gap-2">
          <Film size={20} className="text-amber-400" />
          {t('nowShowing')}
        </h2>

        {filtered.length === 0 ? (
          <div className="text-center py-16 text-zinc-500">
            <Film size={48} className="mx-auto mb-4 opacity-30" />
            <p className="text-lg">{t('noShowtimes')}</p>
            <p className="text-sm mt-2">{t('noShowtimesHint')}</p>
          </div>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-3 sm:gap-4">
            {filtered.map(({ movie, showtimes: times }) => (
              <MovieCard key={movie.id} movie={movie} showtimes={times} locale={locale} />
            ))}
          </div>
        )}
      </section>

      {/* ── Full showtime grid ───────────────────────────────────────────── */}
      {filtered.length > 0 && (
        <section className="mt-12">
          <h2 className="text-xl font-bold mb-6">{t('todaysShowtimes')}</h2>
          <div className="space-y-4">
            {filtered.map(({ movie, showtimes: times }) => {
              const title = locale === 'ar' && movie.title_ar ? movie.title_ar : movie.title_en
              const byCinema = cinemas
                .map(cinema => ({
                  cinema,
                  times: times.filter(s => s.cinema_id === cinema.id),
                }))
                .filter(({ times: t }) => t.length > 0)

              if (byCinema.length === 0) return null

              return (
                <div key={movie.id} className="bg-zinc-900 rounded-xl border border-zinc-800 p-4">
                  <h3 className="font-semibold text-white mb-3">{title}</h3>
                  <div className="space-y-2">
                    {byCinema.map(({ cinema, times: cTimes }) => {
                      const cinemaName = locale === 'ar' ? cinema.name_ar : cinema.name_en
                      return (
                        <div key={cinema.id} className="flex flex-col sm:flex-row sm:items-start gap-1.5 sm:gap-2">
                          <span className="text-xs text-zinc-400 sm:w-40 sm:shrink-0 sm:pt-1 truncate">{cinemaName}</span>
                          <div className="flex flex-wrap gap-1.5 min-w-0 flex-1">
                            {cTimes.map(st => (
                              <a
                                key={st.id}
                                href={st.booking_url ?? '#'}
                                target={st.booking_url ? '_blank' : undefined}
                                rel="noopener noreferrer"
                                className="text-xs bg-amber-500/20 hover:bg-amber-500/40 text-amber-400 px-2 py-1 rounded-md font-medium transition-colors"
                              >
                                {formatTime12h(st.show_time)}
                                {st.screen_type !== '2D' && (
                                  <span className="ms-1 text-zinc-400">{st.screen_type}</span>
                                )}
                              </a>
                            ))}
                          </div>
                        </div>
                      )
                    })}
                  </div>
                </div>
              )
            })}
          </div>
        </section>
      )}
    </>
  )
}
