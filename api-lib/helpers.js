export const VALID_MOODS = new Set([
  'happy',
  'calm',
  'grateful',
  'reflective',
  'anxious',
  'sad',
  'excited',
  'tired',
]);

export const ALLOWED_IMAGE_TYPES = {
  'image/png': 'png',
  'image/jpeg': 'jpg',
  'image/webp': 'webp',
  'image/gif': 'gif',
  'image/avif': 'avif',
};

export const ALLOWED_AUDIO_TYPES = {
  'audio/webm': 'webm',
  'audio/mp4': 'm4a',
  'audio/x-m4a': 'm4a',
  'audio/mpeg': 'mp3',
  'audio/ogg': 'ogg',
  'audio/wav': 'wav',
};

export const ALLOWED_MEDIA_TYPES = {
  ...ALLOWED_IMAGE_TYPES,
  ...ALLOWED_AUDIO_TYPES,
};

export const DEFAULT_PREFERENCES = {
  theme: 'slate',
  accentColor: '#b94d3f',
  readingFont: 'sans',
  readingWidth: 'standard',
  autoLockMinutes: 5,
  reminder: {
    enabled: false,
    time: '22:00',
    phrase: 'diary rayu bro',
    skipIfPostedToday: true,
    browserNotifications: false,
  },
};

const VALID_THEMES = new Set(['slate', 'oled', 'warm-paper', 'sepia']);
const VALID_FONTS = new Set(['sans', 'serif', 'mono']);
const VALID_WIDTHS = new Set(['standard', 'wide']);
const VALID_LOCK_MINUTES = new Set([0, 1, 5, 15, 30]);
const TIME_RE = /^([01]\d|2[0-3]):([0-5]\d)$/;
const HEX_COLOR_RE = /^#[0-9a-fA-F]{6}$/;

export function normalizeMimeType(rawType) {
  if (typeof rawType !== 'string') return '';
  return rawType.split(';')[0].trim().toLowerCase();
}

export function sanitizePreferences(input, base = DEFAULT_PREFERENCES) {
  const safeBase = base && typeof base === 'object' ? base : DEFAULT_PREFERENCES;
  const src = input && typeof input === 'object' ? input : {};
  const baseRem = safeBase.reminder && typeof safeBase.reminder === 'object'
    ? safeBase.reminder
    : DEFAULT_PREFERENCES.reminder;
  const srcRem = src.reminder && typeof src.reminder === 'object' ? src.reminder : {};

  const theme = VALID_THEMES.has(src.theme)
    ? src.theme
    : VALID_THEMES.has(safeBase.theme)
      ? safeBase.theme
      : DEFAULT_PREFERENCES.theme;

  const rawAccent = typeof src.accentColor === 'string' ? src.accentColor.trim() : '';
  const baseAccent = typeof safeBase.accentColor === 'string' ? safeBase.accentColor.trim() : '';
  const accentColor = HEX_COLOR_RE.test(rawAccent)
    ? rawAccent.toLowerCase()
    : HEX_COLOR_RE.test(baseAccent)
      ? baseAccent.toLowerCase()
      : DEFAULT_PREFERENCES.accentColor;

  const readingFont = VALID_FONTS.has(src.readingFont)
    ? src.readingFont
    : VALID_FONTS.has(safeBase.readingFont)
      ? safeBase.readingFont
      : DEFAULT_PREFERENCES.readingFont;

  const readingWidth = VALID_WIDTHS.has(src.readingWidth)
    ? src.readingWidth
    : VALID_WIDTHS.has(safeBase.readingWidth)
      ? safeBase.readingWidth
      : DEFAULT_PREFERENCES.readingWidth;

  const rawMinutes = src.autoLockMinutes !== undefined ? Number(src.autoLockMinutes) : Number(safeBase.autoLockMinutes);
  const autoLockMinutes = VALID_LOCK_MINUTES.has(rawMinutes)
    ? rawMinutes
    : DEFAULT_PREFERENCES.autoLockMinutes;

  const rawTime = typeof srcRem.time === 'string' ? srcRem.time.trim() : '';
  const time = TIME_RE.test(rawTime)
    ? rawTime
    : TIME_RE.test(baseRem.time || '')
      ? baseRem.time
      : DEFAULT_PREFERENCES.reminder.time;

  let phrase = DEFAULT_PREFERENCES.reminder.phrase;
  if (typeof srcRem.phrase === 'string') {
    phrase = srcRem.phrase.trim().slice(0, 120) || DEFAULT_PREFERENCES.reminder.phrase;
  } else if (typeof baseRem.phrase === 'string' && baseRem.phrase.trim()) {
    phrase = baseRem.phrase.trim().slice(0, 120);
  }

  return {
    theme,
    accentColor,
    readingFont,
    readingWidth,
    autoLockMinutes,
    reminder: {
      enabled: srcRem.enabled !== undefined ? Boolean(srcRem.enabled) : Boolean(baseRem.enabled),
      time,
      phrase,
      skipIfPostedToday:
        srcRem.skipIfPostedToday !== undefined
          ? Boolean(srcRem.skipIfPostedToday)
          : baseRem.skipIfPostedToday !== undefined
            ? Boolean(baseRem.skipIfPostedToday)
            : true,
      browserNotifications:
        srcRem.browserNotifications !== undefined
          ? Boolean(srcRem.browserNotifications)
          : Boolean(baseRem.browserNotifications),
    },
  };
}

