# How arKive Works

Technical overview of **arKive** across the React PWA, Cloudflare Pages Functions (Hono + D1), encryption/recovery, search compiler, and native Kotlin Android app.

---

## 1. System Architecture

| Layer | Technology | Responsibility |
|---|---|---|
| Web Frontend & PWA | React 19 + Vite + React Router + TipTap v3 | Code-split routes, DOMPurify sanitization, client-side Web Crypto encryption (`v3`), 4 themes + custom `#hex` accent CSS tokens, Back-navigation scroll/page preservation, `manifest.webmanifest` + `public/sw.js` shell caching |
| Native Android App | Kotlin + Jetpack Compose + Material 3 (`android/`) | Pure native UI, edge-to-edge layout, Keystore AES-256-GCM token & offline snapshot/outbox encryption, `BiometricPrompt`, `MediaRecorder` voice memos, `ACTION_SEND` Share Sheet, reboot-safe `AlarmManager` + `BootReceiver`, 5 minimal `AppWidgetProvider`s |
| API / Backend | Cloudflare Pages Functions + Hono (`/api/*`) | Dual cookie/Bearer JWT auth with `token_version` revocation, Google OAuth PKCE, D1 SQL queries, collaborative co-edit & delete-consensus state machine, HTTP Range media streaming, export/import |
| Database & Media | Cloudflare D1 (SQLite) + optional R2 (`IMAGES`) | Stores accounts, entries, encrypted ciphertexts, chunked `media` / `media_chunks`, spaces, permissions, reactions/comments, blocks, rate limits, and activity logs |

---

## 2. Authentication, Sessions & App Lock

1. **Passwords & Logins:** Passwords use PBKDF2-SHA256 (`100,000` iterations, 16-byte random salt) and constant-time checks. `/api/auth/login` matches accounts by email or username (`LOWER(...)`).
2. **JWT Auth & `token_version` Revocation:**
   - Every user row carries `users.token_version` (default `1`).
   - `signJwt` embeds `{ sub, ver, iat, exp }` signed with `JWT_SECRET`.
   - Web sets `arkive_session` (`HttpOnly; SameSite=Lax; Secure`); Android sends `X-Arkive-Client: mobile`, receives the JWT cleanly, and stores it encrypted in `SecureStorage`.
   - `requireAuth` checks `payload.ver === user.token_version` on every call. `POST /api/auth/logout-all` accepts `{ include_current }` (`includeCurrent` alias tolerated), increments `token_version`, revokes all other sessions, and returns a refreshed cookie/token when keeping the caller active.
3. **Google OAuth 2.0 (PKCE) & Recovery:** Supports web redirects and Android Chrome Custom Tabs (`arkive://auth-callback?token=...`), plus pre-authenticated recovery URLs (`POST /api/auth/google/mobile-url`) and `/api/auth/forgot-password` using normalized `ARK-...` recovery codes.
4. **Rate Limiting:** `checkAuthRateLimit` caps `login`, `register`, `forgot_pw`, `pin`, `recover`, and `pwchange` attempts at `10` per `15` minutes and prunes expired `auth_rate_limits` rows.

---

## 3. Client-Side Post Encryption (`v3`), Time-Locks & Vanish Mode

- **Passphrase Lock (`PostCrypto` in Web & Kotlin):** Generates a random 256-bit `CEK` (`AES-256-GCM`), encrypts the body with `CEK`, wraps `CEK` using a PBKDF2-SHA256 (`100,000` iterations) key (`v3:...`), and also wraps `CEK` with the owner's `2048`-bit RSA-OAEP (`SHA-256`) public key (`recovery_key_wrap`).
- **Owner Recovery:** `POST /api/posts/:id/recover` verifies password, personal recovery code, or `recover_token`, unwraps `CEK` server-side using the `JWT_SECRET`-encrypted `recovery_private_key`, and returns `{ cek }` for local decryption.
- **Time-Locked Letters (`unlock_at`):** When `unlock_at > now`, `normalizePostRow` sets `is_time_locked = true` and redacts `body`, `subtitle`, `encrypted_body`, and `recovery_key_wrap` on all feed/detail endpoints; search skips matching sealed bodies/subtitles; `PUT /api/posts/:id` blocks content edits until unlocked.
- **Scheduled Posts (`scheduled_at`):** Non-draft entries with `scheduled_at > now` surface strictly under `/posts?scheduled=1` and never appear in main feeds, spaces, or calendars until `scheduled_at <= now`, at which point `published_at` exposes the scheduled release timestamp for chronological sorting.
- **Vanish Mode (`vanish_at`):** Expired posts appear in `/api/posts/vanish-due` for user confirmation rather than vanishing permanently without warning.

