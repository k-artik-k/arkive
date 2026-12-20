# arKive Documentation

Technical reference for **arKive** — architecture, database schema, REST API overview, security model, deployment, and maintenance.

---

## 1. Architecture Overview

arKive runs on **Cloudflare Pages + D1** (and Capacitor Android):

- **Frontend (`src/`):** React 19 + Vite SPA (plus Capacitor 9 Android shell) with route-level code splitting (`React.lazy`), TipTap rich-text editor, DOMPurify HTML sanitization, multi-theme (`slate`, `oled`, `warm-paper`, `sepia`) + custom `#hex` accent CSS tokens, Back-navigation scroll/feed preservation (`scrollAndCache.js`), accessible modals/dropdowns/pickers, and client-side Web Crypto encryption for locked posts.
- **Backend (`functions/api/[[route]].js` + `api-lib/`):** Cloudflare Pages Functions running Hono (`/api/*`) on the same origin as the frontend (`Authorization: Bearer` also supported for mobile sync).
- **Database & Media (`migrations/`):** Cloudflare D1 (SQLite) stores users, profiles, posts, spaces, tags, memberships, read cursors, reactions, replies, templates, activity logs, rate limits, and uploaded images/audio (automatically chunked in `media_chunks` when > 200 KB, with optional R2 support if `IMAGES` bucket is bound).

---

## 2. Project Structure

```text
.
├── functions/
│   └── api/
│       └── [[route]].js           # Hono REST API (auth, OAuth, posts, spaces, tags, media, gallery, export/import)
├── api-lib/
│   ├── helpers.js                 # Validation, preferences sanitization, media/tag helpers
│   └── searchQuery.js             # Recursive-descent boolean + regex search parser
├── migrations/
│   ├── 0001_schema.sql            # Core D1 schema & indexes
│   ├── 0002_media_chunks.sql      # Chunked D1 media storage table
│   ├── 0003_rate_limits.sql       # Auth rate limiting table
│   ├── 0004_vanish_and_recovery.sql # Vanish timers & RSA recovery key wrap
│   ├── 0005_space_reads.sql       # Unread cursor per member
│   ├── 0006_features_v2.sql       # Time-locks, moods, preferences, trash, social, templates, PIN
│   └── 0007_space_settings.sql    # Per-space show_calendar setting
├── public/
│   ├── _headers                   # CSP, X-Frame-Options, nosniff, Referrer-Policy, Permissions-Policy
│   └── favicon.svg                # Stacked-book vector app mark & favicon
├── scripts/
│   ├── export-supabase.mjs        # Zero-dep Supabase exporter (tables + auth.users + storage images)
│   ├── import-to-d1.mjs           # Converts export JSON + images into chunked D1 SQL
│   └── reset-password.mjs         # CLI helper to set/reset any user's password in D1
├── src/
│   ├── __tests__/                 # Vitest + Testing Library unit & a11y tests
│   ├── api.js                     # Fetch client (cookie + mobile bearer + offline/timeout detection)
│   ├── App.jsx                    # Code-split router + ProtectedRoute / PublicRoute + ErrorBoundary + Splash
│   ├── components/                # Header, Sidebar, RichTextEditor, PostCard, CalendarGrid, LoadingSkeleton, managers, dialogs
│   ├── contexts/                  # AuthContext (session, App Lock PIN, biometric unlock, preferences)
│   ├── hooks/                     # useKeyboardShortcuts, useFocusTrap
│   ├── pages/                     # Home, CreatePost, ReadPost, Calendar, SpacePage, SpaceSettings, SharedSpacePage, Settings*, Trash, ErrorPage
│   └── utils/                     # postCrypto, sanitize, preferences, scrollAndCache, dateHelpers, appLinks, exportImport, peopleDirectory, postActions
├── .dev.vars.example              # Local dev secret template
├── .env.example                   # Public app URL example
├── index.html                     # Entry HTML & metadata
├── vite.config.js                 # Vite + Vitest config + local /api proxy to wrangler dev
└── wrangler.toml                  # Cloudflare Pages & D1 configuration
```

---

## 3. Database Schema (Cloudflare D1)

