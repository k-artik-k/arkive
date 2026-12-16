# arKive API Reference

Base path: `/api` (served by Cloudflare Pages Functions in `functions/api/[[route]].js`).
Protected routes require a valid `arkive_session` `HttpOnly` cookie (or `Authorization: Bearer <jwt>`).

---

## Authentication & Account

| Method | Path | Auth | Description |
|---|---|---|---|
| `POST` | `/api/auth/register` | Public (rate-limited) | Create account & profile, initialize recovery keypair, set session cookie |
| `POST` | `/api/auth/login` | Public (rate-limited) | Verify credentials, set session cookie |
| `POST` | `/api/auth/logout` | Public | Clear `arkive_session` cookie |
| `GET` | `/api/auth/google` | Public | Start Google OAuth PKCE flow (`?redirect=...&mode=login\|recover`) |
| `GET` | `/api/auth/google/callback` | Public | Exchange code; creates/matches user or issues `?recover_token=...` in `recover` mode |
| `PUT` | `/api/auth/password` | Required | Set or update account password |
| `DELETE` | `/api/auth/account` | Required | Delete account, owned R2/D1 media, spaces, posts, tags, and memberships |

---

## Profile

| Method | Path | Auth | Description |
|---|---|---|---|
| `GET` | `/api/profile` | Required | Return `{ user, profile }` including `recovery_public_key`, `has_password`, and `has_recovery_code` |
| `PUT` | `/api/profile` | Required | Update `username`, `display_name`, `avatar_url`; cascades username changes and cleans up replaced avatar uploads |
| `POST` | `/api/profile/recovery-code` | Required | Generate/regenerate a personal `ARK-XXXX-XXXX-XXXX-XXXX` backup recovery code |

---

## Posts

| Method | Path | Auth | Description |
|---|---|---|---|
| `GET` | `/api/posts` | Required | Paginated own posts (`?page=0&search=&tag=&drafts=1`); searches title, subtitle, unlocked body, and dates |
| `GET` | `/api/posts/pinned` | Required | Pinned own posts matching `search`, `tag`, `drafts` |
| `GET` | `/api/posts/ids` | Required | Ordered post IDs for `ArrowLeft` / `ArrowRight` reading navigation |
| `GET` | `/api/posts/calendar` | Required | Dated posts for `?year=YYYY` |
| `GET` | `/api/posts/vanish-due` | Required | Own posts whose `vanish_at <= now` awaiting user confirmation |
| `GET` | `/api/posts/:id` | Required | Fetch single post (owner or authorized space member for non-draft space posts) |
| `POST` | `/api/posts` | Required | Create post (`title`, `subtitle`, `body`, `date_tag`, `vanish_at`, `passphrase_hash`, `encrypted_body`, `recovery_key_wrap`, `space_id`, `tag_ids`) |
| `PUT` | `/api/posts/:id` | Required | Owner-only update of fields, lock/recovery state, vanish timer, space, and tags |
| `POST` | `/api/posts/:id/recover` | Required | Owner-only recovery of a `v3` locked post using `{ password }`, `{ recovery_code }`, or `{ recover_token }` |
| `DELETE` | `/api/posts/:id` | Required | Owner-only delete + cleanup of unreferenced `/api/images/serve/*` media |

---

## Spaces, Members, Sharing & People

| Method | Path | Auth | Description |
|---|---|---|---|
| `GET` | `/api/spaces` | Required | List `{ owned, shared }` spaces (`shared` includes `unread_count` per space) |
| `POST` | `/api/spaces` | Required | Create space (enforces case-insensitive unique space name per user) |
| `GET` | `/api/spaces/:id` | Required | Get space metadata (owner or member) |
| `PUT` | `/api/spaces/:id` | Required | Owner-only update (enforces case-insensitive unique space name per user) |
| `DELETE` | `/api/spaces/:id` | Required | Owner-only delete |
| `GET` | `/api/spaces/:id/posts` | Required | Paginated space posts + `pinnedPosts` + `hasMore` + `totalCount` + `unreadCount` (marks shared space read on page 0) |
| `POST` | `/api/spaces/:id/read` | Required | Mark a shared space as read for the current user |
| `GET` | `/api/spaces/:id/members` | Required | Owner-only member list with `profile_id`, `display_name`, `avatar_url` |
| `POST` | `/api/spaces/:id/members` | Required | Owner-only add member by existing username |
| `DELETE` | `/api/spaces/:id/members/:username` | Required | Owner-only remove member |
| `GET` | `/api/shared/:shareLink` | Required | Resolve share UUID to space ID |
| `GET` | `/api/shared/:shareLink/post/:postId` | Required | Verify post belongs to accessible shared space |
| `GET` | `/api/people` | Required | Directory of members across owned spaces (`id`, `username`, `displayName`, `avatarUrl`, `spaceCount`, `spaces`) |
| `GET` | `/api/people/:username` | Required | Single member summary & shared spaces |

---

## Tags, Media & Data Portability

| Method | Path | Auth | Description |
|---|---|---|---|
| `GET` / `POST` / `PUT` / `DELETE` | `/api/tags`, `/api/tags/:id` | Required | Manage user-owned tags |
| `POST` | `/api/images` | Required | Upload image (`<= 2 MB` chunked D1 or `<= 5 MB` R2) |
| `GET` | `/api/images/serve/*` | Public | Stream image by unguessable UUID key (`nosniff`, immutable cache) |
| `DELETE` | `/api/images/*` | Required | Owner-only image delete |
| `GET` | `/api/data/export` | Required | Export JSON backup; supports optional `?from=YYYY-MM-DD&to=YYYY-MM-DD` range filtering |
| `POST` | `/api/data/import` | Required | Import JSON backup; reuses existing spaces & tags by name without creating duplicates |
