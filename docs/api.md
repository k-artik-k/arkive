REST endpoints under `/api` implemented in `functions/api/[[route]].js`. Protected routes require a valid `arkive_session` cookie or `Authorization: Bearer <jwt>` whose `ver` matches `users.token_version`.

---

## Authentication and Account

| Method | Path | Auth | Behavior |
|---|---|---|---|
| `POST` | `/api/auth/register` | Public (rate-limited) | Create account and profile, initialize RSA recovery keys, issue session |
| `POST` | `/api/auth/login` | Public (rate-limited) | Verify email or username + password, record sign-in, issue session |
| `POST` | `/api/auth/logout` | Public | Clear `arkive_session` cookie |
| `POST` | `/api/auth/logout-all` | Required | Increment `token_version` (`{ include_current }`), revoking other sessions |
| `GET` | `/api/auth/google` | Public | Begin Google OAuth PKCE flow (`?redirect=&mode=login\|recover&client=mobile`) |
| `POST` | `/api/auth/google/mobile-url` | Required | Return authenticated Google OAuth URL for Android Chrome Custom Tabs |
| `GET` | `/api/auth/google/callback` | Public | Complete OAuth code exchange; sets cookie or redirects to `arkive://auth-callback` |
| `POST` | `/api/auth/forgot-password` | Public (rate-limited) | Reset password using `{ identifier, recovery_code, new_password }` |
| `PUT` | `/api/auth/password` | Required (rate-limited) | Check `current_password`, update hash, increment `token_version`, keep caller active |
| `DELETE` | `/api/auth/account` | Required | Delete account and owned media, spaces, memberships, tags, and posts |

---

## Profile, PIN, Reminders, and Momentum

| Method | Path | Auth | Behavior |
|---|---|---|---|
| `GET` | `/api/profile` | Required | Return `{ user, profile }` including `preferences`, `has_app_pin`, `recovery_public_key`, `has_password`, `has_recovery_code` |
| `PUT` | `/api/profile` | Required | Update `username`, `display_name`, `avatar_url`, and/or `preferences` |
| `PUT` | `/api/profile/pin` | Required | Set, change, or clear `app_pin_hash` (`current_pin` or account `password` required when active) |
| `POST` | `/api/profile/pin/verify` | Required (rate-limited) | Verify App Lock PIN |
| `GET` | `/api/profile/reminder-status` | Required | Return `{ postedToday }` (`?date=YYYY-MM-DD&start=&end=`) |
| `GET` | `/api/profile/momentum` | Required | Return `streak`, `longestStreak`, `monthCount`, `weekCount`, `last7`, and `achievements` |
| `POST` | `/api/profile/recovery-code` | Required | Generate or regenerate `ARK-XXXX-XXXX-XXXX-XXXX` backup code |
| `GET` | `/api/activity` | Required | Return up to `50` recent security activity log items |

---

## Posts, Locks, Consensus Delete, and Social

