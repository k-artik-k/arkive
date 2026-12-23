# arKive Documentation

Technical reference for **arKive** — architecture, database schema, REST API, PWA shell, native Kotlin Android app, deployment, and maintenance.

---

## 1. Architecture Overview

arKive runs across three layers backed by a single Cloudflare deployment:

- **Web Frontend & PWA (`src/`, `public/`):** React 19 + Vite SPA with route-level code splitting (`React.lazy`), TipTap v3 rich editor, DOMPurify HTML sanitization, 4 themes (`slate`, `oled`, `warm-paper`, `sepia`) + dynamic `#hex` accent CSS tokens, Back-navigation scroll/feed preservation (`scrollAndCache.js`), client-side Web Crypto encryption (`v3`), and an installable PWA (`manifest.webmanifest` + `public/sw.js` that excludes `/api/` from caching).
- **Native Android App (`android/`):** Pure native Kotlin + Jetpack Compose app built against the same Cloudflare API (`Bearer` JWT stored via Android Keystore AES-256-GCM in `SecureStorage.kt`), with Biometric/PIN App Lock, hardware-encrypted offline cache & outbox, voice memo recording, Share Sheet capture, 5 minimal Home Screen `AppWidgetProvider`s, and reboot-safe local daily notifications.
- **API & Storage (`functions/api/[[route]].js`, `api-lib/`, `migrations/`):** Cloudflare Pages Functions (Hono) + Cloudflare D1 (SQLite) + optional R2 media storage (`IMAGES`), serving `/api/*`.

---

## 2. Project Structure

```text
.
├── functions/
│   └── api/
│       └── [[route]].js             # Hono REST API (auth, OAuth, recovery, posts, spaces, collab, media, export/import)
├── api-lib/
│   ├── helpers.js                   # Validation, preference/reminder normalization, reaction & streak helpers
│   └── searchQuery.js               # Recursive-descent boolean + regex search AST & SQLite compiler
├── migrations/
│   ├── 0001_schema.sql              # Core D1 schema & indexes
│   ├── 0002_media_chunks.sql        # Chunked D1 media storage table
│   ├── 0003_rate_limits.sql         # Auth & PIN rate limiting table
│   ├── 0004_vanish_and_recovery.sql # Vanish timers & RSA recovery key wrap
│   ├── 0005_space_reads.sql         # Unread cursor, mute & hide per member
│   ├── 0006_features_v2.sql         # Time-locks, preferences, trash, reactions, comments, templates, PIN
│   ├── 0007_space_settings.sql      # Per-space show_calendar setting
│   ├── 0008_scheduled_posts.sql     # Explicit scheduled_at column & index
│   └── 0009_collab_blocks_streaks.sql # post_editors, post_delete_requests/votes, user_blocks, single reaction dedupe
├── public/
│   ├── _headers                     # CSP, HSTS, COOP, Permissions-Policy, sw.js no-cache rule
│   ├── favicon.svg                  # Stacked-book vector app mark & favicon
│   ├── manifest.webmanifest         # PWA manifest & shortcuts
│   ├── sw.js                        # Service worker (shell caching + notification click, excludes /api/)
│   ├── icon-192.png / icon-512.png / apple-touch-icon.png
├── android/
│   └── app/src/main/java/app/arkive/diary/
│       ├── ArkiveWidgetHelper.kt    # Syncs 5 minimal widgets with themes, accents & vault-lock redaction
│       ├── QuickCaptureWidgetProvider.kt / RandomEntryWidgetProvider.kt / StreakWidgetProvider.kt / OnThisDayWidgetProvider.kt / DailyJournalWidgetProvider.kt
│       ├── MainActivity.kt          # Compose shell, deep links, QuickNoteModal, ACTION_SEND Share Sheet
│       ├── data/                    # ArkiveApiClient, kotlinx.serialization models
│       ├── reminder/                # ReminderScheduler, ReminderReceiver, BootReceiver
│       ├── security/                # PostCrypto (v3 AES-GCM + RSA), SecureStorage (Keystore AES-GCM + offline cache)
│       └── ui/                      # ArkiveViewModel, Compose screens, ComposerMarkdown, ExportFormatter
├── scripts/
│   ├── export-supabase.mjs          # Zero-dep Supabase exporter
│   ├── import-to-d1.mjs             # Chunked D1 importer
│   └── reset-password.mjs           # CLI password reset helper
└── src/                             # React 19 SPA source + Vitest tests (src/__tests__/)
```