---

## 4. Shared Collaboration, Delete Consensus, Reactions & Blocking

- **Co-Editing (`post_editors`):** Post authors and space owners can grant per-post edit rights to space members via `PUT /api/posts/:id/editors`. Updates record `last_edited_by` and `last_edited_at`.
- **Shared Delete Consensus (`post_delete_requests`, `post_delete_votes`):** Deleting a post in a multi-member shared space with other participants creates a pending approval request (`pending_approval: true`) requiring every required collaborator's `'accept'` vote before moving the post to Trash.
- **Single Reaction (`post_reactions`):** Each `(post_id, user_id)` maintains at most one active reaction (`heart`, `clap`, `smile`, `insight`, `bookmark`, `star`, or `dislike`). Clicking the active reaction removes it; selecting another updates it atomically.
- **Blocking (`user_blocks`):** `POST /api/people/block` blocks a user and cleans shared visibility/suggestions across space and people endpoints.

---

## 5. Native Android Offline Sync, Widgets & Reminders

- **Hardware-Encrypted Offline Cache (`SecureStorage.kt`):** Latest home feed + pinned posts + spaces + tags + momentum are serialized to JSON and encrypted with an AndroidKeyStore 256-bit `AES/GCM` key before touching app-private storage (`arkive_cache_<userId>.enc`). Offline Quick Notes queue inside `arkive_outbox_<userId>.enc` and flush automatically on `refreshHomeAll()`. Signing out or `401` wipes all offline files immediately.
- **5 Minimal RemoteViews Widgets (`ArkiveWidgetHelper.kt`):** `QuickCaptureWidgetProvider`, `RandomEntryWidgetProvider` (shuffle action broadcast `ACTION_SHUFFLE_RANDOM`), `StreakWidgetProvider`, `OnThisDayWidgetProvider`, and `DailyJournalWidgetProvider` sync live theme/accent tokens and strip readable post content whenever `has_app_pin || biometricEnabled || signedOut` is true.
- **Reboot-Safe Daily Reminders:** `ReminderScheduler` stores reminder settings locally, arms `AlarmManager` (`setExactAndAllowWhileIdle` when allowed or `setAndAllowWhileIdle`), re-arms tomorrow's trigger inside `ReminderReceiver`, and re-initializes schedules via `BootReceiver` after `BOOT_COMPLETED` / `MY_PACKAGE_REPLACED`.
- **PWA Service Worker (`public/sw.js`):** Caches static assets and `index.html` for standalone install/offline shell resilience while explicitly bypassing all `/api/*` requests so private entries are never cached in browser CacheStorage.

---

## 6. Media Storage, Search AST & Data Portability

- **Media (`POST /api/media`):** Validates both MIME and magic bytes for images (`PNG`, `JPEG`, `WebP`, `GIF`, `AVIF`) and voice memos (`WebM`, `M4A`, `MP3`, `OGG`, `WAV`). Stores `<= 2 MB` chunked in D1 (`200 KB` chunks) or `<= 5 MB` in R2, streaming via `GET /api/images/serve/*` with `Accept-Ranges` (`206 Partial Content`) and `cleanupUnusedOwnedImage` orphan sweeping on edit/trash-empty/account-delete.
- **Search Engine (`api-lib/searchQuery.js`):** Recursive-descent AST supporting `&&`, `||`, `!`, `( ... )`, field qualifiers (`title:`, `subtitle:`, `body:`, `tag:`, `date:`, `space:`, `has:`), natural date normalization, and ReDoS-guarded `/regex/flags`.
- **Personal vs Shared Space Separation:** `Home` feed, personal `Calendar`, and `Trash` stay focused on personal diary workflows, while shared space calendars (`GET /api/spaces/:id/calendar`), galleries (`GET /api/spaces/:id/gallery`), unread cursors (`space_reads`), and settings (`/space/:id/settings`) stay scoped inside each Space.
