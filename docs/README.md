# arKive Documentation

Welcome to the documentation for **arKive** — a quiet, private diary and personal knowledge space running on Cloudflare Pages, Workers (Hono), and D1.

## Contents

- **[User Manual](user-manual.md)** — Complete walkthrough for writing entries, subtitles, dates, vanish mode, locking & recovering posts, tags, spaces, sharing with people, calendar view, searching, profile photos, and range exports/imports.
- **[How It Works](how-it-works.md)** — Deep dive into arKive's architecture, authentication, client-side encryption & post recovery (`v3` CEK + RSA-OAEP), vanish mode lifecycle, media chunking in D1/R2, and data import deduplication.
- **[API Reference](api-reference.md)** — Full REST API specification for `/api/*`.
- **[Deployment & Operations](deployment.md)** — Local development, D1 migrations, secrets, Cloudflare Pages deployment, and maintenance scripts.
