Cloudflare D1 (SQLite) tables and migrations in `migrations/0001_schema.sql` through `migrations/0009_collab_blocks_streaks.sql`.

---

## Tables

| Table | Purpose |
|---|---|
| `users` | Account ID, unique lowercase `email`, PBKDF2 `password_hash`, and `token_version` (`1` by default) |
| `profiles` | 1:1 with `users`; unique `username`, `display_name`, `avatar_url`, JSON `preferences`, `app_pin_hash`, RSA `recovery_public_key` / `recovery_private_key`, `recovery_code_hash` |
| `tags` | Per-user color tags (`name`, `pill_color`, `text_color`) |
| `spaces` | User-owned spaces (`name`, `icon`, `tag_id`, `show_in_menu`, `show_calendar`, `share_link`) |
| `space_members` | Maps `space_id` to `member_username` with `role` (`reader` or `contributor`) |
| `space_reads` | Tracks per-member `last_read_at`, `hidden`, and `muted` state in shared spaces |
| `posts` | Entries (`title`, `subtitle`, `body`, `is_markdown`, `is_draft`, `is_pinned`, `deleted_at`, `vanish_at`, `unlock_at`, `scheduled_at`, encryption fields, `date_tag`, `space_id`, `last_edited_by`, `last_edited_at`) |
| `post_tags` | Many-to-many join between `posts` and `tags` |
| `post_editors` | Explicit per-post edit grants inside shared spaces |
| `post_delete_requests` | Pending, approved, rejected, or cancelled delete requests on shared entries |
| `post_delete_votes` | Per-user `approve` or `reject` votes linked to `post_delete_requests` |
| `post_reactions` | Single active reaction (`emoji`) per `(post_id, user_id)` |
| `post_comments` | Replies posted on published shared space entries |
| `user_blocks` | Blocks between `blocker_id` and `blocked_id` / `blocked_username` |
| `post_templates` | Reusable user templates (`name`, `subtitle`, `body`) |
| `activity_logs` | Per-user account security and space activity audit log |
| `media` / `media_chunks` | Uploaded images and audio split into `200 KB` chunks (`idx`) when stored in D1 |
| `auth_rate_limits` | Throttling buckets (`key`, `attempts`, `window_start`, `blocked_until`) |

---

## Migration History

| File | What it added |
|---|---|
| `0001_schema.sql` | Core tables (`users`, `profiles`, `tags`, `spaces`, `space_members`, `posts`, `post_tags`, `media`, `media_chunks`, `auth_rate_limits`) and initial indexes |
| `0002_media_chunks.sql` | Ensures `media_chunks` table exists for databases created before chunking |
| `0003_rate_limits.sql` | Ensures `auth_rate_limits` table exists |
| `0004_vanish_and_recovery.sql` | `posts.vanish_at`, `posts.recovery_key_wrap`, and RSA/backup recovery columns on `profiles` |
| `0005_space_reads.sql` | `space_reads` cursor table |
| `0006_features_v2.sql` | `users.token_version`, `profiles.preferences`, `profiles.app_pin_hash`, `posts.unlock_at`, `posts.deleted_at`, `space_members.role`, `space_reads.hidden`/`muted`, `post_reactions`, `post_comments`, `activity_logs`, `post_templates` |
| `0007_space_settings.sql` | `spaces.show_calendar` flag |
| `0008_scheduled_posts.sql` | `posts.scheduled_at` and `idx_posts_scheduled_at` |
| `0009_collab_blocks_streaks.sql` | `posts.last_edited_by`/`last_edited_at`, `post_editors`, `post_delete_requests`, `post_delete_votes`, and `user_blocks` |

---

## Basic SQL Commands for Cloudflare D1 Console

Cloudflare D1 runs SQLite. You can run these queries safely in **Cloudflare Dashboard -> Workers & Pages -> D1 -> `arkive-db` -> Console** (or locally with `npx wrangler d1 execute arkive-db --local --command="..."`) to explore SQL.

### 1. Inspect tables and columns (metadata)

List every table in the database:

```sql
SELECT name, type
FROM sqlite_master
WHERE type IN ('table', 'index')
ORDER BY type, name;
```

Inspect every column and data type in a table (for example `posts`):

```sql
PRAGMA table_info(posts);
```

### 2. Read rows with `SELECT`, `WHERE`, `ORDER BY`, and `LIMIT`

Always start with read-only `SELECT` queries and use `LIMIT` so large tables do not flood the console.

