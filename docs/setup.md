How to run arKive on your machine, apply database migrations, deploy to Cloudflare Pages, and build the native Android APK.

---

## 1. What to Install

- **Node.js `22` or newer** (matches `.node-version` and `.nvmrc`) and `npm`
- **Wrangler** (`3.x`, included in `package.json` dev dependencies) and a Cloudflare account
- **JDK `17` + Android SDK (`compileSdk 36`, `minSdk 26`, `targetSdk 35`)** if you want to build the native Kotlin Android app in `android/`

---

## 2. Run the Web App and Backend Locally

1. Install packages:

```powershell
npm install
```

2. Create your local Cloudflare runtime secrets file from `.dev.vars.example`:

```powershell
Copy-Item .dev.vars.example .dev.vars
```

Edit `.dev.vars` and set `JWT_SECRET` (any random string; never commit `.dev.vars`). Optional Google OAuth variables:

| Variable | Where set | Purpose |
|---|---|---|
| `JWT_SECRET` | `.dev.vars` / Cloudflare Pages Secret | Signs session cookies, Bearer tokens, and wraps user RSA recovery keys |
| `GOOGLE_CLIENT_ID` | `.dev.vars` / Cloudflare Pages Secret | Enables Google OAuth sign-in and account recovery |
| `GOOGLE_CLIENT_SECRET` | `.dev.vars` / Cloudflare Pages Secret | Completes Google OAuth token exchange |
| `VITE_PUBLIC_APP_URL` | `.env` / build env (see `.env.example`) | Sets origin used in copied share links (defaults to `window.location.origin`) |

3. Apply all local Cloudflare D1 migrations (`0001` through `0009`) in order:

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

4. Build the frontend bundle and start the local Cloudflare Pages + D1 server (`http://localhost:8788`):

```powershell
npm run build
npm run dev:cf
```

You should see Vite write assets to `dist/` and Wrangler start listening on port `8788`. To edit React files with fast reload while using that backend, keep `npm run dev:cf` running and run `npm run dev` in a second terminal (`http://localhost:5173`, proxying `/api` to `http://localhost:8788`).

---

## 3. Run Checks and Deploy to Cloudflare Pages

Run ESLint, Vitest unit/component tests, and the Vite production build before deploying:

```powershell
npm run lint
npm test
npm run build
```

All `6` Vitest files (`29` tests) should pass and `dist/` should build with zero errors.

For a new Cloudflare project, set production secrets and run the same `0001`–`0009` migrations against `--remote`:

```powershell
npx wrangler pages secret put JWT_SECRET
npx wrangler pages secret put GOOGLE_CLIENT_ID
npx wrangler pages secret put GOOGLE_CLIENT_SECRET
```

Then deploy `dist/` and `functions/`:

```powershell
npx wrangler pages deploy dist --project-name=arkive --branch=main
```

### Cloudflare Headers and Cache Worker

- `public/_headers` sends Content Security Policy, HSTS (strict transport security), `X-Frame-Options: DENY`, and `Cache-Control: no-cache, no-store, must-revalidate` on `/`, `/index.html`, and `/sw.js`, while `/assets/*` uses immutable cache headers.
- `public/sw.js` and `src/main.jsx` clear old browser caches and unregister legacy service workers on load so HTML and hashed JavaScript files never go out of sync.

---

## 4. Build and Sign the Android App (`android/`)

The app in `android/` is pure Kotlin + Jetpack Compose targeting `https://arkive-3jb.pages.dev` (`BuildConfig.API_ORIGIN` in `android/app/build.gradle`).

Build a debug APK and run JVM unit tests:

```powershell
cd android
.\gradlew.bat testDebugUnitTest assembleDebug --no-daemon
```

To produce a signed release APK, create a gitignored `android/keystore.properties` file:

```ini
storeFile=arkive-release.jks
storePassword=your-store-password
keyAlias=your-key-alias
keyPassword=your-key-password
```

Then run:

```powershell
.\gradlew.bat assembleRelease --no-daemon
```

Without `keystore.properties`, Gradle outputs `android/app/build/outputs/apk/release/app-release-unsigned.apk`.

---

## 5. Utility Scripts (`scripts/`)

- **Reset a user's password in D1:**
  ```powershell
  node scripts/reset-password.mjs user@example.com NewPassword123 --remote
  ```
- **Legacy Supabase export/import scripts:** `scripts/export-supabase.mjs` exports old Supabase tables/images to `supabase-export.json`, and `scripts/import-to-d1.mjs` converts `supabase-export.json` into `migration-import.sql` (chunked below `100 KB` per SQL statement for D1).

---

## 6. Common Errors

- **500 `Server misconfigured: JWT_SECRET secret is not set`:** Create `.dev.vars` locally or add `JWT_SECRET` via `npx wrangler pages secret put JWT_SECRET`.
- **Android APK `App not installed as package conflicts with an existing package`:** Installing a newly signed release build over an older debug build fails signature verification; uninstall the old build first.
- **Not checked in this clean setup:** End-to-end Google OAuth (`GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET`) and optional R2 bucket uploads (`[[r2_buckets]]` in `wrangler.toml`) require Cloudflare Dashboard credentials and were not exercised end-to-end here.
