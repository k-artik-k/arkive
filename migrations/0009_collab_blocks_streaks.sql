-- Migration 0009: Shared co-editing access, shared delete consensus, user blocks, single reaction per user, and post edit audit

ALTER TABLE posts ADD COLUMN last_edited_by TEXT;
ALTER TABLE posts ADD COLUMN last_edited_at TEXT;

CREATE TABLE IF NOT EXISTS post_editors (
  post_id TEXT NOT NULL REFERENCES posts(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  granted_by TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  PRIMARY KEY (post_id, user_id)
);

CREATE TABLE IF NOT EXISTS post_delete_requests (
  id TEXT PRIMARY KEY,
  post_id TEXT NOT NULL REFERENCES posts(id) ON DELETE CASCADE,
  space_id TEXT NOT NULL REFERENCES spaces(id) ON DELETE CASCADE,
  requested_by TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  status TEXT NOT NULL DEFAULT 'pending',
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  resolved_at TEXT
);

CREATE TABLE IF NOT EXISTS post_delete_votes (
  request_id TEXT NOT NULL REFERENCES post_delete_requests(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  decision TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  PRIMARY KEY (request_id, user_id)
);

CREATE TABLE IF NOT EXISTS user_blocks (
  blocker_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  blocked_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  blocked_username TEXT NOT NULL COLLATE NOCASE,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  PRIMARY KEY (blocker_id, blocked_id)
);

CREATE INDEX IF NOT EXISTS idx_post_editors_user ON post_editors(user_id);
CREATE INDEX IF NOT EXISTS idx_post_delete_requests_post ON post_delete_requests(post_id, status);
CREATE INDEX IF NOT EXISTS idx_post_delete_requests_space ON post_delete_requests(space_id, status);
CREATE INDEX IF NOT EXISTS idx_user_blocks_blocked ON user_blocks(blocked_id);

-- Enforce single reaction per user per post for any legacy duplicate rows
DELETE FROM post_reactions
WHERE id NOT IN (
  SELECT r1.id
  FROM post_reactions r1
  WHERE NOT EXISTS (
    SELECT 1 FROM post_reactions r2
    WHERE r2.post_id = r1.post_id
      AND r2.user_id = r1.user_id
      AND (r2.created_at > r1.created_at OR (r2.created_at = r1.created_at AND r2.id > r1.id))
  )
);
