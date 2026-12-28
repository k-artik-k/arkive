Day-to-day guide for using arKive across the Web app and the native Android app.

---

## 1. Accounts, Login, and Recovery

- **Register and Sign In:** Create an account with a unique username (`2` to `30` characters: letters, numbers, `.`, `_`, `-`), email, and password (`6` to `128` characters), or log in using **either your username or email**.
- **Google Sign-In:** Click **Continue with Google**. On Android, Google OAuth opens Chrome Custom Tabs and returns directly to the app via `arkive://auth-callback`.
- **Forgot Password (`ARK-...` Recovery Code):** Generate a backup recovery code under **Profile -> Security & Recovery** (or **Settings -> Security** on Android). On **Forgot password?**, enter your username/email and recovery code to set a new password and log out old sessions.
- **Sign Out Other Devices:** Use **Sign out all other devices** (Web Security & Recovery / Android Security -> **Sign out others**) to revoke all other sessions immediately while keeping the current device active.

---

## 2. Profile, Appearance, and Reminders

### Profile Picture
- New accounts get an Identicon generated deterministically from your user ID so your picture looks the same across all devices.
- Inside **Profile Settings**, click your avatar or **View picture** to inspect full size, upload a photo (`PNG`, `JPEG`, `WebP`, `GIF`, `AVIF`), or switch back to your identicon.

### Themes, Accent Colors, and Reading Fonts
- **4 Themes:** **Slate Dark**, **Pitch Black**, **Warm Paper**, and **Espresso Dusk**.
- **Accent Colors:** Choose any preset swatch or custom `#hex` accent color. It updates buttons, badges, menus, calendar highlights, and Android widgets together.
- **Reading Style:** Pick **Sans**, **Serif**, or **Mono** reading font, plus **Standard** or **Wide** reading width on Web.

### Daily Writing Reminders
- Customize your reminder phrase (default `diary rayu bro`) and reminder time (default `22:00`), and toggle **Skip if already posted today**.
- **Web:** Shows an in-app reminder banner when due and can send browser notifications when enabled.
- **Android:** Uses reboot-safe `AlarmManager` notifications. Use **Send test notification** in Android Settings -> Profile to verify permissions and delivery.

---

## 3. Writing, Drafts, Scheduling, and Locks

### Quick Thoughts and Full Composer
- **Quick Thought Bar (Home):** Save short notes quickly. They go into your **Quick Thoughts** space automatically (and queue offline on Android if there is no connection).
- **Composer (`Ctrl + K` / `Cmd + K` on Web, `+` on Android):** Add a **Title**, optional **Subtitle**, **Space**, **Date** (today or past dates only; future entry dates are blocked), and **Tags**.
- **Local Title & Subtitle Suggestions (Web):** Inside the editor, click **Suggest title & subtitle** to generate deterministic suggestions from your entry locally (supports English, Telugu script, and mixed Telugu + English). Nothing runs on every keystroke, nothing leaves your device, and clicking a suggestion never overwrites an existing title or subtitle. Use **Regenerate** for alternate combinations or **Dismiss** to hide.
- **Formatting and Media:** Format with headings, bold, italic, strikethrough, underline, lists, checklists, blockquotes, inline links, `[[Title]]` entry links (with backlinks), inline photos (gallery or camera on Android), and recorded voice memos.
- **Android Share Sheet:** Share text, links, or images from any Android app into **arKive** to open a pre-filled entry.

### Drafts vs Scheduled Posts
- **Save Draft:** Keeps unfinished writing private inside the **Drafts** tab (never visible in Spaces, Calendar, or Scheduled).
- **Schedule Publish:** Pick a future publish date and time. Scheduled entries stay in Home's **Scheduled** tab until that timestamp passes, then publish in chronological order under that scheduled time.

### Vanish Mode, Future Me, and Passphrase Locks
- **Vanish Mode:** Pick a timer (`1h`, `6h`, `24h`, `3d`, `7d`, or custom date/time). Once expired, arKive asks whether to **Move to Trash** (recoverable for `30` days) or keep the entry — nothing deletes automatically without confirmation.
- **Time-Locked Letters (Future Me):** Pick any future unlock date/time. Until unlocked, titles remain visible while the body, subtitle, and search matches stay sealed on the server.
- **Passphrase Encryption (`v3`):** Encrypt entries client-side with AES-256-GCM. If you forget a post passphrase, click **Unlock -> Forgot passphrase?** and recover with your account password, `ARK-...` recovery code, or Google verification.

