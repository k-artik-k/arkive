// arKive API Client — communicates with Cloudflare Pages Functions (/api)
// Session authentication uses an HttpOnly SameSite=Lax cookie managed by the server.

import {
  clearNativeToken,
  getApiBaseUrl,
  getNativeToken,
  isNativeApp,
  setNativeToken,
} from './utils/nativeMobile';

async function request(path, options = {}) {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    const offlineErr = new Error('You appear to be offline. Check your connection and try again.');
    offlineErr.code = 'OFFLINE';
    offlineErr.isNetworkError = true;
    offlineErr.isOffline = true;
    throw offlineErr;
  }

  const headers = { ...(options.headers || {}) };
  const timeoutMs = Number(options.timeoutMs) || 25000;

  if (isNativeApp()) {
    headers['X-Arkive-Client'] = 'mobile';
    const token = getNativeToken();
    if (token && !headers.Authorization) {
      headers.Authorization = `Bearer ${token}`;
    }
  }

  let body = options.body;
  if (body !== undefined && !(body instanceof FormData)) {
    headers['Content-Type'] = 'application/json';
    body = JSON.stringify(body);
  }

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), timeoutMs);
  let res;
  try {
    res = await fetch(`${getApiBaseUrl()}${path}`, {
      credentials: isNativeApp() ? 'omit' : 'same-origin',
      ...options,
      headers,
      body,
      signal: options.signal || controller.signal,
    });
  } catch (err) {
    clearTimeout(timeoutId);
    if (err?.name === 'AbortError') {
      const timeoutErr = new Error('Request timed out. The server took too long to respond.');
      timeoutErr.code = 'TIMEOUT';
      timeoutErr.isTimeout = true;
      throw timeoutErr;
    }
    const netErr = new Error('Unable to reach arKive servers. Check your internet connection.');
    netErr.code = 'NETWORK_ERROR';
    netErr.isNetworkError = true;
    throw netErr;
  } finally {
    clearTimeout(timeoutId);
  }

  if (!res.ok) {
    const err = await res.json().catch(() => null);
    let fallbackMsg = res.statusText || 'Request failed';
    if (res.status === 429) {
      const retry = res.headers.get('Retry-After');
      fallbackMsg = retry
        ? `Too many attempts. Try again in ${retry} seconds.`
        : 'Too many requests. Please wait a moment and try again.';
    } else if (res.status >= 500 && !err?.error) {
      fallbackMsg = 'Server encountered an unexpected error. Please try again.';
    }
    const error = new Error(err?.error || err?.message || fallbackMsg);
    error.status = res.status;
    error.code = err?.code || (res.status >= 500 ? 'SERVER_ERROR' : 'HTTP_ERROR');
    throw error;
  }

  if (res.status === 204) return {};
  return res.json();
}

// ── Auth ──

export async function apiRegister(email, password, username) {
  const data = await request('/auth/register', {
    method: 'POST',
    body: { email, password, username },
  });
  if (data?.token) await setNativeToken(data.token);
  return data;
}

export async function apiLogin(identifier, password) {
  const data = await request('/auth/login', {
    method: 'POST',
    body: { identifier, password },
  });
  if (data?.token) await setNativeToken(data.token);
  return data;
}

export async function apiForgotPasswordReset({ identifier, recovery_code, new_password }) {
  return request('/auth/forgot-password', {
    method: 'POST',
    body: { identifier, recovery_code, new_password },
  });
}

export async function apiLogout() {
  try {
    return await request('/auth/logout', { method: 'POST' });
  } finally {
    await clearNativeToken();
  }
}

export async function apiLogoutAll({ includeCurrent = false } = {}) {
  const data = await request('/auth/logout-all', {
    method: 'POST',
    body: { include_current: includeCurrent },
  });
  if (includeCurrent) {
    await clearNativeToken();
  } else if (data?.token) {
    await setNativeToken(data.token);
  }
  return data;
}

