Where to look in the codebase when you want to change a screen, API route, security rule, database column, or Android feature.

---

## If You Want to Change...

| Task | Look in |
|---|---|
| Login, signup, password reset, Google OAuth, or session cookies/JWT | `functions/api/[[route]].js`, `src/contexts/AuthContext.jsx`, `src/pages/Login.jsx`, `src/pages/ForgotPassword.jsx` |
| Shared delete rules, reactions, streaks, achievements, or post formatting helpers | `api-lib/helpers.js` (`shouldRequireSharedDeleteConsensus`, `normalizePostRow`, `computeAchievements`) |
| Search operators, regex rules, or natural date parsing | `api-lib/searchQuery.js` (`parseSearchQuery`, `compileAstToSql`, `evalSearchAst`) |
| Home feed, Quick Thought input, bulk selection, or momentum bar | `src/pages/Home.jsx`, `src/components/PostCard.jsx`, `src/components/PinnedPostsRail.jsx` |
| Rich text editor, checklists, audio recording, locks, or scheduling UI | `src/pages/CreatePost.jsx`, `src/components/RichTextEditor.jsx`, `src/utils/postCrypto.js` |
| Local deterministic Title & Subtitle suggestion engine (English, Telugu, Tenglish) | `src/utils/suggestions/` (`index.js`, `text-extractor.js`, `keyword-extractor.js`, `title-generator.js`, `subtitle-generator.js`, `stopwords.js`), `src/components/EntrySuggestions.jsx` |
| Reading view, inline editing, reactions/replies, or recovery banner | `src/pages/ReadPost.jsx`, `src/pages/Trash.jsx` |
| Shared space feed, gallery, calendar, or space settings | `src/pages/SpacePage.jsx`, `src/pages/SpaceSettings.jsx`, `src/pages/Calendar.jsx`, `src/components/CalendarGrid.jsx` |
| Profile settings, themes, custom `#hex` accent colors, exports, or imports | `src/pages/SettingsProfile.jsx`, `src/utils/preferences.js`, `src/utils/exportImport.js` |
| People directory or user blocking | `src/pages/SettingsPeople.jsx`, `src/pages/PersonProfile.jsx`, `src/components/PeopleManager.jsx` |
| Response security headers, CSP, or cache cleanup worker | `public/_headers`, `public/sw.js`, `src/main.jsx` |
| Database tables, columns, or indexes | `migrations/0001_schema.sql` through `migrations/0009_collab_blocks_streaks.sql` |
| Android API client, models, or ViewModel state | `android/app/src/main/java/app/arkive/diary/data/api/ArkiveApiClient.kt`, `data/model/ArkiveModels.kt`, `ui/ArkiveViewModel.kt` |
| Android encryption, Keystore offline cache, or Quick Note outbox | `android/app/src/main/java/app/arkive/diary/security/PostCrypto.kt`, `security/SecureStorage.kt` |
| Android Home Screen widgets or daily notification scheduler | `android/app/src/main/java/app/arkive/diary/ArkiveWidgetHelper.kt`, `reminder/ReminderScheduler.kt`, `reminder/BootReceiver.kt` |

---

## Folder Overview

| Path | Role |
|---|---|
| `src/` | React 19 + Vite frontend (`pages/`, `components/`, `contexts/`, `hooks/`, `utils/`, `__tests__/`) |
| `functions/api/` | Cloudflare Pages Functions Hono REST API (`[[route]].js`) handling `/api/*` |
| `api-lib/` | Shared backend JavaScript helpers (`helpers.js`, `searchQuery.js`) imported by both Functions and Vitest |
| `migrations/` | Numbered SQLite/D1 schema migrations (`0001` to `0009`) |
| `public/` | Static favicon, app icons, PWA manifest, HTTP `_headers`, and self-purging `sw.js` |
| `scripts/` | CLI helper for D1 password resets (`reset-password.mjs`) |
| `android/` | Native Kotlin + Jetpack Compose Android project (`app/src/main/java/app/arkive/diary/` and `app/src/test/`) |
| `docs/` | User manual, setup/deploy guide, architecture walkthrough, API spec, and schema reference |
