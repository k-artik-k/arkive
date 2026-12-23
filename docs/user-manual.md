# arKive User Manual

Complete day-to-day guide for **arKive** across the Web PWA (`https://arkive-3jb.pages.dev`) and the native Android app.

---

## 1. Accounts, Login & Recovery

- **Register & Sign In:** Sign up with a unique username (`2–30` characters: letters, numbers, `.`, `_`, `-`), email, and password (`6–128` chars), or sign in using **either your username or email**.
- **Google Sign-In:** Click **Continue with Google** for PKCE-backed sign-in. On Android, Google OAuth opens Chrome Custom Tabs and returns cleanly via `arkive://auth-callback`.
- **Forgot Password (Recovery Code):** Generate your personal backup recovery code (`ARK-XXXX-XXXX-XXXX-XXXX`) under **Profile -> Security & Recovery** (Settings -> Security on Android). On `/forgot-password` (or Android Forgot Password), enter your username/email + recovery code to reset your password and revoke old sessions.
- **Sessions & Revocation:** Web stores a 30-day `HttpOnly` session cookie; Android encrypts your Bearer JWT inside hardware-backed Android Keystore AES-256-GCM. Use **Sign out all other devices** (Web Security & Recovery / Android Security -> **Sign out others**) anytime to invalidate every other device immediately without logging out the current one.

---

## 2. Profile, Appearance & Reminders

### Profile Picture (Inside Profile)
- New users get a deterministic **Identicon** seeded by user ID so your avatar looks identical across every device.
- Under **Profile**, click your avatar or **View picture** to preview full size, upload a custom image (`PNG`, `JPEG`, `WebP`, `GIF`, `AVIF`), or revert to your identicon.

### Themes, Accent Colors & Reading Fonts
- **4 Themes:** **Slate Dark**, **Pitch Black (OLED)**, **Warm Paper** (light), and **Espresso Dusk** (sepia).
- **Accent Colors:** Pick any preset accent swatch or custom `#hex` accent color — updates buttons, badges, menus, calendar highlights, and Android home widgets together.
- **Reading Typography:** Switch between **Sans**, **Serif**, and **Mono**, plus reading width (**Standard** / **Wide** on Web).

### Daily Writing Reminders
- Set a custom reminder phrase (for example `"diary rayu bro"` or any personal prompt) and daily time (default `22:00`), with **Skip if already posted today**.
- **Web:** Shows an in-app banner when due and can send browser/Service Worker notifications (`arKive Reminder` opening `/create`).
- **Android:** Uses reboot-safe `AlarmManager` scheduling (`BootReceiver` re-arms reminders after phone restarts/updates). Use **Send test notification** in Settings -> Profile to verify notification permission and delivery immediately.

---

## 3. Writing, Media, Drafts & Scheduled Posts

### Quick Thoughts, Composer & Share Sheet
- **Quick Thought Bar:** Log fast one-liners straight from Home — entries are automatically organized in your **Quick Thoughts** space (and queued in hardware-encrypted offline outbox on Android if written without internet access).
- **Composer (`Ctrl + K` / `Cmd + K` on Web, `+` FAB on Android):** Add **Title**, optional **Subtitle**, **Space**, **Date** (today or any past date — future diary entry dates are blocked), and **Tags**.
- **Formatting & Media:**
  - Rich text & formatting: **Bold**, *Italic*, Headings, bullet lists, interactive **checklists**, blockquotes, inline links, and `[[Entry]]` wikilinks (with **Referenced in** backlinks).
  - Attach **Photos** (upload, drag/paste on Web, Gallery or Camera capture on Android) and **Voice Memos** (record directly from microphone on both Web and Android `.m4a` AAC, with inline playback).
- **Drafts vs Scheduled Posts:**
  - **Save Draft:** Keeps entries private to the **Drafts** tab (never visible in Spaces, Calendar, or Scheduled until published).
  - **Schedule Publish (`Options -> Schedule publish`):** Pick a future date and time; the post waits in the **Scheduled** tab until that timestamp arrives, then publishes automatically with its scheduled timestamp shown cleanly.
- **Android Share Sheet:** Share text, URLs, or photos from any other Android app directly to **arKive** (`ACTION_SEND`) to pre-fill a new entry.

---

## 4. Vanish Mode, Future Me Time-Locks & Post Passphrase Locks

### Vanish Mode
- Pick a duration (`1h`, `6h`, `24h`, `3d`, `7d`, or custom date/time). Once expired, arKive prompts you to **Move to Trash** (recoverable for 30 days) or **Keep entry** — nothing deletes silently without confirmation.

### Time-Locked Letters ("Future Me")
- Set any future unlock date/time (`Options -> Time-lock`). Past dates are blocked. While sealed, the server redacts body, subtitle, and search matches until the unlock timestamp passes.

### Passphrase Locking (`v3`)
- Lock sensitive entries with `AES-256-GCM` encryption (`CEK` wrapped via PBKDF2 + RSA recovery key).
- **Forgot post passphrase?** Click **Unlock -> Forgot passphrase?** and verify with your account password, `ARK-...` recovery code, or Google sign-in.

---

