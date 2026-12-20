import { describe, it, expect, beforeEach } from 'vitest';
import { formatLocalDateTag } from '../utils/dateHelpers';
import { buildWidgetPayload, clearNativeWidgets } from '../utils/widgetSync';

describe('Android widget sync payload & privacy', () => {
  beforeEach(async () => {
    await clearNativeWidgets();
  });

  it('includes today latest entry title and theme/accent when vault lock is off', () => {
    const today = formatLocalDateTag(new Date());
    const payload = buildWidgetPayload({
      profile: {
        id: 'u1',
        has_app_pin: false,
        preferences: {
          theme: 'warm-paper',
          accentColor: '#2d8a68',
          reminder: { enabled: true, phrase: 'diary rayu bro' },
        },
      },
      momentum: { streak: 9, monthCount: 14, postedToday: true },
      latestPost: {
        title: 'Evening walk notes',
        date_tag: today,
        spaces: { name: 'Daily Journal' },
      },
      biometricEnabled: false,
    });

    expect(payload.signedIn).toBe(true);
    expect(payload.streak).toBe(9);
    expect(payload.monthCount).toBe(14);
    expect(payload.postedToday).toBe(true);
    expect(payload.theme).toBe('warm-paper');
    expect(payload.accentColor).toBe('#2d8a68');
    expect(payload.reminderPhrase).toBe('diary rayu bro');
    expect(payload.privacyLocked).toBe(false);
    expect(payload.latestTitle).toBe('Evening walk notes');
    expect(payload.latestSpace).toBe('Daily Journal');
  });

  it('redacts entry titles on the home screen whenever App Lock PIN or Biometrics is enabled', () => {
    const today = formatLocalDateTag(new Date());
    const payload = buildWidgetPayload({
      profile: { id: 'u2', has_app_pin: true, preferences: { theme: 'oled' } },
      momentum: { streak: 4, monthCount: 7, postedToday: true },
      latestPost: {
        title: 'Private personal entry',
        date_tag: today,
        spaces: { name: 'Secret' },
      },
      biometricEnabled: false,
    });

    expect(payload.privacyLocked).toBe(true);
    expect(payload.latestTitle).toBe('');
    expect(payload.latestSpace).toBe('');
  });

  it('never leaks passphrase-locked or time-locked post titles into widget previews', () => {
    const today = formatLocalDateTag(new Date());
    const payload = buildWidgetPayload({
      profile: { id: 'u3', has_app_pin: false },
      momentum: { streak: 1, monthCount: 1, postedToday: true },
      latestPost: {
        title: 'Locked confession',
        passphrase_hash: 'v3:salt:hash',
        date_tag: today,
      },
      biometricEnabled: false,
    });

    expect(payload.latestTitle).toBe('');
  });
});
