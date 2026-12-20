# arKive User Manual

This guide explains every feature in **arKive** and how to use it day-to-day.

---

## 1. Accounts & Sign-In

- **Email & Password:** Open `/register`, enter a unique username (`2–30` characters: letters, numbers, `.`, `_`, `-`), email address, and password (`6–128` characters).
- **Google Sign-In:** Click **Continue with Google** on `/login` or `/register` to create or access your account with a verified Google email. On the Android app, Google Sign-In opens via Chrome Custom Tabs and returns cleanly to the app via `arkive://auth-callback`.
- **Sessions & Cross-Device Sync:** Web browsers use an `HttpOnly` cookie valid for 30 days; the Android app persists an encrypted bearer session token in Capacitor `Preferences`, automatically syncing entries, spaces, profile photos, and settings against `arkive-3jb.pages.dev` whenever opened or resumed. Under **Profile -> App Lock PIN & Sessions**, click **Sign out all other devices** to invalidate every other logged-in browser or device while staying signed in on your current device.

---

## 2. Profile, Avatars, Appearance & Reminders

### Profile Picture (Inside Profile)
- Every user gets a deterministic geometric **Identicon** automatically, or can upload a custom photo (`PNG`, `JPEG`, `WebP`, `GIF`, or `AVIF`). Uploaded profile photos sync across all devices for everyone who shares a space with you.
- **View Profile Picture:** Open **Profile** (from the top-right avatar menu) -> **Profile Picture** -> click your avatar thumbnail or **View picture** to inspect it full-size, **Choose photo / Change photo**, or **Use identicon**.
- **Contacts:** Click any member's avatar in **Sidebar -> People**, **Profile -> People**, or on `/people/:username` -> **View picture** to inspect their picture.

### Appearance, Themes, Custom Accents & Reading Customization
Under **Profile -> Profile & Appearance**:
- **Theme:** Switch between **Slate Dark** (default), **Pitch Black (OLED)**, **Warm Paper** (daylight light theme), and **Espresso Dusk** (warm low-glare reading theme).
- **Accent color:** Pick any curated accent swatch (*Terracotta*, *Cobalt*, *Forest Sage*, *Plum Iris*, *Ochre Amber*, *Deep Teal*, *Mulberry*, *Slate Steel*) or choose any custom `#hex` accent color — synced cleanly across devices.
- **Reading font:** Choose **Sans-serif**, **Serif (Book)**, or **Monospace (Typewriter)**.
- **Reading width:** Switch between **Standard (860px)** and **Wide (1120px)**.

(Profile Settings is organized into three quick tabs: **Profile & Appearance**, **Security & Recovery**, and **Reminders & Data**.)

### Daily Writing Reminders
Under **Profile -> Daily Writing Reminder**:
- Enable **Enable daily reminder**, set any **custom reminder phrase or words** (for example `"diary rayu bro"` or your own custom prompt), and pick your **daily reminder time** (default `22:00`).
- **Smart skip:** Keep **Skip reminder if I already created an entry today** checked so arKive never nags you once you've posted for today.
- **Browser notifications (optional):** Enable browser/desktop notifications if your browser grants permission, or rely on the clean in-app reminder banner whenever due. Click **Preview phrase** to test your reminder anytime.

---

## 3. Writing & Organizing Entries

### Quick Capture, Momentum & New Post
- **Writing Momentum & Daily Prompts:** Home displays a 7-day writing cadence bar (`M T W T F S S`), your active streak, monthly count, and a clickable reflection prompt button right above Quick Thought.
- **Quick Thought Bar:** Type a single line directly in the **Quick thought for today...** bar on Home, pick an optional mood from the themed dropdown, and press **Save** to log a fast entry automatically organized into your dedicated **Quick Thoughts** space (auto-created on first use if needed).
- **Streamlined Composer:** Click **Create** in the top-right header (or press `Ctrl + K` / `Cmd + K`) to open **New Post** with **Title**, **Subtitle**, a compact toolbar (**Space**, **Date**, **Mood**, **Tags**), and an expandable **Options** panel at the top right for **Vanish mode**, **Time-lock (Future Me)**, and **Templates**.
- **Auto-Save Drafts:** Unsaved composer text is backed up automatically in local storage (`Draft saved at ...` indicator in the composer footer). If a tab closes unexpectedly, arKive offers a **Restore draft** banner when you return.

