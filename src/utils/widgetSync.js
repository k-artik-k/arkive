import { registerPlugin } from '@capacitor/core';
import { formatLocalDateTag } from './dateHelpers';
import { DEFAULT_PREFERENCES, mergePreferences } from './preferences';
import { isNativeApp } from './nativeMobile';

const ArkiveWidgetBridge = isNativeApp()
  ? registerPlugin('ArkiveWidgetBridge')
  : null;

const WIDGET_PROMPTS = [
  'What felt heavier or lighter today?',
  'One small detail from today worth keeping.',
  'What is quietly taking up space in your head?',
  'One small moment worth remembering today.',
  'What would make tomorrow feel like a win?',
  'If nobody else read this, what would you say?',
];

let cachedSnapshot = {
  streak: 0,
  monthCount: 0,
  postedToday: false,
  lastPostedDate: '',
  latestTitle: '',
  latestSpace: '',
};

export function buildWidgetPayload({
  profile = null,
  momentum = null,
  latestPost = null,
  biometricEnabled = false,
} = {}) {
  const prefs = mergePreferences(profile?.preferences || DEFAULT_PREFERENCES);
  const todayStr = formatLocalDateTag(new Date());

  let streak = cachedSnapshot.streak;
  let monthCount = cachedSnapshot.monthCount;
  let postedToday = cachedSnapshot.postedToday;
  let lastPostedDate = cachedSnapshot.lastPostedDate;

  if (momentum && typeof momentum === 'object') {
    streak = Number(momentum.streak || 0);
    monthCount = Number(momentum.monthCount || 0);
    postedToday = Boolean(momentum.postedToday);
    if (postedToday) {
      lastPostedDate = todayStr;
    } else if (lastPostedDate === todayStr) {
      lastPostedDate = '';
    }
  }

  let latestTitle = cachedSnapshot.latestTitle;
  let latestSpace = cachedSnapshot.latestSpace;

  if (latestPost && typeof latestPost === 'object') {
    const postDate = latestPost.date_tag || (latestPost.created_at || '').slice(0, 10);
    const isProtected = Boolean(latestPost.passphrase_hash || latestPost.is_time_locked);
    if (postDate === todayStr && !isProtected && !latestPost.is_draft) {
      latestTitle = String(latestPost.title || '').trim().slice(0, 120);
      latestSpace = String(latestPost.spaces?.name || '').trim().slice(0, 48);
      postedToday = true;
      lastPostedDate = todayStr;
    } else if (postDate !== todayStr) {
      latestTitle = '';
      latestSpace = '';
    }
  }

  cachedSnapshot = {
    streak,
    monthCount,
    postedToday,
    lastPostedDate,
    latestTitle,
    latestSpace,
  };

  const privacyLocked = Boolean(profile?.has_app_pin || biometricEnabled);
  const reminderPhrase = prefs.reminder?.enabled ? prefs.reminder.phrase : '';
  const promptText = WIDGET_PROMPTS[new Date().getDate() % WIDGET_PROMPTS.length];

  return {
    signedIn: Boolean(profile?.id),
    streak,
    monthCount,
    postedToday,
    lastPostedDate,
    reminderPhrase,
    promptText,
    latestTitle: privacyLocked ? '' : latestTitle,
    latestSpace: privacyLocked ? '' : latestSpace,
    privacyLocked,
    theme: prefs.theme,
    accentColor: prefs.accentColor,
  };
}

export async function syncWidgetFromApp(params) {
  if (!ArkiveWidgetBridge || !params?.profile?.id) return;
  try {
    const payload = buildWidgetPayload(params);
    await ArkiveWidgetBridge.syncWidgetData(payload);
  } catch {
    // Non-fatal native widget sync error
  }
}

export async function clearNativeWidgets() {
  cachedSnapshot = {
    streak: 0,
    monthCount: 0,
    postedToday: false,
    lastPostedDate: '',
    latestTitle: '',
    latestSpace: '',
  };
  if (!ArkiveWidgetBridge) return;
  try {
    await ArkiveWidgetBridge.clearWidgetData();
  } catch {
    // Non-fatal native widget clear error
  }
}
