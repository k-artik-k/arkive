<div align="center">

<img src="public/favicon.svg" alt="arKive" width="64" />

# arKive

*a quiet, private corner for your thoughts, drafts, and shared memories.*

[![Live App](https://img.shields.io/badge/live-arkive--3jb.pages.dev-b94d3f?style=flat-square)](https://arkive-3jb.pages.dev)
[![Cloudflare](https://img.shields.io/badge/cloudflare-pages%20%2B%20d1-f38020?style=flat-square&logo=cloudflare&logoColor=white)](https://arkive-3jb.pages.dev)
[![Android](https://img.shields.io/badge/android-kotlin%20%2B%20compose-3ddc84?style=flat-square)](https://github.com/k-artik-k/arkive/releases/latest)
[![React](https://img.shields.io/badge/react-19-131619?style=flat-square&logo=react)](https://react.dev)

[**Open arKive**](https://arkive-3jb.pages.dev) · [**Android APK Releases**](https://github.com/k-artik-k/arkive/releases) · [**Documentation**](docs/README.md)

</div>

---

Replace messy notes, scattered tabs, and noisy social writing apps with a space that stays calm and belongs to you.

**arKive** is built around one simple rule: your personal diary stays private by default, while shared spaces stay focused and respectful when writing with others.

---

## Screenshots

![Login](screenshots/login.png)

![Home](screenshots/home.png)

![People](screenshots/people.png)

![Profile Update](screenshots/profile_update.png)

![Profile Menu](screenshots/profile_menu.png)

---

## Key Capabilities

- **Accounts and recovery:** Sign in with email, username (`2` to `30` characters), or Google OAuth. Generate an `ARK-...` recovery code to reset a forgotten password and invalidate other sessions anytime.
- **Writing, drafts, and locks:** Capture one-liners into **Quick Thoughts**, write formatted entries with checklists, voice memos, inline images, and `[[Entry Title]]` backlinks. Save private drafts, schedule future publish times, set Vanish mode (moves expired entries to Trash with confirmation), seal Future Me letters, or lock entries client-side (`v3` AES-256-GCM + RSA recovery key).
- **Calendar, search, and momentum:** Browse personal entries across all years (`1970` to present), search with boolean operators (`&&`, `||`, `!`), field filters (`title:`, `date:`, `tag:`, `has:pin`), and `/regex/`, and track daily streaks.
- **Shared spaces and safety:** Share spaces by username as **Reader** or **Contributor**, grant per-post edit access, react with a single choice (including **Dislike**) and replies, block users, and toggle a Space **Calendar** and **Gallery**. Space owners can delete or remove posts immediately; other members require group approval.
- **Native Android app (`v4.2.1`) and 5 widgets:** Lock with PIN or fingerprint, read cached entries and capture Quick Notes offline in hardware Keystore AES-256-GCM storage, receive reboot-safe reminders, and add **Quick Note**, **Random Memory**, **Streak**, **On This Day**, and **Daily Prompt** widgets.
- **Backups:** Export JSON, Markdown (`.md`), or printable HTML backups across date ranges, and import JSON backups without duplicating existing spaces or active posts.

---

## Technology Stack

| Component | Technology |
|---|---|
| Web Frontend | React 19, Vite, React Router, TipTap, DOMPurify |
| Android App | Kotlin, Jetpack Compose, Material 3, Android Keystore, BiometricPrompt |
| Backend | Cloudflare Pages Functions, Hono |
| Database & Media | Cloudflare D1 (SQLite), optional Cloudflare R2 |
| Auth & Crypto | PBKDF2-SHA256, `HttpOnly` JWT cookies / Bearer tokens, Google OAuth PKCE, AES-256-GCM + RSA-OAEP |

---

## Keyboard Shortcuts

| Shortcut | Action |
|---|---|
| `Ctrl + K` / `Cmd + K` | New post |
| `/` | Focus search |
| `g` then `h` | Go Home |
| `g` then `c` | Open Calendar |
| `ArrowLeft` / `ArrowRight` | Previous / next post while reading |

---

## Documentation

Read [docs/README.md](docs/README.md) for guides and reference docs:

- [Setup & Deployment](docs/setup.md)
- [User Manual](docs/user-manual.md)
- [How It Works](docs/how-it-works.md)
- [Code Map](docs/code-map.md)
- [API Reference](docs/api.md)
- [Database Schema & SQL Practice Queries](docs/database.md)

---

## Live

**[https://arkive-3jb.pages.dev](https://arkive-3jb.pages.dev)**

---

## Author

**Kartikeya** — [GitHub](https://github.com/k-artik-k)
