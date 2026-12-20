# arKive API Reference

Base path: `/api` (Cloudflare Pages Functions in `functions/api/[[route]].js` + pure helpers in `api-lib/helpers.js`).
Protected routes require a valid `arkive_session` `HttpOnly` cookie (or `Authorization: Bearer <jwt>`) whose `ver` claim matches `users.token_version`.

---

## Authentication & Account

| Method | Path | Auth | Description |
|---|---|---|---|
| `POST` | `/api/auth/register` | Public (rate-limited) | Create account & profile, initialize recovery keypair, set session cookie |
| `POST` | `/api/auth/login` | Public (rate-limited) | Verify credentials, log sign-in activity, set session cookie |
| `POST` | `/api/auth/logout` | Public | Clear `arkive_session` cookie |
| `POST` | `/api/auth/logout-all` | Required | Increment `token_version` to revoke other sessions (`{ include_current?: boolean }`), returning refreshed mobile bearer `token` when applicable |
| `GET` | `/api/auth/google` | Public | Start Google OAuth PKCE flow (`?redirect=...&mode=login\|recover&client=mobile`) |
| `POST` | `/api/auth/google/mobile-url` | Required | Issue pre-authenticated Google OAuth recovery/sign-in launch URL for mobile Custom Tabs (`{ redirect, mode }`) |
| `GET` | `/api/auth/google/callback` | Public | Exchange code; sets `arkive_session` or redirects to `arkive://auth-callback` for mobile (`client=mobile`) |
| `PUT` | `/api/auth/password` | Required (rate-limited) | Verify `current_password` (when account already has a password), update password, rotate `token_version`, and refresh active session |
| `DELETE` | `/api/auth/account` | Required | Delete account, owned R2/D1 media, spaces, posts, tags, and memberships |

---

## Profile, Preferences, App PIN & Reminders

| Method | Path | Auth | Description |
|---|---|---|---|
| `GET` | `/api/profile` | Required | Return `{ user, profile }` including `preferences`, `has_app_pin`, `recovery_public_key`, `has_password`, `has_recovery_code` |
| `PUT` | `/api/profile` | Required | Update `username`, `display_name`, `avatar_url`, and/or `preferences` (`theme`, `accentColor`, `readingFont`, `readingWidth`, `autoLockMinutes`, `reminder`) |
| `PUT` | `/api/profile/pin` | Required | Enable, change, or clear `app_pin_hash` (requires `current_pin` or account `password` when modifying an active PIN) |
| `POST` | `/api/profile/pin/verify` | Required (rate-limited) | Verify the App Lock PIN |
| `GET` | `/api/profile/reminder-status` | Required | Check if the user has posted today (`?date=YYYY-MM-DD&start=&end=`) -> `{ postedToday }` |
| `GET` | `/api/profile/momentum` | Required | Streak, longest streak, monthly count, and 7-day cadence (`?dates=YYYY-MM-DD,...`) |
| `POST` | `/api/profile/recovery-code` | Required | Generate/regenerate personal `ARK-XXXX-XXXX-XXXX-XXXX` backup recovery code |
| `GET` | `/api/activity` | Required | Latest 50 security/account activity log entries (`activity_logs`) |

---

## Posts, Trash, Bulk Actions, Templates & Social Interactions

| Method | Path | Auth | Description |
|---|---|---|---|
| `GET` | `/api/posts` | Required | Paginated feed (`?page=0&search=&tag=&mood=&drafts=1&scope=mine\|all\|shared&exclude_pinned=1`); excludes Trash (`deleted_at IS NOT NULL`) |
| `GET` | `/api/posts/pinned` | Required | Non-deleted pinned posts matching filters |
| `GET` | `/api/posts/on-this-day` | Required | Non-draft memories from previous years (`?monthDay=MM-DD&year=YYYY`) |
| `GET` | `/api/posts/link-candidates` | Required | Up to 15 matching entry titles (`?q=`) for `[[Title]]` linking |
| `GET` | `/api/posts/calendar` | Required | Calendar posts + dynamic `years` + `stats` (`?year=YYYY&includeAll=1&includeShared=1&mood=`) |
| `GET` | `/api/posts/vanish-due` | Required | Expired non-deleted posts (`vanish_at <= now`) awaiting user confirmation |
| `GET` | `/api/posts/trash` | Required | Auto-purges items >30 days old and lists remaining trashed entries |
| `DELETE` | `/api/posts/trash/empty` | Required | Permanently delete all trashed entries and clean up unreferenced media |
| `POST` | `/api/posts/bulk` | Required | Batch actions on `post_ids`: `pin`, `unpin`, `trash`, `restore`, `delete`, `move_space`, `add_tag`, `remove_tag` |
| `GET` | `/api/posts/ids` | Required | Ordered non-deleted post IDs for `ArrowLeft` / `ArrowRight` navigation |
| `GET` | `/api/posts/:id` | Required | Fetch single entry (redacts `body`/`subtitle` while `unlock_at > now`) plus `backlinks`, `reactions`, `comments`, `space_role` |
| `POST` | `/api/posts` | Required | Create entry (`title`, `subtitle`, `body`, `mood`, `date_tag`, `vanish_at`, `unlock_at`, passphrase fields, `space_id` for owner/contributor, `quick_thought` to auto-route into the `"Quick Thoughts"` space, `tag_ids`) |
| `PUT` | `/api/posts/:id` | Required | Author update; prevents content edits while time-locked and cleans up removed unlocked `/api/images/serve/*` assets |
| `POST` | `/api/posts/:id/restore` | Required | Restore trashed entry (`deleted_at = NULL`) |
| `POST` | `/api/posts/:id/recover` | Required (rate-limited) | Owner-only recovery of a `v3` locked post using `{ password }`, `{ recovery_code }`, or `{ recover_token }` |
| `DELETE` | `/api/posts/:id` | Required | Soft-delete to Trash by default (`?permanent=1` hard-deletes & cleans exclusive media; space owners detach contributor posts) |
| `POST` | `/api/posts/:id/reactions` | Required | Toggle reaction (`{ emoji }`, key or label) on published space entries |
| `POST` | `/api/posts/:id/comments` | Required | Add reply (`{ body }`) on published space entries |
| `DELETE` | `/api/posts/:id/comments/:commentId` | Required | Delete reply (author, post owner, or space owner) |
| `GET` / `POST` / `DELETE` | `/api/templates`, `/api/templates/:id` | Required | List, save (max 30), and delete custom writing templates |

