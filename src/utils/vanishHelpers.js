export const VANISH_PRESETS = [
  { value: 'off', label: 'Off', ms: 0 },
  { value: '1h', label: '1 hour', ms: 60 * 60 * 1000 },
  { value: '6h', label: '6 hours', ms: 6 * 60 * 60 * 1000 },
  { value: '24h', label: '24 hours', ms: 24 * 60 * 60 * 1000 },
  { value: '3d', label: '3 days', ms: 3 * 24 * 60 * 60 * 1000 },
  { value: '7d', label: '7 days', ms: 7 * 24 * 60 * 60 * 1000 },
  { value: 'custom', label: 'Custom time', ms: -1 },
];

export function toLocalDateTimeInput(isoString) {
  if (!isoString) return '';
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return '';
  const pad = (n) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

export function resolveVanishAt(mode, customLocalDateTime = '', existingVanishAt = null) {
  if (!mode || mode === 'off') return null;
  if (mode === 'keep') return existingVanishAt || null;
  if (mode === 'custom') {
    if (!customLocalDateTime) return null;
    const parsed = new Date(customLocalDateTime);
    return Number.isNaN(parsed.getTime()) ? null : parsed.toISOString();
  }
  const preset = VANISH_PRESETS.find((item) => item.value === mode);
  if (!preset || preset.ms <= 0) return null;
  return new Date(Date.now() + preset.ms).toISOString();
}

export function formatVanishBadge(vanishAt) {
  if (!vanishAt) return '';
  const target = new Date(vanishAt).getTime();
  if (Number.isNaN(target)) return '';
  const diffMs = target - Date.now();
  if (diffMs <= 0) return 'Vanish ready';
  const mins = Math.ceil(diffMs / 60000);
  if (mins < 60) return `Vanishes in ${mins}m`;
  const hours = Math.ceil(diffMs / 3600000);
  if (hours < 48) return `Vanishes in ${hours}h`;
  const days = Math.ceil(diffMs / 86400000);
  return `Vanishes in ${days}d`;
}