### Rich Editor Features
- **Formatting:** Bold, Italic, Strikethrough, Underline, `H1–H3`, bullet lists, numbered lists (`1.`), blockquotes, code blocks (`</>`), horizontal dividers, hyperlinks, and **interactive checklists**.
- **Voice Memos:** Record audio directly from your microphone (or upload audio files) to embed an inline playable `<audio controls>` player inside your entry.
- **Images & Drag/Paste:** Upload images from the toolbar or paste/drop images straight into the editor — pasted/dropped image files upload directly to media storage instead of bloating entry text.
- **Entry Linking (`[[]]`) & Backlinks:** Click `[[]]` in the toolbar to search and insert a clickable link (`[[Entry Title]]`) to another entry. Any entry referenced by another entry displays a **Referenced in** backlinks section at the bottom when reading.
- **Word Count & Reading Time:** Reading an entry shows word count and estimated reading minutes beside its date and space badges.
- **Word & Character Counter:** Live word and character counts display cleanly below the editor while writing.

### Templates, Moods, Tags, Spaces & Dates
- **Templates:** Open **Options** in **New Post** to apply built-in prompts (*Morning Pages*, *Evening Reflection*, *Daily Gratitude*, *Weekly Review*) or click **Save** to store your current layout as a reusable custom template.
- **Mood Check-in:** Pick a mood (*Happy*, *Calm*, *Grateful*, *Reflective*, *Excited*, *Tired*, *Anxious*, *Sad*) from the composer toolbar dropdown or Home filter bar. Moods appear on cards, Calendar insights, and feed filters.
- **Space:** Choose **Private only**, one of your owned spaces (with customizable monochrome SVG default space icons under Sidebar create, **Settings** on a space, or **Profile -> Spaces**), or any shared space where you hold **Contributor** permission.
- **Date:** Click the **Date** selector (themed dark date picker, or leave empty to auto-parse a diary date from the title on creation).
- **Tags:** Assign color-coded tags (`1–20` characters; customize presets including rich brown `#8b4513` or any `#hex` under **Profile -> Tags**). Clicking any tag pill filters entries immediately (including from Reading View).

### Image Lightbox, Bulk Organize & Trash
- **Image Lightbox:** Click any photo while reading an entry (or inside a Space Gallery) to zoom full-screen. Press `Escape` or click outside to close.
- **Bulk Mode:** Click **Select** on the Home feed to select multiple entries and **Pin**, **Unpin**, **Move to space**, **Add tag**, or **Move to Trash** in one batch.
- **Trash (30-Day Recovery):** Deleting a post moves it to **Trash** (accessible from the sidebar or top-right profile menu). You can **Restore** trashed entries anytime within 30 days, or **Delete forever / Empty trash** to purge them and free exclusive media storage immediately.

---

## 4. Vanish Mode & Time-Locked Letters

### Vanish Mode (Timed Rant with Confirmation)
1. Click **Options -> Vanish mode** in **New Post** and pick `1 hour`, `6 hours`, `24 hours`, `3 days`, `7 days`, or a custom future date/time.
2. When expired, a confirmation dialog prompts you to **Move to Trash** (recoverable in Trash for 30 days), **Keep**, **+24h**, or **Ask later**. Nothing deletes permanently without going through Trash recovery or explicit purge.

### Time-Locked Letters ("Letter to Future Me")
1. Open **Options -> Time-lock (Future Me)** when creating an entry and choose any future date/time (past dates/times are disabled and rejected server-side).
2. Until that unlock timestamp arrives, the server withholds the entry body and subtitle cleanly — even on direct API fetches — displaying a **Sealed until ...** capsule. Once the date passes, the letter opens automatically.

---

## 5. Passphrase Locking, Recovery & App Lock PIN

### Post Passphrase Encryption (`v3`)
- Click **Lock** when creating or editing a post to encrypt its body in your browser with `AES-256-GCM` before upload.
- **Forgot passphrase?** Open the locked post -> **Unlock** -> **Forgot passphrase?**, and verify ownership with your **account password**, **backup recovery code** (`ARK-...` generated under **Profile -> Post Lock Recovery**), or **Google verification**.

### App Lock PIN, Fingerprint / Biometrics & Security Log
- Under **Profile -> App Lock PIN & Sessions**, set a **4–12 character App PIN** and choose an inactivity auto-lock timer (`Manual`, `1`, `5`, `15`, or `30` minutes).
- **Fingerprint / Biometric Unlock & Minimal Home Widgets (Android APK):** On mobile devices with fingerprint, face unlock, or a screen lock configured, enable **Unlock with Fingerprint / Device Biometrics** under **Profile -> Security & Recovery**. arKive also includes two lightweight native Android Home Screen widgets (**arKive Quick Note** `4x1` and **arKive Journal** `4x2`) that sync your streak, prompt/reminder, and theme (`Slate`, `Pitch Black`, `Warm Paper`, `Espresso Dusk`) with accent color, jump straight into quick capture or Calendar via `arkive://open`, and automatically hide entry titles whenever App Lock PIN or Biometric Lock is active.
- Opening a fresh launch/tab, idling past the timer, or clicking **Lock app** in the profile menu hides all diary content behind the lock screen until unlocked via PIN or biometrics.
- Open **View security log** to review recent sign-ins, password/PIN updates, post recoveries, invite link resets, and exports.