export function parsePreferences(rawText) {
  if (!rawText || typeof rawText !== 'string') {
    return sanitizePreferences(DEFAULT_PREFERENCES);
  }
  try {
    const parsed = JSON.parse(rawText);
    return sanitizePreferences(parsed, DEFAULT_PREFERENCES);
  } catch {
    return sanitizePreferences(DEFAULT_PREFERENCES);
  }
}

export function validateMood(raw) {
  if (raw === undefined || raw === null || raw === '') return { value: null };
  if (typeof raw !== 'string') return { error: 'Invalid mood value' };
  const cleaned = raw.trim().toLowerCase();
  if (!cleaned) return { value: null };
  if (!VALID_MOODS.has(cleaned)) {
    return { error: 'Unsupported mood selection' };
  }
  return { value: cleaned };
}

export function parseIsoTimestampInput(raw, label = 'date/time') {
  if (raw === null || raw === '') return { value: null };
  if (typeof raw !== 'string') return { error: `Invalid ${label}` };
  const parsed = new Date(raw);
  if (Number.isNaN(parsed.getTime())) {
    return { error: `Invalid ${label}` };
  }
  return { value: parsed.toISOString() };
}

export function validateDiaryDateTag(raw, clientToday = null) {
  if (raw === undefined || raw === null || raw === '') return { value: null };
  if (typeof raw !== 'string') return { error: 'Invalid date format' };
  const trimmed = raw.trim().slice(0, 10);
  if (!trimmed) return { value: null };
  if (!/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
    return { error: 'Diary date must use YYYY-MM-DD format' };
  }
  const [y, m, d] = trimmed.split('-').map(Number);
  const check = new Date(Date.UTC(y, m - 1, d));
  if (
    check.getUTCFullYear() !== y ||
    check.getUTCMonth() !== m - 1 ||
    check.getUTCDate() !== d
  ) {
    return { error: 'Invalid calendar date' };
  }
  // Allow up to UTC+14 (Line Islands) unless the client provided a valid local today date within [UTC-12, UTC+14].
  const utcMaxToday = new Date(Date.now() + 14 * 3600 * 1000).toISOString().slice(0, 10);
  const utcMinToday = new Date(Date.now() - 12 * 3600 * 1000).toISOString().slice(0, 10);
  let maxAllowedDay = utcMaxToday;
  if (
    typeof clientToday === 'string' &&
    /^\d{4}-\d{2}-\d{2}$/.test(clientToday.trim()) &&
    clientToday.trim() >= utcMinToday &&
    clientToday.trim() <= utcMaxToday
  ) {
    maxAllowedDay = clientToday.trim();
  }
  if (trimmed > maxAllowedDay) {
    return { error: 'Diary entry date cannot be in the future' };
  }
  return { value: trimmed };
}