---

## 4. Calendar, Power Search, and Streaks

- **Personal Core:** Home (**Entries | Drafts | Scheduled**), **Calendar**, and **Trash** remain strictly personal views.
- **Calendar:** Browse ascending years (`1970` to the current year), jump directly to any date, inspect day entry previews, and move between active entry days with **Previous** / **Next**.
- **Momentum and Streak Badges:** Home displays your current streak, 7-day cadence, and unlockable milestone achievements.

### Search Operators

Search matches titles, subtitles, unlocked/unsealed text, tags, and dates (`2026-12-23`, `23 Dec 2026`, `December`):

- `a && b` / `a AND b` — require both terms
- `a || b` / `a OR b` — match either term
- `!word` / `-word` — exclude matching entries
- `(a || b) && !c` — group expressions
- `"exact phrase"` — match an exact phrase
- `/pattern/flags` — regular expression match
- Field filters — `title:`, `subtitle:`, `body:`, `tag:`, `date:`, `space:`, `has:pin`, `has:draft`, `has:lock`, `has:timelock`, `has:vanish`, `has:image`, `has:audio`

---

## 5. Shared Spaces, Collaboration, and Safety

- **Unique Names and Roles:** Owned space names must be unique per user. Add members by exact username as **Reader** or **Contributor**.
- **Per-Space Settings (`/space/:id/settings`):** Owners manage name, vector icon, default tag, sidebar visibility, **Copy link** / **New link**, Space **Calendar** toggle, and member roles. Shared members can mute unread counts, hide a space, mark all read, or leave.
- **Unread Counts:** Shared spaces show unread and pending approval counts in parentheses next to the space name, such as `Dinacharya (2)`.
- **Co-Editing Access:** Post authors and space owners can grant per-post edit access to space members, recording `last_edited_by` and `last_edited_at`.
- **Shared Post Deletion Rules:**
  - **Space Owner:** Can delete their own entries (moved to Trash immediately) or remove another member's entry from the space (`Remove from Space`, keeping it privately in the author's account) without waiting for member permission.
  - **Other Members / Contributors:** Deleting a published post in a multi-member shared space creates a delete request that moves the post to Trash once every required collaborator clicks **Accept**.
- **Reactions and Replies:** Choose one reaction per post (`Love`, `Appreciate`, `Smile`, `Insightful`, `Save`, `Notable`, or `Dislike` — clicking again removes it; choosing another switches) and post replies.
- **Block People:** Block usernames in Settings -> People/Security to hide their interactions and access.

---

## 6. Android App Lock, Offline Mode, and Home Widgets

- **App Lock PIN and Fingerprint:** Lock the app with a `4` to `12` character PIN and/or biometric authentication after inactivity or app resume.
- **Offline Cache and Quick Outbox:** Android encrypts the latest feed snapshot locally (`Keystore AES-256-GCM`) for offline reading and queues offline Quick Notes until connected.
- **5 Home Screen Widgets:** **Quick Note**, **Random Memory** (includes on-widget shuffle), **Streak**, **On This Day**, and **Daily Prompt**. Enabling App Lock PIN or biometric lock hides entry titles and snippets on all widgets automatically.

---

## 7. Export, Import, and Shortcuts

- **Backups (`Profile -> Reminders & Data` on Web / `Settings -> Workspace & Data` on Android):** Export JSON, Markdown (`.md`), or printable HTML across preset date ranges (`All`, `7 Days`, `30 Days`, `This Year`, and month/custom ranges on Web).
- **JSON and Markdown Import (`Import target space`):** Choose **Keep space from JSON file**, **Private only (no space)**, or any owned space before clicking **Import JSON** or **Import Markdown (.md)**. Matching an existing space name (case-insensitive) attaches imported entries to that space without creating a duplicate, and dated `.md` sections without explicit `# Title` / `## Subtitle` lines automatically receive local suggested titles and subtitles.
- **Web Keyboard Shortcuts:** `Ctrl + K` / `Cmd + K` (New post), `/` (Search), `g` then `h` (Home), `g` then `c` (Calendar), `ArrowLeft` / `ArrowRight` (Previous/Next post), `Escape` (Close dialog / clear search).