Defined across `migrations/0001` through `0007`:

| Table | Purpose |
|---|---|
| `users` | Account ID, unique case-insensitive `email`, PBKDF2 `password_hash`, `token_version` |
| `profiles` | 1:1 with `users`; unique `username`, `display_name`, `avatar_url`, `preferences`, `app_pin_hash`, RSA recovery keys |
| `tags` | Per-user color-coded tags (`name <= 20` chars, `pill_color`, `text_color`) |
| `spaces` | Per-user collections with `icon`, optional linked `tag_id`, `show_in_menu`, `show_calendar`, unique `share_link` |
| `space_members` | Maps `space_id` to `member_username` with `role` (`reader` \| `contributor`) |
| `space_reads` | Per-member unread cursor (`last_read_at`, `hidden`, `muted`) |
| `posts` | Entries with `title`, `subtitle`, `body`, `is_draft`, `is_pinned`, `deleted_at`, `vanish_at`, `unlock_at`, `mood`, encryption fields, `date_tag`, `space_id` |
| `post_tags` | Many-to-many join between `posts` and `tags` |
| `post_reactions` / `post_comments` | Published shared-space entry reactions and threaded replies |
| `post_templates` / `activity_logs` | Custom writing templates and account security audit trail |
| `media` / `media_chunks` | Uploaded image & audio metadata/chunks (`200 KB` chunks in D1 or optional R2 `IMAGES`) |
| `auth_rate_limits` | Tracks sensitive attempts per IP/user + action (`10` attempts / `15` min window) |

---

## 4. API & User Guides (`/api`)

See [`docs/README.md`](docs/README.md) for the complete documentation set:
- [`docs/user-manual.md`](docs/user-manual.md) — End-user guide
- [`docs/how-it-works.md`](docs/how-it-works.md) — Architecture, encryption, mobile sync & search engine
- [`docs/api-reference.md`](docs/api-reference.md) — Complete REST API specification (`/api/spaces/:id/gallery`, `quick_thought`, etc.)
- [`docs/deployment.md`](docs/deployment.md) — Migrations, local dev, Android APK, and deploy checklist

---

## 5. Security Model

- **Session Cookies & Mobile Bearer:** JWTs (`HMAC-SHA256`, `token_version` checked per request) are stored in `HttpOnly; SameSite=Lax; Secure` cookies on web and Capacitor `Preferences` on mobile.
- **Password Hashing:** PBKDF2-SHA256 (`100,000` iterations, 16-byte random salt) with constant-time comparison.
- **Client-Side Locked Posts (`src/utils/postCrypto.js`):**
  - **v3 format:** Generates a random 256-bit `CEK` (`AES-GCM`), wraps `CEK` with PBKDF2-SHA256 (`100,000` iterations) and also wraps `CEK` with the profile's `RSA-OAEP` public recovery key so owners can recover forgotten passphrases via account password, backup `ARK-...` code, or verified Google sign-in.
  - **v2 & v1 compatibility:** Legacy locked posts still decrypt cleanly in the browser.
- **XSS & Headers:** All rich-text HTML is sanitized through DOMPurify (`ALLOW_DATA_ATTR: false`), uploaded files undergo magic-byte validation, and `public/_headers` + Worker middleware enforce strict CSP, `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Permissions-Policy`, and `Referrer-Policy`.

---

## 6. Verification, Deployment & Maintenance

### Secrets (Cloudflare Pages)
```powershell
npx wrangler pages secret put JWT_SECRET
npx wrangler pages secret put GOOGLE_CLIENT_ID
npx wrangler pages secret put GOOGLE_CLIENT_SECRET
```

### Deploy & Database Migrations
```powershell
# Apply remote D1 migrations (0001..0007 — see docs/deployment.md)
npx wrangler d1 execute arkive-db --remote --file=migrations/0007_space_settings.sql

# Run frontend tests, lint, build & deploy to Cloudflare Pages
npm test
npm run lint
npm run deploy
```

### Emergency Password Reset (CLI)
```powershell
node scripts/reset-password.mjs user@example.com NewPassword123 --remote
```
