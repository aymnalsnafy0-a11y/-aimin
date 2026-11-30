CREATE TABLE IF NOT EXISTS corrections(
  id INTEGER PRIMARY KEY,
  language TEXT NOT NULL,
  original TEXT NOT NULL,
  corrected TEXT NOT NULL,
  rule TEXT NOT NULL,
  reason TEXT NOT NULL,
  observed INTEGER NOT NULL,
  card_id INTEGER NOT NULL REFERENCES review(id),
  UNIQUE(language,original,corrected)
);
CREATE TABLE IF NOT EXISTS teacher_boards (
  language TEXT PRIMARY KEY,
  content TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS voice_review_results (
  id INTEGER PRIMARY KEY,
  card_id INTEGER NOT NULL REFERENCES review(id),
  rating TEXT NOT NULL,
  observed INTEGER NOT NULL
);