## 5. Personal Calendar vs Spaces

- **Strictly Personal Core:** Home feed (**Entries | Drafts | Scheduled**), Personal **Calendar**, and **Trash** show only your personal/private view (no mixed shared clutter).
- **Personal Calendar:** Dynamic ascending year dropdown (`1970`–present), clickable active years, streaks, day-entry previews, `Read date...` jump box, and `Prev entry day` / `Next entry day` reading controls.
- **Writing Momentum & Streak Badges:** View your active streak, 7-day cadence, and unlockable milestone achievements on Home.

---

## 6. Shared Spaces, Collaboration & Safety

- **Unique Names & Roles:** Owned space names are unique per account. Add members by exact username as **Reader** or **Contributor**.
- **Per-Space Settings (`/space/:id/settings`):** Owners edit space name, monochrome vector icon, linked default tag, sidebar visibility, invite link (**Copy link** / **New link**), shared **Calendar** visibility toggle, and member roles. Shared members can mute unread badges, hide spaces, mark all read, or leave.
- **Shared Space Calendar & Gallery:** Shared spaces with dated entries expose a **Calendar** tab alongside **Posts** and **Gallery** (with paginated **Load more photos**).
- **Co-Editing Access:** Post authors can grant specific shared-space members per-post edit access cleanly (**Edit Permissions**), tracking `last_edited_by` and `last_edited_at`.
- **Delete Consensus:** Deleting a shared-space post created/shared among active collaborators sends a delete approval request instead of erasing immediately — every required collaborator must accept before it moves to Trash.
- **Single Reaction + Dislike & Replies:** Select one reaction per user per post (`Love`, `Appreciate`, `Smile`, `Insightful`, `Save`, `Notable`, or `Dislike` — clicking again removes it; choosing another switches cleanly) plus threaded comments.
- **Block People:** Block usernames under Settings -> Security / People to hide interactions and strip unwanted sharing ties cleanly.
- **Unread Badges & Dividers:** Shared spaces display unread/pending delete counts in parentheses beside their name (`Dinacharya (2)`).
- **Scroll Preservation:** Returning from reading a post keeps your loaded list and exact scroll position intact.

---

## 7. Search Operators

Global Search and Space Search match titles, subtitles, unlocked/non-time-locked bodies, tags, and dates (`2026-12-23`, `23 Dec 2026`, `December`):

- `a && b` / `a AND b` — require both terms
- `a || b` / `a OR b` — match either term
- `!word` / `-word` — exclude entries matching `word`
- `(a || b) && !c` — parenthesized grouping
- `"exact phrase"` — exact text match
- `/pattern/flags` — regular expression match
- Field filters — `title:`, `subtitle:`, `body:`, `tag:`, `date:`, `space:`, `has:pin`, `has:draft`, `has:lock`, `has:timelock`, `has:vanish`, `has:image`, `has:audio`

---

## 8. Android App Lock, Offline Mode & 5 Minimal Widgets

- **App Lock PIN & Biometrics:** Lock with a 4–12 char PIN and/or fingerprint unlock after inactivity or on resume.
- **Hardware-Encrypted Offline Cache (Android):** Stores your latest feed snapshot locally encrypted with Keystore AES-256-GCM when offline, and queues Quick Notes in an encrypted outbox that auto-syncs on reconnect.
- **5 Minimal Android Home Screen Widgets** (add via launcher or Settings -> Workspace & Data -> **Home Screen Widgets**):
  1. **arKive Quick Note** (`4×1`): Minimal tap-to-jot capsule that opens an instant focused Quick Note modal (`/?quick=1`).
  2. **arKive Random Memory** (`4×2`): Surfaces a past unlocked entry with an on-widget shuffle button (`cycle`) and tap-to-read (`/post/<id>`).
  3. **arKive Streak** (`2×2`): Clean day counter + 7-dot rhythm tile linking to Calendar.
  4. **arKive On This Day** (`4×2`): Highlights an unlocked entry from today's date in a past year.
  5. **arKive Daily Prompt** (`4×2`): Quiet prompt card with your reminder phrase and `+ Write` / `Calendar` buttons.
  - Whenever **App Lock PIN** or **Biometric Lock** is enabled, all entry titles and snippets are automatically scrubbed from home screen widgets and replaced with vault-locked placeholders.

---

## 9. Export & Deduplicated Import

- **Web (`Profile -> Reminders & Data`) & Android (`Settings -> Workspace & Data`):** Export **JSON**, **Markdown (`.md`)**, or **Printable HTML** backups across presets (**All**, **7 Days**, **30 Days**, **This Year**, plus month/custom ranges on Web).
- **Deduplicated JSON Import:** Restores tags, spaces, and entries without duplicating existing space names or non-deleted posts.

---

## 10. Web Keyboard Shortcuts & PWA Install

- `Ctrl + K` / `Cmd + K` — New entry | `/` — Search | `g` then `h` — Home | `g` then `c` — Calendar | `ArrowLeft` / `ArrowRight` — Previous/next entry | `Escape` — Close modals/clear search.
- Install arKive as a standalone app from Chrome, Edge, Android Chrome, or Safari Share -> **Add to Home Screen**.
