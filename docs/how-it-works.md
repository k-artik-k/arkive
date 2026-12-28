How arKive handles login, saving and locking entries, shared deletion rules, search queries, media storage, and Android offline sync.

---

## Big Picture

Every client (the React web app in `src/` and the Kotlin Android app in `android/`) talks to one HTTP API under `/api/*` running on Cloudflare Pages Functions (`functions/api/[[route]].js`). Data lives in Cloudflare D1 (Cloudflare's SQLite database), with optional Cloudflare R2 object storage for larger media uploads.

```mermaid
flowchart LR
  Web["React Web App (src/)"] -->|Cookie JWT /api| API["Pages Functions Hono API (functions/api/[[route]].js)"]
  Android["Kotlin Android App (android/)"] -->|Bearer JWT /api| API
  API --> Helpers["Shared Helpers (api-lib/helpers.js & searchQuery.js)"]
  API --> D1["Cloudflare D1 SQLite (migrations/0001-0009)"]
  API -. "Optional <= 5 MB media" .-> R2["Cloudflare R2 Bucket (IMAGES)"]
```

---

## 1. Signing In and Checking Sessions

1. You enter your username or email and password in `src/pages/Login.jsx` (or `AuthAndLockScreens.kt` on Android).
2. `signIn` in `src/contexts/AuthContext.jsx` calls `POST /api/auth/login`.
3. In `functions/api/[[route]].js`, the handler checks rate limits with `checkAuthRateLimit` (`10` attempts per `15` minutes per key/IP), finds the user by lowercase email or username, and verifies the password hash (`PBKDF2-SHA256`, `100,000` iterations).
4. `signJwt` signs a 30-day token containing `sub` (user ID) and `ver` (the current `users.token_version`). Web receives an `HttpOnly; SameSite=Lax; Secure` cookie; Android sends `X-Arkive-Client: mobile`, receives the raw token, and stores it encrypted in `SecureStorage.kt` using Android Keystore AES-256-GCM.
5. Every protected endpoint runs `requireAuth`, which rejects the token if `payload.ver !== user.token_version`. Choosing **Sign out other devices** (`POST /api/auth/logout-all`) increments `token_version` in D1 and locks out every other device on its next API call.

---

## 2. Writing, Locking, and Recovering an Entry

### Saving an entry or Quick Thought

1. In the full editor (`src/pages/CreatePost.jsx`), `handleSave` sanitizes HTML with `sanitizeHTML`, checks that `date_tag` is not in the future, and validates any `scheduled_at`, `vanish_at`, or `unlock_at` dates.
2. For a fast one-liner from Home, `handleQuickThoughtSubmit` in `src/pages/Home.jsx` sends `quick_thought: true` to `POST /api/posts`. If no **Quick Thoughts** space exists yet, the server creates one (`icon:feather`) and attaches the post there.
3. For a passphrase lock, `lockPostBody` in `src/utils/postCrypto.js` (or `PostCrypto.kt` on Android) generates a random 256-bit content encryption key (`CEK`), encrypts the body with AES-256-GCM, wraps the `CEK` with a PBKDF2-derived key (`v3:...`), and wraps a backup copy of the `CEK` with the owner's 2048-bit RSA-OAEP public key (`recovery_key_wrap`).
4. The client sends `body: ''` alongside `passphrase_hash`, `encrypted_body`, and `recovery_key_wrap` to `POST /api/posts`, so the server never sees locked plaintext.

### Recovering a forgotten post passphrase

1. In `ReadPost.jsx` or `PostDetailScreen.kt`, the owner verifies their account password, `ARK-...` recovery code, or a short-lived Google OAuth recovery token.
2. `POST /api/posts/:id/recover` in `functions/api/[[route]].js` checks ownership, decrypts the owner's stored `recovery_private_key` (wrapped server-side using `JWT_SECRET`), unwraps the `CEK`, and returns `{ cek }`.
3. `unlockPostBodyWithCek` decrypts the entry locally so the owner can read it or set a new passphrase.

---

## 3. Deleting Posts in Shared Spaces

When a user triggers delete from `PostCard.jsx`, `ReadPost.jsx`, `Home.jsx` (bulk), or Android `PostDetailScreen.kt`:

1. `DELETE /api/posts/:id` (and `POST /api/posts/bulk`) calls `shouldRequireSharedDeleteConsensus(post, space, userId)` in `api-lib/helpers.js`.
2. **If the caller is the Space Owner (`space.user_id === userId`):** Deletion happens right away with no member wait. If the entry belongs to the owner, pending delete requests are marked approved and the entry moves to Trash (or purges immediately with `?permanent=1`). If the entry was written by another member, `space_id` is cleared (`{ removed_from_space: true }`) so it leaves the shared space while the author keeps it privately.
3. **If the caller is another space member or editor:** For a published post in a multi-member shared space, the server creates a row in `post_delete_requests` and records the requester's `'approve'` vote in `post_delete_votes`. Every other required collaborator (`getSharedPostDeleteApprovers`) must click Accept (`POST /api/posts/:id/delete-request/respond` with `decision: 'approve'`) before the post moves to Trash. Clicking Reject cancels deletion (`status = 'rejected'`).

---

## 4. Searching With Boolean Operators and Regex

1. Global search (`Home.jsx`) and Space search (`SpacePage.jsx`) send `?search=...` to `GET /api/posts` or `GET /api/spaces/:id/posts`.
2. `parseSearchQuery` in `api-lib/searchQuery.js` builds an abstract syntax tree (`AST`, a tree of `AND`, `OR`, `NOT`, field filters, phrases, natural dates like `16 Dec 2026` -> `2026-12-16`, and `/regex/` nodes). Invalid syntax throws `SearchSyntaxError` (HTTP `400`).
3. If the query contains no regex, `compileAstToSql` converts the tree into parameterized SQLite `WHERE` predicates. If a regex is present, `evalSearchAst` evaluates candidates in JavaScript with a length/nesting guard to avoid catastrophic backtracking. Sealed time-locked and passphrase-locked bodies are excluded from search text matching.

---

## 5. Media Uploads and Range Streaming

1. Uploading an image or voice memo hits `handleMediaUpload` in `functions/api/[[route]].js` (`POST /api/media` or `/api/images`), which checks both the MIME header and leading magic bytes.
2. Files up to `2 MB` are stored in D1 (`media` + `200 KB` `media_chunks` rows) unless R2 (`env.IMAGES`) is enabled (supporting up to `5 MB`).
3. `GET /api/images/serve/*` streams media back with `Accept-Ranges: bytes` (`206 Partial Content`) for HTML5 audio/video scrubbing. When an entry is permanently deleted or edited to drop an image, `cleanupUnusedOwnedImage` deletes unreferenced media objects.

---

## 6. Android Offline Cache, Quick Outbox, and Widgets

- **Offline cache (`SecureStorage.kt`):** Every home refresh (`ArkiveViewModel.kt`) serializes the latest profile, feed, spaces, tags, and streaks to JSON and encrypts it on disk (`arkive_cache_<userId>.enc`) with an Android Keystore key. Signing out or receiving HTTP `401` wipes offline cache and outbox files.
- **Quick Note outbox:** Notes created offline queue in `arkive_outbox_<userId>.enc` and flush automatically on the next network refresh.
- **Home widgets (`ArkiveWidgetHelper.kt`):** Five `AppWidgetProvider` widgets (`QuickCapture`, `RandomEntry`, `Streak`, `OnThisDay`, `DailyJournal`) apply the active theme and `#hex` accent color. Whenever an App Lock PIN or biometric lock is enabled, readable titles and snippets are replaced with lock placeholders.
- **Daily reminders:** `ReminderScheduler.kt` programs local `AlarmManager` triggers; `ReminderReceiver.kt` displays the notification and schedules the next day; `BootReceiver.kt` re-arms reminders after phone reboot or app update.
