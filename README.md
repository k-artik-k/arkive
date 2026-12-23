<div align="center">

<img src="public/favicon.svg" alt="arKive" width="64" />

# arKive

*a quiet, private corner for your thoughts, drafts, and shared memories.*

[![Live App](https://img.shields.io/badge/live-arkive--3jb.pages.dev-b94d3f?style=flat-square)](https://arkive-3jb.pages.dev)
[![Cloudflare](https://img.shields.io/badge/cloudflare-pages%20%2B%20d1-f38020?style=flat-square&logo=cloudflare&logoColor=white)](https://arkive-3jb.pages.dev)
[![Android](https://img.shields.io/badge/android-kotlin%20%2B%20compose-3ddc84?style=flat-square)](https://github.com/k-artik-k/arkive/releases/latest)
[![React](https://img.shields.io/badge/react-19-131619?style=flat-square&logo=react)](https://react.dev)

[**Open arKive**](https://arkive-3jb.pages.dev) · [**Android APK Releases**](https://github.com/k-artik-k/arkive/releases)

</div>

---

Replace messy notes, scattered tabs, and noisy writing apps with a space that stays calm and belongs to you.

**arKive** is built around one soft rule: your personal diary stays private by default, while shared spaces stay focused and respectful when writing with others.

---

## Key Capabilities

### Private Diary & Rich Writing
- **Accounts & Security:** Register with email, password, or unique username (`2–30` chars), or sign in with Google. Reset forgotten passwords securely with your `ARK-...` recovery code.
- **Streamlined Composer & Quick Thought:** Capture one-liners directly into **Quick Thoughts** from Home or use the full editor for **Bold**, *Italic*, ~~Strikethrough~~, Underline, Headings (`H1–H3`), bullet lists, interactive checklists, blockquotes, voice memos, inline images, and `[[Title]]` entry links with backlinks.
- **Drafts & Scheduled Posts:** Save unfinished posts as **Drafts** (always private to the author) or **Schedule** entries to publish automatically at a future date/time with their publish timestamp preserved cleanly.
- **Vanish Mode & Time-Locked Letters:** Set temporary posts to expire cleanly via Trash confirmation, or seal **Future Me** letters server-side until a future unlock date.
- **Passphrase Locking (`v3`) & Recovery:** Lock individual entries client-side with `AES-256-GCM` (`CEK` + `PBKDF2`) and recover forgotten post passphrases via account password, `ARK-...` recovery code, or Google verification.

### Calendar, Search & Streaks
- **Personal vs Shared Separation:** Home, Personal Calendar, Scheduled, Drafts, and Trash stay strictly personal. Shared calendars live cleanly inside shared Spaces (`Posts | Gallery | Calendar`).
- **Calendar All-Year Browsing:** Dynamic ascending year selectors (`1970`–present), clickable active years, daily entry previews, and next/previous entry day reading.
- **Power Search:** Match titles, subtitles, unlocked entries, tags, and natural dates (`16 Dec 2026`, `2026-12-16`) with boolean operators (`&&`, `||`, `!`), grouping `( ... )`, field filters (`title:`, `date:`, `tag:`, `has:pin`), and `/regex/` queries.
- **Writing Momentum & Streak Badges:** Track daily streaks, 7-day cadence, and unlockable writing milestones.

### Shared Spaces, Safety & Multi-Platform Access
- **Roles, Co-Editing & Delete Consensus:** Invite members by username as **Readers** or **Contributors**, grant per-post co-editing access, require peer consensus before shared posts are deleted, and react with a single selectable response (including Dislike) plus threaded replies.
- **User Blocking:** Block abusive or unwanted usernames from People/Settings to hide their access and notifications.
- **Installable PWA & Offline Shell:** Install arKive from Chrome/Edge/Safari via `manifest.webmanifest` and service worker app-shell caching (`public/sw.js`).
- **Native Kotlin + Jetpack Compose Android App (`v4.2.0`):**
  - Pure native Android UI with edge-to-edge layout, App Lock PIN & fingerprint/biometrics (`BiometricPrompt`), and hardware-encrypted offline feed cache + offline Quick Note outbox (`Android Keystore AES-256-GCM`).
  - Voice memo recording, camera capture, checklist/markdown/wikilink tools, Share Sheet ingestion (`ACTION_SEND`), reboot-safe daily reminders (`BootReceiver`), and JSON/Markdown/HTML exports.
  - **5 Minimal Home Widgets:** **Quick Note**, **Random Memory** (on-widget shuffle), **Streak**, **On This Day**, and **Daily Prompt** — synced with your theme (`Slate Dark`, `Pitch Black`, `Warm Paper`, `Espresso Dusk`), custom `#hex` accent color, and Vault Lock privacy scrubbing.

---

## Documentation

Full guides live in [`docs/`](docs/README.md):
- [**User Manual**](docs/user-manual.md)
- [**How It Works**](docs/how-it-works.md)
- [**API Reference**](docs/api-reference.md)
- [**Deployment & Operations**](docs/deployment.md)
- [**Technical Reference**](documentation.md)

---

## Live

**[https://arkive-3jb.pages.dev](https://arkive-3jb.pages.dev)**

---

## Author

Kartikeya...
