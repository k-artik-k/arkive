import { Capacitor } from '@capacitor/core';
import { Preferences } from '@capacitor/preferences';

const TOKEN_STORAGE_KEY = 'arkive_mobile_jwt';
const BIOMETRIC_PREFIX = 'arkive_biometric_enabled:';

export const DEFAULT_PRODUCTION_API_ORIGIN = 'https://arkive-3jb.pages.dev';

let cachedToken = '';

export function isNativeApp() {
  try {
    return Capacitor.isNativePlatform();
  } catch {
    return false;
  }
}

export function getApiOrigin() {
  if (!isNativeApp()) return '';
  return (import.meta.env.VITE_API_ORIGIN || DEFAULT_PRODUCTION_API_ORIGIN).replace(/\/+$/, '');
}

export function getApiBaseUrl() {
  const origin = getApiOrigin();
  return `${origin}/api`;
}

export function resolveMediaUrl(url) {
  if (!url || typeof url !== 'string') return url;
  if (!isNativeApp()) return url;
  if (url.startsWith('/api/')) {
    return `${getApiOrigin()}${url}`;
  }
  return url;
}

export function rewriteHtmlMediaUrls(html) {
  if (!html || typeof html !== 'string' || !isNativeApp()) return html;
  const origin = getApiOrigin();
  return html.replace(/(src|href)=(["'])\/api\/images\/serve\//gi, `$1=$2${origin}/api/images/serve/`);
}

export function dequalifyHtmlMediaUrls(html) {
  if (!html || typeof html !== 'string' || !isNativeApp()) return html;
  const escapedOrigin = getApiOrigin().replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  if (!escapedOrigin) return html;
  const re = new RegExp(`(src|href)=(["'])${escapedOrigin}\\/api\\/images\\/serve\\/`, 'gi');
  return html.replace(re, '$1=$2/api/images/serve/');
}

export async function hydrateNativeToken() {
  if (!isNativeApp()) return '';
  try {
    const { value } = await Preferences.get({ key: TOKEN_STORAGE_KEY });
    cachedToken = value || '';
    return cachedToken;
  } catch {
    return '';
  }
}

export function getNativeToken() {
  return cachedToken;
}

export async function setNativeToken(token) {
  cachedToken = token || '';
  if (!isNativeApp()) return;
  try {
    if (token) {
      await Preferences.set({ key: TOKEN_STORAGE_KEY, value: token });
    } else {
      await Preferences.remove({ key: TOKEN_STORAGE_KEY });
    }
  } catch {
    // ignore storage failure
  }
}

export async function clearNativeToken() {
  return setNativeToken('');
}

export async function isBiometricLockEnabledForUser(userId) {
  if (!userId) return false;
  try {
    if (isNativeApp()) {
      const { value } = await Preferences.get({ key: `${BIOMETRIC_PREFIX}${userId}` });
      return value === '1';
    }
    return localStorage.getItem(`${BIOMETRIC_PREFIX}${userId}`) === '1';
  } catch {
    return false;
  }
}

export async function setBiometricLockEnabledForUser(userId, enabled) {
  if (!userId) return;
  try {
    if (isNativeApp()) {
      if (enabled) {
        await Preferences.set({ key: `${BIOMETRIC_PREFIX}${userId}`, value: '1' });
      } else {
        await Preferences.remove({ key: `${BIOMETRIC_PREFIX}${userId}` });
      }
    } else if (enabled) {
      localStorage.setItem(`${BIOMETRIC_PREFIX}${userId}`, '1');
    } else {
      localStorage.removeItem(`${BIOMETRIC_PREFIX}${userId}`);
    }
  } catch {
    // ignore storage error
  }
}