---

## 3. Database Schema (Cloudflare D1)

Defined across `migrations/0001` through `0009`:

| Table | Purpose |
|---|---|
| `users` | Account ID, unique case-insensitive `email`, PBKDF2 `password_hash`, `token_version` |
| `profiles` | 1:1 with `users`; unique `username`, `display_name`, `avatar_url`, `preferences`, `app_pin_hash`, RSA recovery keys |
| `tags` | Per-user color-coded tags (`name <= 20` chars, `pill_color`, `text_color`) |
| `spaces` | Per-user collections (`name`, `icon`, `tag_id`, `show_in_menu`, `show_calendar`, `share_link`) |
| `space_members` | Maps `space_id` to `member_username` with `role` (`reader` \| `contributor`) |
| `space_reads` | Per-member unread cursor (`last_read_at`, `hidden`, `muted`) |
| `posts` | Entries (`title`, `subtitle`, `body`, `is_draft`, `is_pinned`, `deleted_at`, `vanish_at`, `unlock_at`, `scheduled_at`, encryption columns, `date_tag`, `space_id`, `last_edited_by`, `last_edited_at`) |
| `post_tags` | Many-to-many join between `posts` and `tags` |
| `post_editors` | Per-post co-edit grants inside shared spaces |
| `post_delete_requests` / `post_delete_votes` | Multi-member deletion consensus workflow for shared posts |
| `post_reactions` / `post_comments` | Single-reaction-per-user-per-post (`heart`, `clap`, `smile`, `insight`, `bookmark`, `star`, `dislike`) and replies |
| `user_blocks` | Bi-directional user blocking inside spaces and lookups |
| `post_templates` / `activity_logs` | Custom writing templates and account security audit trail |
| `media` / `media_chunks` | Uploaded images & audio (`200 KB` D1 chunks or optional R2 `IMAGES`) |
| `auth_rate_limits` | Per-key/IP attempt throttling (`10` attempts / `15` min window) |

---

## 4. Documentation Index

- [`docs/README.md`](docs/README.md) — Documentation hub
- [`docs/user-manual.md`](docs/user-manual.md) — End-user manual for Web & Android
- [`docs/how-it-works.md`](docs/how-it-works.md) — Security, encryption, search engine, offline cache & sync details
- [`docs/api-reference.md`](docs/api-reference.md) — Complete REST endpoint reference
- [`docs/deployment.md`](docs/deployment.md) — Local development, D1 migrations (`0001`–`0009`), Cloudflare deploy & Android release APK instructions

---

## 5. Security & Verification

- **Auth:** `HttpOnly; SameSite=Lax; Secure` JWT cookies on Web, hardware-Keystore encrypted Bearer tokens on Android, PBKDF2-SHA256 (`100,000` iterations) passwords/PINs, server-side PKCE Google OAuth, and `token_version` revocation.
- **Locked Entries (`v3`):** Browser & Kotlin both generate random 256-bit `CEK` (`AES-256-GCM`), wrap `CEK` with passphrase-derived PBKDF2 + profile RSA-OAEP public recovery key, and recover cleanly on explicit owner proof.
- **Tests:** `npm run lint` (ESLint), `npm test` (27 Vitest tests), and Android `.\gradlew.bat testDebugUnitTest assembleRelease` (unit tests + LintVital + R8 shrinking).
