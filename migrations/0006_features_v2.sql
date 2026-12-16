-- Comprehensive v2 feature pack:
-- token_version, preferences, app lock PIN, moods, time-lock letters, soft-delete trash,
-- contributor roles, shared space hide/mute, reactions, comments, templates, and activity log

ALTER TABLE users ADD COLUMN token_version INTEGER NOT NULL DEFAULT 1;

ALTER TABLE profiles ADD COLUMN preferences TEXT NOT NULL DEFAULT '{}';
ALTER TABLE profiles ADD COLUMN app_pin_hash TEXT;

ALTER TABLE posts ADD COLUMN mood TEXT;
ALTER TABLE posts ADD COLUMN unlock_at TEXT;
ALTER TABLE posts ADD COLUMN deleted_at TEXT;

ALTER TABLE space_members ADD COLUMN role TEXT NOT NULL DEFAULT 'reader';

ALTER TABLE space_reads ADD COLUMN hidden INTEGER NOT NULL DEFAULT 0;
ALTER TABLE space_reads ADD COLUMN muted INTEGER NOT NULL DEFAULT 0;

CREATE TABLE IF NOT EXISTS post_reactions (
  id TEXT PRIMARY KEY,
  post_id TEXT NOT NULL REFERENCES posts(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  emoji TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  UNIQUE(post_id, user_id, emoji)
);

CREATE TABLE IF NOT EXISTS post_comments (
  id TEXT PRIMARY KEY,
  post_id TEXT NOT NULL REFERENCES posts(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  body TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

CREATE TABLE IF NOT EXISTS activity_logs (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  action TEXT NOT NULL,
  detail TEXT DEFAULT '',
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

CREATE TABLE IF NOT EXISTS post_templates (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  subtitle TEXT DEFAULT '',
  body TEXT DEFAULT '',
  mood TEXT DEFAULT '',
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

CREATE INDEX IF NOT EXISTS idx_posts_deleted_at ON posts(deleted_at);
CREATE INDEX IF NOT EXISTS idx_posts_unlock_at ON posts(unlock_at);
CREATE INDEX IF NOT EXISTS idx_post_reactions_post ON post_reactions(post_id);
CREATE INDEX IF NOT EXISTS idx_post_comments_post ON post_comments(post_id);
CREATE INDEX IF NOT EXISTS idx_activity_logs_user ON activity_logs(user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_post_templates_user ON post_templates(user_id);