export async function apiUpdatePassword(password, currentPassword = '') {
  const data = await request('/auth/password', {
    method: 'PUT',
    body: {
      password,
      ...(currentPassword ? { current_password: currentPassword } : {}),
    },
  });
  if (data?.token) await setNativeToken(data.token);
  return data;
}

export function getGoogleAuthUrl(redirect = '/', mode = 'login') {
  const params = new URLSearchParams({ redirect });
  if (mode && mode !== 'login') params.set('mode', mode);
  if (isNativeApp()) params.set('client', 'mobile');
  return `${getApiBaseUrl()}/auth/google?${params.toString()}`;
}

export async function apiGetMobileGoogleAuthUrl(redirect = '/', mode = 'login') {
  return request('/auth/google/mobile-url', {
    method: 'POST',
    body: { redirect, mode },
  });
}

export async function apiDeleteAccount() {
  const data = await request('/auth/account', { method: 'DELETE' });
  await clearNativeToken();
  return data;
}

// ── Profile & Security ──

export async function apiGetProfile() {
  return request('/profile');
}

export async function apiUpdateProfile(updates) {
  return request('/profile', { method: 'PUT', body: updates });
}

export async function apiGenerateRecoveryCode() {
  return request('/profile/recovery-code', { method: 'POST' });
}

export async function apiSetAppPin(payload) {
  return request('/profile/pin', { method: 'PUT', body: payload });
}

export async function apiVerifyAppPin(pin) {
  return request('/profile/pin/verify', { method: 'POST', body: { pin } });
}

export async function apiGetReminderStatus({ date, start, end } = {}) {
  const params = new URLSearchParams();
  if (date) params.set('date', date);
  if (start) params.set('start', start);
  if (end) params.set('end', end);
  const qs = params.toString();
  return request(`/profile/reminder-status${qs ? `?${qs}` : ''}`);
}

export async function apiGetMomentum(dates = []) {
  const qs = dates.length > 0 ? `?dates=${encodeURIComponent(dates.join(','))}` : '';
  return request(`/profile/momentum${qs}`);
}

export async function apiGetActivityLogs() {
  return request('/activity');
}

// ── Posts ──

export async function apiGetPosts({
  page = 0,
  search = '',
  tag = '',
  drafts = false,
  scheduled = false,
  excludePinned = false,
} = {}) {
  const params = new URLSearchParams();
  if (page) params.set('page', String(page));
  if (search) params.set('search', search);
  if (tag) params.set('tag', tag);
  if (drafts) params.set('drafts', '1');
  else if (scheduled) params.set('scheduled', '1');
  if (excludePinned) params.set('exclude_pinned', '1');
  const qs = params.toString();
  return request(`/posts${qs ? `?${qs}` : ''}`);
}

export async function apiGetPinnedPosts({ search = '', tag = '', drafts = false, scheduled = false } = {}) {
  const params = new URLSearchParams();
  if (search) params.set('search', search);
  if (tag) params.set('tag', tag);
  if (drafts) params.set('drafts', '1');
  else if (scheduled) params.set('scheduled', '1');
  const qs = params.toString();
  return request(`/posts/pinned${qs ? `?${qs}` : ''}`);
}

export async function apiGetPostIds() {
  return request('/posts/ids');
}

export async function apiGetOnThisDayPosts({ monthDay = '', year = '' } = {}) {
  const params = new URLSearchParams();
  if (monthDay) params.set('monthDay', monthDay);
  if (year) params.set('year', year);
  const qs = params.toString();
  return request(`/posts/on-this-day${qs ? `?${qs}` : ''}`);
}

export async function apiGetLinkCandidates(q = '') {
  const params = new URLSearchParams();
  if (q) params.set('q', q);
  const qs = params.toString();
  return request(`/posts/link-candidates${qs ? `?${qs}` : ''}`);
}

export async function apiGetCalendarPosts(year, { includeAll = false } = {}) {
  const params = new URLSearchParams({ year: String(year) });
  if (includeAll) params.set('includeAll', '1');
  return request(`/posts/calendar?${params.toString()}`);
}

