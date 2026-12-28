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
