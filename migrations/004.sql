CREATE TABLE IF NOT EXISTS page_progress (
  lesson_id TEXT PRIMARY KEY REFERENCES page_lessons(id),
  cursor INTEGER NOT NULL DEFAULT 0,
  review_due INTEGER,
  updated INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS page_attempts (
  id INTEGER PRIMARY KEY,
  lesson_id TEXT NOT NULL REFERENCES page_lessons(id),
  objective TEXT NOT NULL,
  answer TEXT NOT NULL,
  passed INTEGER NOT NULL,
  feedback TEXT NOT NULL,
  observed INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS page_source_images (
  lesson_id TEXT NOT NULL REFERENCES page_lessons(id),
  position INTEGER NOT NULL,
  mime_type TEXT NOT NULL,
  image BLOB NOT NULL,
  PRIMARY KEY(lesson_id,position)
);
CREATE INDEX IF NOT EXISTS page_attempts_by_lesson ON page_attempts(lesson_id, observed DESC);
CREATE TABLE IF NOT EXISTS page_review_items (
  lesson_id TEXT NOT NULL REFERENCES page_lessons(id),
  objective TEXT NOT NULL,
  due INTEGER NOT NULL,
  card TEXT NOT NULL,
  PRIMARY KEY(lesson_id, objective)
);
CREATE TABLE IF NOT EXISTS page_analysis_cache (
  hash TEXT NOT NULL,
  language TEXT NOT NULL,
  model TEXT NOT NULL,
  material TEXT NOT NULL,
  PRIMARY KEY(hash,language,model)
);
