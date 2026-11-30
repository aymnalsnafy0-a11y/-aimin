CREATE TABLE IF NOT EXISTS guided_progress (
  book_id TEXT NOT NULL,
  lesson INTEGER NOT NULL,
  step INTEGER NOT NULL,
  retry INTEGER NOT NULL DEFAULT 0,
  updated INTEGER NOT NULL,
  PRIMARY KEY(book_id,lesson)
);
CREATE TABLE IF NOT EXISTS guided_attempts (
  id INTEGER PRIMARY KEY,
  book_id TEXT NOT NULL,
  lesson INTEGER NOT NULL,
  step TEXT NOT NULL,
  skill TEXT NOT NULL,
  answer TEXT NOT NULL,
  correct INTEGER NOT NULL,
  created INTEGER NOT NULL
);
