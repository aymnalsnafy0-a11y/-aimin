CREATE TABLE IF NOT EXISTS page_lessons (
  id TEXT PRIMARY KEY,
  language TEXT NOT NULL,
  notes TEXT NOT NULL,
  board TEXT NOT NULL,
  sentences TEXT NOT NULL,
  mime_type TEXT NOT NULL,
  image BLOB NOT NULL,
  created INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS page_lessons_language_created ON page_lessons(language, created DESC);
