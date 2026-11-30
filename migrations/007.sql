CREATE TABLE IF NOT EXISTS book_positions (
  book_id TEXT NOT NULL,
  lesson INTEGER NOT NULL,
  page INTEGER NOT NULL,
  updated INTEGER NOT NULL,
  PRIMARY KEY(book_id, lesson)
);