| Method | Path | Auth | Behavior |
|---|---|---|---|
| `GET` | `/api/posts` | Required | Personal feed (`?page=0&search=&tag=&drafts=1&scheduled=1&exclude_pinned=1`); excludes Trash (`deleted_at IS NOT NULL`) |
| `GET` | `/api/posts/pinned` | Required | Personal pinned posts matching active filters |
| `GET` | `/api/posts/on-this-day` | Required | Unlocked non-draft memories from earlier years (`?monthDay=MM-DD&year=YYYY`) |
| `GET` | `/api/posts/link-candidates` | Required | Up to `15` accessible post titles (`?q=`) for `[[Title]]` wikilinks |
| `GET` | `/api/posts/calendar` | Required | Personal calendar entries, `years`, `activeYears`, and `stats` (`?year=YYYY&includeAll=1`) |
| `GET` | `/api/posts/vanish-due` | Required | Expired Vanish entries (`vanish_at <= now`) awaiting user confirmation |
| `GET` | `/api/posts/trash` | Required | Auto-purges items older than `30` days and returns trashed entries |
| `DELETE` | `/api/posts/trash/empty` | Required | Purge Trash permanently and clean unused media |
| `POST` | `/api/posts/bulk` | Required | Batch actions: `pin`, `unpin`, `trash`, `restore`, `delete`, `move_space`, `add_tag`, `remove_tag` |
| `GET` | `/api/posts/ids` | Required | Ordered personal entry IDs for pager navigation |
| `GET` | `/api/posts/:id` | Required | Fetch entry (redacts time-locked fields while sealed) with `backlinks`, `reactions`, `comments`, `editors`, `delete_request`, `can_edit`, `space_role` |
| `POST` | `/api/posts` | Required | Create post (`title`, `subtitle`, `body`, `date_tag`, `scheduled_at`, `vanish_at`, `unlock_at`, encryption fields, `space_id`, `quick_thought`, `tag_ids`) |
| `PUT` | `/api/posts/:id` | Required | Update post as author or permitted co-editor (blocks edits on sealed time-locks) |
| `GET` / `PUT` | `/api/posts/:id/editors` | Required | Read or update per-post co-editors (`{ editor_ids }`) as author or space owner |
| `POST` | `/api/posts/:id/delete-request/respond` | Required | Vote `approve`, `reject`, or `cancel` on a pending shared post delete request |
| `POST` | `/api/posts/:id/restore` | Required | Restore entry from Trash and cancel any stale pending delete requests |
| `POST` | `/api/posts/:id/recover` | Required (rate-limited) | Owner recovery of a `v3` locked post using `{ password }`, `{ recovery_code }`, or `{ recover_token }` |
| `DELETE` | `/api/posts/:id` | Required | Trash/purge immediately (`?permanent=1`) for private posts or Space Owners; initiate delete consensus for other shared space members; detach member posts (`removed_from_space: true`) when removed by Space Owner |
| `POST` | `/api/posts/:id/reactions` | Required | Set, switch, or clear single reaction (`heart`, `clap`, `smile`, `insight`, `bookmark`, `star`, `dislike`) |
| `POST` / `DELETE` | `/api/posts/:id/comments`, `.../comments/:commentId` | Required | Add or delete replies on published space posts |
| `GET` / `POST` / `DELETE` | `/api/templates`, `/api/templates/:id` | Required | Manage up to `30` writing templates |

---

## Spaces, Sharing, People, and Blocking

| Method | Path | Auth | Behavior |
|---|---|---|---|
| `GET` / `POST` | `/api/spaces` | Required | List `{ owned, shared }` spaces (with `unread_count` and `pending_delete_count`) or create space |
| `GET` / `PUT` / `DELETE` | `/api/spaces/:id` | Required | Fetch space details or update/delete as owner |
| `POST` | `/api/spaces/:id/regenerate-link` | Required | Replace invite `share_link` UUID |
| `POST` | `/api/spaces/:id/preferences` | Required | Toggle `{ hidden, muted }` for a shared member |
| `POST` | `/api/spaces/:id/leave` | Required | Leave a shared space |
| `GET` | `/api/spaces/:id/posts` | Required | Paginated space feed, `pinnedPosts`, `unreadCount`, `lastReadAt`, and `pendingDeleteRequests` |
| `GET` | `/api/spaces/:id/gallery` | Required | Paginated space photos (`?page=0`) |
| `GET` | `/api/spaces/:id/calendar` | Required | Space calendar entries and stats |
| `POST` | `/api/spaces/:id/read` | Required | Update unread cursor for caller |
| `GET` / `POST` / `PUT` / `DELETE` | `/api/spaces/:id/members*` | Required | Manage space members and `reader` / `contributor` roles |
| `GET` | `/api/shared/:shareLink`, `.../post/:postId` | Required | Resolve invite link or check post membership |
| `GET` | `/api/people` / `/api/people/:username` | Required | List non-blocked members or inspect a member's shared spaces |
| `GET` / `POST` / `DELETE` | `/api/people/blocked`, `/api/people/block*` | Required | List, block, or unblock usernames |

---

## Tags, Media, and Backups

| Method | Path | Auth | Behavior |
|---|---|---|---|
| `GET` / `POST` / `PUT` / `DELETE` | `/api/tags`, `/api/tags/:id` | Required | Manage tags (`name <= 20` chars, `pill_color`, `text_color`) |
| `POST` | `/api/media` (alias `/api/images`) | Required | Upload verified image or audio (`<= 2 MB` D1 chunked, or `<= 5 MB` with R2) |
| `GET` | `/api/images/serve/*` | Public | Serve media by key with `Accept-Ranges` (`206 Partial Content`) |
| `DELETE` | `/api/images/*` | Required | Owner-only media delete |
| `GET` | `/api/data/export` | Required | Export non-deleted JSON v2 backup (`?from=YYYY-MM-DD&to=YYYY-MM-DD`) |
| `POST` | `/api/data/import` | Required | Import v2 JSON backup, reusing existing spaces by case-insensitive name and skipping duplicate posts |