---

## Spaces, Members, Sharing & People

| Method | Path | Auth | Description |
|---|---|---|---|
| `GET` | `/api/spaces` | Required | List `{ owned, shared }` spaces (`shared` includes `unread_count`, `my_role`, `hidden`, `muted`) |
| `POST` | `/api/spaces` | Required | Create space (enforces unique name per user, case-insensitive) |
| `GET` | `/api/spaces/:id` | Required | Get space metadata with `my_role`, `hidden`, `muted`, `is_shared`, `has_dated_posts`, `dated_count`, `show_calendar` |
| `PUT` | `/api/spaces/:id` | Required | Owner-only update (`name`, `icon`, `tag_id`, `show_in_menu`, `show_calendar`, unique name check) |
| `DELETE` | `/api/spaces/:id` | Required | Owner-only delete |
| `POST` | `/api/spaces/:id/regenerate-link` | Required | Owner-only: replace `share_link` UUID immediately invalidating old invite links |
| `POST` | `/api/spaces/:id/preferences` | Required | Member-only: toggle `{ hidden?: boolean, muted?: boolean }` for the shared space |
| `POST` | `/api/spaces/:id/leave` | Required | Member-only: leave a shared space and clear personal read state |
| `GET` | `/api/spaces/:id/posts` | Required | Paginated space posts (`?page=&tag=&search=&mood=&exclude_pinned=1`), `pinnedPosts`, `totalCount`, `unreadCount`, `lastReadAt`, `myRole` |
| `GET` | `/api/spaces/:id/gallery` | Required | Paginated unlocked/non-time-locked images (`?page=0`) across the space -> `{ photos, page, hasMore }` |
| `GET` | `/api/spaces/:id/calendar` | Required | Calendar entries, `years`, `activeYears`, `stats`, and `moodCounts` for an authorized space (`?year=YYYY&includeAll=1&mood=`) |
| `POST` | `/api/spaces/:id/read` | Required | Mark shared space as read |
| `GET` | `/api/spaces/:id/members` | Required | Owner-only member list with `role` (`reader` \| `contributor`) and profile avatars |
| `POST` | `/api/spaces/:id/members` | Required | Owner-only add member by exact username with `{ username, role }` |
| `PUT` | `/api/spaces/:id/members/:username` | Required | Owner-only change member role between `reader` and `contributor` |
| `DELETE` | `/api/spaces/:id/members/:username` | Required | Owner-only remove member |
| `GET` | `/api/shared/:shareLink` | Required | Resolve share UUID to space ID |
| `GET` | `/api/shared/:shareLink/post/:postId` | Required | Verify non-deleted post belongs to accessible shared space |
| `GET` | `/api/people` / `/api/people/:username` | Required | Directory of members across owned spaces |

---

## Tags, Media & Data Portability

| Method | Path | Auth | Description |
|---|---|---|---|
| `GET` / `POST` / `PUT` / `DELETE` | `/api/tags`, `/api/tags/:id` | Required | Manage user-owned tags |
| `POST` | `/api/media` (alias `/api/images`) | Required | Upload image or audio voice memo (`<= 2 MB` D1 chunked or `<= 5 MB` R2) |
| `GET` | `/api/images/serve/*` | Public | Stream media by UUID key with `Accept-Ranges` & `206 Partial Content` support |
| `DELETE` | `/api/images/*` | Required | Owner-only media delete |
| `GET` | `/api/data/export` | Required | Export non-deleted JSON backup (`?from=YYYY-MM-DD&to=YYYY-MM-DD`) |
| `POST` | `/api/data/import` | Required | Import JSON backup; reuses spaces/tags and skips duplicate non-deleted posts (`skipped.posts`) |
