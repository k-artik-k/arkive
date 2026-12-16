# How arKive Works

Technical overview of arKive's architecture, security model, encryption/recovery design, media storage, and data workflows.

---

## 1. System Architecture

| Layer | Technology | Responsibility |
|---|---|---|
| Frontend SPA | React 19 + Vite + React Router + TipTap | Code-split pages, rich-text editing, DOMPurify sanitization, client-side Web Crypto encryption |
| API / Backend | Cloudflare Pages Functions + Hono (`/api/*`) | Session auth, Google OAuth PKCE, D1 SQL queries, media streaming, export/import |
| Database | Cloudflare D1 (SQLite) | Relational tables (`users`, `profiles`, `posts`, `spaces`, `tags`, `space_members`, `media`, `media_chunks`, `auth_rate_limits`) |
| Media Storage | D1 (`media` / `media_chunks`) + optional R2 (`IMAGES`) | Stores uploaded post images & custom profile photos |

---

## 2. Authentication & Sessions

1. **Password Auth:** Passwords are hashed with PBKDF2-SHA256 (`100,000` iterations, random 16-byte salt) and verified using constant-time byte comparison.
2. **JWT Cookies:** On login/register/OAuth, the Worker signs an HS256 JWT (30-day expiry) with `JWT_SECRET` and sets `arkive_session` as `HttpOnly; SameSite=Lax` (`Secure` on HTTPS).
3. **Google OAuth 2.0 (PKCE):**
   - `/api/auth/google` generates a random `state` + `code_verifier`, hashes `S256` `code_challenge`, and stores state inside a short-lived HMAC-signed `HttpOnly` cookie (`arkive_oauth`).
   - `/api/auth/google/callback` verifies the signed state cookie, exchanges the authorization code server-side, verifies `email_verified`, creates/matches the user, and issues the session cookie.
   - When invoked with `?mode=recover`, callback verifies the signed-in session user owns that Google email and redirects back with a 5-minute HMAC-signed `recover_token` for unlocking a forgotten post.
4. **Rate Limiting:** Login and registration endpoints limit attempts to `10` per `15` minutes per IP + action in `auth_rate_limits`.

---

## 3. Avatars, Identicons & Cross-Device Consistency

- **Custom Photos:** Uploading a photo sends multipart `FormData` to `POST /api/images`, returning `/api/images/serve/<userId>/<uuid>.<ext>`. That path is saved in `profiles.avatar_url` and served publicly with `X-Content-Type-Options: nosniff` and immutable caching so every user on any device loads the exact same photo.
- **Orphan Cleanup:** Replacing a profile photo or switching back to an identicon runs `cleanupUnusedOwnedImage`, deleting the old image from R2/D1 only if neither `posts` nor `profiles` references it.
- **Identicons:** When `avatar_url` is unset (or if an external image fails to load via `onError` fallback), `Identicon` renders a deterministic `jdenticon` SVG seeded with `profile.id` across `Header`, `ProfileMenu`, `SettingsProfile`, `Sidebar`, `PeopleManager`, and `PersonProfile`. Because `profile.id` is shared via API responses, identicons remain identical across all devices and never change when a user renames their username.

---

## 4. Client-Side Post Encryption & Recovery (`v3`)

### Locking (`lockPostBody`)
1. Every user profile lazily receives a `2048`-bit **RSA-OAEP (`SHA-256`)** recovery keypair on the backend (`ensureUserRecoveryKeys`).
   - `recovery_public_key` (SPKI) is sent to the authenticated client in `profile`.
   - `recovery_private_key` (PKCS8) is encrypted at rest in D1 using `AES-256-GCM` with an HMAC-derived wrapping key from `JWT_SECRET + userId`, and never leaves the server.
2. When locking a post in the browser (`src/utils/postCrypto.js`):
   - A random 256-bit **Content Encryption Key (CEK)** is generated.
   - The HTML body is encrypted with `CEK` (`AES-256-GCM`).
   - `CEK` is wrapped with a key derived from the post passphrase (`PBKDF2-SHA256`, `100,000` iterations) -> stored in `encrypted_body` (`v3:<passSalt>:<wrapIv>:<wrappedCek>:<bodyIv>:<cipherBody>`).
   - A separate `passphrase_hash` (`v2:<authSalt>:<authBits>`) verifies the passphrase without exposing the wrapping key.
   - `CEK` is also encrypted with `recovery_public_key` (`RSA-OAEP`) -> stored in `posts.recovery_key_wrap`.

### Unlocking & Account Recovery
- **Normal Unlock (`unlockPostBody`):** Supports `v3`, `v2`, and legacy `v1` (SHA-256) locked posts.
- **Forgot Passphrase (`POST /api/posts/:id/recover`):**
  1. Verifies ownership (`post.user_id === userId`) and checks `recovery_key_wrap`.
  2. Requires fresh proof: account password (`verifyPassword`), personal recovery code (`ARK-...` matched against `recovery_code_hash`), or a 5-minute Google OAuth `recover_token`.
  3. Unwraps `CEK` on the server using the decrypted `recovery_private_key` and returns `{ cek }`.
  4. The browser decrypts `encrypted_body` locally via `unlockPostBodyWithCek` and prompts the owner to set a new passphrase or remove the lock.

---

## 5. Vanish Mode Lifecycle

- Posts accept an optional ISO timestamp `vanish_at`.
- `VanishReviewDialog` (mounted in `Layout.jsx`) polls `GET /api/posts/vanish-due` (`vanish_at IS NOT NULL AND vanish_at <= now`) on load and every 60 seconds.
- Expired posts are **never auto-deleted without confirmation**: the user explicitly chooses **Delete**, **Keep** (`vanish_at: null`), **+24h** (extends timer), or **Ask later** (snoozes for the current session).

---

## 6. Feed Pagination, Date Search & Import Deduplication

- **Pagination:** Home and Space feeds query `PAGE_SIZE + 1` (`21`) rows to compute `hasMore` accurately and append pages via `IntersectionObserver` (rooted on `.layout-main`) plus an explicit **Load more** fallback button.
- **Date Search:** `appendSearchFilter` matches raw search strings against `title`, `subtitle`, unlocked `body`, `date_tag`, and `created_at`, and also parses natural date queries (`16 Dec 2026`, `December`, `16/12/2026`, `2026-12`) into `YYYY-MM-DD` / `-MM-DD` patterns.
- **Unique Spaces & Import Reuse:** `POST /api/spaces` and `PUT /api/spaces/:id` reject duplicate space names per user (case-insensitive `409`). `POST /api/data/import` maps imported spaces against existing spaces by `name.trim().toLowerCase()`, attaching imported posts to existing spaces instead of creating duplicates.
- **Shared Space Unread Tracking:** `space_reads` stores `(space_id, user_id, last_read_at)` in D1. `GET /api/spaces` counts non-draft posts by other authors whose `COALESCE(updated_at, created_at) > COALESCE(last_read_at, space_members.created_at)` and returns `unread_count` per shared space. Visiting page 0 of the shared space updates `last_read_at` across all devices.
