# arKive API Reference

Base path: `/api` (Cloudflare Pages Functions in `functions/api/[[route]].js` + helpers in `api-lib/helpers.js` & `api-lib/searchQuery.js`).
Protected endpoints accept either a valid `arkive_session` `HttpOnly` cookie or `Authorization: Bearer <jwt>` whose `ver` claim matches `users.token_version`.

---

## Authentication & Account

| Method | Path | Auth | Description |
|---|---|---|---|
| `POST` | `/api/auth/register` | Public (rate-limited) | Create account & profile, initialize RSA recovery keypair, issue session |
| `POST` | `/api/auth/login` | Public (rate-limited) | Verify username or email + password, log sign-in, issue session |
| `POST` | `/api/auth/logout` | Public | Clear `arkive_session` cookie |
| `POST` | `/api/auth/logout-all` | Required | Increment `token_version` (`{ include_current?: boolean }`), revoking other sessions and returning refreshed mobile `token` when applicable |
| `GET` | `/api/auth/google` | Public | Start Google OAuth PKCE flow (`?redirect=&mode=login\|recover&client=mobile`) |
| `POST` | `/api/auth/google/mobile-url` | Required | Issue pre-authenticated Google OAuth launch URL for Android Chrome Custom Tabs |
| `GET` | `/api/auth/google/callback` | Public | Exchange OAuth code; sets cookie or redirects to `arkive://auth-callback` |
| `POST` | `/api/auth/forgot-password` | Public (rate-limited) | Reset password via `{ identifier, recovery_code, new_password }` and revoke sessions |
| `PUT` | `/api/auth/password` | Required (rate-limited) | Verify `current_password`, update password, increment `token_version`, refresh active session |
| `DELETE` | `/api/auth/account` | Required | Delete account, owned R2/D1 media, spaces, memberships, tags & posts |

---

## Profile, App Lock PIN, Reminders & Streaks

| Method | Path | Auth | Description |
|---|---|---|---|
| `GET` | `/api/profile` | Required | Return `{ user, profile }` with `preferences`, `has_app_pin`, `recovery_public_key`, `has_password`, `has_recovery_code` |
| `PUT` | `/api/profile` | Required | Update `username`, `display_name`, `avatar_url`, and/or `preferences` (`theme`, `accentColor`, `readingFont`, `readingWidth`, `autoLockMinutes`, `reminder`) |
| `PUT` | `/api/profile/pin` | Required | Set, change, or clear `app_pin_hash` (`current_pin` or account `password` required when active) |
| `POST` | `/api/profile/pin/verify` | Required (rate-limited) | Verify App Lock PIN |
| `GET` | `/api/profile/reminder-status` | Required | Check whether user posted today (`?date=YYYY-MM-DD&start=&end=`) -> `{ postedToday }` |
| `GET` | `/api/profile/momentum` | Required | Current streak, longest streak, month/week counts, `last7` cadence, achievements & next milestone |
| `POST` | `/api/profile/recovery-code` | Required | Generate/regenerate `ARK-XXXX-XXXX-XXXX-XXXX` backup recovery code |
| `GET` | `/api/activity` | Required | Latest 50 security & account activity log entries |

---

## Posts, Scheduling, Co-Editing, Consensus Delete & Social

| Method | Path | Auth | Description |
|---|---|---|---|
| `GET` | `/api/posts` | Required | Personal feed (`?page=0&search=&tag=&drafts=1&scheduled=1&exclude_pinned=1`); excludes Trash (`deleted_at IS NOT NULL`) |
| `GET` | `/api/posts/pinned` | Required | Personal pinned posts matching filters |
| `GET` | `/api/posts/on-this-day` | Required | Unlocked non-draft memories from previous years (`?monthDay=MM-DD&year=YYYY`) |
| `GET` | `/api/posts/link-candidates` | Required | Up to 15 accessible entry titles (`?q=`) for `[[Title]]` wikilinks |
| `GET` | `/api/posts/calendar` | Required | Personal calendar posts, `years`, `activeYears`, and `stats` (`?year=YYYY&includeAll=1`) |
| `GET` | `/api/posts/vanish-due` | Required | Expired posts (`vanish_at <= now`) awaiting user Trash/Keep confirmation |
| `GET` | `/api/posts/trash` | Required | Auto-purges items >30 days old and returns trashed entries |
| `DELETE` | `/api/posts/trash/empty` | Required | Permanently purge Trash and clean up unused media |
| `POST` | `/api/posts/bulk` | Required | Batch post actions: `pin`, `unpin`, `trash`, `restore`, `delete`, `move_space`, `add_tag`, `remove_tag` |
| `GET` | `/api/posts/ids` | Required | Ordered non-deleted personal entry IDs for pager navigation |
| `GET` | `/api/posts/:id` | Required | Fetch entry (redacts time-locked fields while `unlock_at > now`) with `backlinks`, `reactions`, `comments`, `editors`, `delete_request`, `can_edit`, `space_role` |
| `POST` | `/api/posts` | Required | Create entry (`title`, `subtitle`, `body`, `date_tag`, `scheduled_at`, `vanish_at`, `unlock_at`, encryption fields, `space_id`, `quick_thought`, `tag_ids`) |
| `PUT` | `/api/posts/:id` | Required | Author or co-editor update (co-editors edit body/title safely; blocks edits on sealed time-locks) |
| `GET` | `/api/posts/:id/editors` | Required | List space contributors & per-post `editor_ids` |
| `PUT` | `/api/posts/:id/editors` | Required | Author/space-owner update of per-post co-editors (`{ editor_ids }`) |
| `POST` | `/api/posts/:id/delete-request/respond` | Required | Vote `'accept'` or `'reject'` (or cancel as requester) on shared post deletion |
| `POST` | `/api/posts/:id/restore` | Required | Restore post from Trash (`deleted_at = NULL`) |
| `POST` | `/api/posts/:id/recover` | Required (rate-limited) | Owner-only recovery of a `v3` encrypted entry (`{ password }`, `{ recovery_code }`, or `{ recover_token }`) |
| `DELETE` | `/api/posts/:id` | Required | Soft-delete to Trash (`?permanent=1` purges immediately) or initiate shared delete-consensus when required |
| `POST` | `/api/posts/:id/reactions` | Required | Set/switch/toggle single reaction (`heart`, `clap`, `smile`, `insight`, `bookmark`, `star`, `dislike`) |
| `POST` | `/api/posts/:id/comments` | Required | Add comment on published space entry |
| `DELETE` | `/api/posts/:id/comments/:commentId` | Required | Delete comment (comment author, post author, or space owner) |
| `GET` / `POST` / `DELETE` | `/api/templates`, `/api/templates/:id` | Required | Manage up to 30 reusable writing templates |

