# arKive Documentation

Welcome to the documentation for **arKive** — a quiet, private digital diary and shared reflection space powered by Cloudflare Pages, Hono Workers, Cloudflare D1, an installable React PWA, and a pure native Kotlin + Jetpack Compose Android app.

## Contents

- **[User Manual](user-manual.md)** — Complete walkthrough for Web & Android: username/email login and recovery, rich writing (voice memos, checklists, wikilinks, camera/gallery), scheduled posts, Vanish mode, Future Me time-locks, passphrase encryption (`v3`), shared spaces (roles, co-editing, delete consensus, single reaction + dislike, blocking, shared space Calendar & gallery), streaks & achievements, customizable reminders, App Lock PIN & fingerprint/biometrics, 5 minimal Android widgets, Android Share Sheet & offline cache, power search operators, and JSON/Markdown/HTML exports.
- **[How It Works](how-it-works.md)** — Technical deep dive into Cloudflare D1 + Hono architecture, JWT `token_version` session revocation, Google OAuth PKCE, client-side AES-GCM encryption & RSA recovery, hardware-encrypted Android offline cache/outbox, PWA shell exclusion rules, media chunking with HTTP Range streaming, and recursive-descent boolean/regex search.
- **[API Reference](api-reference.md)** — Full REST API specification for `/api/*`.
- **[Deployment & Operations](deployment.md)** — Local development, D1 migrations (`0001`–`0009`), secrets, Cloudflare Pages deployment, native Kotlin Android APK release signing, and maintenance scripts.
