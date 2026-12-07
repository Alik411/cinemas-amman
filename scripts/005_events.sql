-- 005: Events section (applied 2026-11-22 via Supabase)
ALTER TABLE cinemas ADD COLUMN IF NOT EXISTS venue_type TEXT NOT NULL DEFAULT 'cinema';

CREATE TABLE IF NOT EXISTS events (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  venue_id UUID NOT NULL REFERENCES cinemas(id) ON DELETE CASCADE,
  source_event_id TEXT NOT NULL,
  slug TEXT UNIQUE NOT NULL,
  title_en TEXT NOT NULL,
  title_ar TEXT,
  category TEXT NOT NULL DEFAULT 'other',
  description_en TEXT,
  description_ar TEXT,
  image_url TEXT,
  source_url TEXT,
  booking_url TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE (venue_id, source_event_id)
);

CREATE TABLE IF NOT EXISTS event_dates (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  event_id UUID NOT NULL REFERENCES events(id) ON DELETE CASCADE,
  event_date DATE NOT NULL,
  start_time TIME,
  scraped_at TIMESTAMPTZ DEFAULT NOW()
);
CREATE UNIQUE INDEX IF NOT EXISTS event_dates_unique ON event_dates (event_id, event_date, COALESCE(start_time, '00:00'::time));
CREATE INDEX IF NOT EXISTS event_dates_date_idx ON event_dates (event_date);

ALTER TABLE events ENABLE ROW LEVEL SECURITY;
ALTER TABLE event_dates ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Public can read events" ON events FOR SELECT USING (true);
CREATE POLICY "Public can read event_dates" ON event_dates FOR SELECT USING (true);
