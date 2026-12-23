const HEX_COLOR_RE = /^#[0-9a-fA-F]{6}$/;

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

export const THEME_OPTIONS = [
  {
    id: 'slate',
    label: 'Slate Dark',
    description: 'Balanced cool charcoal for everyday focus',
    swatches: ['#0e1113', '#14181c', '#f3f5f7'],
  },
  {
    id: 'oled',
    label: 'Pitch Black',
    description: 'True black contrast for OLED screens',
    swatches: ['#000000', '#09090b', '#f5f5f7'],
  },
  {
    id: 'warm-paper',
    label: 'Warm Paper',
    description: 'Daylight editorial cream paper',
    swatches: ['#f6f3ec', '#ffffff', '#1c1917'],
  },
  {
    id: 'sepia',
    label: 'Espresso Dusk',
    description: 'Low-glare warm walnut for night writing',
    swatches: ['#16120f', '#1e1814', '#f3ece2'],
  },
];

export const ACCENT_PRESETS = [
  { value: '#b94d3f', label: 'Terracotta' },
  { value: '#2f7cf6', label: 'Cobalt' },
  { value: '#2d8a68', label: 'Forest Sage' },
  { value: '#7c5cdb', label: 'Plum Iris' },
  { value: '#c27829', label: 'Ochre Amber' },
  { value: '#0f766e', label: 'Deep Teal' },
  { value: '#9f4968', label: 'Mulberry' },
  { value: '#52606d', label: 'Slate Steel' },
];

export function sanitizeAccentHex(raw) {
  if (typeof raw !== 'string') return DEFAULT_PREFERENCES.accentColor;
  const trimmed = raw.trim();
  return HEX_COLOR_RE.test(trimmed) ? trimmed.toLowerCase() : DEFAULT_PREFERENCES.accentColor;
}

function srgbToLinear(c) {
  const s = c / 255;
  return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
}

export function computeAccentTokens(rawHex) {
  const accent = sanitizeAccentHex(rawHex);
  const r = parseInt(accent.slice(1, 3), 16);
  const g = parseInt(accent.slice(3, 5), 16);
  const b = parseInt(accent.slice(5, 7), 16);
  const hoverR = Math.max(0, Math.round(r * 0.87));
  const hoverG = Math.max(0, Math.round(g * 0.87));
  const hoverB = Math.max(0, Math.round(b * 0.87));
  const accentHover = `#${[hoverR, hoverG, hoverB].map((v) => v.toString(16).padStart(2, '0')).join('')}`;
  const accentDim = `rgba(${r}, ${g}, ${b}, 0.14)`;
  const accentRing = `rgba(${r}, ${g}, ${b}, 0.30)`;
  const luminance =
    0.2126 * srgbToLinear(r) + 0.7152 * srgbToLinear(g) + 0.0722 * srgbToLinear(b);
  const accentContrast = luminance > 0.38 ? '#141414' : '#ffffff';
  return { accent, accentHover, accentDim, accentRing, accentContrast };
}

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
  { key: 'dislike', label: 'Dislike' },
];

export function getMoodOption(value) {
  if (!value) return null;
  return MOOD_OPTIONS.find((m) => m.value === value) || null;
}

export function mergePreferences(prefs) {
  const src = prefs && typeof prefs === 'object' ? prefs : {};
  const validTheme = THEME_OPTIONS.some((t) => t.id === src.theme) ? src.theme : DEFAULT_PREFERENCES.theme;
  return {
    theme: validTheme,
    accentColor: sanitizeAccentHex(src.accentColor),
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
  const tokens = computeAccentTokens(prefs.accentColor);
  root.style.setProperty('--accent', tokens.accent);
  root.style.setProperty('--accent-hover', tokens.accentHover);
  root.style.setProperty('--accent-dim', tokens.accentDim);
  root.style.setProperty('--accent-ring', tokens.accentRing);
  root.style.setProperty('--accent-contrast', tokens.accentContrast);
  try {
    localStorage.setItem('arkive_last_appearance', JSON.stringify({ theme: prefs.theme, accentColor: prefs.accentColor }));
  } catch {
    // ignore storage quota errors
  }
  const themeMeta = document.querySelector('meta[name="theme-color"]');
  if (themeMeta) {
    const activeTheme = THEME_OPTIONS.find((t) => t.id === prefs.theme);
    themeMeta.setAttribute('content', activeTheme?.swatches?.[0] || '#0e1113');
  }
}

export function hydrateLastAppearance() {
  if (typeof document === 'undefined') return;
  try {
    const raw = localStorage.getItem('arkive_last_appearance');
    if (raw) applyPreferencesToDocument(JSON.parse(raw));
  } catch {
    // ignore corrupt cached appearance
  }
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