---

## Spaces, Sharing, People & Blocking

| Method | Path | Auth | Description |
|---|---|---|---|
| `GET` | `/api/spaces` | Required | List `{ owned, shared }` spaces (`unread_count`, `pending_delete_count`, `my_role`, `hidden`, `muted`) |
| `POST` | `/api/spaces` | Required | Create space (enforces unique name per account) |
| `GET` | `/api/spaces/:id` | Required | Fetch space details, `is_shared`, `has_dated_posts`, `show_calendar`, `my_role` |
| `PUT` | `/api/spaces/:id` | Required | Owner-only update (`name`, `icon`, `tag_id`, `show_in_menu`, `show_calendar`) |
| `DELETE` | `/api/spaces/:id` | Required | Owner-only delete |
| `POST` | `/api/spaces/:id/regenerate-link` | Required | Owner-only replace `share_link` UUID |
| `POST` | `/api/spaces/:id/preferences` | Required | Member toggle `{ hidden?: boolean, muted?: boolean }` |
| `POST` | `/api/spaces/:id/leave` | Required | Leave shared space and clear personal read state |
| `GET` | `/api/spaces/:id/posts` | Required | Paginated space posts (`?page=&tag=&search=&exclude_pinned=1`), `pinnedPosts`, `unreadCount`, `lastReadAt`, `pendingDeleteRequests` |
| `GET` | `/api/spaces/:id/gallery` | Required | Paginated space photos (`?page=0`) -> `{ photos, page, hasMore }` |
| `GET` | `/api/spaces/:id/calendar` | Required | Shared/space calendar entries, `years`, `activeYears`, and `stats` |
| `POST` | `/api/spaces/:id/read` | Required | Update unread cursor for space |
| `GET` / `POST` / `PUT` / `DELETE` | `/api/spaces/:id/members*` | Required | Owner management of members & `reader` / `contributor` roles |
| `GET` | `/api/shared/:shareLink`, `/api/shared/:shareLink/post/:postId` | Required | Resolve invite UUID or validate post membership |
| `GET` | `/api/people` / `/api/people/:username` | Required | Directory of active non-blocked members across spaces |
| `GET` | `/api/people/blocked` | Required | List blocked usernames |
| `POST` | `/api/people/block` | Required | Block username (`{ username }`) |
| `DELETE` | `/api/people/block/:username` | Required | Unblock username |

---

## Tags, Media & Data Portability

| Method | Path | Auth | Description |
|---|---|---|---|
| `GET` / `POST` / `PUT` / `DELETE` | `/api/tags`, `/api/tags/:id` | Required | Create, update colors, list, and delete user tags |
| `POST` | `/api/media` (alias `/api/images`) | Required | Upload image or audio voice memo (`<= 2 MB` D1 chunked or `<= 5 MB` R2) |
| `GET` | `/api/images/serve/*` | Public | Stream media by UUID key with `Accept-Ranges` / `206 Partial Content` |
| `DELETE` | `/api/images/*` | Required | Owner-only media delete |
| `GET` | `/api/data/export` | Required | Export non-deleted JSON backup (`?from=YYYY-MM-DD&to=YYYY-MM-DD`) |
| `POST` | `/api/data/import` | Required | Deduplicated JSON import (reuses spaces/tags and skips matching non-deleted posts) |
