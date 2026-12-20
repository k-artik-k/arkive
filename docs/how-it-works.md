# How arKive Works

Technical overview of arKive's architecture, security model, encryption/recovery design, media storage, and data workflows.

---

## 1. System Architecture

| Layer | Technology | Responsibility |
|---|---|---|
| Frontend SPA & Mobile | React 19 + Vite + React Router + TipTap v3 + Capacitor 9 Android | Code-split pages, checklists/audio/wiki-link editor, DOMPurify sanitization, client-side Web Crypto encryption, multi-theme (`slate`, `oled`, `warm-paper`, `sepia`) & custom hex accent tokens, accessible dialogs/pickers, Back-navigation scroll/feed preservation, native Android shell with biometric unlock, `ArkiveWidgetBridge` Android home widgets & live cloud sync |
| API / Backend | Cloudflare Pages Functions + Hono (`/api/*`) | JWT session auth (`HttpOnly` cookie on web + `Authorization: Bearer` on mobile) + `token_version`, Capacitor CORS allowlist, Google OAuth PKCE (+ `arkive://auth-callback` deep links), D1 SQL queries, HTTP Range media streaming, reactions/comments, trash, export/import |
| Database | Cloudflare D1 (SQLite) | `users`, `profiles`, `posts`, `spaces`, `tags`, `space_members`, `space_reads`, `post_reactions`, `post_comments`, `post_templates`, `activity_logs`, `media`, `media_chunks`, `auth_rate_limits` |
| Media Storage | D1 (`media` / `media_chunks`) + optional R2 (`IMAGES`) | Stores uploaded post images, voice memos (`audio/*`), and custom profile photos |

---

## 2. Authentication, Multi-Device Revocation & App Lock PIN

1. **Password Auth:** Passwords use PBKDF2-SHA256 (`100,000` iterations, random 16-byte salt) and constant-time comparison.
2. **JWT Auth, Mobile Bearer Tokens & `token_version`:**
   - Every user row maintains `users.token_version` (default `1`).
   - `signJwt` embeds `{ sub, ver, iat, exp }` inside the HS256 JWT stored in `arkive_session` (`HttpOnly; SameSite=Lax; Secure`) on web browsers, or persisted in Capacitor `Preferences` (`Authorization: Bearer <jwt>`) for Android APK clients when `X-Arkive-Client: mobile` is sent.
   - `requireAuth` checks `payload.ver === user.token_version` on every request. Calling `POST /api/auth/logout-all` increments `token_version`, revoking all other logged-in browsers/devices immediately (while optionally issuing a fresh cookie or mobile bearer token for the current caller).
3. **Google OAuth 2.0 (PKCE) & Mobile Deep Links:**
   - `/api/auth/google` signs `{ state, codeVerifier, redirect, mode, mobile, expectedUserId }` into a short-lived `HttpOnly` cookie (`arkive_oauth`).
   - `/api/auth/google/callback` verifies state and exchanges the authorization code server-side. Web logins set `arkive_session`; mobile logins (`client=mobile`) redirect cleanly via `arkive://auth-callback?token=...`. In `mode=recover`, `/api/auth/google/mobile-url` pre-authenticates `expectedUserId` for mobile Chrome Custom Tabs while web requests check `arkive_session` before issuing a 5-minute `recover_token`.
4. **App Lock PIN & Device Biometrics:**
   - `PUT /api/profile/pin` hashes the optional 4–12 char PIN with PBKDF2-SHA256 into `profiles.app_pin_hash` (never returned to the client; only `has_app_pin: boolean` is exposed).
   - On Android devices, `AuthContext` integrates `@aparajita/capacitor-biometric-auth` (`checkBiometry` / `authenticate` with fingerprint or device credential fallback) alongside inactivity/resume tracking via `@capacitor/app` (`appStateChange`). Both PIN and Biometric Lock enforce locking before `ProtectedRoute` renders diary content in `AppLockOverlay`.
5. **Password Change, Recovery Rate Limits & Hardened Headers:**
   - `PUT /api/auth/password` verifies `current_password` whenever the account already has a password, increments `users.token_version` to revoke older sessions, and issues a fresh cookie or bearer token under per-user rate limiting.
   - `POST /api/posts/:id/recover` enforces `checkAuthRateLimit` against credential guessing.
   - Hono middleware sets `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: no-referrer`, and `Cache-Control: no-store` on API JSON responses, complementing `public/_headers` (HSTS, COOP, CSP, `Permissions-Policy`).
