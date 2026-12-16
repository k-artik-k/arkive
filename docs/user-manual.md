# arKive User Manual

This guide explains every feature in **arKive** and how to use it day-to-day.

---

## 1. Accounts & Sign-In

- **Email & Password:** Open `/register`, enter a unique username (`2–30` characters: letters, numbers, `.`, `_`, `-`), email address, and password (at least 6 characters).
- **Google Sign-In:** Click **Continue with Google** on `/login` or `/register` to create or access your account with a verified Google email.
- **Sessions:** Authentication uses an `HttpOnly` cookie valid for 30 days. You stay signed in across reloads until you click **Sign out**.

---

## 2. Profile, Avatars & Identicons

- **Profile Picture:** Every user gets a deterministic geometric **Identicon** automatically, or can upload a custom photo (`PNG`, `JPEG`, `WebP`, `GIF`, or `AVIF`).
  - Uploaded profile photos are stored on the server and synced across **all devices** for **everyone** who shares a space with you.
  - Identicons are seeded from your immutable user ID so your identicon looks identical on every device and for every member of your shared spaces, even if you rename your username.
- **View Profile Picture:**
  - Click your avatar in the top-right header -> **View picture** (or click the avatar thumbnail in the dropdown).
  - Open **Profile -> Profile Picture** -> **View picture**, **Choose photo** / **Change photo**, or **Use identicon** to revert back to your identicon.
  - Click any person's avatar in **Sidebar -> People**, **Profile -> People**, or on their `/people/:username` page -> **View picture** to inspect their profile picture full-size.
- **Change Username or Password:** Go to **Profile -> Account** or **Profile -> Password**. Renaming your username automatically updates your space memberships.

---

## 3. Writing & Organizing Entries

Click **Create** in the top-right header (or press `Ctrl + K` / `Cmd + K`) to open **New Post**.

### Fields & Metadata
- **Title:** Required headline of the entry.
- **Subtitle:** Optional short italic summary or mood note displayed below the title on post cards, pinned cards, and reading view.
- **Space:** Choose **Private only** or assign the entry to one of your owned Spaces.
- **Date:** Click the **calendar icon** inside the Date box (or type into the date field) to attach a calendar date (`YYYY-MM-DD`).
  - Optional: If your title includes a natural diary date (such as `16th December 2026` or `1st Jan 2026`) and no manual Date is picked, arKive auto-detects it on creation.
  - Click the `×` icon inside the Date field to clear it.
- **Tags:** Pick one or more color-coded tags from the **Tags** dropdown. If a space has a default linked tag, it is pre-selected when creating a post in that space.
- **Rich Text Editor:** Supports **Bold**, *Italic*, ~~Strikethrough~~, Underline, **H1–H3**, bullet lists, numbered lists, blockquotes, code blocks, and inline image uploads (`<= 2 MB` in D1 or `<= 5 MB` with R2).
- **Draft vs Post:** Save unfinished entries with **Draft** or publish immediately with **Post**. Use the **All / Drafts** pills on Home to filter.

### Editing, Pinning & Duplicating
- Open any post you own and click **Edit** (or `··· -> Edit`) to update its title, subtitle, date, vanish timer, body, or lock state.
- Use the `···` menu on any post card or reading page to **Pin / Unpin** (pinned entries appear in the top **Pinned** rail), **Organize** (change Space and Tags), **Duplicate**, **Move to Draft / Publish**, **Copy link**, or **Delete**.

---

## 4. Vanish Mode (Timed Rant / Auto-Delete with Confirmation)

Use **Vanish mode** when writing temporary thoughts or rants that should clear out after a set time:

1. While creating or editing a post, select a duration under **Vanish mode**:
   - `Off` (default — stays permanently)
   - `1 hour`, `6 hours`, `24 hours`, `3 days`, `7 days`
   - `Custom time` — pick any exact future date and time using the clock picker.
2. Posts with an active timer display a subtle **Vanishes in ...** badge.
3. **Confirmation before deleting:** arKive never deletes your posts silently behind your back. Once a post reaches its vanish time, a confirmation modal pops up listing the expired post(s) with three choices:
   - **Delete:** Permanently deletes the post.
   - **Keep:** Removes the vanish timer and keeps the post permanently.
   - **+24h:** Extends the timer by another 24 hours.
   - **Ask later:** Dismisses the prompt for the current session without deleting anything.

