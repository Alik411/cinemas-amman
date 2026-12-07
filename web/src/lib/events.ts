import type { SupabaseClient } from '@supabase/supabase-js'
import type { EventWithDetails } from '@/types/database'

export const EVENT_CATEGORIES = ['theatre', 'music', 'comedy', 'film', 'kids', 'talk', 'exhibition', 'other'] as const

/**
 * Upcoming events between `from` and `to` (inclusive, YYYY-MM-DD), each with
 * only its dates in that window, sorted by first upcoming date.
 */
export async function getUpcomingEvents(
  supabase: SupabaseClient,
  from: string,
  to: string,
  category?: string,
): Promise<EventWithDetails[]> {
  let query = supabase
    .from('events')
    .select('*, cinemas(name_en, name_ar, slug, address_en, address_ar, google_maps_url), event_dates!inner(id, event_date, start_time)')
    .gte('event_dates.event_date', from)
    .lte('event_dates.event_date', to)
  if (category) query = query.eq('category', category)

  const { data } = await query
  const events = (data ?? []) as EventWithDetails[]
  const first = (e: EventWithDetails) =>
    e.event_dates.map(d => d.event_date + (d.start_time ?? '')).sort()[0] ?? ''
  return events.sort((a, b) => first(a).localeCompare(first(b)))
}

export function addDays(dateStr: string, days: number): string {
  const d = new Date(`${dateStr}T12:00:00Z`)
  d.setUTCDate(d.getUTCDate() + days)
  return d.toISOString().slice(0, 10)
}
