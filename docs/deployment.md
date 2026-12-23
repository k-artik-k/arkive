# Deployment & Local Development

Guide for running **arKive** locally, applying Cloudflare D1 migrations, deploying to Cloudflare Pages, and building/signing the native Kotlin Android APK.

---

## 1. Prerequisites

- Node.js 22+ (`npm install`)
- Cloudflare account + Wrangler (`npx wrangler login`)
- D1 database configured in `wrangler.toml` (`arkive-db`)
- Android Studio / Android SDK + JDK 17 (for native Android builds in `android/`)

---

## 2. Local Development

1. Copy `.dev.vars.example` to `.dev.vars` and set `JWT_SECRET` (plus optional `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET`):
   ```ini
   JWT_SECRET=dev-only-change-this-secret-in-production
   ```
2. Apply all local D1 migrations (`0001` through `0009`):
   ```powershell
   npx wrangler d1 execute arkive-db --local --file=migrations/0001_schema.sql
   npx wrangler d1 execute arkive-db --local --file=migrations/0002_media_chunks.sql
   npx wrangler d1 execute arkive-db --local --file=migrations/0003_rate_limits.sql
   npx wrangler d1 execute arkive-db --local --file=migrations/0004_vanish_and_recovery.sql
   npx wrangler d1 execute arkive-db --local --file=migrations/0005_space_reads.sql
   npx wrangler d1 execute arkive-db --local --file=migrations/0006_features_v2.sql
   npx wrangler d1 execute arkive-db --local --file=migrations/0007_space_settings.sql
   npx wrangler d1 execute arkive-db --local --file=migrations/0008_scheduled_posts.sql
   npx wrangler d1 execute arkive-db --local --file=migrations/0009_collab_blocks_streaks.sql
   ```
3. Build and start the full-stack local server (frontend + Pages Functions + local D1):
   ```powershell
   npm run build
   npm run dev:cf
   ```
   Or run `npm run dev` alongside `npm run dev:cf` for Vite HMR on port `5173`.

---

## 3. Security Headers & PWA (`public/_headers`)

`public/_headers` configures strict CSP, HSTS, COOP, `X-Frame-Options: DENY`, `Permissions-Policy: camera=(), microphone=(self), geolocation=()`, and explicit `Cache-Control: no-cache, no-store, must-revalidate` on `/sw.js` so PWA updates take effect reliably while `/api/*` remains excluded from browser cache storage.

---

## 4. Production Secrets & D1 Migrations

```powershell
npx wrangler pages secret put JWT_SECRET
npx wrangler pages secret put GOOGLE_CLIENT_ID
npx wrangler pages secret put GOOGLE_CLIENT_SECRET
```

Apply any pending D1 migrations to remote `arkive-db` in numeric order (`0001` through `0009`):

```powershell
npx wrangler d1 execute arkive-db --remote --file=migrations/0008_scheduled_posts.sql
npx wrangler d1 execute arkive-db --remote --file=migrations/0009_collab_blocks_streaks.sql
```

Verify, build, and deploy to Cloudflare Pages:

```powershell
npm run lint
npm test
npm run deploy
```

---

## 5. Native Kotlin Android APK Build & Signing (`android/`)

The Android app in `android/` is a standalone pure Kotlin + Jetpack Compose project targeting `https://arkive-3jb.pages.dev` (`BuildConfig.API_ORIGIN` in `android/app/build.gradle`).

### Build & Run Unit Tests
```powershell
cd android
.\gradlew.bat testDebugUnitTest assembleDebug assembleRelease --no-daemon
```

### Release Signing (`keystore.properties`)
`android/app/build.gradle` automatically applies release signing if you create a gitignored `android/keystore.properties` file:
```ini
storeFile=path/to/your-release.jks
storePassword=your-store-password
keyAlias=your-key-alias
keyPassword=your-key-password
```
Without `keystore.properties`, Gradle outputs `android/app/build/outputs/apk/release/app-release-unsigned.apk`, which can be aligned and signed with Android SDK build-tools (`zipalign` + `apksigner`). Note that switching an already-installed APK from the debug keystore to a new release keystore requires a one-time uninstall before installing the newly signed build.

---

## 6. CLI Helpers

- **Emergency Password Reset:** `node scripts/reset-password.mjs user@example.com NewPassword123 --remote`
- **Supabase Migration:** `scripts/export-supabase.mjs` and `scripts/import-to-d1.mjs`
