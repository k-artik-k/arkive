export const DEFAULT_PREFERENCES = {
  theme: 'slate',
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

export const MOOD_OPTIONS = [
  { value: 'happy', label: 'Happy' },
  { value: 'calm', label: 'Calm' },
  { value: 'grateful', label: 'Grateful' },
  { value: 'reflective', label: 'Reflective' },
  { value: 'excited', label: 'Excited' },
  { value: 'tired', label: 'Tired' },
  { value: 'anxious', label: 'Anxious' },
  { value: 'sad', label: 'Sad' },
];

export const REACTION_OPTIONS = [
  { key: 'heart', label: 'Love' },
  { key: 'clap', label: 'Appreciate' },
  { key: 'smile', label: 'Smile' },
  { key: 'insight', label: 'Insightful' },
  { key: 'bookmark', label: 'Save' },
  { key: 'star', label: 'Notable' },
];

export function getMoodOption(value) {
  if (!value) return null;
  return MOOD_OPTIONS.find((m) => m.value === value) || null;
}

export function mergePreferences(prefs) {
  const src = prefs && typeof prefs === 'object' ? prefs : {};
  return {
    theme: src.theme === 'oled' ? 'oled' : 'slate',
    readingFont: ['sans', 'serif', 'mono'].includes(src.readingFont) ? src.readingFont : 'sans',
    readingWidth: src.readingWidth === 'wide' ? 'wide' : 'standard',
    autoLockMinutes: [0, 1, 5, 15, 30].includes(Number(src.autoLockMinutes)) ? Number(src.autoLockMinutes) : 5,
    reminder: {
      enabled: Boolean(src.reminder?.enabled),
      time: typeof src.reminder?.time === 'string' && src.reminder.time ? src.reminder.time : '22:00',
      phrase: typeof src.reminder?.phrase === 'string' && src.reminder.phrase.trim()
        ? src.reminder.phrase.trim()
        : DEFAULT_PREFERENCES.reminder.phrase,
      skipIfPostedToday: src.reminder?.skipIfPostedToday !== false,
      browserNotifications: Boolean(src.reminder?.browserNotifications),
    },
  };
}

export function applyPreferencesToDocument(rawPrefs) {
  if (typeof document === 'undefined') return;
  const prefs = mergePreferences(rawPrefs);
  const root = document.documentElement;
  root.dataset.theme = prefs.theme;
  root.dataset.readingFont = prefs.readingFont;
  root.dataset.readingWidth = prefs.readingWidth;
}

export function clearDocumentPreferences() {
  if (typeof document === 'undefined') return;
  applyPreferencesToDocument(DEFAULT_PREFERENCES);
}

const EMOJI_CHAR_RE = /[\u{1F000}-\u{1FAFF}\u{2300}-\u{27BF}]/u;

export const SPACE_ICON_PRESETS = [
  { id: '', label: 'Folder' },
  { id: 'icon:book', label: 'Journal' },
  { id: 'icon:feather', label: 'Writing' },
  { id: 'icon:lock', label: 'Private' },
  { id: 'icon:star', label: 'Highlight' },
  { id: 'icon:heart', label: 'Memory' },
  { id: 'icon:sun', label: 'Daily' },
  { id: 'icon:moon', label: 'Night' },
  { id: 'icon:compass', label: 'Travel' },
  { id: 'icon:camera', label: 'Gallery' },
  { id: 'icon:mic', label: 'Voice' },
  { id: 'icon:archive', label: 'Archive' },
];

export function hasEmojiChars(value = '') {
  return typeof value === 'string' && EMOJI_CHAR_RE.test(value);
}

export function formatSpaceOptionLabel(space, suffix = '') {
  if (!space) return '';
  const cleaned = typeof space.icon === 'string' ? space.icon.trim() : '';
  const isPresetKey = cleaned.startsWith('icon:');
  const prefix = cleaned && !isPresetKey && !hasEmojiChars(cleaned) ? `${cleaned.slice(0, 4)} ` : '';
  return `${prefix}${space.name || 'Space'}${suffix}`;
}
