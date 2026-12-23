-- Migration 0008: Explicit scheduled publish timestamp for posts

ALTER TABLE posts ADD COLUMN scheduled_at TEXT;

CREATE INDEX IF NOT EXISTS idx_posts_scheduled_at ON posts(scheduled_at);
