-- Adds vanish mode timestamp, post recovery keypair/wrapping, and recovery code support
ALTER TABLE posts ADD COLUMN vanish_at TEXT;
ALTER TABLE posts ADD COLUMN recovery_key_wrap TEXT;

ALTER TABLE profiles ADD COLUMN recovery_public_key TEXT;
ALTER TABLE profiles ADD COLUMN recovery_private_key TEXT;
ALTER TABLE profiles ADD COLUMN recovery_code_hash TEXT;

CREATE INDEX IF NOT EXISTS idx_posts_vanish_at ON posts(vanish_at);
