export const DEFAULT_PRODUCTION_API_ORIGIN = 'https://arkive-3jb.pages.dev';

export function isNativeApp() {
  return false;
}

export function getApiOrigin() {
  return '';
}

export function getApiBaseUrl() {
  return '/api';
}

export function resolveMediaUrl(url) {
  return url;
}

export function rewriteHtmlMediaUrls(html) {
  return html;
}

export function dequalifyHtmlMediaUrls(html) {
  return html;
}

export async function hydrateNativeToken() {
  return '';
}

export function getNativeToken() {
  return '';
}

export async function setNativeToken() {}

export async function clearNativeToken() {}

export async function isBiometricLockEnabledForUser() {
  return false;
}

export async function setBiometricLockEnabledForUser() {}