6. **Rate Limiting & Pruning:** `checkAuthRateLimit` caps `login`, `register`, `pin`, `recover`, and `pwchange` attempts at `10` per `15` minutes and prunes expired `auth_rate_limits` rows cleanly on lookup.

---

## 3. Avatars, Identicons & Media Storage (`Images` + `Voice Memos`)

- **Upload Pipeline (`POST /api/media` & `/api/images`):** Validates both declared MIME type and binary file magic bytes for `PNG/JPEG/WebP/GIF/AVIF` images and `WebM/M4A/MP3/OGG/WAV` audio (`<= 2 MB` chunked in `200 KB` D1 segments, or `<= 5 MB` in R2). Returns `/api/images/serve/<userId>/<uuid>.<ext>`.
- **HTTP Range Streaming & Isolation:** `GET /api/images/serve/*` parses `Range: bytes=start-end`, serves `206 Partial Content` + `Accept-Ranges: bytes`, and sets `Content-Security-Policy: default-src 'none'; sandbox` + `X-Content-Type-Options: nosniff`.
- **CSP & Permissions:** `public/_headers` sets `microphone=(self)` and `media-src 'self' blob:;` to permit browser voice recording and playback while maintaining strict CSP.
- **Orphan Media & Mobile Asset Resolution:** `src/utils/nativeMobile.js` resolves `/api/images/serve/...` URLs against the Cloudflare API origin (`https://arkive-3jb.pages.dev`) when rendering inside Capacitor's local WebView, and `RichTextEditor` normalizes paths back to `/api/images/serve/...` on update so entries stay portable across Web and Android. Replacing an avatar, updating an unlocked post's body (diffing `/api/images/serve/<userId>/...` references before vs after), permanently deleting a post, or emptying Trash calls `cleanupUnusedOwnedImage` — deleting the file from R2/D1 only when no remaining post (including Trash) or profile still references it. Soft-deleted posts in Trash preserve their media until permanently purged.
- **Identicons:** Seeded from `profile.id` so every user looks identical on all devices and never changes when renaming usernames.

---

## 4. Client-Side Encryption (`v3`), Time-Locks & Recovery

### Passphrase Lock (`lockPostBody`)
- Each profile lazily stores a server-managed `2048`-bit RSA-OAEP (`SHA-256`) recovery keypair (`recovery_private_key` encrypted at rest with `JWT_SECRET + userId`).
- In the browser, locking a post generates a random 256-bit `CEK` (`AES-GCM`), encrypts the body with `CEK`, wraps `CEK` with the passphrase-derived PBKDF2 key (`v3:...`), and also wraps `CEK` with `recovery_public_key` (`recovery_key_wrap`).
- `POST /api/posts/:id/recover` verifies password, personal recovery code (`ARK-...`), or Google `recover_token`, unwraps `CEK` server-side, and returns `{ cek }` for local decryption.

### Time-Locked Letters (`unlock_at`)
- When `row.unlock_at > now`, `normalizePostRow` sets `is_time_locked: true` and redacts `body`, `subtitle`, `encrypted_body`, and `recovery_key_wrap` on all read endpoints (`GET /posts*`, `GET /spaces/:id/posts`, `GET /posts/:id`).
- `appendSearchFilter` also skips matching `body`/`subtitle` on sealed time-locked posts so content cannot leak through search queries before `unlock_at`.
- Server blocks `PUT /posts/:id` content modifications while a letter remains time-locked (allowing only pin, space move, tag changes, or Trash).

---

## 5. Spaces, Roles, Interactions & Unread Tracking