export async function apiGetDueVanishPosts() {
  return request('/posts/vanish-due');
}

export async function apiGetTrashPosts() {
  return request('/posts/trash');
}

export async function apiRestorePost(id) {
  return request(`/posts/${encodeURIComponent(id)}/restore`, { method: 'POST' });
}

export async function apiEmptyTrash() {
  return request('/posts/trash/empty', { method: 'DELETE' });
}

export async function apiBulkPosts(payload) {
  return request('/posts/bulk', { method: 'POST', body: payload });
}

export async function apiGetPost(id) {
  return request(`/posts/${encodeURIComponent(id)}`);
}

export async function apiRecoverPost(id, credentials) {
  return request(`/posts/${encodeURIComponent(id)}/recover`, {
    method: 'POST',
    body: credentials,
  });
}

export async function apiCreatePost(data) {
  return request('/posts', { method: 'POST', body: data });
}

export async function apiUpdatePost(id, data) {
  return request(`/posts/${encodeURIComponent(id)}`, { method: 'PUT', body: data });
}

export async function apiDeletePost(id, { permanent = false } = {}) {
  return request(`/posts/${encodeURIComponent(id)}${permanent ? '?permanent=1' : ''}`, {
    method: 'DELETE',
  });
}

export async function apiToggleReaction(postId, emoji) {
  return request(`/posts/${encodeURIComponent(postId)}/reactions`, {
    method: 'POST',
    body: { emoji },
  });
}

export async function apiAddComment(postId, body) {
  return request(`/posts/${encodeURIComponent(postId)}/comments`, {
    method: 'POST',
    body: { body },
  });
}

export async function apiDeleteComment(postId, commentId) {
  return request(
    `/posts/${encodeURIComponent(postId)}/comments/${encodeURIComponent(commentId)}`,
    { method: 'DELETE' }
  );
}

export async function apiGetPostEditors(postId) {
  return request(`/posts/${encodeURIComponent(postId)}/editors`);
}

export async function apiUpdatePostEditors(postId, editorIds) {
  return request(`/posts/${encodeURIComponent(postId)}/editors`, {
    method: 'PUT',
    body: { editor_ids: editorIds },
  });
}

export async function apiRespondDeleteRequest(postId, decision) {
  return request(`/posts/${encodeURIComponent(postId)}/delete-request/respond`, {
    method: 'POST',
    body: { decision },
  });
}

// ── Templates ──

export async function apiGetTemplates() {
  return request('/templates');
}

export async function apiCreateTemplate(data) {
  return request('/templates', { method: 'POST', body: data });
}

export async function apiDeleteTemplate(id) {
  return request(`/templates/${encodeURIComponent(id)}`, { method: 'DELETE' });
}

// ── Tags ──

export async function apiGetTags() {
  return request('/tags');
}

export async function apiCreateTag(data) {
  return request('/tags', { method: 'POST', body: data });
}

export async function apiUpdateTag(id, data) {
  return request(`/tags/${encodeURIComponent(id)}`, { method: 'PUT', body: data });
}

export async function apiDeleteTag(id) {
  return request(`/tags/${encodeURIComponent(id)}`, { method: 'DELETE' });
}

// ── Spaces ──

export async function apiGetSpaces() {
  return request('/spaces');
}

export async function apiGetSpace(id) {
  return request(`/spaces/${encodeURIComponent(id)}`);
}

export async function apiCreateSpace(data) {
  return request('/spaces', { method: 'POST', body: data });
}

export async function apiUpdateSpace(id, data) {
  return request(`/spaces/${encodeURIComponent(id)}`, { method: 'PUT', body: data });
}

export async function apiDeleteSpace(id) {
  return request(`/spaces/${encodeURIComponent(id)}`, { method: 'DELETE' });
}

export async function apiRegenerateSpaceLink(spaceId) {
  return request(`/spaces/${encodeURIComponent(spaceId)}/regenerate-link`, { method: 'POST' });
}