List registered users without exposing password hashes:

```sql
SELECT u.id, p.username, u.email, u.token_version, u.created_at
FROM users u
LEFT JOIN profiles p ON p.id = u.id
ORDER BY u.created_at DESC
LIMIT 20;
```

View your 15 newest active entries (excluding Trash and Drafts):

```sql
SELECT id, title, subtitle, date_tag, created_at
FROM posts
WHERE deleted_at IS NULL
  AND is_draft = 0
ORDER BY created_at DESC
LIMIT 15;
```

Find drafts, scheduled entries, pinned entries, or trashed entries:

```sql
-- Drafts only
SELECT id, title, updated_at FROM posts WHERE is_draft = 1 AND deleted_at IS NULL;

-- Scheduled future posts
SELECT id, title, scheduled_at FROM posts WHERE scheduled_at IS NOT NULL AND deleted_at IS NULL;

-- Items currently in Trash
SELECT id, title, deleted_at FROM posts WHERE deleted_at IS NOT NULL ORDER BY deleted_at DESC;
```

Filter with text matching (`LIKE` is case-insensitive for ASCII in SQLite):

```sql
SELECT id, title, date_tag
FROM posts
WHERE deleted_at IS NULL
  AND (title LIKE '%temple%' OR subtitle LIKE '%fest%')
ORDER BY created_at DESC;
```

Note: Entries encrypted with a passphrase have `passphrase_hash IS NOT NULL` and store ciphertext (`v3:...`) in `encrypted_body`, so SQL `LIKE` searches cannot read encrypted bodies.

### 3. Join multiple tables (`JOIN` / `LEFT JOIN`)

See every post alongside its author username and Space name:

```sql
SELECT
  p.title,
  p.date_tag,
  pr.username AS author,
  COALESCE(s.name, 'Private') AS space_name
FROM posts p
JOIN profiles pr ON pr.id = p.user_id
LEFT JOIN spaces s ON s.id = p.space_id
WHERE p.deleted_at IS NULL
ORDER BY p.created_at DESC
LIMIT 25;
```

List tags used on each post (many-to-many join through `post_tags`):

```sql
SELECT p.title, t.name AS tag_name, t.pill_color
FROM posts p
JOIN post_tags pt ON pt.post_id = p.id
JOIN tags t ON t.id = pt.tag_id
WHERE p.deleted_at IS NULL
ORDER BY p.created_at DESC
LIMIT 30;
```

Check shared space memberships and roles (`reader` or `contributor`):

```sql
SELECT s.name AS space_name, owner_p.username AS owner, sm.member_username, sm.role
FROM spaces s
JOIN profiles owner_p ON owner_p.id = s.user_id
JOIN space_members sm ON sm.space_id = s.id
ORDER BY s.name, sm.member_username;
```

### 4. Count and summarize with `COUNT` and `GROUP BY`

Count how many active posts each user has written:

```sql
SELECT pr.username, COUNT(p.id) AS post_count
FROM profiles pr
LEFT JOIN posts p ON p.user_id = pr.id AND p.deleted_at IS NULL
GROUP BY pr.id, pr.username
ORDER BY post_count DESC;
```

Count posts per Space:

```sql
SELECT COALESCE(s.name, '(No Space / Private)') AS space_name, COUNT(*) AS entries
FROM posts p
LEFT JOIN spaces s ON s.id = p.space_id
WHERE p.deleted_at IS NULL AND p.is_draft = 0
GROUP BY s.id, s.name
ORDER BY entries DESC;
```

Check recent account activity logs:

```sql
SELECT pr.username, a.action, a.detail, a.created_at
FROM activity_logs a
JOIN profiles pr ON pr.id = a.user_id
ORDER BY a.created_at DESC
LIMIT 25;
```

### 5. Practicing `UPDATE` and `DELETE` safely

Never run `UPDATE` or `DELETE` on `arkive-db` without first checking which rows match using `SELECT` with the exact same `WHERE` clause:

1. Check first:
   ```sql
   SELECT id, title, is_pinned FROM posts WHERE id = 'paste-post-id-here';
   ```
2. Update only that specific row by primary key `id`:
   ```sql
   UPDATE posts
   SET is_pinned = 1, updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
   WHERE id = 'paste-post-id-here';
   ```
3. To test risky queries freely without touching real data, run them locally in Wrangler (`--local`) instead of remote `--remote` or the Cloudflare Dashboard console.