---

## 6. Shared Spaces (Roles, Space Settings, Space Calendar & Gallery)

- **Unique Names:** Owned space names are unique per account (case-insensitive).
- **Roles (`Reader` vs `Contributor`):** Under a space's **Settings** page (or **Profile -> People**), choose whether an added user is a **Reader** (view-only) or **Contributor** (can publish their own entries inside that space). You can switch roles or remove members anytime.
- **Per-Space Settings (`/space/:id/settings`):** Click **Settings** in any space header:
  - **Owners** manage **(1) Identity & Appearance** (name, SVG icon, default linked tag, sidebar visibility), **(2) Sharing & Invite Link** (`Copy link`, **`New link`** to invalidate old invite URLs immediately, and toggling whether shared members see the Space **Calendar** tab), and **(3) Members & Permissions**.
  - **Shared members** manage **(4) View Preferences**: **Mute** unread badges, **Hide** from sidebar (re-enable anytime under **Profile -> Spaces -> Hidden Shared Spaces**), **Mark all as read**, or **Leave shared space**.
- **Shared Space Calendar Tab:** When a space is shared and contains dated entries (and the owner has not disabled the toggle), a **Calendar** tab appears beside **Posts** and **Gallery** inside that space so members can browse dated shared memories by day and year (writers see an option to add entries for any date).
- **Unread Badges & Divider:** Shared spaces display unread post counts in parenthesis in the sidebar (e.g. `Dinacharya (2)`). When opening a space with new entries, a **New posts above · Previously read below** divider marks where you last caught up.
- **Reactions, Replies & Paginated Gallery:** Readers and members can react with clean vector icons (Love, Appreciate, Smile, Insightful, Save, Notable) and post replies/comments at the bottom of published space entries, search inside the space, or switch to the **Gallery** tab to browse unlocked images across the entire space (with **Load more photos** pagination).
- **Scroll Preservation:** Opening an entry from Home, a Space, or Calendar and returning with **Back** keeps your loaded entries and exact scroll position intact.

---

## 7. Calendar, Insights, Memory Flashbacks & Search

- **On This Day:** Entries from previous years on today's month & day appear in an **On this day in past years** strip on Home.
- **Calendar, All-Year Browsing & Day Reader:** Open **Calendar** to browse any historical year (`1970` onward, via the year selector, `<`/`>` year arrows, or clickable **Years with entries** chips), use **Read date...** to jump straight to any day, toggle **All entries** or **Include shared**, filter by mood, view your **Active days** and **Longest streak**, and click any date in the grid to read full previews, flip across entry days (`Prev entry day` / `Next entry day`), open entries directly, or start a new entry for that exact date.
- **Search & Power Operators:** Global search (Home / **All (incl. Shared)**) and Space Search match titles, subtitles, unlocked non-time-locked bodies, tags, moods, and dates (`2026-12-16`, `16/12/2026`, `December`, `16 Dec 2026`, etc.), and support boolean & regex syntax:
  - `a && b` / `a AND b` — both must match
  - `a || b` / `a OR b` — either matches
  - `!word` / `-word` — exclude entries matching `word`
  - `( ... )` — group boolean expressions (e.g. `(work || study) && !burnout`)
  - `"exact phrase"` — exact substring match
  - `/pattern/flags` — regular expression matching (e.g. `/\b202[56]-\d{2}\b/i`)
  - Field filters — `title:`, `subtitle:`, `body:`, `tag:`, `mood:`, `date:`, `space:`, and `has:pin` / `has:draft` / `has:lock` / `has:timelock` / `has:vanish` / `has:image` / `has:audio`.

---

## 8. Keyboard Shortcuts

| Shortcut | Action |
|---|---|
| `Ctrl + K` / `Cmd + K` | New post |
| `/` | Focus global search |
| `g` then `h` | Go to Home feed |
| `g` then `c` | Go to Calendar |
| `ArrowLeft` / `ArrowRight` | Previous / next post (in reading view) |
| `Escape` | Clear search / close modals & lightboxes |

---

## 9. Exporting & Importing Data

Under **Profile -> Data & Backups**:
- **Ranges:** Export **All data**, **Last 7 days**, **Last 30 days**, **Single month**, **Range of months**, **Single year**, or **Custom date range**.
- **Formats:**
  - **Export JSON** — full structured backup (posts, moods, tags, spaces, encrypted ciphertexts).
  - **Export Markdown (`.md`)** — portable Markdown notebook for reading or archiving outside arKive.
  - **Printable / PDF** — clean book-formatted print layout (`Print -> Save as PDF`).
- **Deduplicated JSON Import:** Importing an arKive JSON backup reuses existing spaces/tags by name and automatically skips duplicate non-deleted entries so restoring twice never duplicates posts.
