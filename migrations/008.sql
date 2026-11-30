CREATE TABLE IF NOT EXISTS english_progress (
  id TEXT PRIMARY KEY,
  stage INTEGER NOT NULL,
  errors INTEGER NOT NULL,
  last_answer TEXT NOT NULL,
  due INTEGER NOT NULL,
  review_round INTEGER NOT NULL
);