export function extractOwnedMediaKeys(bodyText, userId) {
  if (!bodyText || typeof bodyText !== 'string' || !userId) return [];
  const keys = new Set();
  const prefix = `/api/images/serve/${userId}/`;
  const re = /\/api\/images\/serve\/([^"'\s)<>]+)/g;
  let match;
  while ((match = re.exec(bodyText)) !== null) {
    const full = match[1];
    if (full && `/api/images/serve/${full}`.startsWith(prefix)) {
      keys.add(full);
    }
  }
  return [...keys];
}

export const PUBLISHED_AT_SQL =
  "(CASE WHEN is_draft = 0 AND scheduled_at IS NOT NULL THEN scheduled_at ELSE created_at END)";

export function getEffectivePublishTimestamp(row) {
  if (!row) return null;
  if (!row.is_draft && row.scheduled_at) return row.scheduled_at;
  return row.created_at;
}

export function normalizePostRow(row, spaceMap, tagsByPost, authorMap, nowTimestamp) {
  const isTimeLocked = Boolean(row.unlock_at && nowTimestamp && row.unlock_at > nowTimestamp);
  const isScheduled = Boolean(!row.is_draft && row.scheduled_at && nowTimestamp && row.scheduled_at > nowTimestamp);
  const publishedAt = getEffectivePublishTimestamp(row);
  const effectiveCreatedAt =
    !row.is_draft && row.scheduled_at && (!nowTimestamp || row.scheduled_at <= nowTimestamp)
      ? row.scheduled_at
      : row.created_at;
  return {
    id: row.id,
    user_id: row.user_id,
    title: row.title,
    subtitle: isTimeLocked ? '' : row.subtitle || '',
    body: isTimeLocked ? '' : row.body || '',
    is_markdown: Boolean(row.is_markdown),
    is_draft: Boolean(row.is_draft),
    is_pinned: Boolean(row.is_pinned),
    passphrase_hash: row.passphrase_hash || null,
    encrypted_body: isTimeLocked ? null : row.encrypted_body || null,
    recovery_key_wrap: isTimeLocked ? null : row.recovery_key_wrap || null,
    has_recovery: Boolean(row.recovery_key_wrap),
    date_tag: row.date_tag || null,
    vanish_at: row.vanish_at || null,
    unlock_at: row.unlock_at || null,
    scheduled_at: row.scheduled_at || null,
    published_at: publishedAt,
    is_time_locked: isTimeLocked,
    is_scheduled: isScheduled,
    mood: row.mood || null,
    deleted_at: row.deleted_at || null,
    space_id: row.space_id || null,
    last_edited_by: row.last_edited_by || null,
    last_edited_at: row.last_edited_at || null,
    created_at: effectiveCreatedAt,
    updated_at: row.updated_at,
    spaces: row.space_id ? spaceMap.get(row.space_id) || null : null,
    post_tags: tagsByPost.get(row.id) || [],
    author: authorMap?.get(row.user_id) || null,
    editor: row.last_edited_by ? authorMap?.get(row.last_edited_by) || null : null,
  };
}

export const ACHIEVEMENT_SPECS = [
  { id: 'first_entry', title: 'First Ink', description: 'Publish your first entry', metric: 'totalEntries', target: 1, icon: 'feather' },
  { id: 'streak_3', title: '3-Day Rhythm', description: 'Write 3 consecutive days', metric: 'longestStreak', target: 3, icon: 'flame' },
  { id: 'streak_7', title: '7-Day Week', description: 'Complete a full 7-day streak', metric: 'longestStreak', target: 7, icon: 'flame' },
  { id: 'entries_10', title: '10 Entries', description: 'Preserve 10 moments in your archive', metric: 'totalEntries', target: 10, icon: 'book' },
  { id: 'streak_21', title: '21-Day Habit', description: 'Maintain a 21-day writing streak', metric: 'longestStreak', target: 21, icon: 'compass' },
  { id: 'streak_30', title: '30-Day Chapter', description: 'Write every day for 30 days', metric: 'longestStreak', target: 30, icon: 'crown' },
  { id: 'entries_50', title: '50 Entries', description: 'Build a 50-entry collection', metric: 'totalEntries', target: 50, icon: 'archive' },
  { id: 'entries_100', title: 'Century Archive', description: 'Reach 100 diary entries', metric: 'totalEntries', target: 100, icon: 'star' },
];

export function computeAchievements({ totalEntries = 0, longestStreak = 0, currentStreak = 0 } = {}) {
  const effectiveStreak = Math.max(Number(longestStreak) || 0, Number(currentStreak) || 0);
  const total = Number(totalEntries) || 0;
  return ACHIEVEMENT_SPECS.map((spec) => {
    const target = Number(spec.targetNum ?? spec.target);
    const rawProgress = spec.metric === 'longestStreak' ? effectiveStreak : total;
    const progress = Math.min(rawProgress, target);
    return {
      id: spec.id,
      title: spec.title,
      description: spec.description,
      metric: spec.metric,
      target,
      progress,
      unlocked: rawProgress >= target,
      icon: spec.icon,
    };
  });
}

export function computeCalendarStats(posts) {
  const list = posts || [];
  const daySet = new Set();
  const moodCounts = {};

  for (const post of list) {
    const effectiveDay =
      post.effective_date ||
      post.date_tag ||
      String(!post.is_draft && post.scheduled_at ? post.scheduled_at : post.created_at || '').slice(0, 10);
    if (/^\d{4}-\d{2}-\d{2}$/.test(effectiveDay)) {
      daySet.add(effectiveDay);
    }
    if (post.mood && VALID_MOODS.has(post.mood)) {
      moodCounts[post.mood] = (moodCounts[post.mood] || 0) + 1;
    }
  }

  const sortedDays = [...daySet].sort();
  let longestStreak = 0;
  let currentStreak = 0;
  let prevTime = null;

  for (const dayStr of sortedDays) {
    const dayTime = Date.UTC(
      Number(dayStr.slice(0, 4)),
      Number(dayStr.slice(5, 7)) - 1,
      Number(dayStr.slice(8, 10))
    );
    if (prevTime !== null && dayTime - prevTime === 86400000) {
      currentStreak += 1;
    } else {
      currentStreak = 1;
    }
    if (currentStreak > longestStreak) longestStreak = currentStreak;
    prevTime = dayTime;
  }

  return {
    totalEntries: list.length,
    activeDays: daySet.size,
    longestStreak,
    moodCounts,
  };
}

/**
 * Determine whether deleting a post requires consensus from other space members.
 * Space owners may always delete their own entries or detach another user's entry immediately.
 */
export function shouldRequireSharedDeleteConsensus(post, space, actingUserId) {
  if (!post || !space || !post.space_id || post.deleted_at || post.is_draft) {
    return false;
  }
  return Boolean(space.user_id !== actingUserId);
}
