import { describe, it, expect, beforeEach } from 'vitest';
import {
  ACCENT_PRESETS,
  DEFAULT_PREFERENCES,
  THEME_OPTIONS,
  applyPreferencesToDocument,
  clearDocumentPreferences,
  computeAccentTokens,
  mergePreferences,
  sanitizeAccentHex,
} from '../utils/preferences';
import { sanitizePreferences } from '../../api-lib/helpers';

describe('preferences, themes, and custom accent colors', () => {
  beforeEach(() => {
    clearDocumentPreferences();
  });

  it('supports all four curated themes including light warm-paper and sepia', () => {
    const themeIds = THEME_OPTIONS.map((t) => t.id);
    expect(themeIds).toEqual(['slate', 'oled', 'warm-paper', 'sepia']);

    for (const themeId of themeIds) {
      const merged = mergePreferences({ theme: themeId });
      expect(merged.theme).toBe(themeId);
      const serverSanitized = sanitizePreferences({ theme: themeId });
      expect(serverSanitized.theme).toBe(themeId);
    }

    expect(mergePreferences({ theme: 'unknown-theme' }).theme).toBe('slate');
  });

  it('validates and normalizes hex accent colors consistently between client and server', () => {
    expect(sanitizeAccentHex('#2F7CF6')).toBe('#2f7cf6');
    expect(sanitizeAccentHex('not-a-color')).toBe(DEFAULT_PREFERENCES.accentColor);
    expect(sanitizeAccentHex('javascript:alert(1)')).toBe(DEFAULT_PREFERENCES.accentColor);

    const serverValid = sanitizePreferences({ accentColor: '#2D8A68' });
    expect(serverValid.accentColor).toBe('#2d8a68');

    const serverInvalid = sanitizePreferences({ accentColor: 'red' }, serverValid);
    expect(serverInvalid.accentColor).toBe('#2d8a68');
  });

  it('computes WCAG-appropriate contrast text color for bright vs dark accent swatches', () => {
    const terracotta = computeAccentTokens('#b94d3f');
    expect(terracotta.accentContrast).toBe('#ffffff');
    expect(terracotta.accentDim).toBe('rgba(185, 77, 63, 0.14)');

    const brightAmber = computeAccentTokens('#f5d042');
    expect(brightAmber.accentContrast).toBe('#141414');

    for (const preset of ACCENT_PRESETS) {
      expect(computeAccentTokens(preset.value).accent).toBe(preset.value);
    }
  });

  it('applies dataset attributes and CSS accent variables to documentElement', () => {
    applyPreferencesToDocument({
      theme: 'warm-paper',
      accentColor: '#0f766e',
      readingFont: 'serif',
      readingWidth: 'wide',
    });

    const root = document.documentElement;
    expect(root.dataset.theme).toBe('warm-paper');
    expect(root.dataset.readingFont).toBe('serif');
    expect(root.dataset.readingWidth).toBe('wide');
    expect(root.style.getPropertyValue('--accent')).toBe('#0f766e');
    expect(root.style.getPropertyValue('--accent-contrast')).toBe('#ffffff');
  });
});