- **Authorization (`getSpaceAccess`):** Distinguishes `owner`, `contributor`, and `reader` roles via `space_members.role`. Owners and contributors can publish posts into the space (`POST /api/posts`); contributors own and manage their own posts, while owners can detach posts from their space without destroying the contributor's underlying entry.
- **Reactions & Comments:** `post_reactions` (unique per `(post_id, user_id, emoji)`) and `post_comments` allow published space posts to host clean icon toggles (love, appreciate, smile, insightful, save, notable) and threaded replies visible to all authorized space members.
- **Unread Tracking, Mute & Hide:** `space_reads` tracks `(space_id, user_id, last_read_at, hidden, muted)`. Muted spaces zero out `unread_count` badges; hidden spaces stay hidden from the sidebar while remaining recoverable in **Settings -> Spaces**.
- **Per-Space Settings (`/space/:id/settings`) & Shared Space Calendar (`GET /api/spaces/:id/calendar`):** Each space has a dedicated settings route allowing owners to edit identity (name, SVG icon, linked tag, sidebar visibility), copy or regenerate invite links (`New link`), toggle `spaces.show_calendar`, and add/promote/remove members, while shared members can mute, hide, mark all read, or `POST /api/spaces/:id/leave`. When shared and containing dated entries (with `show_calendar` enabled), `SpacePage` shows a **Calendar** tab beside **Posts** and **Gallery**.
- **Momentum Tracking (`GET /api/profile/momentum`):** Computes current streak, longest streak, monthly count, and 7-day cadence from `COALESCE(NULLIF(date_tag, ''), substr(created_at, 1, 10))`.
- **Feed Pinned De-duplication & Pagination:** Unfiltered feed requests pass `exclude_pinned=1`, returning up to `20` non-pinned entries per page below the top `Pinned` rail cleanly with zero duplicates.

---

## 6. Trash, Backlinks, Search, Calendar & Deduplication

- **Soft Delete (`deleted_at`):** `DELETE /api/posts/:id` sets `deleted_at = nowIso()`. Items older than `30` days are automatically purged on Trash reads along with orphaned media. `?permanent=1` hard-deletes immediately.
- **Entry Links & Backlinks:** `GET /api/posts/link-candidates` feeds the `[[Title]]` picker. `GET /api/posts/:id` finds non-deleted accessible posts whose body references `/post/:id` or `[[Title]]`, enforcing user/space isolation so private entries never leak into other users' shared post backlinks.
- **Dynamic Calendar & Streaks:** `GET /api/posts/calendar` dynamically discovers all years present in `date_tag` or `created_at`, supports `includeAll` (undated fallback to creation date) and `includeShared`, and computes `totalEntries`, `activeDays`, `longestStreak`, and `moodCounts`.
- **Technical Search Engine (`api-lib/searchQuery.js`):** Queries parse through a recursive-descent boolean AST supporting `&&`/`AND`, `||`/`OR`, `!`/`-` negation, `( ... )` grouping, quotes, field qualifiers (`title:`, `subtitle:`, `body:`, `tag:`, `mood:`, `date:`, `space:`, `has:`), natural date coalescing (`16 Dec 2026`), and `/regex/flags` literals (with ReDoS length & nested-quantifier guards, stripping `g`/`y` flags). Pure boolean/field queries compile cleanly into 2-valued SQLite (`CASE ... 1 ELSE 0`) predicates; queries containing `/regex/` evaluate safely in batches with sealed/encrypted privacy redaction. Malformed syntax returns structured `400` (`INVALID_SEARCH_SYNTAX`) so the UI surfaces non-blocking inline hints.
- **Error Handling, Offline Status & Book Branding:** Client requests (`src/api.js`) detect offline status cleanly, enforce timeouts, surface offline/network/timeout states separately (alongside a live connectivity banner in `Layout`), and feed action toast notifications (`ToastBanner`) or animated SVG open-book `ErrorPage` / `ErrorBoundary` states. Startup plays a short animated SVG open-book splash (`StartupSplash`) paired with bespoke vector stacked-book favicon/logo (`favicon.svg`, `BookStackLogo`), with full `prefers-reduced-motion: reduce` support.
- **Feed Scroll Preservation, Quick Thoughts & Paginated Gallery:** `src/utils/scrollAndCache.js` coordinates Back (`POP`) navigation scroll and loaded page state restoration across `Home`, `SpacePage`, and `Calendar`. Home's Quick Thought composer passes `quick_thought: true` so `POST /api/posts` finds or creates `"Quick Thoughts"` cleanly. `SpacePage` Gallery queries `GET /api/spaces/:id/gallery` incrementally without requiring feed scrolling first.
- **Frontend Unit & Component Verification:** Vitest + React Testing Library (`npm test`) tests accessible keyboard navigation, custom themes/accents (`computeAccentTokens`), confirmation flows, and vanish-to-Trash messaging alongside Worker E2E suites.
- **Import Deduplication:** `POST /api/data/import` reuses existing spaces/tags by normalized name and skips imported posts matching an existing ID or `(title, date_tag, created_at_sec, space_id)` signature.