export async function apiUpdateSpacePreferences(spaceId, prefs) {
  return request(`/spaces/${encodeURIComponent(spaceId)}/preferences`, {
    method: 'POST',
    body: prefs,
  });
}

export async function apiGetSpacePosts(
  spaceId,
  { page = 0, tag = '', search = '', excludePinned = false } = {}
) {
  const params = new URLSearchParams();
  if (page) params.set('page', String(page));
  if (tag) params.set('tag', tag);
  if (search) params.set('search', search);
  if (excludePinned) params.set('exclude_pinned', '1');
  const qs = params.toString();
  return request(`/spaces/${encodeURIComponent(spaceId)}/posts${qs ? `?${qs}` : ''}`);
}

export async function apiGetSpaceCalendar(spaceId, year, { includeAll = false } = {}) {
  const params = new URLSearchParams({ year: String(year) });
  if (includeAll) params.set('includeAll', '1');
  return request(`/spaces/${encodeURIComponent(spaceId)}/calendar?${params.toString()}`);
}

export async function apiGetSpaceGallery(spaceId, { page = 0 } = {}) {
  const params = new URLSearchParams();
  if (page) params.set('page', String(page));
  const qs = params.toString();
  return request(`/spaces/${encodeURIComponent(spaceId)}/gallery${qs ? `?${qs}` : ''}`);
}

export async function apiMarkSpaceRead(spaceId) {
  return request(`/spaces/${encodeURIComponent(spaceId)}/read`, { method: 'POST' });
}

export async function apiLeaveSpace(spaceId) {
  return request(`/spaces/${encodeURIComponent(spaceId)}/leave`, { method: 'POST' });
}

export async function apiGetSpaceMembers(spaceId) {
  return request(`/spaces/${encodeURIComponent(spaceId)}/members`);
}

export async function apiAddSpaceMember(spaceId, username, role = 'reader') {
  return request(`/spaces/${encodeURIComponent(spaceId)}/members`, {
    method: 'POST',
    body: { username, role },
  });
}

export async function apiUpdateSpaceMemberRole(spaceId, username, role) {
  return request(
    `/spaces/${encodeURIComponent(spaceId)}/members/${encodeURIComponent(username)}`,
    {
      method: 'PUT',
      body: { role },
    }
  );
}

export async function apiRemoveSpaceMember(spaceId, username) {
  return request(
    `/spaces/${encodeURIComponent(spaceId)}/members/${encodeURIComponent(username)}`,
    { method: 'DELETE' }
  );
}

// ── Shared ──

export async function apiResolveShareLink(shareLink) {
  return request(`/shared/${encodeURIComponent(shareLink)}`);
}

export async function apiCheckSharedPost(shareLink, postId) {
  return request(
    `/shared/${encodeURIComponent(shareLink)}/post/${encodeURIComponent(postId)}`
  );
}

// ── People ──

export async function apiGetPeople() {
  return request('/people');
}

export async function apiGetPerson(username) {
  return request(`/people/${encodeURIComponent(username)}`);
}

export async function apiGetBlockedUsers() {
  return request('/people/blocked');
}

export async function apiBlockUser(username) {
  return request('/people/block', {
    method: 'POST',
    body: { username },
  });
}

export async function apiUnblockUser(username) {
  return request(`/people/block/${encodeURIComponent(username)}`, {
    method: 'DELETE',
  });
}

// ── Media (Images & Voice Memos) ──

export async function apiUploadMedia(file) {
  const formData = new FormData();
  formData.append('file', file);
  return request('/media', { method: 'POST', body: formData });
}

export async function apiUploadImage(file) {
  return apiUploadMedia(file);
}

// ── Data Export / Import ──

export async function apiExportData({ from = '', to = '' } = {}) {
  const params = new URLSearchParams();
  if (from) params.set('from', from);
  if (to) params.set('to', to);
  const qs = params.toString();
  return request(`/data/export${qs ? `?${qs}` : ''}`);
}

export async function apiImportData(data) {
  return request('/data/import', { method: 'POST', body: data });
}
