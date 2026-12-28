<div align="center">

<img src="public/favicon.svg" alt="arKive" width="64" />

# arKive

A quiet, private diary for daily writing, drafts, and selective sharing.

[**Live App**](https://arkive-3jb.pages.dev) · [**Android APK Releases**](https://github.com/k-artik-k/arkive/releases) · [**Documentation**](docs/README.md)

</div>

---

arKive keeps personal entries private by default and lets you invite trusted people into separate shared spaces when you want feedback or collaboration. It runs as a web app on desktop and mobile browsers and as a native Kotlin app on Android (`4.2.1`), sharing one Cloudflare backend.

## What it can do

- **Accounts and recovery:** Sign up with a username (`2` to `30` characters), email, and password, or continue with Google. Reset forgotten passwords with a generated `ARK-...` backup recovery code, or revoke other sessions from any device.
- **Private writing and locks:** Write rich text, checklists, voice memos, images, and `[[Entry Title]]` links. Save drafts privately, schedule future publishing, set Vanish mode (moves expired posts to Trash after confirmation), seal Future Me time-locked entries, or encrypt individual entries with client-side AES-256-GCM passphrases.
- **Calendar, search, and streaks:** Browse personal entries by year (`1970` to the current year), search titles, tags, dates, and unlocked text with boolean (`&&`, `||`, `!`) and `/regex/` filters, and track daily streaks.
- **Shared spaces:** Invite members by username as **Reader** or **Contributor**, grant per-post edit access, react with one choice (including **Dislike**) and replies, block unwanted users, and toggle a Space **Calendar** and **Gallery**. Space owners can delete or remove posts immediately; other members require group approval before a shared post is deleted.
- **Android app and widgets:** Lock the app with a PIN or device biometrics, cache the latest feed and queue offline Quick Notes in Android Keystore AES-256-GCM storage, capture shares from other apps, and add 5 home screen widgets (**Quick Note**, **Random Memory**, **Streak**, **On This Day**, and **Daily Prompt**).
- **Backups:** Export unlocked or locked entries as JSON backups, Markdown (`.md`), or printable HTML across date ranges, and import JSON backups without duplicating existing space names or active entries.

## How it works

1. The web client (`src/`) and the native Android app (`android/`) both call the `/api/*` backend served by Cloudflare Pages Functions (`functions/api/[[route]].js`).
2. User data, entries, permissions, and media under `2 MB` live in Cloudflare D1 (`migrations/0001` through `0009`). Optional R2 object storage handles uploads up to `5 MB`.
3. Passphrase-locked entries are encrypted in the browser (`src/utils/postCrypto.js`) or on Android (`PostCrypto.kt`) before upload so the server only stores ciphertext.

## Documentation

Read [docs/README.md](docs/README.md) or jump straight to a guide:

- [Setup & Deployment](docs/setup.md) — run locally, apply D1 migrations, deploy to Cloudflare, and build/sign the Android APK
- [User Manual](docs/user-manual.md) — guide to writing, encryption, calendar, search, shared spaces, and Android widgets
- [How It Works](docs/how-it-works.md) — walkthroughs of sign-in, saving entries, shared deletion, search, and Android offline sync
- [Code Map](docs/code-map.md) — where to look when changing a screen, route, widget, or database query
- [API Reference](docs/api.md) — REST endpoints under `/api/*`
- [Database Schema](docs/database.md) — Cloudflare D1 tables and migrations
