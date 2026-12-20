# Deployment & Local Development

Guide for running **arKive** locally, applying Cloudflare D1 migrations, configuring secrets, and deploying updates to Cloudflare Pages & Workers.

---

## 1. Prerequisites

- Node.js 20+
- Cloudflare account + Wrangler (`npx wrangler login`)
- D1 database configured in `wrangler.toml` (`arkive-db`)

---

## 2. Local Development

1. Install dependencies:
   ```powershell
   npm install
   ```
2. Copy `.dev.vars.example` to `.dev.vars` and set `JWT_SECRET` (plus optional `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET`):
   ```ini
   JWT_SECRET=dev-only-change-this-secret-in-production
   ```
3. Apply all local D1 migrations (`0001` through `0007`):
   ```powershell
   npx wrangler d1 execute arkive-db --local --file=migrations/0001_schema.sql
   npx wrangler d1 execute arkive-db --local --file=migrations/0002_media_chunks.sql
   npx wrangler d1 execute arkive-db --local --file=migrations/0003_rate_limits.sql
   npx wrangler d1 execute arkive-db --local --file=migrations/0004_vanish_and_recovery.sql
   npx wrangler d1 execute arkive-db --local --file=migrations/0005_space_reads.sql
   npx wrangler d1 execute arkive-db --local --file=migrations/0006_features_v2.sql
   npx wrangler d1 execute arkive-db --local --file=migrations/0007_space_settings.sql
   ```
4. Build and start the full-stack local server (frontend + Pages Functions + local D1):
   ```powershell
   npm run build
   npm run dev:cf
   ```
   Or run `npm run dev` alongside `npm run dev:cf` for hot reload on port `5173` (proxying `/api` to `localhost:8788`).

---

## 3. Security Headers (`public/_headers`)

`public/_headers` configures CSP, HSTS, COOP, and `Permissions-Policy` including `microphone=(self)` and `media-src 'self' blob:;` so inline voice-memo recording (`MediaRecorder`) and `<audio controls>` playback work in production alongside image uploads and OAuth redirects. Worker API responses additionally enforce `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: no-referrer`, and `Cache-Control: no-store` on dynamic JSON routes.

---

## 4. Production Secrets (Cloudflare Pages)

```powershell
npx wrangler pages secret put JWT_SECRET
npx wrangler pages secret put GOOGLE_CLIENT_ID
npx wrangler pages secret put GOOGLE_CLIENT_SECRET
```

> Secret updates take effect on the next deployment.

---

## 5. Production Database Migrations & Deploy

Apply new migrations to the remote D1 database (skip migrations already applied to an existing DB):

```powershell
npx wrangler d1 execute arkive-db --remote --file=migrations/0007_space_settings.sql
```

For a brand-new database, run `0001` through `0007` in order:

```powershell
npx wrangler d1 execute arkive-db --remote --file=migrations/0001_schema.sql
npx wrangler d1 execute arkive-db --remote --file=migrations/0002_media_chunks.sql
npx wrangler d1 execute arkive-db --remote --file=migrations/0003_rate_limits.sql
npx wrangler d1 execute arkive-db --remote --file=migrations/0004_vanish_and_recovery.sql
npx wrangler d1 execute arkive-db --remote --file=migrations/0005_space_reads.sql
npx wrangler d1 execute arkive-db --remote --file=migrations/0006_features_v2.sql
npx wrangler d1 execute arkive-db --remote --file=migrations/0007_space_settings.sql
```

Build, test, lint, and deploy to Cloudflare Pages:

```powershell
npm run lint
npm test
npm run deploy
```

---

## 6. Android APK Build (Capacitor)

The mobile app bundles the built React SPA (`dist/`) inside a Capacitor Android container and connects to the live Cloudflare API origin (`https://arkive-3jb.pages.dev` by default, overrideable with `VITE_API_ORIGIN`).

```powershell
npm run build
npx cap sync android
cd android
.\gradlew assembleRelease
```

Sign the unsigned release APK using Android build-tools `apksigner` and a release keystore before distributing on GitHub Releases or sideloading onto Android devices.

---

## 7. CLI Helpers

- **Emergency Password Reset:**
  ```powershell
  node scripts/reset-password.mjs user@example.com NewPassword123 --remote
  ```
- **Supabase Migration:** See `scripts/export-supabase.mjs` and `scripts/import-to-d1.mjs`.