---

## 5. Locking Posts & Forgot Passphrase Recovery

### Locking a Post
- Click **Lock** in **New Post** or while editing an existing post, enter a passphrase, and confirm it.
- Your browser encrypts the post body before it leaves your device (`AES-256-GCM`). Even in shared spaces, other members cannot read a locked post without its passphrase.

### Recovering a Forgotten Passphrase
If you forget the passphrase to a post you locked:
1. Open the locked post -> click **Unlock** -> click **Forgot passphrase?**.
2. Verify ownership using any of:
   - **Account password** (for email/password accounts, or Google accounts that added a password in Profile).
   - **Recovery code** (generate or regenerate your `ARK-XXXX-XXXX-XXXX-XXXX` backup code anytime under **Profile -> Post Lock Recovery**).
   - **Verify with Google** (re-authenticates your Google account and returns you directly to the unlocked post).
3. Once verified, the post unlocks immediately and prompts you to either **Set new passphrase** or **Remove lock**.

> **Note:** Posts locked before recovery support (`v1`/`v2` legacy encryption) do not contain a recovery wrapper and require the original passphrase. Re-saving any older locked post after unlocking automatically upgrades it to `v3` recovery support.

---

## 6. Spaces & Sharing With People

- **Unique Space Names:** Space names are unique per account (case-insensitive).
- **Managing Spaces:** Create spaces from the sidebar **+** button or **Profile -> Spaces** (choose an emoji icon, optional auto-tag, and whether to show the space in your sidebar).
- **Infinite Loading:** Spaces load 20 entries per page and automatically fetch more as you scroll down (with a **Load more** button at the bottom).
- **Sharing:** Go to **Profile -> People**, pick a space, enter your friend's exact username, and click **Add**, then share the space link (**Copy link**). Only added usernames can access the space; your drafts remain private.
- **Unread Shared Updates:** Whenever a space owner adds or updates a non-draft post in a shared space, members see the unread count in parenthesis beside the space name under **Shared With You** (for example `Dinacharya (2)`) plus an unread dot when the sidebar or mobile menu is collapsed. Opening the space marks those updates as read across all devices.

---

## 7. Tags & Colors

- Create, edit, and delete tags under **Profile -> Tags** (`1–20` characters).
- Pick from the preset color palette (including rich brown `#8b4513`) or enter any custom `#hex` background color and text color.
- Click any tag pill on a post card to filter Home or Space feeds by that tag.

---

## 8. Calendar & Search

- **Calendar:** Open **Calendar** from the sidebar and select any year from the dark-themed year dropdown. Hover highlighted dates to see entry titles, and click a date to open the entry (or choose from a list if multiple entries share that day).
- **Global Search:** Use the top search bar (`/` shortcut) to search across:
  - **Titles**
  - **Subtitles**
  - **Unlocked post body text**
  - **Dates** — search by ISO date (`2026-12-16`, `2026-12`), year (`2026`), numeric dates (`16/12/2026`, `16-12`), or month names (`December`, `Dec`, `16 Dec`, `Dec 16 2026`). Both manual `date_tag` dates and entry creation dates are matched.

---

## 9. Keyboard Shortcuts

| Shortcut | Action |
|---|---|
| `Ctrl + K` / `Cmd + K` | New post |
| `/` | Focus global search |
| `g` then `h` | Go to Home feed |
| `g` then `c` | Go to Calendar |
| `ArrowLeft` / `ArrowRight` | Previous / next post (in reading view) |
| `Escape` | Clear search / close open modals |

---

## 10. Exporting & Importing Data

Under **Profile -> Data**:
- **Export Ranges:** Choose from **All data**, **Last 7 days (1 week)**, **Last 30 days (1 month)**, **Single month**, **Range of months**, **Single year**, or **Custom date range** (`From` / `To`). Filtered exports include the matching posts along with their referenced tags and spaces.
- **Import:** Upload any arKive JSON backup file. Existing tags and spaces (matched case-insensitively by name) are **reused instead of creating duplicate spaces**, and imported posts attach cleanly to your existing spaces.
- **Delete Account:** Permanently delete your account, posts, spaces, tags, uploaded images, and memberships under **Profile -> Danger**.
