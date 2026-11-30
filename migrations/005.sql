CREATE TABLE IF NOT EXISTS book_reads (
  book_id TEXT NOT NULL,
  lesson INTEGER NOT NULL,
  viewed INTEGER NOT NULL,
  PRIMARY KEY(book_id, lesson)
);
CREATE TABLE IF NOT EXISTS book_attempts (
  id INTEGER PRIMARY KEY,
  book_id TEXT NOT NULL,
  term TEXT NOT NULL,
  skill TEXT NOT NULL,
  answer TEXT NOT NULL,
  correct INTEGER NOT NULL,
  created INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS book_cards (
  book_id TEXT NOT NULL,
  term TEXT NOT NULL,
  skill TEXT NOT NULL,
  due INTEGER NOT NULL,
  card TEXT NOT NULL,
  PRIMARY KEY(book_id, term, skill)
);
CREATE TABLE IF NOT EXISTS book_preferences (
  book_id TEXT PRIMARY KEY,
  minutes INTEGER NOT NULL DEFAULT 30
);
