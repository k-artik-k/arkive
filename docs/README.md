# arKive Documentation

Welcome to the documentation for **arKive** — a quiet, private diary and shared reflection space running on Cloudflare Pages, Workers (Hono), and D1.

## Contents

- **[User Manual](user-manual.md)** — Complete walkthrough for web and mobile (APK): writing entries with streamlined composer & options drawer, 7-day writing streak & prompts, templates, voice memos, checklists, moods, time-locked letters, vanish mode, locking & recovering posts, customizable reminders, App Lock PIN & fingerprint/biometrics, dedicated per-space Settings (`/space/:id/settings`), shared Space Calendar & gallery, global calendar streaks, search operators, Trash, and JSON/Markdown/Printable exports.
- **[How It Works](how-it-works.md)** — Deep dive into arKive's architecture, mobile sync (Capacitor + CORS + deep-link OAuth), JWT `token_version` revocation, client-side encryption & post recovery (`v3` CEK + RSA-OAEP), server-side time-lock sealing, media chunking & HTTP Range streaming, soft delete, and import deduplication.
- **[API Reference](api-reference.md)** — Full REST API specification for `/api/*`.
- **[Deployment & Operations](deployment.md)** — Local development, D1 migrations (`0001`–`0007`), secrets, Cloudflare Pages deployment, Android APK build steps, and maintenance scripts.
