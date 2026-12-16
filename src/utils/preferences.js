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
  { value: 'happy', emoji: '😊', label: 'Happy' },
  { value: 'calm', emoji: '😌', label: 'Calm' },
  { value: 'grateful', emoji: '🙏', label: 'Grateful' },
  { value: 'reflective', emoji: '🤔', label: 'Reflective' },
  { value: 'excited', emoji: '✨', label: 'Excited' },
  { value: 'tired', emoji: '😴', label: 'Tired' },
  { value: 'anxious', emoji: '😟', label: 'Anxious' },
  { value: 'sad', emoji: '😔', label: 'Sad' },
];

export const REACTION_EMOJIS = ['❤️', '👏', '😂', '😮', '😢', '🙏'];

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
