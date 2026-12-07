-- 006: Movie aliases (applied 2026-12-07 via Supabase)
-- When two movie records are merged, the removed record's slug is kept here
-- pointing at the surviving movie, so the next scrape of the same spelling
-- ("bouma", "matloub-3a2eleyain") reuses the merged movie instead of
-- recreating the duplicate.
CREATE TABLE IF NOT EXISTS movie_aliases (
  slug       TEXT PRIMARY KEY,
  movie_id   UUID NOT NULL REFERENCES movies(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS movie_aliases_movie_idx ON movie_aliases (movie_id);

-- Only the scraper (service role) reads/writes this; no public policy.
ALTER TABLE movie_aliases ENABLE ROW LEVEL SECURITY;
