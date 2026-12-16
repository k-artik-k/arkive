-- Tracks per-user read timestamp for shared spaces to compute unread post counts
CREATE TABLE IF NOT EXISTS space_reads (
  space_id TEXT NOT NULL REFERENCES spaces(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  last_read_at TEXT NOT NULL,
  PRIMARY KEY (space_id, user_id)
);
