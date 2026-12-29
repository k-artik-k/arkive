import { Hono } from 'hono';
import { handle } from 'hono/cloudflare-pages';
import {
  ALLOWED_MEDIA_TYPES,
  PUBLISHED_AT_SQL,
  VALID_MOODS,
  computeAchievements,
  computeCalendarStats,
  extractOwnedMediaKeys,
  normalizeMimeType,
  normalizePostRow,
  parseIsoTimestampInput,
  parsePreferences,
  sanitizePreferences,
  shouldRequireSharedDeleteConsensus,
  validateDiaryDateTag,
  validateMood,
} from '../../api-lib/helpers.js';
import {
  SearchSyntaxError,
  astHasRegex,
  compileAstToSql,
  evalSearchAst,
  parseSearchQuery,
} from '../../api-lib/searchQuery.js';

const app = new Hono().basePath('/api');

const ALLOWED_ORIGINS = new Set([
  'https://localhost',
  'http://localhost',
  'http://localhost:5173',
  'http://127.0.0.1:8788',
  'http://127.0.0.1:8799',
  'https://arkive-3jb.pages.dev',
]);

function resolveAllowedOrigin(origin) {
  if (!origin) return null;
  if (ALLOWED_ORIGINS.has(origin)) return origin;
  if (/^https:\/\/[a-z0-9-]+\.arkive-3jb\.pages\.dev$/i.test(origin)) return origin;
  return null;
}

app.use('*', async (c, next) => {
  const origin = c.req.header('Origin') || '';
  const allowedOrigin = resolveAllowedOrigin(origin);
  if (c.req.method === 'OPTIONS') {
    const headers = new Headers({
      'Access-Control-Allow-Methods': 'GET, POST, PUT, PATCH, DELETE, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type, Authorization, X-Arkive-Client',
      'Access-Control-Max-Age': '86400',
    });
    if (allowedOrigin) {
      headers.set('Access-Control-Allow-Origin', allowedOrigin);
      headers.set('Access-Control-Allow-Credentials', 'true');
      headers.set('Vary', 'Origin');
    }
    return new Response(null, { status: 204, headers });
  }
  await next();
  try {
    c.res.headers.set('X-Content-Type-Options', 'nosniff');
    c.res.headers.set('X-Frame-Options', 'DENY');
    c.res.headers.set('Referrer-Policy', 'no-referrer');
    if (!c.res.headers.has('Cache-Control')) {
      c.res.headers.set('Cache-Control', 'no-store');
    }
    if (allowedOrigin) {
      c.res.headers.set('Access-Control-Allow-Origin', allowedOrigin);
      c.res.headers.set('Access-Control-Allow-Credentials', 'true');
      c.res.headers.append('Vary', 'Origin');
    }
  } catch {
    const cloned = new Response(c.res.body, c.res);
    cloned.headers.set('X-Content-Type-Options', 'nosniff');
    cloned.headers.set('X-Frame-Options', 'DENY');
    cloned.headers.set('Referrer-Policy', 'no-referrer');
    if (!cloned.headers.has('Cache-Control')) {
      cloned.headers.set('Cache-Control', 'no-store');
    }
    if (allowedOrigin) {
      cloned.headers.set('Access-Control-Allow-Origin', allowedOrigin);
      cloned.headers.set('Access-Control-Allow-Credentials', 'true');
      cloned.headers.append('Vary', 'Origin');
    }
    c.res = cloned;
  }
});

const PAGE_SIZE = 20;
const JWT_EXPIRY_SECONDS = 30 * 24 * 60 * 60; // 30 days
const PBKDF2_ITERATIONS = 100000;
const R2_MAX_IMAGE_BYTES = 5 * 1024 * 1024; // 5 MB
const D1_MAX_IMAGE_BYTES = 2 * 1024 * 1024; // 2 MB (chunked in D1 when > 200 KB)
const D1_CHUNK_BYTES = 200 * 1024;
const SESSION_COOKIE = 'arkive_session';
const RATE_LIMIT_WINDOW_SEC = 15 * 60; // 15 minutes
const RATE_LIMIT_MAX_ATTEMPTS = 10;
const TRASH_RETENTION_DAYS = 30;
const MAX_TEMPLATES_PER_USER = 30;

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const USERNAME_RE = /^[a-zA-Z0-9._-]{2,30}$/;
const HEX_COLOR_RE = /^#[0-9a-fA-F]{3,8}$/;

// ── Base64 & Crypto Helpers ──

function toBase64(bytes) {
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

function fromBase64(str) {
  const binary = atob(str);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

function toBase64Url(bytes) {
  return toBase64(bytes).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function fromBase64Url(str) {
  const padded = str.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((str.length + 3) % 4);
  return fromBase64(padded);
}

function constantTimeEqual(a, b) {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a[i] ^ b[i];
  }
  return diff === 0;
}

async function hashPassword(password) {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const keyMaterial = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(password),
    'PBKDF2',
    false,
    ['deriveBits']
  );
  const derivedBits = await crypto.subtle.deriveBits(
    { name: 'PBKDF2', salt, iterations: PBKDF2_ITERATIONS, hash: 'SHA-256' },
    keyMaterial,
    256
  );
  return `${toBase64(salt)}:${toBase64(new Uint8Array(derivedBits))}`;
}

async function verifyPassword(password, storedHash) {
  if (!storedHash || storedHash.startsWith('MIGRATION_LOCKED:')) {
    return false;
  }
  const parts = storedHash.split(':');
  if (parts.length !== 2) return false;

  const salt = fromBase64(parts[0]);
  const expected = fromBase64(parts[1]);

  const keyMaterial = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(password),
    'PBKDF2',
    false,
    ['deriveBits']
  );
  const derivedBits = await crypto.subtle.deriveBits(
    { name: 'PBKDF2', salt, iterations: PBKDF2_ITERATIONS, hash: 'SHA-256' },
    keyMaterial,
    256
  );
  return constantTimeEqual(new Uint8Array(derivedBits), expected);
}

async function getHmacKey(secret, usage) {
  return crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    [usage]
  );
}

async function signJwt(userId, secret, tokenVersion = 1) {
  const now = Math.floor(Date.now() / 1000);
  const header = toBase64Url(new TextEncoder().encode(JSON.stringify({ alg: 'HS256', typ: 'JWT' })));
  const payload = toBase64Url(
    new TextEncoder().encode(
      JSON.stringify({ sub: userId, ver: Number(tokenVersion) || 1, iat: now, exp: now + JWT_EXPIRY_SECONDS })
    )
  );
  const data = `${header}.${payload}`;
  const key = await getHmacKey(secret, 'sign');
  const sig = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(data));
  return `${data}.${toBase64Url(new Uint8Array(sig))}`;
}

async function verifyJwt(token, secret) {
  const parts = token.split('.');
  if (parts.length !== 3) return null;
  const [header, payloadB64, sigB64] = parts;
  const data = `${header}.${payloadB64}`;

  const key = await getHmacKey(secret, 'verify');
  const sigBytes = fromBase64Url(sigB64);
  const valid = await crypto.subtle.verify('HMAC', key, sigBytes, new TextEncoder().encode(data));
  if (!valid) return null;

  const payload = JSON.parse(new TextDecoder().decode(fromBase64Url(payloadB64)));
  const now = Math.floor(Date.now() / 1000);
  if (!payload.sub || typeof payload.exp !== 'number' || payload.exp <= now) {
    return null;
  }
  return { userId: payload.sub, ver: typeof payload.ver === 'number' ? payload.ver : 1 };
}

async function signRecoverToken(userId, secret) {
  const now = Math.floor(Date.now() / 1000);
  const payloadB64 = toBase64Url(
    new TextEncoder().encode(JSON.stringify({ sub: userId, purpose: 'recover', exp: now + 300 }))
  );
  const key = await getHmacKey(secret, 'sign');
  const sig = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(payloadB64));
  return `${payloadB64}.${toBase64Url(new Uint8Array(sig))}`;
}

async function signOAuthInitToken(userId, secret) {
  const now = Math.floor(Date.now() / 1000);
  const payloadB64 = toBase64Url(
    new TextEncoder().encode(JSON.stringify({ sub: userId, purpose: 'oauth_init', exp: now + 180 }))
  );
  const key = await getHmacKey(secret, 'sign');
  const sig = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(payloadB64));
  return `${payloadB64}.${toBase64Url(new Uint8Array(sig))}`;
}

async function verifyOAuthInitToken(token, secret) {
  if (!token || typeof token !== 'string') return null;
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [payloadB64, sigB64] = parts;
  const key = await getHmacKey(secret, 'verify');
  const valid = await crypto.subtle.verify(
    'HMAC',
    key,
    fromBase64Url(sigB64),
    new TextEncoder().encode(payloadB64)
  );
  if (!valid) return null;
  const payload = JSON.parse(new TextDecoder().decode(fromBase64Url(payloadB64)));
  const now = Math.floor(Date.now() / 1000);
  if (payload.purpose !== 'oauth_init' || !payload.sub || payload.exp <= now) return null;
  return payload.sub;
}

async function verifyRecoverToken(token, secret, expectedUserId) {
  if (!token || typeof token !== 'string') return false;
  const parts = token.split('.');
  if (parts.length !== 2) return false;
  const [payloadB64, sigB64] = parts;
  const key = await getHmacKey(secret, 'verify');
  const valid = await crypto.subtle.verify(
    'HMAC',
    key,
    fromBase64Url(sigB64),
    new TextEncoder().encode(payloadB64)
  );
  if (!valid) return false;
  const payload = JSON.parse(new TextDecoder().decode(fromBase64Url(payloadB64)));
  const now = Math.floor(Date.now() / 1000);
  return payload.purpose === 'recover' && payload.sub === expectedUserId && payload.exp > now;
}

async function deriveServerWrappingKey(secret, userId) {
  const hmacKey = await getHmacKey(secret, 'sign');
  const raw = await crypto.subtle.sign(
    'HMAC',
    hmacKey,
    new TextEncoder().encode(`arkive-recovery-wrap:${userId}`)
  );
  return crypto.subtle.importKey('raw', raw, { name: 'AES-GCM' }, false, ['encrypt', 'decrypt']);
}

async function ensureUserRecoveryKeys(env, db, userId) {
  const row = await db
    .prepare('SELECT recovery_public_key, recovery_private_key FROM profiles WHERE id = ?')
    .bind(userId)
    .first();
  if (row?.recovery_public_key && row?.recovery_private_key) {
    return {
      recoveryPublicKey: row.recovery_public_key,
      recoveryPrivateKey: row.recovery_private_key,
    };
  }

  const secret = env?.JWT_SECRET;
  if (!secret) return { recoveryPublicKey: null, recoveryPrivateKey: null };

  const keyPair = await crypto.subtle.generateKey(
    {
      name: 'RSA-OAEP',
      modulusLength: 2048,
      publicExponent: new Uint8Array([1, 0, 1]),
      hash: 'SHA-256',
    },
    true,
    ['encrypt', 'decrypt']
  );

  const spkiBuf = await crypto.subtle.exportKey('spki', keyPair.publicKey);
  const pkcs8Buf = await crypto.subtle.exportKey('pkcs8', keyPair.privateKey);
  const wrapKey = await deriveServerWrappingKey(secret, userId);
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const encryptedPriv = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, wrapKey, pkcs8Buf);

  const recoveryPublicKey = toBase64(new Uint8Array(spkiBuf));
  const recoveryPrivateKey = `v1:${toBase64(iv)}:${toBase64(new Uint8Array(encryptedPriv))}`;

  await db
    .prepare('UPDATE profiles SET recovery_public_key = ?, recovery_private_key = ? WHERE id = ?')
    .bind(recoveryPublicKey, recoveryPrivateKey, userId)
    .run();

  return { recoveryPublicKey, recoveryPrivateKey };
}

async function unwrapPostCekWithRecovery(secret, userId, encryptedPrivStr, wrappedCekB64) {
  const parts = (encryptedPrivStr || '').split(':');
  if (parts.length !== 3 || parts[0] !== 'v1') {
    throw new Error('Recovery key format invalid');
  }
  const wrapKey = await deriveServerWrappingKey(secret, userId);
  const iv = fromBase64(parts[1]);
  const cipherPriv = fromBase64(parts[2]);
  const pkcs8Buf = await crypto.subtle.decrypt({ name: 'AES-GCM', iv }, wrapKey, cipherPriv);
  const privateKey = await crypto.subtle.importKey(
    'pkcs8',
    pkcs8Buf,
    { name: 'RSA-OAEP', hash: 'SHA-256' },
    false,
    ['decrypt']
  );
  const cekBuf = await crypto.subtle.decrypt({ name: 'RSA-OAEP' }, privateKey, fromBase64(wrappedCekB64));
  return toBase64(new Uint8Array(cekBuf));
}

function normalizeRecoveryCode(code) {
  return String(code || '').trim().toUpperCase();
}

function generateRecoveryCode() {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  const chars = Array.from(bytes, (b) => alphabet[b % alphabet.length]).join('');
  return `ARK-${chars.slice(0, 4)}-${chars.slice(4, 8)}-${chars.slice(8, 12)}-${chars.slice(12, 16)}`;
}

function formatProfileForClient(profile, userRow = null) {
  if (!profile) return null;
  const passwordHash = userRow?.password_hash || '';
  const hasPassword = Boolean(
    passwordHash &&
      !passwordHash.startsWith('GOOGLE_OAUTH:') &&
      !passwordHash.startsWith('MIGRATION_LOCKED:')
  );
  return {
    id: profile.id,
    username: profile.username,
    display_name: profile.display_name,
    avatar_url: profile.avatar_url || null,
    created_at: profile.created_at,
    recovery_public_key: profile.recovery_public_key || null,
    has_recovery_code: Boolean(profile.recovery_code_hash),
    has_app_pin: Boolean(profile.app_pin_hash),
    preferences: parsePreferences(profile.preferences),
    ...(userRow ? { has_password: hasPassword } : {}),
  };
}

// ── Query & Formatting Helpers ──

function nowIso() {
  return new Date().toISOString();
}

function formatSpace(row) {
  if (!row) return null;
  return {
    id: row.id,
    user_id: row.user_id,
    name: row.name,
    icon: row.icon,
    tag_id: row.tag_id || null,
    show_in_menu: Boolean(row.show_in_menu),
    show_calendar:
      row.show_calendar === undefined || row.show_calendar === null ? true : Boolean(row.show_calendar),
    share_link: row.share_link,
    created_at: row.created_at,
    unread_count: Number(row.unread_count || 0),
    pending_delete_count: Number(row.pending_delete_count || 0),
    my_role: row.my_role || 'owner',
    hidden: Boolean(row.hidden),
    muted: Boolean(row.muted),
    ...(row.owner_username ? { owner_username: row.owner_username } : {}),
    ...(row.owner_display_name ? { owner_display_name: row.owner_display_name } : {}),
    ...(row.tag_name ? { tags: { name: row.tag_name } } : {}),
  };
}

async function attachSearchMetadata(db, rows) {
  if (!rows || rows.length === 0) return [];
  const postIds = rows.map((r) => r.id);
  const spaceIds = [...new Set(rows.map((r) => r.space_id).filter(Boolean))];

  const tagsByPost = new Map();
  for (let i = 0; i < postIds.length; i += 50) {
    const chunk = postIds.slice(i, i + 50);
    const ph = chunk.map(() => '?').join(',');
    const { results } = await db
      .prepare(
        `SELECT pt.post_id, t.name
         FROM post_tags pt
         JOIN tags t ON t.id = pt.tag_id
         WHERE pt.post_id IN (${ph})`
      )
      .bind(...chunk)
      .all();
    for (const r of results || []) {
      if (!tagsByPost.has(r.post_id)) tagsByPost.set(r.post_id, []);
      tagsByPost.get(r.post_id).push(r.name);
    }
  }

  const spaceNameMap = new Map();
  for (let i = 0; i < spaceIds.length; i += 50) {
    const chunk = spaceIds.slice(i, i + 50);
    const ph = chunk.map(() => '?').join(',');
    const { results } = await db
      .prepare(`SELECT id, name FROM spaces WHERE id IN (${ph})`)
      .bind(...chunk)
      .all();
    for (const s of results || []) {
      spaceNameMap.set(s.id, s.name);
    }
  }

  return rows.map((r) => ({
    row: r,
    tagNames: tagsByPost.get(r.id) || [],
    spaceName: r.space_id ? spaceNameMap.get(r.space_id) || '' : '',
  }));
}

async function executePostSearch(
  db,
  {
    baseWhere,
    baseParams = [],
    search = '',
    page = 0,
    pageSize = PAGE_SIZE,
    excludePinned = false,
    includePinnedSeparate = false,
  }
) {
  const now = nowIso();
  const ast = parseSearchQuery(search);
  const useJsEval = Boolean(ast && astHasRegex(ast));

  if (!useJsEval) {
    let filteredWhere = baseWhere;
    const filteredParams = [...baseParams];
    if (ast) {
      filteredWhere += ` AND (${compileAstToSql(ast, filteredParams, now)}) = 1`;
    }

    let totalCount = null;
    if (includePinnedSeparate) {
      const countRow = await db
        .prepare(`SELECT COUNT(*) AS total FROM posts WHERE ${filteredWhere}`)
        .bind(...filteredParams)
        .first();
      totalCount = Number(countRow?.total || 0);
    }

    let streamWhere = filteredWhere;
    const streamParams = [...filteredParams];
    if (excludePinned) {
      streamWhere += ' AND is_pinned = 0';
    }

    const sql = `SELECT * FROM posts WHERE ${streamWhere} ORDER BY ${PUBLISHED_AT_SQL} DESC LIMIT ? OFFSET ?`;
    const { results } = await db
      .prepare(sql)
      .bind(...streamParams, pageSize + 1, page * pageSize)
      .all();
    const rawRows = results || [];
    const hasMore = rawRows.length > pageSize;

    let pinnedRows = [];
    if (includePinnedSeparate && page === 0) {
      const pinnedRes = await db
        .prepare(`SELECT * FROM posts WHERE ${filteredWhere} AND is_pinned = 1 ORDER BY ${PUBLISHED_AT_SQL} DESC`)
        .bind(...filteredParams)
        .all();
      pinnedRows = pinnedRes.results || [];
    }

    return {
      rows: rawRows.slice(0, pageSize),
      hasMore,
      totalCount,
      pinnedRows,
    };
  }

  // Regex AST evaluation path: stream candidate rows ordered by published timestamp DESC
  const BATCH_SIZE = 200;
  const MAX_SCAN_ROWS = 2000;
  const neededForPage = (page + 1) * pageSize + 1;
  const allMatched = [];
  let offset = 0;

  while (offset < MAX_SCAN_ROWS) {
    const { results } = await db
      .prepare(`SELECT * FROM posts WHERE ${baseWhere} ORDER BY ${PUBLISHED_AT_SQL} DESC LIMIT ? OFFSET ?`)
      .bind(...baseParams, BATCH_SIZE, offset)
      .all();
    const batch = results || [];
    if (batch.length === 0) break;

    const annotated = await attachSearchMetadata(db, batch);
    for (const item of annotated) {
      if (evalSearchAst(ast, { ...item.row, tagNames: item.tagNames, spaceName: item.spaceName }, now)) {
        allMatched.push(item.row);
      }
    }

    offset += batch.length;
    if (batch.length < BATCH_SIZE) break;
    if (!includePinnedSeparate) {
      const streamCount = excludePinned ? allMatched.filter((r) => !r.is_pinned).length : allMatched.length;
      if (streamCount >= neededForPage) break;
    }
  }

  const streamList = excludePinned ? allMatched.filter((r) => !r.is_pinned) : allMatched;
  const start = page * pageSize;
  return {
    rows: streamList.slice(start, start + pageSize),
    hasMore: streamList.length > start + pageSize,
    totalCount: includePinnedSeparate ? allMatched.length : null,
    pinnedRows: includePinnedSeparate && page === 0 ? allMatched.filter((r) => r.is_pinned) : [],
  };
}

async function enrichPosts(db, rawPosts) {
  if (!rawPosts || rawPosts.length === 0) return [];

  const spaceIds = [...new Set(rawPosts.map((p) => p.space_id).filter(Boolean))];
  const authorIds = [
    ...new Set(rawPosts.flatMap((p) => [p.user_id, p.last_edited_by]).filter(Boolean)),
  ];
  const postIds = rawPosts.map((p) => p.id);

  const spaceMap = new Map();
  for (let i = 0; i < spaceIds.length; i += 50) {
    const chunk = spaceIds.slice(i, i + 50);
    const placeholders = chunk.map(() => '?').join(',');
    const { results } = await db
      .prepare(`SELECT id, name, icon, share_link, user_id FROM spaces WHERE id IN (${placeholders})`)
      .bind(...chunk)
      .all();
    for (const s of results || []) {
      spaceMap.set(s.id, s);
    }
  }

  const authorMap = new Map();
  for (let i = 0; i < authorIds.length; i += 50) {
    const chunk = authorIds.slice(i, i + 50);
    const placeholders = chunk.map(() => '?').join(',');
    const { results } = await db
      .prepare(`SELECT id, username, display_name, avatar_url FROM profiles WHERE id IN (${placeholders})`)
      .bind(...chunk)
      .all();
    for (const a of results || []) {
      authorMap.set(a.id, a);
    }
  }

  const tagsByPost = new Map();
  for (let i = 0; i < postIds.length; i += 50) {
    const chunk = postIds.slice(i, i + 50);
    const placeholders = chunk.map(() => '?').join(',');
    const { results } = await db
      .prepare(
        `SELECT pt.post_id, pt.tag_id, t.id AS tag_obj_id, t.name, t.pill_color, t.text_color
         FROM post_tags pt
         JOIN tags t ON t.id = pt.tag_id
         WHERE pt.post_id IN (${placeholders})
         ORDER BY t.name ASC`
      )
      .bind(...chunk)
      .all();
    for (const row of results || []) {
      if (!tagsByPost.has(row.post_id)) tagsByPost.set(row.post_id, []);
      tagsByPost.get(row.post_id).push({
        tag_id: row.tag_id,
        tags: {
          id: row.tag_obj_id,
          name: row.name,
          pill_color: row.pill_color,
          text_color: row.text_color,
        },
      });
    }
  }

  const currentTs = nowIso();
  return rawPosts.map((post) => normalizePostRow(post, spaceMap, tagsByPost, authorMap, currentTs));
}

async function getMyUsername(db, userId) {
  const row = await db.prepare('SELECT username FROM profiles WHERE id = ?').bind(userId).first();
  return row?.username || null;
}

async function getBlockedUserIdsSet(db, userId) {
  const set = new Set();
  if (!userId) return set;
  const { results } = await db
    .prepare('SELECT blocker_id, blocked_id FROM user_blocks WHERE blocker_id = ? OR blocked_id = ?')
    .bind(userId, userId)
    .all();
  for (const r of results || []) {
    if (r.blocker_id && r.blocker_id !== userId) set.add(r.blocker_id);
    if (r.blocked_id && r.blocked_id !== userId) set.add(r.blocked_id);
  }
  return set;
}

async function isUserBlockedBetween(db, userA, userB) {
  if (!userA || !userB || userA === userB) return false;
  const row = await db
    .prepare(
      'SELECT 1 FROM user_blocks WHERE (blocker_id = ? AND blocked_id = ?) OR (blocker_id = ? AND blocked_id = ?) LIMIT 1'
    )
    .bind(userA, userB, userB, userA)
    .first();
  return Boolean(row);
}

async function getSpaceAccess(db, space, userId) {
  if (!space) return { allowed: false, isOwner: false, role: null };
  if (space.user_id === userId) return { allowed: true, isOwner: true, role: 'owner' };
  if (await isUserBlockedBetween(db, space.user_id, userId)) {
    return { allowed: false, isOwner: false, role: null };
  }
  const username = await getMyUsername(db, userId);
  if (!username) return { allowed: false, isOwner: false, role: null };
  const membership = await db
    .prepare('SELECT id, role FROM space_members WHERE space_id = ? AND LOWER(member_username) = LOWER(?)')
    .bind(space.id, username)
    .first();
  if (!membership) return { allowed: false, isOwner: false, role: null };
  return {
    allowed: true,
    isOwner: false,
    role: membership.role === 'contributor' ? 'contributor' : 'reader',
  };
}

async function canAccessSpace(db, space, userId) {
  const access = await getSpaceAccess(db, space, userId);
  return access.allowed;
}

async function getPostCollaboratorFlags(db, post, space, userId, now = nowIso()) {
  const isAuthor = post.user_id === userId;
  const isTimeLocked = Boolean(post.unlock_at && post.unlock_at > now);
  const access = space
    ? await getSpaceAccess(db, space, userId)
    : { allowed: false, isOwner: false, role: null };

  let hasEditGrant = false;
  if (!isAuthor && post.space_id && access.allowed) {
    const grant = await db
      .prepare('SELECT 1 FROM post_editors WHERE post_id = ? AND user_id = ? LIMIT 1')
      .bind(post.id, userId)
      .first();
    hasEditGrant = Boolean(grant);
  }

  let blockedWithAuthor = false;
  if (!isAuthor && post.user_id) {
    blockedWithAuthor = await isUserBlockedBetween(db, post.user_id, userId);
  }

  const isPublishedShared = Boolean(
    post.space_id &&
      !post.deleted_at &&
      !post.is_draft &&
      (!post.scheduled_at || post.scheduled_at <= now) &&
      access.allowed &&
      !blockedWithAuthor
  );

  const canEdit = Boolean(
    !post.deleted_at &&
      (isAuthor ||
        (isPublishedShared &&
          !isTimeLocked &&
          !post.passphrase_hash &&
          (access.isOwner || access.role === 'contributor' || hasEditGrant)))
  );

  const canManageEditors = Boolean(post.space_id && !post.deleted_at && !post.is_draft && (isAuthor || access.isOwner));

  return {
    isAuthor,
    isOwner: access.isOwner,
    role: access.role,
    allowed: isAuthor || isPublishedShared,
    hasEditGrant,
    canEdit,
    canManageEditors,
  };
}

async function getSharedPostDeleteApprovers(db, post, space) {
  if (!post?.space_id || !space) return [];
  const candidateIds = new Set();
  if (space.user_id) candidateIds.add(space.user_id);
  if (post.user_id) candidateIds.add(post.user_id);

  const [{ results: memberProfiles }, { results: editorRows }] = await Promise.all([
    db
      .prepare(
        `SELECT p.id, p.username, p.display_name, p.avatar_url
         FROM space_members sm
         JOIN profiles p ON LOWER(p.username) = LOWER(sm.member_username)
         WHERE sm.space_id = ?`
      )
      .bind(space.id)
      .all(),
    db
      .prepare(
        `SELECT p.id, p.username, p.display_name, p.avatar_url
         FROM post_editors pe
         JOIN profiles p ON p.id = pe.user_id
         WHERE pe.post_id = ?`
      )
      .bind(post.id)
      .all(),
  ]);

  const ownerBlocks = await getBlockedUserIdsSet(db, space.user_id);
  const authorBlocks = post.user_id && post.user_id !== space.user_id ? await getBlockedUserIdsSet(db, post.user_id) : new Set();

  for (const row of [...(memberProfiles || []), ...(editorRows || [])]) {
    if (!row?.id) continue;
    if (ownerBlocks.has(row.id) || authorBlocks.has(row.id)) continue;
    candidateIds.add(row.id);
  }

  const ids = [...candidateIds];
  if (ids.length === 0) return [];
  const ph = ids.map(() => '?').join(',');
  const { results: profileRows } = await db
    .prepare(`SELECT id, username, display_name, avatar_url FROM profiles WHERE id IN (${ph}) ORDER BY username ASC`)
    .bind(...ids)
    .all();

  return (profileRows || []).map((p) => ({
    id: p.id,
    username: p.username,
    display_name: p.display_name || p.username,
    avatar_url: p.avatar_url || null,
  }));
}

async function formatDeleteRequest(db, reqRow, approvers, viewerId) {
  if (!reqRow) return null;
  const approverIds = new Set(approvers.map((a) => a.id));
  const { results: voteRows } = await db
    .prepare('SELECT user_id, decision, created_at FROM post_delete_votes WHERE request_id = ? ORDER BY created_at ASC')
    .bind(reqRow.id)
    .all();

  const voteMap = new Map();
  for (const v of voteRows || []) {
    if (approverIds.has(v.user_id)) {
      voteMap.set(v.user_id, v.decision);
    }
  }
  if (approverIds.has(reqRow.requested_by) && !voteMap.has(reqRow.requested_by)) {
    voteMap.set(reqRow.requested_by, 'approve');
  }

  const requester = approvers.find((a) => a.id === reqRow.requested_by) || null;
  const approvedUsers = approvers.filter((a) => voteMap.get(a.id) === 'approve');
  const pendingUsers = approvers.filter((a) => voteMap.get(a.id) !== 'approve');
  const myVote = voteMap.get(viewerId) || null;

  return {
    id: reqRow.id,
    post_id: reqRow.post_id,
    space_id: reqRow.space_id,
    requested_by: reqRow.requested_by,
    requester,
    status: reqRow.status,
    created_at: reqRow.created_at,
    resolved_at: reqRow.resolved_at || null,
    required_count: approvers.length,
    approved_count: approvedUsers.length,
    approved_users: approvedUsers,
    pending_users: pendingUsers,
    my_vote: myVote,
    can_vote: reqRow.status === 'pending' && approverIds.has(viewerId),
    can_cancel: reqRow.status === 'pending' && reqRow.requested_by === viewerId,
  };
}

async function getActiveDeleteRequestForPost(db, post, space, viewerId) {
  if (!post?.id || !space?.id) return null;
  const reqRow = await db
    .prepare("SELECT * FROM post_delete_requests WHERE post_id = ? AND status = 'pending' ORDER BY created_at DESC LIMIT 1")
    .bind(post.id)
    .first();
  if (!reqRow) return null;
  const approvers = await getSharedPostDeleteApprovers(db, post, space);
  return formatDeleteRequest(db, reqRow, approvers, viewerId);
}

const CANONICAL_REACTION_MAP = {
  '\u2764\uFE0F': 'heart',
  '\u2764': 'heart',
  '\uD83D\uDC4F': 'clap',
  '\uD83D\uDE0A': 'smile',
  '\uD83D\uDCA1': 'insight',
  '\uD83D\uDD16': 'bookmark',
  '\uD83C\uDF1F': 'star',
  spark: 'star',
  leaf: 'smile',
  light: 'insight',
};

function canonicalizeReactionKey(raw) {
  const cleaned = typeof raw === 'string' ? raw.trim() : '';
  if (!cleaned) return '';
  return CANONICAL_REACTION_MAP[cleaned] || cleaned.toLowerCase();
}

async function logActivity(db, userId, action, detail = '') {
  try {
    await db
      .prepare('INSERT INTO activity_logs (id, user_id, action, detail, created_at) VALUES (?, ?, ?, ?, ?)')
      .bind(crypto.randomUUID(), userId, action, String(detail || '').slice(0, 240), nowIso())
      .run();
  } catch {
    // non-fatal activity audit logging
  }
}

function isSafeAvatarUrl(url) {
  if (url === null || url === undefined || url === '') return true;
  if (typeof url !== 'string') return false;
  return url.startsWith('/api/images/serve/') || /^https?:\/\//i.test(url);
}

async function cleanupUnusedOwnedImage(env, db, userId, imageUrl) {
  if (!imageUrl || typeof imageUrl !== 'string') return;
  const prefix = `/api/images/serve/${userId}/`;
  if (!imageUrl.startsWith(prefix)) return;
  const key = imageUrl.slice('/api/images/serve/'.length);
  if (!key) return;

  const [usedInPost, usedInProfile] = await Promise.all([
    db.prepare('SELECT id FROM posts WHERE user_id = ? AND instr(body, ?) > 0 LIMIT 1').bind(userId, imageUrl).first(),
    db.prepare('SELECT id FROM profiles WHERE id = ? AND avatar_url = ? LIMIT 1').bind(userId, imageUrl).first(),
  ]);

  if (usedInPost || usedInProfile) return;

  if (env.IMAGES) {
    try {
      await env.IMAGES.delete(key);
    } catch {
      // ignore R2 delete error
    }
  }
  await db.prepare('DELETE FROM media WHERE key = ? AND user_id = ?').bind(key, userId).run();
}

async function purgeExpiredTrash(env, db, userId) {
  const cutoff = new Date(Date.now() - TRASH_RETENTION_DAYS * 86400000).toISOString();
  const { results } = await db
    .prepare('SELECT id, body FROM posts WHERE user_id = ? AND deleted_at IS NOT NULL AND deleted_at <= ?')
    .bind(userId, cutoff)
    .all();
  const expired = results || [];
  if (expired.length === 0) return;

  await db
    .prepare('DELETE FROM posts WHERE user_id = ? AND deleted_at IS NOT NULL AND deleted_at <= ?')
    .bind(userId, cutoff)
    .run();

  const keysToCheck = new Set();
  for (const row of expired) {
    for (const k of extractOwnedMediaKeys(row.body, userId)) {
      keysToCheck.add(k);
    }
  }
  for (const key of keysToCheck) {
    await cleanupUnusedOwnedImage(env, db, userId, `/api/images/serve/${key}`);
  }
}

// ── Env & Auth Middleware ──

app.use('*', async (c, next) => {
  if (!c.env?.DB) {
    return c.json({ error: 'Database binding (DB) is not configured.' }, 500);
  }
  await next();
});

function buildSessionCookie(token, isHttps, maxAge = JWT_EXPIRY_SECONDS) {
  const parts = [
    `${SESSION_COOKIE}=${encodeURIComponent(token)}`,
    'Path=/',
    'HttpOnly',
    'SameSite=Lax',
    `Max-Age=${maxAge}`,
  ];
  if (isHttps) parts.push('Secure');
  return parts.join('; ');
}

function getClientIp(c) {
  return (
    c.req.header('CF-Connecting-IP') ||
    (c.req.header('x-forwarded-for') || '').split(',')[0].trim() ||
    'local'
  );
}

async function checkAuthRateLimit(db, action, ip) {
  const key = `${action}:${ip}`;
  const now = Math.floor(Date.now() / 1000);
  try {
    await db
      .prepare('DELETE FROM auth_rate_limits WHERE blocked_until <= ? AND ? - window_start > ?')
      .bind(now, now, RATE_LIMIT_WINDOW_SEC * 4)
      .run();

    const row = await db.prepare('SELECT * FROM auth_rate_limits WHERE key = ?').bind(key).first();
    if (!row) {
      await db
        .prepare('INSERT INTO auth_rate_limits (key, attempts, window_start, blocked_until) VALUES (?, 1, ?, 0)')
        .bind(key, now)
        .run();
      return { allowed: true };
    }
    if (row.blocked_until > now) {
      return { allowed: false, retryAfter: row.blocked_until - now };
    }
    if (now - row.window_start > RATE_LIMIT_WINDOW_SEC) {
      await db
        .prepare('UPDATE auth_rate_limits SET attempts = 1, window_start = ?, blocked_until = 0 WHERE key = ?')
        .bind(now, key)
        .run();
      return { allowed: true };
    }
    const nextAttempts = row.attempts + 1;
    const blockedUntil = nextAttempts > RATE_LIMIT_MAX_ATTEMPTS ? now + RATE_LIMIT_WINDOW_SEC : 0;
    await db
      .prepare('UPDATE auth_rate_limits SET attempts = ?, blocked_until = ? WHERE key = ?')
      .bind(nextAttempts, blockedUntil, key)
      .run();
    return blockedUntil > now ? { allowed: false, retryAfter: RATE_LIMIT_WINDOW_SEC } : { allowed: true };
  } catch {
    return { allowed: true };
  }
}

async function clearAuthRateLimit(db, action, ip) {
  try {
    await db.prepare('DELETE FROM auth_rate_limits WHERE key = ?').bind(`${action}:${ip}`).run();
  } catch {
    // non-fatal
  }
}

async function requireAuth(c, next) {
  const secret = c.env?.JWT_SECRET;
  if (!secret) {
    return c.json({ error: 'Server misconfigured: JWT_SECRET secret is not set.' }, 500);
  }

  const cookies = parseCookies(c.req.header('Cookie') || '');
  let token = cookies[SESSION_COOKIE] || '';
  if (!token) {
    const authHeader = c.req.header('Authorization') || '';
    if (authHeader.startsWith('Bearer ')) {
      token = authHeader.slice(7).trim();
    }
  }

  if (!token) {
    return c.json({ error: 'Authentication required' }, 401);
  }
  const verified = await verifyJwt(token, secret).catch(() => null);
  if (!verified?.userId) {
    return c.json({ error: 'Invalid or expired session' }, 401);
  }
  const userRow = await c.env.DB.prepare('SELECT id, token_version FROM users WHERE id = ?')
    .bind(verified.userId)
    .first();
  if (!userRow || (Number(userRow.token_version) || 1) !== verified.ver) {
    return c.json({ error: 'Session expired or signed out from another device' }, 401);
  }
  c.set('userId', userRow.id);
  c.set('tokenVersion', Number(userRow.token_version) || 1);
  await next();
}

// ── Public Media Serving Route (unguessable UUID keys + Range support) ──

function parseByteRange(rangeHeader, totalLength) {
  if (!rangeHeader || !rangeHeader.startsWith('bytes=')) return null;
  const [startRaw, endRaw] = rangeHeader.replace('bytes=', '').split(',')[0].trim().split('-');
  if (!startRaw && !endRaw) return null;
  let start = startRaw ? parseInt(startRaw, 10) : 0;
  let end = endRaw ? parseInt(endRaw, 10) : totalLength - 1;
  if (!startRaw && endRaw) {
    const suffix = parseInt(endRaw, 10);
    if (Number.isNaN(suffix)) return null;
    start = Math.max(0, totalLength - suffix);
    end = totalLength - 1;
  }
  if (Number.isNaN(start) || Number.isNaN(end) || start < 0 || start >= totalLength || end < start) {
    return { invalid: true };
  }
  end = Math.min(end, totalLength - 1);
  return { start, end };
}

app.get('/images/serve/*', async (c) => {
  const key = decodeURIComponent(c.req.path.replace(/^\/api\/images\/serve\//, ''));
  if (!key || key.includes('..')) {
    return c.json({ error: 'Invalid media path' }, 400);
  }

  const rangeHeader = c.req.header('Range') || '';

  if (c.env.IMAGES) {
    const obj = await c.env.IMAGES.get(key);
    if (obj) {
      const contentType = obj.httpMetadata?.contentType || 'application/octet-stream';
      const total = obj.size;
      const parsedRange = parseByteRange(rangeHeader, total);
      if (parsedRange?.invalid) {
        return new Response(null, { status: 416, headers: { 'Content-Range': `bytes */${total}` } });
      }
      if (parsedRange) {
        const sliced = await c.env.IMAGES.get(key, {
          range: { offset: parsedRange.start, length: parsedRange.end - parsedRange.start + 1 },
        });
        return new Response(sliced?.body || obj.body, {
          status: 206,
          headers: {
            'Content-Type': contentType,
            'Content-Range': `bytes ${parsedRange.start}-${parsedRange.end}/${total}`,
            'Content-Length': String(parsedRange.end - parsedRange.start + 1),
            'Accept-Ranges': 'bytes',
            'X-Content-Type-Options': 'nosniff',
            'Content-Security-Policy': "default-src 'none'; sandbox",
            'Cross-Origin-Resource-Policy': 'cross-origin',
            'Cache-Control': 'private, max-age=86400',
          },
        });
      }
      return new Response(obj.body, {
        headers: {
          'Content-Type': contentType,
          'Content-Length': String(total),
          'Accept-Ranges': 'bytes',
          'X-Content-Type-Options': 'nosniff',
          'Content-Security-Policy': "default-src 'none'; sandbox",
          'Cross-Origin-Resource-Policy': 'cross-origin',
          'Cache-Control': 'private, max-age=86400',
        },
      });
    }
  }

  const row = await c.env.DB.prepare('SELECT content_type, data FROM media WHERE key = ?')
    .bind(key)
    .first();

  if (!row) {
    return c.json({ error: 'Media not found' }, 404);
  }

  let bytes = row.data instanceof ArrayBuffer ? new Uint8Array(row.data) : new Uint8Array(row.data || []);

  if (bytes.byteLength === 0) {
    const { results: chunks } = await c.env.DB.prepare(
      'SELECT data FROM media_chunks WHERE key = ? ORDER BY idx ASC'
    )
      .bind(key)
      .all();
    if (!chunks || chunks.length === 0) {
      return c.json({ error: 'Media not found' }, 404);
    }
    const parts = chunks.map((ch) =>
      ch.data instanceof ArrayBuffer ? new Uint8Array(ch.data) : new Uint8Array(ch.data)
    );
    const total = parts.reduce((sum, p) => sum + p.byteLength, 0);
    bytes = new Uint8Array(total);
    let offset = 0;
    for (const p of parts) {
      bytes.set(p, offset);
      offset += p.byteLength;
    }
  }

  const parsedRange = parseByteRange(rangeHeader, bytes.byteLength);
  if (parsedRange?.invalid) {
    return new Response(null, { status: 416, headers: { 'Content-Range': `bytes */${bytes.byteLength}` } });
  }
  if (parsedRange) {
    const slice = bytes.subarray(parsedRange.start, parsedRange.end + 1);
    return new Response(slice, {
      status: 206,
      headers: {
        'Content-Type': row.content_type,
        'Content-Range': `bytes ${parsedRange.start}-${parsedRange.end}/${bytes.byteLength}`,
        'Content-Length': String(slice.byteLength),
        'Accept-Ranges': 'bytes',
        'X-Content-Type-Options': 'nosniff',
        'Content-Security-Policy': "default-src 'none'; sandbox",
        'Cross-Origin-Resource-Policy': 'cross-origin',
        'Cache-Control': 'private, max-age=86400',
      },
    });
  }

  return new Response(bytes, {
    headers: {
      'Content-Type': row.content_type,
      'Content-Length': String(bytes.byteLength),
      'Accept-Ranges': 'bytes',
      'X-Content-Type-Options': 'nosniff',
      'Content-Security-Policy': "default-src 'none'; sandbox",
      'Cross-Origin-Resource-Policy': 'cross-origin',
      'Cache-Control': 'private, max-age=86400',
    },
  });
});

// ── Auth Routes ──

app.post('/auth/register', async (c) => {
  const secret = c.env?.JWT_SECRET;
  if (!secret) {
    return c.json({ error: 'Server misconfigured: JWT_SECRET secret is not set.' }, 500);
  }

  const body = await c.req.json().catch(() => ({}));
  const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
  const password = typeof body.password === 'string' ? body.password : '';
  const username = typeof body.username === 'string' ? body.username.trim() : '';

  if (!EMAIL_RE.test(email)) {
    return c.json({ error: 'Enter a valid email address' }, 400);
  }
  if (!USERNAME_RE.test(username)) {
    return c.json(
      { error: 'Username must be 2-30 characters using letters, numbers, dots, underscores, or hyphens' },
      400
    );
  }
  if (password.length < 6 || password.length > 128) {
    return c.json({ error: 'Password must be between 6 and 128 characters' }, 400);
  }

  const db = c.env.DB;
  const ip = getClientIp(c);
  const rate = await checkAuthRateLimit(db, 'register', ip);
  if (!rate.allowed) {
    return c.json({ error: 'Too many signup attempts. Try again in a few minutes.' }, 429);
  }

  const existingEmail = await db.prepare('SELECT id FROM users WHERE LOWER(email) = LOWER(?)').bind(email).first();
  if (existingEmail) {
    return c.json({ error: 'An account with this email already exists' }, 409);
  }

  const existingUsername = await db
    .prepare('SELECT id FROM profiles WHERE LOWER(username) = LOWER(?)')
    .bind(username)
    .first();
  if (existingUsername) {
    return c.json({ error: 'Username is already taken' }, 409);
  }

  const userId = crypto.randomUUID();
  const createdAt = nowIso();
  const passwordHash = await hashPassword(password);

  await db.batch([
    db
      .prepare('INSERT INTO users (id, email, password_hash, created_at) VALUES (?, ?, ?, ?)')
      .bind(userId, email, passwordHash, createdAt),
    db
      .prepare('INSERT INTO profiles (id, username, display_name, avatar_url, created_at) VALUES (?, ?, ?, ?, ?)')
      .bind(userId, username, username, null, createdAt),
  ]);

  const { recoveryPublicKey } = await ensureUserRecoveryKeys(c.env, db, userId);
  const token = await signJwt(userId, secret, 1);
  await logActivity(db, userId, 'register', 'Account created');
  const isHttps = new URL(c.req.url).protocol === 'https:';
  c.header('Set-Cookie', buildSessionCookie(token, isHttps));
  const includeToken = c.req.header('X-Arkive-Client') === 'mobile';
  return c.json(
    {
      user: { id: userId, email },
      profile: formatProfileForClient(
        {
          id: userId,
          username,
          display_name: username,
          avatar_url: null,
          created_at: createdAt,
          recovery_public_key: recoveryPublicKey,
          recovery_code_hash: null,
          preferences: '{}',
          app_pin_hash: null,
        },
        { password_hash: passwordHash }
      ),
      ...(includeToken ? { token } : {}),
    },
    201
  );
});

app.post('/auth/login', async (c) => {
  const secret = c.env?.JWT_SECRET;
  if (!secret) {
    return c.json({ error: 'Server misconfigured: JWT_SECRET secret is not set.' }, 500);
  }

  const body = await c.req.json().catch(() => ({}));
  const rawIdentifier =
    typeof body.identifier === 'string'
      ? body.identifier
      : typeof body.email === 'string'
        ? body.email
        : '';
  const identifier = rawIdentifier.trim();
  const password = typeof body.password === 'string' ? body.password : '';

  if (!identifier || !password) {
    return c.json({ error: 'Username or email and password are required' }, 400);
  }

  const db = c.env.DB;
  const ip = getClientIp(c);
  const rate = await checkAuthRateLimit(db, 'login', ip);
  if (!rate.allowed) {
    return c.json({ error: 'Too many sign-in attempts. Try again in a few minutes.' }, 429);
  }

  const userRow = await db
    .prepare(
      `SELECT u.*
       FROM users u
       LEFT JOIN profiles p ON p.id = u.id
       WHERE LOWER(u.email) = LOWER(?) OR LOWER(p.username) = LOWER(?)
       LIMIT 1`
    )
    .bind(identifier, identifier)
    .first();
  if (!userRow) {
    return c.json({ error: 'Invalid username, email, or password' }, 401);
  }

  if (userRow.password_hash?.startsWith('MIGRATION_LOCKED:')) {
    return c.json(
      { error: 'This migrated account needs a password set via scripts/reset-password.mjs (or sign in with Google).' },
      403
    );
  }
  if (userRow.password_hash?.startsWith('GOOGLE_OAUTH:')) {
    return c.json(
      { error: 'This account uses Google Sign-In. Continue with Google, or set a password in Profile settings.' },
      401
    );
  }

  const valid = await verifyPassword(password, userRow.password_hash);
  if (!valid) {
    return c.json({ error: 'Invalid username, email, or password' }, 401);
  }

  await clearAuthRateLimit(db, 'login', ip);
  await ensureUserRecoveryKeys(c.env, db, userRow.id);
  const profile = await db.prepare('SELECT * FROM profiles WHERE id = ?').bind(userRow.id).first();
  const token = await signJwt(userRow.id, secret, Number(userRow.token_version) || 1);
  await logActivity(db, userRow.id, 'login', 'Signed in with password');
  const isHttps = new URL(c.req.url).protocol === 'https:';
  c.header('Set-Cookie', buildSessionCookie(token, isHttps));
  const includeToken = c.req.header('X-Arkive-Client') === 'mobile';

  return c.json({
    user: { id: userRow.id, email: userRow.email },
    profile: formatProfileForClient(profile, userRow),
    ...(includeToken ? { token } : {}),
  });
});

app.post('/auth/logout', async (c) => {
  const isHttps = new URL(c.req.url).protocol === 'https:';
  c.header('Set-Cookie', buildSessionCookie('', isHttps, 0));
  return c.json({ ok: true });
});

app.post('/auth/logout-all', requireAuth, async (c) => {
  const userId = c.get('userId');
  const db = c.env.DB;
  const secret = c.env?.JWT_SECRET;
  const body = await c.req.json().catch(() => ({}));
  const includeCurrent = Boolean(body?.include_current ?? body?.includeCurrent);

  await db
    .prepare('UPDATE users SET token_version = COALESCE(token_version, 1) + 1 WHERE id = ?')
    .bind(userId)
    .run();

  const updatedUser = await db.prepare('SELECT token_version FROM users WHERE id = ?').bind(userId).first();
  const nextVersion = Number(updatedUser?.token_version) || 2;
  await logActivity(
    db,
    userId,
    'logout_all',
    includeCurrent ? 'Signed out all devices' : 'Signed out all other devices'
  );

  const isHttps = new URL(c.req.url).protocol === 'https:';
  const includeToken = c.req.header('X-Arkive-Client') === 'mobile';
  let refreshedToken = null;
  if (includeCurrent || !secret) {
    c.header('Set-Cookie', buildSessionCookie('', isHttps, 0));
  } else {
    refreshedToken = await signJwt(userId, secret, nextVersion);
    c.header('Set-Cookie', buildSessionCookie(refreshedToken, isHttps));
  }
  return c.json({
    ok: true,
    token_version: nextVersion,
    signed_out_current: includeCurrent,
    ...(includeToken && refreshedToken ? { token: refreshedToken } : {}),
  });
});

function sanitizeRedirect(raw) {
  if (typeof raw !== 'string') return '/';
  return raw.startsWith('/') && !raw.startsWith('//') ? raw : '/';
}

function parseCookies(cookieHeader = '') {
  const cookies = {};
  for (const part of cookieHeader.split(';')) {
    const idx = part.indexOf('=');
    if (idx === -1) continue;
    const name = part.slice(0, idx).trim();
    const val = part.slice(idx + 1).trim();
    if (name) cookies[name] = decodeURIComponent(val);
  }
  return cookies;
}

async function signOAuthState(payloadObj, secret) {
  const payloadB64 = toBase64Url(new TextEncoder().encode(JSON.stringify(payloadObj)));
  const key = await getHmacKey(secret, 'sign');
  const sig = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(payloadB64));
  return `${payloadB64}.${toBase64Url(new Uint8Array(sig))}`;
}

async function verifyOAuthState(cookieValue, secret) {
  if (!cookieValue) return null;
  const parts = cookieValue.split('.');
  if (parts.length !== 2) return null;
  const [payloadB64, sigB64] = parts;
  const key = await getHmacKey(secret, 'verify');
  const valid = await crypto.subtle.verify(
    'HMAC',
    key,
    fromBase64Url(sigB64),
    new TextEncoder().encode(payloadB64)
  );
  if (!valid) return null;
  const payload = JSON.parse(new TextDecoder().decode(fromBase64Url(payloadB64)));
  if (!payload.state || !payload.codeVerifier || payload.exp <= Math.floor(Date.now() / 1000)) {
    return null;
  }
  return payload;
}

function buildOAuthCookie(value, isHttps, maxAge = 600) {
  const parts = [
    `arkive_oauth=${encodeURIComponent(value)}`,
    'Path=/api/auth/google',
    'HttpOnly',
    'SameSite=Lax',
    `Max-Age=${maxAge}`,
  ];
  if (isHttps) parts.push('Secure');
  return parts.join('; ');
}

function redirectWithOAuthError(origin, message, clearCookieHeader = null, mobile = false) {
  const targetLocation = mobile
    ? `arkive://auth-callback?error=${encodeURIComponent(message)}`
    : `${origin}/login?error=${encodeURIComponent(message)}`;
  const headers = new Headers({
    Location: targetLocation,
  });
  if (clearCookieHeader) headers.append('Set-Cookie', clearCookieHeader);
  return new Response(null, { status: 302, headers });
}

app.post('/auth/google/mobile-url', requireAuth, async (c) => {
  const secret = c.env?.JWT_SECRET;
  if (!secret) {
    return c.json({ error: 'Server misconfigured: JWT_SECRET secret is not set.' }, 500);
  }
  const userId = c.get('userId');
  const body = await c.req.json().catch(() => ({}));
  const redirectPath = sanitizeRedirect(body.redirect || '/');
  const mode = body.mode === 'recover' ? 'recover' : 'login';
  const initToken = await signOAuthInitToken(userId, secret);
  const reqOrigin = new URL(c.req.url).origin;
  const params = new URLSearchParams({
    redirect: redirectPath,
    client: 'mobile',
  });
  if (mode !== 'login') params.set('mode', mode);
  if (mode === 'recover') params.set('init_token', initToken);
  return c.json({ url: `${reqOrigin}/api/auth/google?${params.toString()}` });
});

app.get('/auth/google', async (c) => {
  const reqUrl = new URL(c.req.url);
  const origin = reqUrl.origin;
  const isHttps = reqUrl.protocol === 'https:';
  const isMobile = c.req.query('client') === 'mobile';
  const clientId = c.env?.GOOGLE_CLIENT_ID;
  const clientSecret = c.env?.GOOGLE_CLIENT_SECRET;
  const jwtSecret = c.env?.JWT_SECRET;

  if (!clientId || !clientSecret || !jwtSecret) {
    return redirectWithOAuthError(
      origin,
      'Google sign-in is not configured yet. Add GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET in Cloudflare Pages secrets.',
      null,
      isMobile
    );
  }

  const redirectPath = sanitizeRedirect(c.req.query('redirect') || '/');
  const mode = c.req.query('mode') === 'recover' ? 'recover' : 'login';
  const initToken = c.req.query('init_token') || '';
  const expectedUserId =
    mode === 'recover' && initToken ? await verifyOAuthInitToken(initToken, jwtSecret).catch(() => null) : null;
  const state = toBase64Url(crypto.getRandomValues(new Uint8Array(16)));
  const codeVerifier = toBase64Url(crypto.getRandomValues(new Uint8Array(32)));
  const challengeBuf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(codeVerifier));
  const codeChallenge = toBase64Url(new Uint8Array(challengeBuf));

  const signedState = await signOAuthState(
    {
      state,
      codeVerifier,
      redirect: redirectPath,
      mode,
      mobile: isMobile,
      expectedUserId,
      exp: Math.floor(Date.now() / 1000) + 600,
    },
    jwtSecret
  );

  const authUrl = new URL('https://accounts.google.com/o/oauth2/v2/auth');
  authUrl.searchParams.set('client_id', clientId);
  authUrl.searchParams.set('redirect_uri', `${origin}/api/auth/google/callback`);
  authUrl.searchParams.set('response_type', 'code');
  authUrl.searchParams.set('scope', 'openid email profile');
  authUrl.searchParams.set('state', state);
  authUrl.searchParams.set('code_challenge', codeChallenge);
  authUrl.searchParams.set('code_challenge_method', 'S256');
  authUrl.searchParams.set('prompt', 'select_account');

  return new Response(null, {
    status: 302,
    headers: {
      Location: authUrl.toString(),
      'Set-Cookie': buildOAuthCookie(signedState, isHttps, 600),
    },
  });
});

app.get('/auth/google/callback', async (c) => {
  const reqUrl = new URL(c.req.url);
  const origin = reqUrl.origin;
  const isHttps = reqUrl.protocol === 'https:';
  const clearCookie = buildOAuthCookie('', isHttps, 0);

  const cookies = parseCookies(c.req.header('Cookie') || '');
  const stateData = await verifyOAuthState(cookies.arkive_oauth, c.env?.JWT_SECRET).catch(() => null);
  const isMobile = Boolean(stateData?.mobile);

  const oauthError = c.req.query('error');
  if (oauthError) {
    return redirectWithOAuthError(origin, 'Google sign-in was cancelled.', clearCookie, isMobile);
  }

  const clientId = c.env?.GOOGLE_CLIENT_ID;
  const clientSecret = c.env?.GOOGLE_CLIENT_SECRET;
  const jwtSecret = c.env?.JWT_SECRET;
  if (!clientId || !clientSecret || !jwtSecret) {
    return redirectWithOAuthError(origin, 'Google sign-in is not configured on the server.', clearCookie, isMobile);
  }

  const returnedState = c.req.query('state') || '';
  const code = c.req.query('code') || '';

  if (
    !stateData ||
    !code ||
    !constantTimeEqual(new TextEncoder().encode(stateData.state), new TextEncoder().encode(returnedState))
  ) {
    return redirectWithOAuthError(origin, 'Google sign-in session expired. Please try again.', clearCookie, isMobile);
  }

  const tokenRes = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      code,
      client_id: clientId,
      client_secret: clientSecret,
      redirect_uri: `${origin}/api/auth/google/callback`,
      grant_type: 'authorization_code',
      code_verifier: stateData.codeVerifier,
    }),
  });

  if (!tokenRes.ok) {
    return redirectWithOAuthError(origin, 'Could not complete Google sign-in.', clearCookie, isMobile);
  }

  const tokenData = await tokenRes.json().catch(() => null);
  if (!tokenData?.access_token) {
    return redirectWithOAuthError(origin, 'Could not complete Google sign-in.', clearCookie, isMobile);
  }

  const userInfoRes = await fetch('https://openidconnect.googleapis.com/v1/userinfo', {
    headers: { Authorization: `Bearer ${tokenData.access_token}` },
  });
  if (!userInfoRes.ok) {
    return redirectWithOAuthError(origin, 'Could not verify your Google profile.', clearCookie, isMobile);
  }

  const userInfo = await userInfoRes.json().catch(() => null);
  const email = typeof userInfo?.email === 'string' ? userInfo.email.trim().toLowerCase() : '';
  if (!email || !userInfo?.email_verified) {
    return redirectWithOAuthError(origin, 'A verified Google email address is required.', clearCookie, isMobile);
  }

  const db = c.env.DB;
  let userRow = await db
    .prepare('SELECT id, email, token_version FROM users WHERE LOWER(email) = LOWER(?)')
    .bind(email)
    .first();
  let userId = userRow?.id;

  if (stateData.mode === 'recover') {
    const reqCookies = parseCookies(c.req.header('Cookie') || '');
    const sessionToken = reqCookies[SESSION_COOKIE] || '';
    const sessionPayload = sessionToken ? await verifyJwt(sessionToken, jwtSecret).catch(() => null) : null;
    const expectedRecoverUserId = stateData.expectedUserId || sessionPayload?.userId || null;
    const targetRedirect = sanitizeRedirect(stateData.redirect);
    if (!expectedRecoverUserId || !userId || expectedRecoverUserId !== userId) {
      if (isMobile) {
        return new Response(null, {
          status: 302,
          headers: {
            Location: `arkive://auth-callback?redirect=${encodeURIComponent(targetRedirect)}&recover_error=${encodeURIComponent('Sign in with the Google account that owns this diary.')}`,
            'Set-Cookie': clearCookie,
          },
        });
      }
      const sep = targetRedirect.includes('?') ? '&' : '?';
      return new Response(null, {
        status: 302,
        headers: {
          Location: `${origin}${targetRedirect}${sep}recover_error=${encodeURIComponent('Sign in with the Google account that owns this diary.')}`,
          'Set-Cookie': clearCookie,
        },
      });
    }

    const recoverToken = await signRecoverToken(userId, jwtSecret);
    if (isMobile) {
      return new Response(null, {
        status: 302,
        headers: {
          Location: `arkive://auth-callback?redirect=${encodeURIComponent(targetRedirect)}&recover_token=${encodeURIComponent(recoverToken)}`,
          'Set-Cookie': clearCookie,
        },
      });
    }
    const sep = targetRedirect.includes('?') ? '&' : '?';
    return new Response(null, {
      status: 302,
      headers: {
        Location: `${origin}${targetRedirect}${sep}recover_token=${encodeURIComponent(recoverToken)}`,
        'Set-Cookie': clearCookie,
      },
    });
  }

  if (!userId) {
    userId = crypto.randomUUID();
    const createdAt = nowIso();
    const baseName = email
      .split('@')[0]
      .replace(/[^a-zA-Z0-9._-]/g, '_')
      .replace(/^[._-]+|[._-]+$/g, '')
      .slice(0, 22);
    let username = baseName.length >= 2 ? baseName : `user_${userId.slice(0, 6)}`;

    const existingUsername = await db
      .prepare('SELECT id FROM profiles WHERE LOWER(username) = LOWER(?)')
      .bind(username)
      .first();
    if (existingUsername) {
      username = `${username.slice(0, 22)}_${userId.slice(0, 6)}`;
    }

    const displayName =
      typeof userInfo.name === 'string' && userInfo.name.trim() ? userInfo.name.trim().slice(0, 50) : username;
    const avatarUrl = isSafeAvatarUrl(userInfo.picture) ? userInfo.picture : null;
    const oauthPlaceholder = `GOOGLE_OAUTH:${toBase64Url(crypto.getRandomValues(new Uint8Array(16)))}`;

    await db.batch([
      db
        .prepare('INSERT INTO users (id, email, password_hash, created_at) VALUES (?, ?, ?, ?)')
        .bind(userId, email, oauthPlaceholder, createdAt),
      db
        .prepare('INSERT INTO profiles (id, username, display_name, avatar_url, created_at) VALUES (?, ?, ?, ?, ?)')
        .bind(userId, username, displayName, avatarUrl, createdAt),
    ]);
  } else {
    const profile = await db.prepare('SELECT id FROM profiles WHERE id = ?').bind(userId).first();
    if (!profile) {
      const username = `user_${userId.slice(0, 6)}`;
      await db
        .prepare('INSERT INTO profiles (id, username, display_name, avatar_url, created_at) VALUES (?, ?, ?, ?, ?)')
        .bind(userId, username, username, null, nowIso())
        .run();
    }
  }

  const tokenVersion = Number(userRow?.token_version) || 1;
  const jwt = await signJwt(userId, jwtSecret, tokenVersion);
  await logActivity(db, userId, 'login', 'Signed in with Google');
  const nextRedirect = sanitizeRedirect(stateData.redirect);
  if (isMobile) {
    return new Response(null, {
      status: 302,
      headers: {
        Location: `arkive://auth-callback?token=${encodeURIComponent(jwt)}&redirect=${encodeURIComponent(nextRedirect)}`,
        'Set-Cookie': clearCookie,
      },
    });
  }
  const headers = new Headers({
    Location: `${origin}${nextRedirect}`,
  });
  headers.append('Set-Cookie', clearCookie);
  headers.append('Set-Cookie', buildSessionCookie(jwt, isHttps));
  return new Response(null, { status: 302, headers });
});

app.post('/auth/forgot-password', async (c) => {
  const body = await c.req.json().catch(() => ({}));
  const rawIdentifier =
    typeof body.identifier === 'string'
      ? body.identifier
      : typeof body.email === 'string'
        ? body.email
        : '';
  const identifier = rawIdentifier.trim();
  const rawCode = typeof body.recovery_code === 'string' ? body.recovery_code : '';
  const newPassword =
    typeof body.new_password === 'string'
      ? body.new_password
      : typeof body.password === 'string'
        ? body.password
        : '';

  if (!identifier || !rawCode.trim()) {
    return c.json({ error: 'Username or email and account recovery code are required' }, 400);
  }
  if (newPassword.length < 6 || newPassword.length > 128) {
    return c.json({ error: 'New password must be between 6 and 128 characters' }, 400);
  }

  const db = c.env.DB;
  const ip = getClientIp(c);
  const rate = await checkAuthRateLimit(db, 'forgot_pw', ip);
  if (!rate.allowed) {
    return c.json({ error: 'Too many password reset attempts. Try again in a few minutes.' }, 429);
  }

  const userRow = await db
    .prepare(
      `SELECT u.id, u.email, u.password_hash, u.token_version, p.recovery_code_hash
       FROM users u
       LEFT JOIN profiles p ON p.id = u.id
       WHERE LOWER(u.email) = LOWER(?) OR LOWER(p.username) = LOWER(?)
       LIMIT 1`
    )
    .bind(identifier, identifier)
    .first();

  let verified = false;
  if (userRow?.recovery_code_hash) {
    verified = await verifyPassword(normalizeRecoveryCode(rawCode), userRow.recovery_code_hash);
  }
  if (!userRow || !verified) {
    return c.json(
      {
        error:
          'Invalid username/email or recovery code. If you have not saved a recovery code or use Google Sign-In, sign in with Google instead.',
      },
      401
    );
  }

  await clearAuthRateLimit(db, 'forgot_pw', ip);
  const passwordHash = await hashPassword(newPassword);
  const nextVersion = (Number(userRow.token_version) || 1) + 1;
  await db
    .prepare('UPDATE users SET password_hash = ?, token_version = ? WHERE id = ?')
    .bind(passwordHash, nextVersion, userRow.id)
    .run();
  await logActivity(
    db,
    userRow.id,
    'password_reset',
    'Password reset using account recovery code (all sessions revoked)'
  );

  return c.json({ ok: true });
});

app.put('/auth/password', requireAuth, async (c) => {
  const userId = c.get('userId');
  const secret = c.env?.JWT_SECRET;
  const db = c.env.DB;
  const ip = getClientIp(c);
  const rate = await checkAuthRateLimit(db, `pwchange:${userId}`, ip);
  if (!rate.allowed) {
    return c.json({ error: 'Too many password update attempts. Please wait a few minutes.' }, 429);
  }

  const body = await c.req.json().catch(() => ({}));
  const password = typeof body.password === 'string' ? body.password : '';
  const currentPassword = typeof body.current_password === 'string' ? body.current_password : '';

  if (password.length < 6 || password.length > 128) {
    return c.json({ error: 'Password must be between 6 and 128 characters' }, 400);
  }

  const userRow = await db
    .prepare('SELECT id, password_hash, token_version FROM users WHERE id = ?')
    .bind(userId)
    .first();
  if (!userRow) {
    return c.json({ error: 'Account not found' }, 404);
  }

  const hasExistingPassword = Boolean(
    userRow.password_hash &&
      !userRow.password_hash.startsWith('GOOGLE_OAUTH:') &&
      !userRow.password_hash.startsWith('MIGRATION_LOCKED:')
  );
  if (hasExistingPassword) {
    if (!currentPassword) {
      return c.json({ error: 'Current password is required to change your password' }, 400);
    }
    const currentOk = await verifyPassword(currentPassword, userRow.password_hash);
    if (!currentOk) {
      return c.json({ error: 'Current password is incorrect' }, 401);
    }
  }

  await clearAuthRateLimit(db, `pwchange:${userId}`, ip);
  const passwordHash = await hashPassword(password);
  const nextVersion = (Number(userRow.token_version) || 1) + 1;
  await db
    .prepare('UPDATE users SET password_hash = ?, token_version = ? WHERE id = ?')
    .bind(passwordHash, nextVersion, userId)
    .run();
  await logActivity(db, userId, 'password_change', 'Account password updated (other sessions revoked)');

  const isHttps = new URL(c.req.url).protocol === 'https:';
  const includeToken = c.req.header('X-Arkive-Client') === 'mobile';
  let refreshedToken = null;
  if (secret) {
    refreshedToken = await signJwt(userId, secret, nextVersion);
    c.header('Set-Cookie', buildSessionCookie(refreshedToken, isHttps));
  }
  return c.json({
    ok: true,
    ...(includeToken && refreshedToken ? { token: refreshedToken } : {}),
  });
});

app.delete('/auth/account', requireAuth, async (c) => {
  const userId = c.get('userId');
  const db = c.env.DB;
  const username = await getMyUsername(db, userId);

  if (c.env.IMAGES) {
    try {
      let cursor;
      do {
        const listed = await c.env.IMAGES.list({ prefix: `${userId}/`, cursor });
        if (listed.objects.length > 0) {
          await c.env.IMAGES.delete(listed.objects.map((o) => o.key));
        }
        cursor = listed.truncated ? listed.cursor : undefined;
      } while (cursor);
    } catch {
      // Best-effort R2 cleanup; proceed with account deletion
    }
  }

  const stmts = [];
  if (username) {
    stmts.push(
      db.prepare('DELETE FROM space_members WHERE LOWER(member_username) = LOWER(?)').bind(username)
    );
  }
  stmts.push(db.prepare('DELETE FROM users WHERE id = ?').bind(userId));
  await db.batch(stmts);

  const isHttps = new URL(c.req.url).protocol === 'https:';
  c.header('Set-Cookie', buildSessionCookie('', isHttps, 0));
  return c.json({ ok: true });
});

// ── Profile Routes ──

app.get('/profile', requireAuth, async (c) => {
  const userId = c.get('userId');
  const db = c.env.DB;
  const userRow = await db.prepare('SELECT id, email, password_hash FROM users WHERE id = ?').bind(userId).first();
  if (!userRow) {
    return c.json({ error: 'Account not found' }, 404);
  }
  await ensureUserRecoveryKeys(c.env, db, userId);
  const profile = await db.prepare('SELECT * FROM profiles WHERE id = ?').bind(userId).first();
  return c.json({
    user: { id: userRow.id, email: userRow.email },
    profile: formatProfileForClient(profile, userRow),
  });
});

app.post('/profile/recovery-code', requireAuth, async (c) => {
  const userId = c.get('userId');
  const db = c.env.DB;
  await ensureUserRecoveryKeys(c.env, db, userId);
  const recoveryCode = generateRecoveryCode();
  const recoveryCodeHash = await hashPassword(normalizeRecoveryCode(recoveryCode));

  await db
    .prepare('UPDATE profiles SET recovery_code_hash = ? WHERE id = ?')
    .bind(recoveryCodeHash, userId)
    .run();

  await logActivity(db, userId, 'recovery_code_generated', 'Generated new recovery code');

  const userRow = await db.prepare('SELECT id, email, password_hash FROM users WHERE id = ?').bind(userId).first();
  const profile = await db.prepare('SELECT * FROM profiles WHERE id = ?').bind(userId).first();

  return c.json({
    recovery_code: recoveryCode,
    profile: formatProfileForClient(profile, userRow),
  });
});

app.put('/profile', requireAuth, async (c) => {
  const userId = c.get('userId');
  const db = c.env.DB;
  const body = await c.req.json().catch(() => ({}));

  const currentProfile = await db.prepare('SELECT * FROM profiles WHERE id = ?').bind(userId).first();
  if (!currentProfile) {
    return c.json({ error: 'Profile not found' }, 404);
  }

  let nextUsername = currentProfile.username;
  if (body.username !== undefined) {
    const candidate = typeof body.username === 'string' ? body.username.trim() : '';
    if (!USERNAME_RE.test(candidate)) {
      return c.json(
        { error: 'Username must be 2-30 characters using letters, numbers, dots, underscores, or hyphens' },
        400
      );
    }
    const existing = await db
      .prepare('SELECT id FROM profiles WHERE LOWER(username) = LOWER(?) AND id != ?')
      .bind(candidate, userId)
      .first();
    if (existing) {
      return c.json({ error: 'Username is already taken' }, 409);
    }
    nextUsername = candidate;
  }

  const nextDisplayName =
    body.display_name !== undefined
      ? typeof body.display_name === 'string'
        ? body.display_name.trim()
        : currentProfile.display_name
      : body.username !== undefined
        ? nextUsername
        : currentProfile.display_name;

  if (body.avatar_url !== undefined && !isSafeAvatarUrl(body.avatar_url)) {
    return c.json({ error: 'Invalid avatar URL' }, 400);
  }
  const nextAvatarUrl =
    body.avatar_url !== undefined
      ? body.avatar_url || null
      : currentProfile.avatar_url;

  const currentPrefs = parsePreferences(currentProfile.preferences);
  const nextPrefs =
    body.preferences !== undefined
      ? sanitizePreferences(body.preferences, currentPrefs)
      : currentPrefs;

  const stmts = [
    db
      .prepare('UPDATE profiles SET username = ?, display_name = ?, avatar_url = ?, preferences = ? WHERE id = ?')
      .bind(nextUsername, nextDisplayName, nextAvatarUrl, JSON.stringify(nextPrefs), userId),
  ];

  if (nextUsername !== currentProfile.username) {
    stmts.push(
      db
        .prepare('UPDATE space_members SET member_username = ? WHERE LOWER(member_username) = LOWER(?)')
        .bind(nextUsername, currentProfile.username)
    );
  }

  await db.batch(stmts);
  if (currentProfile.avatar_url && currentProfile.avatar_url !== nextAvatarUrl) {
    await cleanupUnusedOwnedImage(c.env, db, userId, currentProfile.avatar_url);
  }
  const userRow = await db.prepare('SELECT id, email, password_hash FROM users WHERE id = ?').bind(userId).first();
  const updated = await db.prepare('SELECT * FROM profiles WHERE id = ?').bind(userId).first();
  return c.json({ profile: formatProfileForClient(updated, userRow) });
});

app.put('/profile/pin', requireAuth, async (c) => {
  const userId = c.get('userId');
  const db = c.env.DB;
  const body = await c.req.json().catch(() => ({}));

  const currentProfile = await db.prepare('SELECT * FROM profiles WHERE id = ?').bind(userId).first();
  const userRow = await db.prepare('SELECT id, email, password_hash FROM users WHERE id = ?').bind(userId).first();
  if (!currentProfile || !userRow) {
    return c.json({ error: 'Profile not found' }, 404);
  }

  if (currentProfile.app_pin_hash) {
    const currentPin = typeof body.current_pin === 'string' ? body.current_pin.trim() : '';
    const accountPassword = typeof body.password === 'string' ? body.password : '';
    let verified = false;
    if (currentPin) {
      verified = await verifyPassword(currentPin, currentProfile.app_pin_hash);
    }
    if (
      !verified &&
      accountPassword &&
      userRow.password_hash &&
      !userRow.password_hash.startsWith('GOOGLE_OAUTH:') &&
      !userRow.password_hash.startsWith('MIGRATION_LOCKED:')
    ) {
      verified = await verifyPassword(accountPassword, userRow.password_hash);
    }
    if (!verified) {
      return c.json({ error: 'Enter your current PIN (or account password) to change or remove the app lock.' }, 401);
    }
  }

  const nextPin = typeof body.pin === 'string' ? body.pin.trim() : '';
  if (!nextPin) {
    await db.prepare('UPDATE profiles SET app_pin_hash = NULL WHERE id = ?').bind(userId).run();
    await logActivity(db, userId, 'pin_disabled', 'App lock PIN removed');
  } else {
    if (nextPin.length < 4 || nextPin.length > 12 || /\s/.test(nextPin)) {
      return c.json({ error: 'PIN must be 4 to 12 characters with no spaces' }, 400);
    }
    const pinHash = await hashPassword(nextPin);
    await db.prepare('UPDATE profiles SET app_pin_hash = ? WHERE id = ?').bind(pinHash, userId).run();
    await logActivity(db, userId, 'pin_enabled', 'App lock PIN enabled');
  }

  const updated = await db.prepare('SELECT * FROM profiles WHERE id = ?').bind(userId).first();
  return c.json({ profile: formatProfileForClient(updated, userRow) });
});

app.post('/profile/pin/verify', requireAuth, async (c) => {
  const userId = c.get('userId');
  const db = c.env.DB;
  const ip = getClientIp(c);
  const rate = await checkAuthRateLimit(db, `pin:${userId}`, ip);
  if (!rate.allowed) {
    return c.json({ error: 'Too many incorrect PIN attempts. Try again in a few minutes.' }, 429);
  }

  const body = await c.req.json().catch(() => ({}));
  const pin = typeof body.pin === 'string' ? body.pin.trim() : '';
  const profile = await db.prepare('SELECT app_pin_hash FROM profiles WHERE id = ?').bind(userId).first();

  if (!profile?.app_pin_hash) {
    return c.json({ ok: true });
  }
  const valid = pin ? await verifyPassword(pin, profile.app_pin_hash) : false;
  if (!valid) {
    return c.json({ error: 'Incorrect PIN' }, 401);
  }

  await clearAuthRateLimit(db, `pin:${userId}`, ip);
  return c.json({ ok: true });
});

app.get('/profile/reminder-status', requireAuth, async (c) => {
  const userId = c.get('userId');
  const db = c.env.DB;
  const localDate = /^\d{4}-\d{2}-\d{2}$/.test(c.req.query('date') || '')
    ? c.req.query('date')
    : nowIso().slice(0, 10);
  const utcStart = (c.req.query('start') || '').trim();
  const utcEnd = (c.req.query('end') || '').trim();

  let row = null;
  if (utcStart && utcEnd) {
    row = await db
      .prepare(
        `SELECT id FROM posts
         WHERE user_id = ? AND deleted_at IS NULL
           AND (date_tag = ? OR (created_at >= ? AND created_at <= ?))
         LIMIT 1`
      )
      .bind(userId, localDate, utcStart, utcEnd)
      .first();
  } else {
    row = await db
      .prepare(
        `SELECT id FROM posts
         WHERE user_id = ? AND deleted_at IS NULL
           AND (date_tag = ? OR substr(created_at, 1, 10) = ?)
         LIMIT 1`
      )
      .bind(userId, localDate, localDate)
      .first();
  }

  return c.json({ postedToday: Boolean(row), date: localDate });
});

app.get('/profile/momentum', requireAuth, async (c) => {
  const userId = c.get('userId');
  const db = c.env.DB;
  const rawDates = (c.req.query('dates') || '').split(',').map((d) => d.trim()).filter((d) => /^\d{4}-\d{2}-\d{2}$/.test(d)).slice(0, 14);
  const today = rawDates[rawDates.length - 1] || nowIso().slice(0, 10);
  const now = nowIso();

  const { results } = await db
    .prepare(
      `SELECT COALESCE(NULLIF(date_tag, ''), substr(${PUBLISHED_AT_SQL}, 1, 10)) AS entry_date, COUNT(*) AS cnt
       FROM posts
       WHERE user_id = ? AND deleted_at IS NULL AND is_draft = 0
         AND (scheduled_at IS NULL OR scheduled_at <= ?)
       GROUP BY entry_date`
    )
    .bind(userId, now)
    .all();

  const countsMap = new Map();
  let totalEntries = 0;
  let monthEntries = 0;
  const monthPrefix = today.slice(0, 7);
  for (const r of results || []) {
    if (!r.entry_date || !/^\d{4}-\d{2}-\d{2}$/.test(r.entry_date)) continue;
    const n = Number(r.cnt || 0);
    countsMap.set(r.entry_date, n);
    totalEntries += n;
    if (r.entry_date.startsWith(monthPrefix)) {
      monthEntries += n;
    }
  }

  const sortedDays = [...countsMap.keys()].sort();
  let longestStreak = 0;
  let run = 0;
  let prevMs = null;
  for (const d of sortedDays) {
    const ms = Date.parse(`${d}T00:00:00Z`);
    if (prevMs !== null && ms - prevMs === 86400000) {
      run += 1;
    } else {
      run = 1;
    }
    if (run > longestStreak) longestStreak = run;
    prevMs = ms;
  }

  let currentStreak = 0;
  const todayMs = Date.parse(`${today}T00:00:00Z`);
  if (!Number.isNaN(todayMs)) {
    let cursorMs = countsMap.has(today) ? todayMs : todayMs - 86400000;
    while (true) {
      const iso = new Date(cursorMs).toISOString().slice(0, 10);
      if (!countsMap.has(iso)) break;
      currentStreak += 1;
      cursorMs -= 86400000;
    }
  }

  const last7 = rawDates.map((date) => ({
    date,
    count: countsMap.get(date) || 0,
  }));
  const weekEntries = last7.reduce((sum, d) => sum + (Number(d.count) || 0), 0);
  const achievements = computeAchievements({
    totalEntries,
    longestStreak,
    currentStreak,
  });
  const nextMilestone = achievements.find((a) => !a.unlocked) || null;

  return c.json({
    today,
    todayCount: countsMap.get(today) || 0,
    postedToday: (countsMap.get(today) || 0) > 0,
    currentStreak,
    longestStreak,
    monthEntries,
    weekEntries,
    totalEntries,
    activeDaysTotal: countsMap.size,
    achievements,
    nextMilestone,
    last7,
  });
});

app.get('/activity', requireAuth, async (c) => {
  const userId = c.get('userId');
  const { results } = await c.env.DB.prepare(
    'SELECT id, action, detail, created_at FROM activity_logs WHERE user_id = ? ORDER BY created_at DESC LIMIT 50'
  )
    .bind(userId)
    .all();
  return c.json({ logs: results || [] });
});

// ── Posts Routes ──

async function getSpaceSummaryForReactionsComments(db, post, userId, blockedSet = null) {
  const blocked = blockedSet || (await getBlockedUserIdsSet(db, userId));
  const [{ results: reactionRows }, { results: commentRows }] = await Promise.all([
    db
      .prepare('SELECT user_id, emoji FROM post_reactions WHERE post_id = ? ORDER BY created_at ASC')
      .bind(post.id)
      .all(),
    db
      .prepare(
        `SELECT c.id, c.post_id, c.user_id, c.body, c.created_at,
                p.username, p.display_name, p.avatar_url
         FROM post_comments c
         LEFT JOIN profiles p ON p.id = c.user_id
         WHERE c.post_id = ?
         ORDER BY c.created_at ASC`
      )
      .bind(post.id)
      .all(),
  ]);

  const grouped = new Map();
  const seenUserReaction = new Set();
  for (const r of reactionRows || []) {
    if (blocked.has(r.user_id)) continue;
    if (seenUserReaction.has(r.user_id)) continue;
    seenUserReaction.add(r.user_id);
    const key = canonicalizeReactionKey(r.emoji);
    if (!key) continue;
    if (!grouped.has(key)) {
      grouped.set(key, { emoji: key, count: 0, mine: false });
    }
    const entry = grouped.get(key);
    entry.count += 1;
    if (r.user_id === userId) entry.mine = true;
  }

  const comments = (commentRows || [])
    .filter((c) => !blocked.has(c.user_id))
    .map((c) => ({
      id: c.id,
      post_id: c.post_id,
      user_id: c.user_id,
      body: c.body,
      created_at: c.created_at,
      author: {
        id: c.user_id,
        username: c.username || 'user',
        display_name: c.display_name || c.username || 'User',
        avatar_url: c.avatar_url || null,
      },
    }));

  return {
    reactions: [...grouped.values()],
    comments,
  };
}

app.get('/posts', requireAuth, async (c) => {
  const userId = c.get('userId');
  const db = c.env.DB;
  const page = Math.max(0, parseInt(c.req.query('page') || '0', 10) || 0);
  const search = (c.req.query('search') || '').trim();
  const tagId = (c.req.query('tag') || '').trim();
  const draftsOnly = c.req.query('drafts') === '1';
  const scheduledOnly = !draftsOnly && c.req.query('scheduled') === '1';
  const excludePinned = c.req.query('exclude_pinned') === '1';
  const now = nowIso();

  let whereClause = 'deleted_at IS NULL AND user_id = ?';
  const params = [userId];

  if (draftsOnly) {
    whereClause += ' AND is_draft = 1';
  } else if (scheduledOnly) {
    whereClause += ' AND is_draft = 0 AND scheduled_at IS NOT NULL AND scheduled_at > ?';
    params.push(now);
  } else {
    whereClause += ' AND is_draft = 0 AND (scheduled_at IS NULL OR scheduled_at <= ?)';
    params.push(now);
  }
  if (tagId) {
    whereClause += ' AND id IN (SELECT post_id FROM post_tags WHERE tag_id = ?)';
    params.push(tagId);
  }

  const { rows, hasMore } = await executePostSearch(db, {
    baseWhere: whereClause,
    baseParams: params,
    search,
    page,
    pageSize: PAGE_SIZE,
    excludePinned,
    includePinnedSeparate: false,
  });
  const posts = await enrichPosts(db, rows);

  return c.json({ posts, hasMore });
});

app.get('/posts/pinned', requireAuth, async (c) => {
  const userId = c.get('userId');
  const db = c.env.DB;
  const search = (c.req.query('search') || '').trim();
  const tagId = (c.req.query('tag') || '').trim();
  const draftsOnly = c.req.query('drafts') === '1';
  const scheduledOnly = !draftsOnly && c.req.query('scheduled') === '1';
  const now = nowIso();

  let baseWhere = 'user_id = ? AND deleted_at IS NULL AND is_pinned = 1';
  const params = [userId];

  if (draftsOnly) {
    baseWhere += ' AND is_draft = 1';
  } else if (scheduledOnly) {
    baseWhere += ' AND is_draft = 0 AND scheduled_at IS NOT NULL AND scheduled_at > ?';
    params.push(now);
  } else {
    baseWhere += ' AND is_draft = 0 AND (scheduled_at IS NULL OR scheduled_at <= ?)';
    params.push(now);
  }
  if (tagId) {
    baseWhere += ' AND id IN (SELECT post_id FROM post_tags WHERE tag_id = ?)';
    params.push(tagId);
  }

  const { rows } = await executePostSearch(db, {
    baseWhere,
    baseParams: params,
    search,
    page: 0,
    pageSize: 500,
    excludePinned: false,
    includePinnedSeparate: false,
  });
  const posts = await enrichPosts(db, rows);
  return c.json({ posts });
});

app.get('/posts/vanish-due', requireAuth, async (c) => {
  const userId = c.get('userId');
  const now = nowIso();
  const { results } = await c.env.DB.prepare(
    `SELECT * FROM posts
     WHERE user_id = ? AND deleted_at IS NULL AND vanish_at IS NOT NULL AND vanish_at <= ?
     ORDER BY vanish_at ASC`
  )
    .bind(userId, now)
    .all();

  const posts = await enrichPosts(c.env.DB, results || []);
  return c.json({ posts });
});

app.get('/posts/ids', requireAuth, async (c) => {
  const userId = c.get('userId');
  const now = nowIso();
  const { results } = await c.env.DB.prepare(
    `SELECT id FROM posts WHERE user_id = ? AND deleted_at IS NULL AND is_draft = 0 AND (scheduled_at IS NULL OR scheduled_at <= ?) ORDER BY ${PUBLISHED_AT_SQL} DESC`
  )
    .bind(userId, now)
    .all();

  return c.json({ ids: (results || []).map((r) => r.id) });
});

app.get('/posts/on-this-day', requireAuth, async (c) => {
  const userId = c.get('userId');
  const db = c.env.DB;
  const now = nowIso();
  const rawMonthDay = (c.req.query('monthDay') || '').trim();
  const rawYear = (c.req.query('year') || '').trim();
  const monthDay = /^\d{2}-\d{2}$/.test(rawMonthDay) ? rawMonthDay : now.slice(5, 10);
  const currentYear = /^\d{4}$/.test(rawYear) ? rawYear : now.slice(0, 4);

  const { results } = await db
    .prepare(
      `SELECT * FROM posts
       WHERE user_id = ? AND deleted_at IS NULL AND is_draft = 0
         AND (scheduled_at IS NULL OR scheduled_at <= ?)
         AND substr(COALESCE(NULLIF(date_tag, ''), substr(${PUBLISHED_AT_SQL}, 1, 10)), 6, 5) = ?
         AND substr(COALESCE(NULLIF(date_tag, ''), substr(${PUBLISHED_AT_SQL}, 1, 10)), 1, 4) < ?
       ORDER BY COALESCE(NULLIF(date_tag, ''), substr(${PUBLISHED_AT_SQL}, 1, 10)) DESC
       LIMIT 10`
    )
    .bind(userId, now, monthDay, currentYear)
    .all();

  const posts = await enrichPosts(db, results || []);
  return c.json({ posts, monthDay });
});

app.get('/posts/link-candidates', requireAuth, async (c) => {
  const userId = c.get('userId');
  const q = (c.req.query('q') || '').trim();
  const db = c.env.DB;

  let sql =
    `SELECT id, title, date_tag, ${PUBLISHED_AT_SQL} AS created_at, space_id FROM posts WHERE user_id = ? AND deleted_at IS NULL`;
  const params = [userId];
  if (q) {
    sql += ' AND instr(LOWER(title), LOWER(?)) > 0';
    params.push(q);
  }
  sql += ` ORDER BY ${PUBLISHED_AT_SQL} DESC LIMIT 15`;

  const { results } = await db.prepare(sql).bind(...params).all();
  return c.json({ posts: results || [] });
});

app.get('/posts/trash', requireAuth, async (c) => {
  const userId = c.get('userId');
  const db = c.env.DB;
  await purgeExpiredTrash(c.env, db, userId);

  const { results } = await db
    .prepare('SELECT * FROM posts WHERE user_id = ? AND deleted_at IS NOT NULL ORDER BY deleted_at DESC')
    .bind(userId)
    .all();

  const posts = await enrichPosts(db, results || []);
  return c.json({ posts, retentionDays: TRASH_RETENTION_DAYS });
});

app.delete('/posts/trash/empty', requireAuth, async (c) => {
  const userId = c.get('userId');
  const db = c.env.DB;

  const { results } = await db
    .prepare('SELECT id, body FROM posts WHERE user_id = ? AND deleted_at IS NOT NULL')
    .bind(userId)
    .all();
  const trashed = results || [];
  if (trashed.length === 0) {
    return c.json({ ok: true, deleted: 0 });
  }

  await db.prepare('DELETE FROM posts WHERE user_id = ? AND deleted_at IS NOT NULL').bind(userId).run();

  const keysToCheck = new Set();
  for (const row of trashed) {
    for (const k of extractOwnedMediaKeys(row.body, userId)) {
      keysToCheck.add(k);
    }
  }
  for (const key of keysToCheck) {
    await cleanupUnusedOwnedImage(c.env, db, userId, `/api/images/serve/${key}`);
  }

  return c.json({ ok: true, deleted: trashed.length });
});

app.post('/posts/bulk', requireAuth, async (c) => {
  const userId = c.get('userId');
  const db = c.env.DB;
  const body = await c.req.json().catch(() => ({}));
  const postIds = Array.isArray(body.post_ids) ? [...new Set(body.post_ids.filter(Boolean))].slice(0, 100) : [];
  const action = typeof body.action === 'string' ? body.action.trim() : '';

  if (postIds.length === 0) {
    return c.json({ error: 'Select at least one post' }, 400);
  }
  const validActions = new Set(['pin', 'unpin', 'trash', 'restore', 'delete', 'move_space', 'add_tag', 'remove_tag']);
  if (!validActions.has(action)) {
    return c.json({ error: 'Invalid bulk action' }, 400);
  }

  const ownedRows = [];
  for (let i = 0; i < postIds.length; i += 50) {
    const chunk = postIds.slice(i, i + 50);
    const ph = chunk.map(() => '?').join(',');
    const { results } = await db
      .prepare(`SELECT id, user_id, body, space_id, is_draft, deleted_at FROM posts WHERE user_id = ? AND id IN (${ph})`)
      .bind(userId, ...chunk)
      .all();
    ownedRows.push(...(results || []));
  }

  const ownedIds = ownedRows.map((r) => r.id);
  if (ownedIds.length === 0) {
    return c.json({ error: 'No matching posts found' }, 404);
  }

  let targetSpaceId = null;
  if (action === 'move_space') {
    targetSpaceId = body.space_id || null;
    if (targetSpaceId) {
      const space = await db.prepare('SELECT id, user_id FROM spaces WHERE id = ?').bind(targetSpaceId).first();
      const access = await getSpaceAccess(db, space, userId);
      if (!access.allowed || (!access.isOwner && access.role !== 'contributor')) {
        return c.json({ error: 'You cannot move posts to that space' }, 403);
      }
    }
  }

  let targetTagId = null;
  if (action === 'add_tag' || action === 'remove_tag') {
    targetTagId = typeof body.tag_id === 'string' ? body.tag_id.trim() : '';
    if (!targetTagId) {
      return c.json({ error: 'Tag is required' }, 400);
    }
    const tagRow = await db.prepare('SELECT id FROM tags WHERE id = ? AND user_id = ?').bind(targetTagId, userId).first();
    if (!tagRow) {
      return c.json({ error: 'Tag not found' }, 404);
    }
  }

  const now = nowIso();
  const stmts = [];
  const deletedPostRows = [];
  let pendingApprovalCount = 0;

  for (const row of ownedRows) {
    const id = row.id;
    if (action === 'pin') {
      stmts.push(db.prepare('UPDATE posts SET is_pinned = 1, updated_at = ? WHERE id = ? AND user_id = ?').bind(now, id, userId));
    } else if (action === 'unpin') {
      stmts.push(db.prepare('UPDATE posts SET is_pinned = 0, updated_at = ? WHERE id = ? AND user_id = ?').bind(now, id, userId));
    } else if (action === 'trash' || action === 'delete') {
      if (!row.deleted_at && !row.is_draft && row.space_id) {
        const space = await db.prepare('SELECT id, user_id FROM spaces WHERE id = ?').bind(row.space_id).first();
        if (!shouldRequireSharedDeleteConsensus(row, space, userId)) {
          stmts.push(
            db
              .prepare("UPDATE post_delete_requests SET status = 'approved', resolved_at = ? WHERE post_id = ? AND status = 'pending'")
              .bind(now, id)
          );
        } else {
          const approvers = await getSharedPostDeleteApprovers(db, row, space);
          const others = approvers.filter((a) => a.id !== userId);
          if (others.length > 0) {
            const existingReq = await db
              .prepare("SELECT id FROM post_delete_requests WHERE post_id = ? AND status = 'pending' LIMIT 1")
              .bind(id)
              .first();
            if (!existingReq) {
              const reqId = crypto.randomUUID();
              stmts.push(
                db
                  .prepare(
                    'INSERT INTO post_delete_requests (id, post_id, space_id, requested_by, status, created_at) VALUES (?, ?, ?, ?, ?, ?)'
                  )
                  .bind(reqId, id, row.space_id, userId, 'pending', now),
                db
                  .prepare('INSERT OR REPLACE INTO post_delete_votes (request_id, user_id, decision, created_at) VALUES (?, ?, ?, ?)')
                  .bind(reqId, userId, 'approve', now)
              );
            }
            pendingApprovalCount += 1;
            continue;
          }
        }
      }
      if (action === 'trash') {
        stmts.push(db.prepare('UPDATE posts SET deleted_at = ?, is_pinned = 0 WHERE id = ? AND user_id = ?').bind(now, id, userId));
      } else {
        stmts.push(db.prepare('DELETE FROM posts WHERE id = ? AND user_id = ?').bind(id, userId));
        deletedPostRows.push(row);
      }
    } else if (action === 'restore') {
      stmts.push(db.prepare('UPDATE posts SET deleted_at = NULL, updated_at = ? WHERE id = ? AND user_id = ?').bind(now, id, userId));
    } else if (action === 'move_space') {
      stmts.push(db.prepare('UPDATE posts SET space_id = ?, updated_at = ? WHERE id = ? AND user_id = ?').bind(targetSpaceId, now, id, userId));
    } else if (action === 'add_tag') {
      stmts.push(db.prepare('INSERT OR IGNORE INTO post_tags (post_id, tag_id) VALUES (?, ?)').bind(id, targetTagId));
    } else if (action === 'remove_tag') {
      stmts.push(db.prepare('DELETE FROM post_tags WHERE post_id = ? AND tag_id = ?').bind(id, targetTagId));
    }
  }

  for (let i = 0; i < stmts.length; i += 50) {
    await db.batch(stmts.slice(i, i + 50));
  }

  if (deletedPostRows.length > 0) {
    const keysToCheck = new Set();
    for (const row of deletedPostRows) {
      for (const k of extractOwnedMediaKeys(row.body, userId)) {
        keysToCheck.add(k);
      }
    }
    for (const key of keysToCheck) {
      await cleanupUnusedOwnedImage(c.env, db, userId, `/api/images/serve/${key}`);
    }
  }

  return c.json({ ok: true, count: ownedIds.length, pending_approval_count: pendingApprovalCount });
});

async function buildCalendarPayload(db, { scopeWhere, scopeParams, year, includeAll, viewerId }) {
  const effectiveExpr = includeAll
    ? `COALESCE(NULLIF(date_tag, ''), substr(${PUBLISHED_AT_SQL}, 1, 10))`
    : 'date_tag';
  const now = nowIso();

  const sql = `SELECT id, user_id, title, subtitle, body, passphrase_hash, space_id, date_tag, ${PUBLISHED_AT_SQL} AS created_at, mood, unlock_at,
                      ${effectiveExpr} AS effective_date
               FROM posts
               WHERE ${scopeWhere}
                 AND deleted_at IS NULL
                 AND is_draft = 0
                 AND (scheduled_at IS NULL OR scheduled_at <= ?)
                 AND ${effectiveExpr} IS NOT NULL
                 AND ${effectiveExpr} >= ?
                 AND ${effectiveExpr} <= ?
               ORDER BY effective_date ASC, ${PUBLISHED_AT_SQL} ASC`;
  const params = [...scopeParams, now, `${year}-01-01`, `${year}-12-31`];

  const [{ results: yearRows }, { results: allYearMeta }] = await Promise.all([
    db.prepare(sql).bind(...params).all(),
    db
      .prepare(
        `SELECT DISTINCT substr(${effectiveExpr}, 1, 4) AS yr
         FROM posts
         WHERE ${scopeWhere}
           AND deleted_at IS NULL
           AND is_draft = 0
           AND (scheduled_at IS NULL OR scheduled_at <= ?)
           AND ${effectiveExpr} IS NOT NULL`
      )
      .bind(...scopeParams, now)
      .all(),
  ]);

  const posts = (yearRows || []).map((row) => {
    const isTimeLocked = Boolean(row.unlock_at && row.unlock_at > now);
    const isLocked = Boolean(row.passphrase_hash);
    const rawPlain =
      !isTimeLocked && !isLocked && typeof row.body === 'string'
        ? row.body.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 180)
        : '';
    return {
      id: row.id,
      title: row.title,
      subtitle: isTimeLocked ? '' : row.subtitle || '',
      preview: rawPlain,
      date_tag: row.effective_date,
      space_id: row.space_id || null,
      is_shared: row.user_id !== viewerId,
      is_locked: isLocked,
      is_time_locked: isTimeLocked,
      unlock_at: row.unlock_at || null,
      created_at: row.created_at,
    };
  });

  const currentYear = new Date().getFullYear();
  const activeYears = [];
  const requestedYear = Number(year);
  let minYear = Math.min(1970, currentYear - 50, Number.isFinite(requestedYear) && requestedYear <= currentYear ? requestedYear : currentYear);
  const maxYear = currentYear;

  for (const r of allYearMeta || []) {
    const parsed = Number(r.yr);
    if (/^\d{4}$/.test(String(r.yr)) && parsed >= 1900 && parsed <= currentYear) {
      activeYears.push(parsed);
      if (parsed < minYear) minYear = parsed;
    }
  }

  const allYears = [];
  for (let y = minYear; y <= maxYear; y += 1) {
    allYears.push(y);
  }

  return {
    posts,
    years: allYears,
    activeYears: [...new Set(activeYears)].sort((a, b) => a - b),
    stats: computeCalendarStats(posts),
  };
}

app.get('/posts/calendar', requireAuth, async (c) => {
  const userId = c.get('userId');
  const db = c.env.DB;
  const rawYear = (c.req.query('year') || '').trim();
  const currentYear = new Date().getFullYear();
  if (!/^\d{4}$/.test(rawYear)) {
    return c.json({ error: 'Valid 4-digit year is required' }, 400);
  }
  const year = Number(rawYear) <= currentYear ? rawYear : String(currentYear);
  const includeAll = c.req.query('includeAll') === '1';

  const payload = await buildCalendarPayload(db, {
    scopeWhere: 'user_id = ?',
    scopeParams: [userId],
    year,
    includeAll,
    viewerId: userId,
  });

  return c.json(payload);
});

app.get('/posts/:id', requireAuth, async (c) => {
  const userId = c.get('userId');
  const postId = c.req.param('id');
  const db = c.env.DB;

  const post = await db.prepare('SELECT * FROM posts WHERE id = ? AND deleted_at IS NULL').bind(postId).first();
  if (!post) {
    return c.json({ error: 'Post not found' }, 404);
  }

  const now = nowIso();
  const space = post.space_id
    ? await db.prepare('SELECT id, user_id FROM spaces WHERE id = ?').bind(post.space_id).first()
    : null;
  const collab = await getPostCollaboratorFlags(db, post, space, userId, now);

  if (!collab.allowed) {
    return c.json({ error: 'Post not found' }, 404);
  }
  const spaceRole = collab.role;

  const [enriched] = await enrichPosts(db, [post]);
  const blockedSet = await getBlockedUserIdsSet(db, userId);

  let backlinks = [];
  if (!enriched.is_time_locked) {
    const urlMarker = `/post/${postId}`;
    const wikiMarker = post.title ? `[[${post.title}]]` : '';
    let blSql =
      `SELECT id, user_id, title, date_tag, ${PUBLISHED_AT_SQL} AS created_at, space_id
       FROM posts
       WHERE id != ? AND deleted_at IS NULL AND passphrase_hash IS NULL
         AND is_draft = 0
         AND (scheduled_at IS NULL OR scheduled_at <= ?)
         AND (unlock_at IS NULL OR unlock_at <= ?)
         AND (`;
    const blParams = [postId, now, now];

    if (post.space_id) {
      blSql += 'user_id = ? OR space_id = ?';
      blParams.push(userId, post.space_id);
    } else {
      blSql += 'user_id = ?';
      blParams.push(userId);
    }
    blSql += ')';

    if (wikiMarker) {
      blSql += ' AND (instr(body, ?) > 0 OR instr(LOWER(body), LOWER(?)) > 0)';
      blParams.push(urlMarker, wikiMarker);
    } else {
      blSql += ' AND instr(body, ?) > 0';
      blParams.push(urlMarker);
    }
    blSql += ` ORDER BY ${PUBLISHED_AT_SQL} DESC LIMIT 20`;

    const { results: blRows } = await db.prepare(blSql).bind(...blParams).all();
    backlinks = (blRows || []).filter((r) => !blockedSet.has(r.user_id));
  }

  const interaction = post.space_id
    ? await getSpaceSummaryForReactionsComments(db, post, userId, blockedSet)
    : { reactions: [], comments: [] };

  let editors = [];
  let deleteRequest = null;
  if (post.space_id && !post.is_draft) {
    const [{ results: editorRows }, activeDelete] = await Promise.all([
      db
        .prepare(
          `SELECT p.id, p.username, p.display_name, p.avatar_url
           FROM post_editors pe
           JOIN profiles p ON p.id = pe.user_id
           WHERE pe.post_id = ?
           ORDER BY p.username ASC`
        )
        .bind(postId)
        .all(),
      getActiveDeleteRequestForPost(db, post, space, userId),
    ]);
    editors = (editorRows || []).filter((e) => !blockedSet.has(e.id));
    deleteRequest = activeDelete;
  }

  return c.json({
    post: {
      ...enriched,
      backlinks,
      reactions: interaction.reactions,
      comments: interaction.comments,
      can_interact: Boolean(post.space_id),
      can_edit: collab.canEdit,
      can_manage_editors: collab.canManageEditors,
      editors,
      delete_request: deleteRequest,
      space_role: spaceRole,
    },
  });
});

app.post('/posts/:id/reactions', requireAuth, async (c) => {
  const userId = c.get('userId');
  const postId = c.req.param('id');
  const db = c.env.DB;
  const body = await c.req.json().catch(() => ({}));
  const canonicalEmoji = canonicalizeReactionKey(body.emoji);

  if (!canonicalEmoji || canonicalEmoji.length > 16) {
    return c.json({ error: 'Reaction is required' }, 400);
  }

  const post = await db.prepare('SELECT id, user_id, space_id, is_draft, deleted_at, scheduled_at FROM posts WHERE id = ?').bind(postId).first();
  const now = nowIso();
  if (!post || post.deleted_at || !post.space_id || post.is_draft || (post.scheduled_at && post.scheduled_at > now)) {
    return c.json({ error: 'Reactions are only available on published space entries' }, 404);
  }
  const space = await db.prepare('SELECT id, user_id FROM spaces WHERE id = ?').bind(post.space_id).first();
  if (!(await canAccessSpace(db, space, userId)) || (await isUserBlockedBetween(db, post.user_id, userId))) {
    return c.json({ error: 'Post not found' }, 404);
  }

  const { results: existingRows } = await db
    .prepare('SELECT id, emoji FROM post_reactions WHERE post_id = ? AND user_id = ?')
    .bind(postId, userId)
    .all();

  const alreadySame = (existingRows || []).some((r) => canonicalizeReactionKey(r.emoji) === canonicalEmoji);

  if (alreadySame) {
    await db.prepare('DELETE FROM post_reactions WHERE post_id = ? AND user_id = ?').bind(postId, userId).run();
  } else {
    await db.batch([
      db.prepare('DELETE FROM post_reactions WHERE post_id = ? AND user_id = ?').bind(postId, userId),
      db
        .prepare('INSERT INTO post_reactions (id, post_id, user_id, emoji, created_at) VALUES (?, ?, ?, ?, ?)')
        .bind(crypto.randomUUID(), postId, userId, canonicalEmoji, nowIso()),
    ]);
  }

  const { reactions } = await getSpaceSummaryForReactionsComments(db, post, userId);
  return c.json({ reactions });
});

app.post('/posts/:id/comments', requireAuth, async (c) => {
  const userId = c.get('userId');
  const postId = c.req.param('id');
  const db = c.env.DB;
  const ip = getClientIp(c);
  const rate = await checkAuthRateLimit(db, `comment:${userId}`, ip);
  if (!rate.allowed) {
    return c.json({ error: 'Too many replies too quickly. Please wait a moment.' }, 429);
  }
  const body = await c.req.json().catch(() => ({}));
  const text = typeof body.body === 'string' ? body.body.trim() : '';

  if (!text || text.length > 1000) {
    return c.json({ error: 'Comment must be between 1 and 1000 characters' }, 400);
  }

  const post = await db.prepare('SELECT id, user_id, space_id, is_draft, deleted_at, scheduled_at FROM posts WHERE id = ?').bind(postId).first();
  const now = nowIso();
  if (!post || post.deleted_at || !post.space_id || post.is_draft || (post.scheduled_at && post.scheduled_at > now)) {
    return c.json({ error: 'Comments are only available on published space entries' }, 404);
  }
  const space = await db.prepare('SELECT id, user_id FROM spaces WHERE id = ?').bind(post.space_id).first();
  if (!(await canAccessSpace(db, space, userId)) || (await isUserBlockedBetween(db, post.user_id, userId))) {
    return c.json({ error: 'Post not found' }, 404);
  }

  const id = crypto.randomUUID();
  const createdAt = nowIso();
  await db
    .prepare('INSERT INTO post_comments (id, post_id, user_id, body, created_at) VALUES (?, ?, ?, ?, ?)')
    .bind(id, postId, userId, text, createdAt)
    .run();

  const { comments } = await getSpaceSummaryForReactionsComments(db, post, userId);
  return c.json({ comments }, 201);
});

app.delete('/posts/:id/comments/:commentId', requireAuth, async (c) => {
  const userId = c.get('userId');
  const postId = c.req.param('id');
  const commentId = c.req.param('commentId');
  const db = c.env.DB;

  const comment = await db
    .prepare('SELECT id, post_id, user_id FROM post_comments WHERE id = ? AND post_id = ?')
    .bind(commentId, postId)
    .first();
  if (!comment) {
    return c.json({ error: 'Comment not found' }, 404);
  }

  const post = await db.prepare('SELECT id, user_id, space_id FROM posts WHERE id = ?').bind(postId).first();
  const space = post?.space_id
    ? await db.prepare('SELECT id, user_id FROM spaces WHERE id = ?').bind(post.space_id).first()
    : null;

  const canDelete = comment.user_id === userId || post?.user_id === userId || space?.user_id === userId;
  if (!canDelete) {
    return c.json({ error: 'Forbidden' }, 403);
  }

  await db.prepare('DELETE FROM post_comments WHERE id = ?').bind(commentId).run();
  const { comments } = await getSpaceSummaryForReactionsComments(db, post || { id: postId }, userId);
  return c.json({ comments });
});

app.get('/posts/:id/editors', requireAuth, async (c) => {
  const userId = c.get('userId');
  const postId = c.req.param('id');
  const db = c.env.DB;

  const post = await db
    .prepare('SELECT id, user_id, space_id, is_draft, deleted_at FROM posts WHERE id = ? AND deleted_at IS NULL')
    .bind(postId)
    .first();
  if (!post || !post.space_id) {
    return c.json({ error: 'Shared post not found' }, 404);
  }

  const space = await db.prepare('SELECT id, user_id FROM spaces WHERE id = ?').bind(post.space_id).first();
  const collab = await getPostCollaboratorFlags(db, post, space, userId);
  if (!collab.allowed) {
    return c.json({ error: 'Post not found' }, 404);
  }

  const blockedSet = await getBlockedUserIdsSet(db, userId);
  const [{ results: members }, { results: editorRows }, ownerProfile] = await Promise.all([
    db
      .prepare(
        `SELECT sm.role, p.id, p.username, p.display_name, p.avatar_url
         FROM space_members sm
         JOIN profiles p ON LOWER(p.username) = LOWER(sm.member_username)
         WHERE sm.space_id = ?
         ORDER BY p.username ASC`
      )
      .bind(post.space_id)
      .all(),
    db.prepare('SELECT user_id FROM post_editors WHERE post_id = ?').bind(postId).all(),
    db
      .prepare('SELECT id, username, display_name, avatar_url FROM profiles WHERE id = ?')
      .bind(space.user_id)
      .first(),
  ]);

  const grantedSet = new Set((editorRows || []).map((r) => r.user_id));
  const candidates = [];
  if (ownerProfile && ownerProfile.id !== post.user_id && !blockedSet.has(ownerProfile.id)) {
    candidates.push({
      id: ownerProfile.id,
      username: ownerProfile.username,
      display_name: ownerProfile.display_name || ownerProfile.username,
      avatar_url: ownerProfile.avatar_url || null,
      space_role: 'owner',
      can_edit: true,
      inherited: true,
    });
  }
  for (const m of members || []) {
    if (!m.id || m.id === post.user_id || blockedSet.has(m.id)) continue;
    const isContrib = m.role === 'contributor';
    candidates.push({
      id: m.id,
      username: m.username,
      display_name: m.display_name || m.username,
      avatar_url: m.avatar_url || null,
      space_role: isContrib ? 'contributor' : 'reader',
      can_edit: isContrib || grantedSet.has(m.id),
      inherited: isContrib,
    });
  }

  return c.json({
    can_manage: collab.canManageEditors,
    members: candidates,
    editor_ids: [...grantedSet],
  });
});

app.put('/posts/:id/editors', requireAuth, async (c) => {
  const userId = c.get('userId');
  const postId = c.req.param('id');
  const db = c.env.DB;
  const body = await c.req.json().catch(() => ({}));

  const post = await db
    .prepare('SELECT id, user_id, space_id, title, is_draft, deleted_at FROM posts WHERE id = ? AND deleted_at IS NULL')
    .bind(postId)
    .first();
  if (!post || !post.space_id || post.is_draft) {
    return c.json({ error: 'Shared published post not found' }, 404);
  }
  const space = await db.prepare('SELECT id, user_id FROM spaces WHERE id = ?').bind(post.space_id).first();
  const collab = await getPostCollaboratorFlags(db, post, space, userId);
  if (!collab.canManageEditors) {
    return c.json({ error: 'Only the post author or space owner can manage edit access' }, 403);
  }

  const rawIds = Array.isArray(body.editor_ids) ? [...new Set(body.editor_ids.filter(Boolean))] : [];
  const { results: validMembers } = await db
    .prepare(
      `SELECT p.id
       FROM space_members sm
       JOIN profiles p ON LOWER(p.username) = LOWER(sm.member_username)
       WHERE sm.space_id = ?`
    )
    .bind(post.space_id)
    .all();

  const eligibleSet = new Set((validMembers || []).map((m) => m.id));
  if (space?.user_id) eligibleSet.add(space.user_id);
  eligibleSet.delete(post.user_id);

  const blockedOwner = await getBlockedUserIdsSet(db, post.user_id);
  const filteredIds = rawIds.filter((uid) => eligibleSet.has(uid) && !blockedOwner.has(uid));

  const now = nowIso();
  const stmts = [db.prepare('DELETE FROM post_editors WHERE post_id = ?').bind(postId)];
  for (const uid of filteredIds) {
    stmts.push(
      db
        .prepare('INSERT INTO post_editors (post_id, user_id, granted_by, created_at) VALUES (?, ?, ?, ?)')
        .bind(postId, uid, userId, now)
    );
  }
  await db.batch(stmts);
  await logActivity(db, userId, 'post_edit_access_updated', `Updated editors for "${post.title}"`);

  return c.json({ ok: true, editor_ids: filteredIds });
});

app.post('/posts/:id/delete-request/respond', requireAuth, async (c) => {
  const userId = c.get('userId');
  const postId = c.req.param('id');
  const db = c.env.DB;
  const body = await c.req.json().catch(() => ({}));
  const decision = typeof body.decision === 'string' ? body.decision.trim().toLowerCase() : '';

  if (!['approve', 'reject', 'cancel'].includes(decision)) {
    return c.json({ error: 'Decision must be approve, reject, or cancel' }, 400);
  }

  const post = await db
    .prepare('SELECT id, user_id, space_id, title, is_draft, deleted_at FROM posts WHERE id = ? AND deleted_at IS NULL')
    .bind(postId)
    .first();
  if (!post || !post.space_id) {
    return c.json({ error: 'Shared post not found' }, 404);
  }

  const space = await db.prepare('SELECT id, user_id FROM spaces WHERE id = ?').bind(post.space_id).first();
  const reqRow = await db
    .prepare("SELECT * FROM post_delete_requests WHERE post_id = ? AND status = 'pending' ORDER BY created_at DESC LIMIT 1")
    .bind(postId)
    .first();
  if (!reqRow) {
    return c.json({ error: 'No pending delete request found for this post' }, 404);
  }

  const approvers = await getSharedPostDeleteApprovers(db, post, space);
  const approverIds = new Set(approvers.map((a) => a.id));

  if (decision === 'cancel') {
    if (reqRow.requested_by !== userId && post.user_id !== userId && space?.user_id !== userId) {
      return c.json({ error: 'Only the requester or owner can cancel this request' }, 403);
    }
    const resolvedAt = nowIso();
    await db
      .prepare("UPDATE post_delete_requests SET status = 'cancelled', resolved_at = ? WHERE id = ?")
      .bind(resolvedAt, reqRow.id)
      .run();
    return c.json({ ok: true, deleted: false, status: 'cancelled', delete_request: null });
  }

  if (!approverIds.has(userId)) {
    return c.json({ error: 'You are not part of this shared space' }, 403);
  }

  const now = nowIso();
  if (decision === 'reject') {
    await db.batch([
      db
        .prepare('INSERT OR REPLACE INTO post_delete_votes (request_id, user_id, decision, created_at) VALUES (?, ?, ?, ?)')
        .bind(reqRow.id, userId, 'reject', now),
      db
        .prepare("UPDATE post_delete_requests SET status = 'rejected', resolved_at = ? WHERE id = ?")
        .bind(now, reqRow.id),
    ]);
    await logActivity(db, userId, 'shared_delete_rejected', `Declined deletion of "${post.title}"`);
    return c.json({ ok: true, deleted: false, status: 'rejected', delete_request: null });
  }

  await db
    .prepare('INSERT OR REPLACE INTO post_delete_votes (request_id, user_id, decision, created_at) VALUES (?, ?, ?, ?)')
    .bind(reqRow.id, userId, 'approve', now)
    .run();

  const updatedReq = await formatDeleteRequest(db, reqRow, approvers, userId);
  const allApproved = Boolean(updatedReq && updatedReq.pending_users.length === 0);

  if (allApproved) {
    await db.batch([
      db
        .prepare("UPDATE post_delete_requests SET status = 'approved', resolved_at = ? WHERE id = ?")
        .bind(now, reqRow.id),
      db
        .prepare('UPDATE posts SET deleted_at = ?, is_pinned = 0 WHERE id = ?')
        .bind(now, post.id),
    ]);
    await logActivity(db, userId, 'shared_delete_approved', `Approved deletion of shared post "${post.title}"`);
    return c.json({ ok: true, deleted: true, status: 'approved', delete_request: null });
  }

  return c.json({ ok: true, deleted: false, status: 'pending', delete_request: updatedReq });
});

function parseVanishAtInput(raw) {
  return parseIsoTimestampInput(raw, 'vanish date/time');
}

app.post('/posts', requireAuth, async (c) => {
  const userId = c.get('userId');
  const db = c.env.DB;
  const body = await c.req.json().catch(() => ({}));

  const title = typeof body.title === 'string' ? body.title.trim() : '';
  if (!title) {
    return c.json({ error: 'Title is required' }, 400);
  }

  const parsedMood = validateMood(body.mood);
  if (parsedMood.error) return c.json({ error: parsedMood.error }, 400);

  const parsedDateTag = validateDiaryDateTag(body.date_tag, body.client_today);
  if (parsedDateTag.error) return c.json({ error: parsedDateTag.error }, 400);

  const isDraft = body.is_draft ? 1 : 0;
  let scheduledAt = null;
  if (!isDraft && body.scheduled_at !== undefined && body.scheduled_at !== null && body.scheduled_at !== '') {
    const parsedScheduled = parseIsoTimestampInput(body.scheduled_at, 'scheduled publish date/time');
    if (parsedScheduled.error) return c.json({ error: parsedScheduled.error }, 400);
    if (parsedScheduled.value && parsedScheduled.value <= nowIso()) {
      return c.json({ error: 'Scheduled publish date/time must be in the future' }, 400);
    }
    scheduledAt = parsedScheduled.value;
  }

  let vanishAt = null;
  if (body.vanish_at !== undefined) {
    const parsedVanish = parseVanishAtInput(body.vanish_at);
    if (parsedVanish.error) return c.json({ error: parsedVanish.error }, 400);
    vanishAt = parsedVanish.value;
  }

  let unlockAt = null;
  if (body.unlock_at !== undefined) {
    const parsedUnlock = parseIsoTimestampInput(body.unlock_at, 'time-lock unlock date');
    if (parsedUnlock.error) return c.json({ error: parsedUnlock.error }, 400);
    if (parsedUnlock.value && parsedUnlock.value <= nowIso()) {
      return c.json({ error: 'Time-lock unlock date/time must be in the future' }, 400);
    }
    unlockAt = parsedUnlock.value;
  }

  let spaceId = body.space_id || null;
  if (!spaceId && body.quick_thought === true) {
    const existingQuickSpace = await db
      .prepare("SELECT id FROM spaces WHERE user_id = ? AND LOWER(TRIM(name)) = 'quick thoughts' LIMIT 1")
      .bind(userId)
      .first();
    if (existingQuickSpace?.id) {
      spaceId = existingQuickSpace.id;
    } else {
      const qtId = crypto.randomUUID();
      const qtShare = crypto.randomUUID();
      const qtCreated = nowIso();
      await db
        .prepare(
          'INSERT INTO spaces (id, user_id, name, icon, tag_id, show_in_menu, share_link, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)'
        )
        .bind(qtId, userId, 'Quick Thoughts', 'icon:feather', null, 1, qtShare, qtCreated)
        .run();
      spaceId = qtId;
    }
  } else if (spaceId) {
    const targetSpace = await db
      .prepare('SELECT id, user_id FROM spaces WHERE id = ?')
      .bind(spaceId)
      .first();
    const access = await getSpaceAccess(db, targetSpace, userId);
    if (!access.allowed || (!access.isOwner && access.role !== 'contributor')) {
      return c.json({ error: 'You do not have write access to the selected space' }, 403);
    }
  }

  const tagIds = Array.isArray(body.tag_ids) ? [...new Set(body.tag_ids.filter(Boolean))] : [];
  if (tagIds.length > 0) {
    const placeholders = tagIds.map(() => '?').join(',');
    const { results } = await db
      .prepare(`SELECT id FROM tags WHERE user_id = ? AND id IN (${placeholders})`)
      .bind(userId, ...tagIds)
      .all();
    if ((results || []).length !== tagIds.length) {
      return c.json({ error: 'One or more tags do not belong to your account' }, 403);
    }
  }

  const postId = crypto.randomUUID();
  const timestamp = nowIso();
  const passphraseHash = body.passphrase_hash || null;
  const encryptedBody = body.encrypted_body || null;
  const recoveryKeyWrap = passphraseHash ? body.recovery_key_wrap || null : null;
  const postBody = passphraseHash ? '' : typeof body.body === 'string' ? body.body : '';

  const stmts = [
    db
      .prepare(
        `INSERT INTO posts (
          id, user_id, title, subtitle, body, is_markdown, is_draft, is_pinned,
          passphrase_hash, encrypted_body, recovery_key_wrap, date_tag, vanish_at, unlock_at, scheduled_at, mood, space_id, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .bind(
        postId,
        userId,
        title,
        typeof body.subtitle === 'string' ? body.subtitle.trim() : '',
        postBody,
        body.is_markdown ? 1 : 0,
        isDraft,
        body.is_pinned ? 1 : 0,
        passphraseHash,
        encryptedBody,
        recoveryKeyWrap,
        parsedDateTag.value,
        vanishAt,
        unlockAt,
        scheduledAt,
        parsedMood.value,
        spaceId,
        timestamp,
        timestamp
      ),
  ];

  for (const tagId of tagIds) {
    stmts.push(db.prepare('INSERT INTO post_tags (post_id, tag_id) VALUES (?, ?)').bind(postId, tagId));
  }

  await db.batch(stmts);
  const created = await db.prepare('SELECT * FROM posts WHERE id = ?').bind(postId).first();
  const [enriched] = await enrichPosts(db, [created]);
  return c.json({ post: enriched }, 201);
});

app.put('/posts/:id', requireAuth, async (c) => {
  const userId = c.get('userId');
  const postId = c.req.param('id');
  const db = c.env.DB;
  const ip = getClientIp(c);
  const rate = await checkAuthRateLimit(db, `recover:${userId}`, ip);
  if (!rate.allowed) {
    return c.json({ error: 'Too many recovery attempts. Try again in a few minutes.' }, 429);
  }
  const body = await c.req.json().catch(() => ({}));

  const existing = await db
    .prepare('SELECT * FROM posts WHERE id = ? AND deleted_at IS NULL')
    .bind(postId)
    .first();
  if (!existing) {
    return c.json({ error: 'Post not found' }, 404);
  }

  const now = nowIso();
  const existingSpace = existing.space_id
    ? await db.prepare('SELECT id, user_id FROM spaces WHERE id = ?').bind(existing.space_id).first()
    : null;
  const collab = await getPostCollaboratorFlags(db, existing, existingSpace, userId, now);
  if (!collab.canEdit) {
    return c.json({ error: existing.passphrase_hash && !collab.isAuthor ? 'Passphrase-locked entries can only be edited by the author.' : 'Post not found' }, 404);
  }
  const isAuthor = collab.isAuthor;

  const isTimeSealed = Boolean(existing.unlock_at && existing.unlock_at > now);
  if (
    isTimeSealed &&
    (body.body !== undefined ||
      body.subtitle !== undefined ||
      body.passphrase_hash !== undefined ||
      body.encrypted_body !== undefined ||
      body.unlock_at !== undefined)
  ) {
    return c.json({ error: 'Time-locked letters remain sealed until their unlock date.' }, 403);
  }

  let nextSpaceId = existing.space_id;
  if (isAuthor && body.space_id !== undefined) {
    nextSpaceId = body.space_id || null;
    if (nextSpaceId) {
      const targetSpace = await db.prepare('SELECT id, user_id FROM spaces WHERE id = ?').bind(nextSpaceId).first();
      const access = await getSpaceAccess(db, targetSpace, userId);
      if (!access.allowed || (!access.isOwner && access.role !== 'contributor')) {
        return c.json({ error: 'You do not have write access to the selected space' }, 403);
      }
    }
  }

  let nextTagIds = null;
  if (isAuthor && Array.isArray(body.tag_ids)) {
    nextTagIds = [...new Set(body.tag_ids.filter(Boolean))];
    if (nextTagIds.length > 0) {
      const placeholders = nextTagIds.map(() => '?').join(',');
      const { results } = await db
        .prepare(`SELECT id FROM tags WHERE user_id = ? AND id IN (${placeholders})`)
        .bind(userId, ...nextTagIds)
        .all();
      if ((results || []).length !== nextTagIds.length) {
        return c.json({ error: 'One or more tags do not belong to your account' }, 403);
      }
    }
  }

  const nextTitle = body.title !== undefined ? String(body.title).trim() : existing.title;
  if (!nextTitle) {
    return c.json({ error: 'Title is required' }, 400);
  }

  let nextMood = existing.mood || null;
  if (body.mood !== undefined) {
    const parsedMood = validateMood(body.mood);
    if (parsedMood.error) return c.json({ error: parsedMood.error }, 400);
    nextMood = parsedMood.value;
  }

  const nextSubtitle = body.subtitle !== undefined ? String(body.subtitle).trim() : existing.subtitle;
  const nextIsMarkdown = body.is_markdown !== undefined ? (body.is_markdown ? 1 : 0) : existing.is_markdown;
  const nextIsDraft = isAuthor && body.is_draft !== undefined ? (body.is_draft ? 1 : 0) : existing.is_draft;
  const nextIsPinned = isAuthor && body.is_pinned !== undefined ? (body.is_pinned ? 1 : 0) : existing.is_pinned;

  let nextDateTag = existing.date_tag || null;
  if (body.date_tag !== undefined && (body.date_tag || null) !== (existing.date_tag || null)) {
    const parsedDateTag = validateDiaryDateTag(body.date_tag, body.client_today);
    if (parsedDateTag.error) return c.json({ error: parsedDateTag.error }, 400);
    nextDateTag = parsedDateTag.value;
  }

  let nextScheduledAt = existing.scheduled_at || null;
  if (nextIsDraft) {
    nextScheduledAt = null;
  } else if (isAuthor && body.scheduled_at !== undefined) {
    const parsedScheduled = parseIsoTimestampInput(body.scheduled_at, 'scheduled publish date/time');
    if (parsedScheduled.error) return c.json({ error: parsedScheduled.error }, 400);
    if (parsedScheduled.value === null) {
      // Preserve historical scheduled_at once already live so post timestamp never regresses to draft creation time
      nextScheduledAt = existing.scheduled_at && existing.scheduled_at <= now ? existing.scheduled_at : null;
    } else {
      if (parsedScheduled.value !== existing.scheduled_at && parsedScheduled.value <= now) {
        return c.json({ error: 'Scheduled publish date/time must be in the future' }, 400);
      }
      nextScheduledAt = parsedScheduled.value;
    }
  }

  let nextVanishAt = existing.vanish_at || null;
  if (isAuthor && body.vanish_at !== undefined) {
    const parsedVanish = parseVanishAtInput(body.vanish_at);
    if (parsedVanish.error) return c.json({ error: parsedVanish.error }, 400);
    nextVanishAt = parsedVanish.value;
  }

  let nextUnlockAt = existing.unlock_at || null;
  if (isAuthor && body.unlock_at !== undefined) {
    const parsedUnlock = parseIsoTimestampInput(body.unlock_at, 'time-lock unlock date');
    if (parsedUnlock.error) return c.json({ error: parsedUnlock.error }, 400);
    if (parsedUnlock.value && parsedUnlock.value !== existing.unlock_at && parsedUnlock.value <= now) {
      return c.json({ error: 'Time-lock unlock date/time must be in the future' }, 400);
    }
    nextUnlockAt = parsedUnlock.value;
  }

  const nextPassphraseHash = isAuthor && body.passphrase_hash !== undefined
    ? body.passphrase_hash || null
    : existing.passphrase_hash;
  const nextEncryptedBody = isAuthor && body.encrypted_body !== undefined
    ? body.encrypted_body || null
    : existing.encrypted_body;
  const nextRecoveryKeyWrap = !nextPassphraseHash
    ? null
    : isAuthor && body.recovery_key_wrap !== undefined
      ? body.recovery_key_wrap || null
      : existing.recovery_key_wrap || null;
  const nextBody = nextPassphraseHash
    ? ''
    : body.body !== undefined
      ? String(body.body)
      : existing.body;

  const editTs = nowIso();
  const stmts = [
    db
      .prepare(
        `UPDATE posts SET
          title = ?, subtitle = ?, body = ?, is_markdown = ?, is_draft = ?, is_pinned = ?,
          passphrase_hash = ?, encrypted_body = ?, recovery_key_wrap = ?, date_tag = ?, vanish_at = ?, unlock_at = ?, scheduled_at = ?, mood = ?, space_id = ?, last_edited_by = ?, last_edited_at = ?, updated_at = ?
         WHERE id = ?`
      )
      .bind(
        nextTitle,
        nextSubtitle,
        nextBody,
        nextIsMarkdown,
        nextIsDraft,
        nextIsPinned,
        nextPassphraseHash,
        nextEncryptedBody,
        nextRecoveryKeyWrap,
        nextDateTag,
        nextVanishAt,
        nextUnlockAt,
        nextScheduledAt,
        nextMood,
        nextSpaceId,
        userId,
        editTs,
        editTs,
        postId
      ),
  ];

  if (nextTagIds !== null) {
    stmts.push(db.prepare('DELETE FROM post_tags WHERE post_id = ?').bind(postId));
    for (const tagId of nextTagIds) {
      stmts.push(db.prepare('INSERT INTO post_tags (post_id, tag_id) VALUES (?, ?)').bind(postId, tagId));
    }
  }

  await db.batch(stmts);

  if (isAuthor && !existing.passphrase_hash && !nextPassphraseHash && !isTimeSealed && body.body !== undefined) {
    const oldKeys = extractOwnedMediaKeys(existing.body, userId);
    const newKeySet = new Set(extractOwnedMediaKeys(nextBody, userId));
    for (const oldKey of oldKeys) {
      if (!newKeySet.has(oldKey)) {
        await cleanupUnusedOwnedImage(c.env, db, userId, `/api/images/serve/${oldKey}`);
      }
    }
  }

  const updated = await db.prepare('SELECT * FROM posts WHERE id = ?').bind(postId).first();
  const [enriched] = await enrichPosts(db, [updated]);
  return c.json({
    post: {
      ...enriched,
      can_edit: true,
      can_manage_editors: collab.canManageEditors,
    },
  });
});

app.post('/posts/:id/restore', requireAuth, async (c) => {
  const userId = c.get('userId');
  const postId = c.req.param('id');
  const db = c.env.DB;

  const existing = await db
    .prepare('SELECT * FROM posts WHERE id = ? AND user_id = ? AND deleted_at IS NOT NULL')
    .bind(postId, userId)
    .first();
  if (!existing) {
    return c.json({ error: 'Trashed post not found' }, 404);
  }

  const restoreTs = nowIso();
  await db.batch([
    db
      .prepare('UPDATE posts SET deleted_at = NULL, updated_at = ? WHERE id = ? AND user_id = ?')
      .bind(restoreTs, postId, userId),
    db
      .prepare("UPDATE post_delete_requests SET status = 'cancelled', resolved_at = ? WHERE post_id = ? AND status = 'pending'")
      .bind(restoreTs, postId),
  ]);

  const updated = await db.prepare('SELECT * FROM posts WHERE id = ?').bind(postId).first();
  const [enriched] = await enrichPosts(db, [updated]);
  return c.json({ post: enriched });
});

app.post('/posts/:id/recover', requireAuth, async (c) => {
  const secret = c.env?.JWT_SECRET;
  if (!secret) {
    return c.json({ error: 'Server misconfigured: JWT_SECRET secret is not set.' }, 500);
  }
  const userId = c.get('userId');
  const postId = c.req.param('id');
  const db = c.env.DB;
  const ip = getClientIp(c);
  const rate = await checkAuthRateLimit(db, `recover:${userId}`, ip);
  if (!rate.allowed) {
    return c.json({ error: 'Too many recovery attempts. Try again in a few minutes.' }, 429);
  }
  const body = await c.req.json().catch(() => ({}));

  const post = await db
    .prepare('SELECT id, user_id, title, passphrase_hash, encrypted_body, recovery_key_wrap FROM posts WHERE id = ? AND user_id = ? AND deleted_at IS NULL')
    .bind(postId, userId)
    .first();

  if (!post) {
    return c.json({ error: 'Post not found' }, 404);
  }
  if (!post.passphrase_hash || !post.encrypted_body) {
    return c.json({ error: 'This post is not locked' }, 400);
  }
  if (!post.recovery_key_wrap || !post.encrypted_body.startsWith('v3:')) {
    return c.json(
      { error: 'Recovery was not enabled on this older post. Only posts locked with recovery support can be recovered.' },
      400
    );
  }

  const userRow = await db.prepare('SELECT id, password_hash FROM users WHERE id = ?').bind(userId).first();
  const profileRow = await db
    .prepare('SELECT recovery_private_key, recovery_code_hash FROM profiles WHERE id = ?')
    .bind(userId)
    .first();

  if (!userRow || !profileRow?.recovery_private_key) {
    return c.json({ error: 'Recovery keys are not available for this account' }, 400);
  }

  let verified = false;
  if (typeof body.password === 'string' && body.password) {
    if (
      userRow.password_hash &&
      !userRow.password_hash.startsWith('GOOGLE_OAUTH:') &&
      !userRow.password_hash.startsWith('MIGRATION_LOCKED:')
    ) {
      verified = await verifyPassword(body.password, userRow.password_hash);
    }
  } else if (typeof body.recovery_code === 'string' && body.recovery_code.trim()) {
    if (profileRow.recovery_code_hash) {
      verified = await verifyPassword(normalizeRecoveryCode(body.recovery_code), profileRow.recovery_code_hash);
    }
  } else if (typeof body.recover_token === 'string' && body.recover_token) {
    verified = await verifyRecoverToken(body.recover_token, secret, userId).catch(() => false);
  }

  if (!verified) {
    return c.json({ error: 'Verification failed. Check your password or recovery code.' }, 401);
  }

  try {
    const cek = await unwrapPostCekWithRecovery(
      secret,
      userId,
      profileRow.recovery_private_key,
      post.recovery_key_wrap
    );
    await clearAuthRateLimit(db, `recover:${userId}`, ip);
    await logActivity(db, userId, 'post_recovered', `Recovered locked entry "${post.title}"`);
    return c.json({ cek });
  } catch {
    return c.json({ error: 'Unable to unwrap post recovery key.' }, 500);
  }
});

app.delete('/posts/:id', requireAuth, async (c) => {
  const userId = c.get('userId');
  const postId = c.req.param('id');
  const db = c.env.DB;
  const permanent = c.req.query('permanent') === '1';

  const existing = await db.prepare('SELECT id, user_id, title, body, space_id, is_draft, deleted_at, scheduled_at, unlock_at, passphrase_hash FROM posts WHERE id = ?')
    .bind(postId)
    .first();
  if (!existing) {
    return c.json({ error: 'Post not found' }, 404);
  }

  const now = nowIso();
  const space = existing.space_id
    ? await db.prepare('SELECT id, user_id FROM spaces WHERE id = ?').bind(existing.space_id).first()
    : null;
  const collab = await getPostCollaboratorFlags(db, existing, space, userId, now);

  if (existing.user_id !== userId && !(existing.space_id && (collab.isOwner || collab.canEdit))) {
    return c.json({ error: 'Post not found' }, 404);
  }

  // Published posts in multi-user shared spaces require consensus from other users in the space,
  // unless the space owner is deleting or removing the entry.
  if (shouldRequireSharedDeleteConsensus(existing, space, userId)) {
    const approvers = await getSharedPostDeleteApprovers(db, existing, space);
    const otherApprovers = approvers.filter((a) => a.id !== userId);
    if (otherApprovers.length > 0) {
      let reqRow = await db
        .prepare("SELECT * FROM post_delete_requests WHERE post_id = ? AND status = 'pending' ORDER BY created_at DESC LIMIT 1")
        .bind(postId)
        .first();
      if (!reqRow) {
        const reqId = crypto.randomUUID();
        await db.batch([
          db
            .prepare(
              'INSERT INTO post_delete_requests (id, post_id, space_id, requested_by, status, created_at) VALUES (?, ?, ?, ?, ?, ?)'
            )
            .bind(reqId, postId, existing.space_id, userId, 'pending', now),
          db
            .prepare('INSERT OR REPLACE INTO post_delete_votes (request_id, user_id, decision, created_at) VALUES (?, ?, ?, ?)')
            .bind(reqId, userId, 'approve', now),
        ]);
        reqRow = await db.prepare('SELECT * FROM post_delete_requests WHERE id = ?').bind(reqId).first();
        await logActivity(db, userId, 'shared_delete_requested', `Requested deletion of shared post "${existing.title}"`);
      } else {
        await db
          .prepare('INSERT OR REPLACE INTO post_delete_votes (request_id, user_id, decision, created_at) VALUES (?, ?, ?, ?)')
          .bind(reqRow.id, userId, 'approve', now)
          .run();
      }
      const deleteRequest = await formatDeleteRequest(db, reqRow, approvers, userId);
      if (deleteRequest && deleteRequest.pending_users.length === 0) {
        await db.batch([
          db.prepare("UPDATE post_delete_requests SET status = 'approved', resolved_at = ? WHERE id = ?").bind(now, reqRow.id),
          db.prepare('UPDATE posts SET deleted_at = ?, is_pinned = 0 WHERE id = ?').bind(now, postId),
        ]);
        return c.json({ ok: true, trashed: true });
      }
      return c.json({ ok: true, pending_approval: true, delete_request: deleteRequest });
    }
  }

  // Space owners removing another user's post detach it immediately without waiting for members
  if (existing.user_id !== userId) {
    if (!space || space.user_id !== userId) {
      return c.json({ error: 'Only the post author can permanently delete this entry' }, 403);
    }
    await db.batch([
      db
        .prepare("UPDATE post_delete_requests SET status = 'approved', resolved_at = ? WHERE post_id = ? AND status = 'pending'")
        .bind(now, postId),
      db
        .prepare('UPDATE posts SET space_id = NULL, is_pinned = 0 WHERE id = ?')
        .bind(postId),
    ]);
    await logActivity(db, userId, 'space_post_removed', `Removed shared post "${existing.title}" from space`);
    return c.json({ ok: true, removed_from_space: true });
  }

  if (!permanent && !existing.deleted_at) {
    await db.batch([
      db
        .prepare("UPDATE post_delete_requests SET status = 'approved', resolved_at = ? WHERE post_id = ? AND status = 'pending'")
        .bind(now, postId),
      db
        .prepare('UPDATE posts SET deleted_at = ?, is_pinned = 0 WHERE id = ? AND user_id = ?')
        .bind(now, postId, userId),
    ]);
    return c.json({ ok: true, trashed: true });
  }

  await db.batch([
    db
      .prepare("UPDATE post_delete_requests SET status = 'approved', resolved_at = ? WHERE post_id = ? AND status = 'pending'")
      .bind(now, postId),
    db.prepare('DELETE FROM posts WHERE id = ? AND user_id = ?').bind(postId, userId),
  ]);

  const imageKeys = extractOwnedMediaKeys(existing.body, userId);
  for (const key of imageKeys) {
    await cleanupUnusedOwnedImage(c.env, db, userId, `/api/images/serve/${key}`);
  }

  return c.json({ ok: true, permanent: true });
});

// ── Tags Routes ──

app.get('/tags', requireAuth, async (c) => {
  const userId = c.get('userId');
  const { results } = await c.env.DB.prepare(
    'SELECT * FROM tags WHERE user_id = ? ORDER BY created_at ASC'
  )
    .bind(userId)
    .all();
  return c.json({ tags: results || [] });
});

app.post('/tags', requireAuth, async (c) => {
  const userId = c.get('userId');
  const body = await c.req.json().catch(() => ({}));
  const name = typeof body.name === 'string' ? body.name.trim() : '';
  const pillColor = typeof body.pill_color === 'string' ? body.pill_color.trim() : '#3b82f6';
  const textColor = typeof body.text_color === 'string' ? body.text_color.trim() : '#ffffff';

  if (!name || name.length > 20) {
    return c.json({ error: 'Tag name must be 1 to 20 characters' }, 400);
  }
  if (!HEX_COLOR_RE.test(pillColor) || !HEX_COLOR_RE.test(textColor)) {
    return c.json({ error: 'Invalid color format' }, 400);
  }

  const existing = await c.env.DB.prepare('SELECT id FROM tags WHERE user_id = ? AND name = ?')
    .bind(userId, name)
    .first();
  if (existing) {
    return c.json({ error: 'A tag with this name already exists' }, 409);
  }

  const id = crypto.randomUUID();
  const createdAt = nowIso();
  await c.env.DB.prepare(
    'INSERT INTO tags (id, user_id, name, pill_color, text_color, created_at) VALUES (?, ?, ?, ?, ?, ?)'
  )
    .bind(id, userId, name, pillColor, textColor, createdAt)
    .run();

  const tag = await c.env.DB.prepare('SELECT * FROM tags WHERE id = ?').bind(id).first();
  return c.json({ tag }, 201);
});

app.put('/tags/:id', requireAuth, async (c) => {
  const userId = c.get('userId');
  const tagId = c.req.param('id');
  const body = await c.req.json().catch(() => ({}));

  const existing = await c.env.DB.prepare('SELECT * FROM tags WHERE id = ? AND user_id = ?')
    .bind(tagId, userId)
    .first();
  if (!existing) {
    return c.json({ error: 'Tag not found' }, 404);
  }

  const name = body.name !== undefined ? String(body.name).trim() : existing.name;
  const pillColor = body.pill_color !== undefined ? String(body.pill_color).trim() : existing.pill_color;
  const textColor = body.text_color !== undefined ? String(body.text_color).trim() : existing.text_color;

  if (!name || name.length > 20) {
    return c.json({ error: 'Tag name must be 1 to 20 characters' }, 400);
  }
  if (!HEX_COLOR_RE.test(pillColor) || !HEX_COLOR_RE.test(textColor)) {
    return c.json({ error: 'Invalid color format' }, 400);
  }

  const conflict = await c.env.DB.prepare('SELECT id FROM tags WHERE user_id = ? AND name = ? AND id != ?')
    .bind(userId, name, tagId)
    .first();
  if (conflict) {
    return c.json({ error: 'A tag with this name already exists' }, 409);
  }

  await c.env.DB.prepare('UPDATE tags SET name = ?, pill_color = ?, text_color = ? WHERE id = ? AND user_id = ?')
    .bind(name, pillColor, textColor, tagId, userId)
    .run();

  const tag = await c.env.DB.prepare('SELECT * FROM tags WHERE id = ?').bind(tagId).first();
  return c.json({ tag });
});

app.delete('/tags/:id', requireAuth, async (c) => {
  const userId = c.get('userId');
  const tagId = c.req.param('id');
  const res = await c.env.DB.prepare('DELETE FROM tags WHERE id = ? AND user_id = ?')
    .bind(tagId, userId)
    .run();
  if (!res.meta?.changes) {
    return c.json({ error: 'Tag not found' }, 404);
  }
  return c.json({ ok: true });
});

// ── Templates Routes ──

app.get('/templates', requireAuth, async (c) => {
  const userId = c.get('userId');
  const { results } = await c.env.DB.prepare(
    'SELECT id, user_id, name, subtitle, body, mood, created_at FROM post_templates WHERE user_id = ? ORDER BY created_at DESC'
  )
    .bind(userId)
    .all();
  return c.json({ templates: results || [] });
});

app.post('/templates', requireAuth, async (c) => {
  const userId = c.get('userId');
  const db = c.env.DB;
  const body = await c.req.json().catch(() => ({}));
  const name = typeof body.name === 'string' ? body.name.trim().slice(0, 60) : '';
  if (!name) {
    return c.json({ error: 'Template name is required' }, 400);
  }

  const parsedMood = validateMood(body.mood);
  if (parsedMood.error) return c.json({ error: parsedMood.error }, 400);

  const countRow = await db
    .prepare('SELECT COUNT(*) AS cnt FROM post_templates WHERE user_id = ?')
    .bind(userId)
    .first();
  if (Number(countRow?.cnt || 0) >= MAX_TEMPLATES_PER_USER) {
    return c.json({ error: `You can save up to ${MAX_TEMPLATES_PER_USER} custom templates` }, 400);
  }

  const id = crypto.randomUUID();
  const createdAt = nowIso();
  const subtitle = typeof body.subtitle === 'string' ? body.subtitle.trim().slice(0, 200) : '';
  const templateBody = typeof body.body === 'string' ? body.body : '';

  await db
    .prepare(
      'INSERT INTO post_templates (id, user_id, name, subtitle, body, mood, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)'
    )
    .bind(id, userId, name, subtitle, templateBody, parsedMood.value || '', createdAt)
    .run();

  const template = await db.prepare('SELECT * FROM post_templates WHERE id = ?').bind(id).first();
  return c.json({ template }, 201);
});

app.delete('/templates/:id', requireAuth, async (c) => {
  const userId = c.get('userId');
  const templateId = c.req.param('id');
  const res = await c.env.DB.prepare('DELETE FROM post_templates WHERE id = ? AND user_id = ?')
    .bind(templateId, userId)
    .run();
  if (!res.meta?.changes) {
    return c.json({ error: 'Template not found' }, 404);
  }
  return c.json({ ok: true });
});

// ── Spaces Routes ──

app.get('/spaces', requireAuth, async (c) => {
  const userId = c.get('userId');
  const db = c.env.DB;
  const blockedSet = await getBlockedUserIdsSet(db, userId);

  const { results: ownedRows } = await db
    .prepare(
      `SELECT s.*, t.name AS tag_name, 'owner' AS my_role, 0 AS hidden, 0 AS muted,
         (
           SELECT COUNT(*)
           FROM post_delete_requests dr
           JOIN posts dp ON dp.id = dr.post_id
           WHERE dr.space_id = s.id
             AND dr.status = 'pending'
             AND dp.deleted_at IS NULL
             AND NOT EXISTS (
               SELECT 1 FROM post_delete_votes dv
               WHERE dv.request_id = dr.id AND dv.user_id = ? AND dv.decision = 'approve'
             )
         ) AS pending_delete_count
       FROM spaces s
       LEFT JOIN tags t ON t.id = s.tag_id
       WHERE s.user_id = ?
       ORDER BY s.created_at ASC`
    )
    .bind(userId, userId)
    .all();

  const username = await getMyUsername(db, userId);
  const now = nowIso();
  let sharedRows = [];
  if (username) {
    const { results } = await db
      .prepare(
        `SELECT s.*, t.name AS tag_name,
           op.username AS owner_username,
           op.display_name AS owner_display_name,
           COALESCE(sm.role, 'reader') AS my_role,
           COALESCE(sr.hidden, 0) AS hidden,
           COALESCE(sr.muted, 0) AS muted,
           CASE
             WHEN COALESCE(sr.muted, 0) = 1 THEN 0
             ELSE (
               SELECT COUNT(*)
               FROM posts p
               WHERE p.space_id = s.id
                 AND p.deleted_at IS NULL
                 AND p.is_draft = 0
                 AND (p.scheduled_at IS NULL OR p.scheduled_at <= ?)
                 AND p.user_id != ?
                 AND MAX(COALESCE(p.updated_at, p.created_at), COALESCE(p.scheduled_at, '')) > COALESCE(sr.last_read_at, sm.created_at)
             )
           END AS unread_count,
           (
             SELECT COUNT(*)
             FROM post_delete_requests dr
             JOIN posts dp ON dp.id = dr.post_id
             WHERE dr.space_id = s.id
               AND dr.status = 'pending'
               AND dp.deleted_at IS NULL
               AND NOT EXISTS (
                 SELECT 1 FROM post_delete_votes dv
                 WHERE dv.request_id = dr.id AND dv.user_id = ? AND dv.decision = 'approve'
               )
           ) AS pending_delete_count
         FROM spaces s
         LEFT JOIN tags t ON t.id = s.tag_id
         LEFT JOIN profiles op ON op.id = s.user_id
         JOIN space_members sm ON sm.space_id = s.id
         LEFT JOIN space_reads sr ON sr.space_id = s.id AND sr.user_id = ?
         WHERE LOWER(sm.member_username) = LOWER(?) AND s.user_id != ?
         ORDER BY s.created_at ASC`
      )
      .bind(now, userId, userId, userId, username, userId)
      .all();
    sharedRows = (results || []).filter((r) => !blockedSet.has(r.user_id));
  }

  return c.json({
    owned: (ownedRows || []).map(formatSpace),
    shared: sharedRows.map(formatSpace),
  });
});

app.post('/spaces', requireAuth, async (c) => {
  const userId = c.get('userId');
  const db = c.env.DB;
  const body = await c.req.json().catch(() => ({}));
  const name = typeof body.name === 'string' ? body.name.trim() : '';

  if (!name) {
    return c.json({ error: 'Space name is required' }, 400);
  }

  const duplicateSpace = await db
    .prepare('SELECT id FROM spaces WHERE user_id = ? AND LOWER(TRIM(name)) = LOWER(?)')
    .bind(userId, name)
    .first();
  if (duplicateSpace) {
    return c.json({ error: 'A space with this name already exists' }, 409);
  }

  const tagId = body.tag_id || null;
  if (tagId) {
    const ownedTag = await db.prepare('SELECT id FROM tags WHERE id = ? AND user_id = ?').bind(tagId, userId).first();
    if (!ownedTag) {
      return c.json({ error: 'Selected tag does not belong to your account' }, 403);
    }
  }

  const id = crypto.randomUUID();
  const shareLink = crypto.randomUUID();
  const icon = typeof body.icon === 'string' && body.icon.trim() ? body.icon.trim() : '';
  const showInMenu = body.show_in_menu === undefined ? 1 : body.show_in_menu ? 1 : 0;
  const createdAt = nowIso();

  await db
    .prepare(
      'INSERT INTO spaces (id, user_id, name, icon, tag_id, show_in_menu, share_link, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)'
    )
    .bind(id, userId, name, icon, tagId, showInMenu, shareLink, createdAt)
    .run();

  const row = await db
    .prepare(
      'SELECT s.*, t.name AS tag_name FROM spaces s LEFT JOIN tags t ON t.id = s.tag_id WHERE s.id = ?'
    )
    .bind(id)
    .first();

  return c.json({ space: formatSpace(row) }, 201);
});

app.get('/spaces/:id', requireAuth, async (c) => {
  const userId = c.get('userId');
  const spaceId = c.req.param('id');
  const db = c.env.DB;

  const row = await db
    .prepare(
      'SELECT s.*, t.name AS tag_name FROM spaces s LEFT JOIN tags t ON t.id = s.tag_id WHERE s.id = ?'
    )
    .bind(spaceId)
    .first();

  const access = await getSpaceAccess(db, row, userId);
  if (!access.allowed) {
    return c.json({ error: 'Space not available' }, 404);
  }

  const now = nowIso();
  const [memberCountRow, datedCountRow] = await Promise.all([
    db.prepare('SELECT COUNT(*) AS cnt FROM space_members WHERE space_id = ?').bind(spaceId).first(),
    db
      .prepare(
        "SELECT COUNT(*) AS cnt FROM posts WHERE space_id = ? AND deleted_at IS NULL AND is_draft = 0 AND (scheduled_at IS NULL OR scheduled_at <= ?) AND NULLIF(date_tag, '') IS NOT NULL"
      )
      .bind(spaceId, now)
      .first(),
  ]);

  let hidden = 0;
  let muted = 0;
  if (!access.isOwner) {
    const prefRow = await db
      .prepare('SELECT hidden, muted FROM space_reads WHERE space_id = ? AND user_id = ?')
      .bind(spaceId, userId)
      .first();
    hidden = Number(prefRow?.hidden || 0);
    muted = Number(prefRow?.muted || 0);
  }

  const memberCount = Number(memberCountRow?.cnt || 0);
  const datedCount = Number(datedCountRow?.cnt || 0);

  return c.json({
    space: {
      ...formatSpace({ ...row, my_role: access.role, hidden, muted }),
      member_count: memberCount,
      is_shared: !access.isOwner || memberCount > 0,
      has_dated_posts: datedCount > 0,
      dated_count: datedCount,
    },
  });
});

app.post('/spaces/:id/regenerate-link', requireAuth, async (c) => {
  const userId = c.get('userId');
  const spaceId = c.req.param('id');
  const db = c.env.DB;

  const existing = await db.prepare('SELECT id, name FROM spaces WHERE id = ? AND user_id = ?').bind(spaceId, userId).first();
  if (!existing) {
    return c.json({ error: 'Space not found' }, 404);
  }

  const nextLink = crypto.randomUUID();
  await db
    .prepare('UPDATE spaces SET share_link = ? WHERE id = ? AND user_id = ?')
    .bind(nextLink, spaceId, userId)
    .run();

  await logActivity(db, userId, 'share_link_regenerated', `Regenerated invite link for "${existing.name}"`);

  const row = await db
    .prepare("SELECT s.*, t.name AS tag_name, 'owner' AS my_role FROM spaces s LEFT JOIN tags t ON t.id = s.tag_id WHERE s.id = ?")
    .bind(spaceId)
    .first();

  return c.json({ space: formatSpace(row) });
});

app.post('/spaces/:id/preferences', requireAuth, async (c) => {
  const userId = c.get('userId');
  const spaceId = c.req.param('id');
  const db = c.env.DB;
  const body = await c.req.json().catch(() => ({}));

  const space = await db.prepare('SELECT id, user_id FROM spaces WHERE id = ?').bind(spaceId).first();
  const access = await getSpaceAccess(db, space, userId);
  if (!access.allowed || access.isOwner) {
    return c.json({ error: 'Shared space membership not found' }, 404);
  }

  const existing = await db
    .prepare('SELECT last_read_at, hidden, muted FROM space_reads WHERE space_id = ? AND user_id = ?')
    .bind(spaceId, userId)
    .first();

  const nextHidden = body.hidden !== undefined ? (body.hidden ? 1 : 0) : Number(existing?.hidden || 0);
  const nextMuted = body.muted !== undefined ? (body.muted ? 1 : 0) : Number(existing?.muted || 0);
  const lastReadAt = existing?.last_read_at || nowIso();

  await db
    .prepare(
      `INSERT INTO space_reads (space_id, user_id, last_read_at, hidden, muted)
       VALUES (?, ?, ?, ?, ?)
       ON CONFLICT(space_id, user_id) DO UPDATE SET hidden = excluded.hidden, muted = excluded.muted`
    )
    .bind(spaceId, userId, lastReadAt, nextHidden, nextMuted)
    .run();

  return c.json({ ok: true, hidden: Boolean(nextHidden), muted: Boolean(nextMuted) });
});

app.put('/spaces/:id', requireAuth, async (c) => {
  const userId = c.get('userId');
  const spaceId = c.req.param('id');
  const db = c.env.DB;
  const body = await c.req.json().catch(() => ({}));

  const existing = await db.prepare('SELECT * FROM spaces WHERE id = ? AND user_id = ?').bind(spaceId, userId).first();
  if (!existing) {
    return c.json({ error: 'Space not found' }, 404);
  }

  const name = body.name !== undefined ? String(body.name).trim() : existing.name;
  if (!name || name.length > 80) {
    return c.json({ error: 'Space name must be 1 to 80 characters' }, 400);
  }

  const duplicateSpace = await db
    .prepare('SELECT id FROM spaces WHERE user_id = ? AND LOWER(TRIM(name)) = LOWER(?) AND id != ?')
    .bind(userId, name, spaceId)
    .first();
  if (duplicateSpace) {
    return c.json({ error: 'A space with this name already exists' }, 409);
  }

  const icon =
    body.icon !== undefined
      ? typeof body.icon === 'string' && body.icon.trim()
        ? body.icon.trim()
        : ''
      : existing.icon;
  const tagId = body.tag_id !== undefined ? body.tag_id || null : existing.tag_id;
  if (tagId) {
    const ownedTag = await db.prepare('SELECT id FROM tags WHERE id = ? AND user_id = ?').bind(tagId, userId).first();
    if (!ownedTag) {
      return c.json({ error: 'Selected tag does not belong to your account' }, 403);
    }
  }
  const showInMenu = body.show_in_menu !== undefined ? (body.show_in_menu ? 1 : 0) : existing.show_in_menu;
  const showCalendar =
    body.show_calendar !== undefined
      ? body.show_calendar
        ? 1
        : 0
      : existing.show_calendar !== undefined && existing.show_calendar !== null
        ? existing.show_calendar
        : 1;

  await db
    .prepare('UPDATE spaces SET name = ?, icon = ?, tag_id = ?, show_in_menu = ?, show_calendar = ? WHERE id = ? AND user_id = ?')
    .bind(name, icon, tagId, showInMenu, showCalendar, spaceId, userId)
    .run();

  await logActivity(db, userId, 'space_updated', `Updated settings for space "${name}"`);

  const row = await db
    .prepare(
      'SELECT s.*, t.name AS tag_name FROM spaces s LEFT JOIN tags t ON t.id = s.tag_id WHERE s.id = ?'
    )
    .bind(spaceId)
    .first();

  return c.json({ space: formatSpace(row) });
});

app.post('/spaces/:id/leave', requireAuth, async (c) => {
  const userId = c.get('userId');
  const spaceId = c.req.param('id');
  const db = c.env.DB;

  const space = await db.prepare('SELECT id, user_id, name FROM spaces WHERE id = ?').bind(spaceId).first();
  const access = await getSpaceAccess(db, space, userId);
  if (!access.allowed || access.isOwner) {
    return c.json({ error: 'Shared space membership not found' }, 404);
  }

  const username = await getMyUsername(db, userId);
  if (username) {
    await db
      .prepare('DELETE FROM space_members WHERE space_id = ? AND LOWER(member_username) = LOWER(?)')
      .bind(spaceId, username)
      .run();
  }
  await db.prepare('DELETE FROM space_reads WHERE space_id = ? AND user_id = ?').bind(spaceId, userId).run();
  await logActivity(db, userId, 'space_left', `Left shared space "${space.name}"`);

  return c.json({ ok: true });
});

app.delete('/spaces/:id', requireAuth, async (c) => {
  const userId = c.get('userId');
  const spaceId = c.req.param('id');
  const res = await c.env.DB.prepare('DELETE FROM spaces WHERE id = ? AND user_id = ?')
    .bind(spaceId, userId)
    .run();
  if (!res.meta?.changes) {
    return c.json({ error: 'Space not found' }, 404);
  }
  return c.json({ ok: true });
});

app.get('/spaces/:id/posts', requireAuth, async (c) => {
  const userId = c.get('userId');
  const spaceId = c.req.param('id');
  const page = Math.max(0, parseInt(c.req.query('page') || '0', 10) || 0);
  const tagId = (c.req.query('tag') || '').trim();
  const search = (c.req.query('search') || '').trim();
  const excludePinned = c.req.query('exclude_pinned') === '1';
  const db = c.env.DB;
  const now = nowIso();

  const space = await db.prepare('SELECT id, user_id FROM spaces WHERE id = ?').bind(spaceId).first();
  const access = await getSpaceAccess(db, space, userId);
  if (!access.allowed) {
    return c.json({ error: 'Space not available' }, 404);
  }

  const blockedSet = await getBlockedUserIdsSet(db, userId);
  let baseWhere = 'deleted_at IS NULL AND space_id = ? AND is_draft = 0 AND (scheduled_at IS NULL OR scheduled_at <= ?)';
  const baseParams = [spaceId, now];
  if (tagId) {
    baseWhere += ' AND id IN (SELECT post_id FROM post_tags WHERE tag_id = ?)';
    baseParams.push(tagId);
  }

  const searchResult = await executePostSearch(db, {
    baseWhere,
    baseParams,
    search,
    page,
    pageSize: PAGE_SIZE,
    excludePinned,
    includePinnedSeparate: true,
  });

  const totalCount = Number(searchResult.totalCount || 0);
  const hasMore = searchResult.hasMore;
  const posts = (await enrichPosts(db, searchResult.rows)).filter((p) => !blockedSet.has(p.user_id));

  let pinnedPosts = [];
  let unreadCount = 0;
  let lastReadAt = null;
  let pendingDeleteRequests = [];
  if (page === 0) {
    pinnedPosts = (await enrichPosts(db, searchResult.pinnedRows || [])).filter((p) => !blockedSet.has(p.user_id));

    const { results: pendingReqs } = await db
      .prepare(
        `SELECT dr.*, p.title AS post_title, p.user_id AS post_user_id
         FROM post_delete_requests dr
         JOIN posts p ON p.id = dr.post_id
         WHERE dr.space_id = ? AND dr.status = 'pending' AND p.deleted_at IS NULL
         ORDER BY dr.created_at DESC
         LIMIT 20`
      )
      .bind(spaceId)
      .all();

    if ((pendingReqs || []).length > 0) {
      for (const reqRow of pendingReqs) {
        const postStub = { id: reqRow.post_id, user_id: reqRow.post_user_id, space_id: spaceId };
        const approvers = await getSharedPostDeleteApprovers(db, postStub, space);
        const formatted = await formatDeleteRequest(db, reqRow, approvers, userId);
        if (formatted) {
          pendingDeleteRequests.push({
            ...formatted,
            post_title: reqRow.post_title || 'Untitled',
          });
        }
      }
    }

    if (space.user_id !== userId) {
      const username = await getMyUsername(db, userId);
      const [readRow, memberRow] = await Promise.all([
        db.prepare('SELECT last_read_at, hidden, muted FROM space_reads WHERE space_id = ? AND user_id = ?').bind(spaceId, userId).first(),
        username
          ? db
              .prepare('SELECT created_at FROM space_members WHERE space_id = ? AND LOWER(member_username) = LOWER(?)')
              .bind(spaceId, username)
              .first()
          : Promise.resolve(null),
      ]);
      lastReadAt = readRow?.last_read_at || memberRow?.created_at || null;
      if (lastReadAt && !readRow?.muted) {
        const unreadRow = await db
          .prepare(
            `SELECT COUNT(*) AS unread
             FROM posts
             WHERE space_id = ?
               AND deleted_at IS NULL
               AND is_draft = 0
               AND (scheduled_at IS NULL OR scheduled_at <= ?)
               AND user_id != ?
               AND MAX(COALESCE(updated_at, created_at), COALESCE(scheduled_at, '')) > ?`
          )
          .bind(spaceId, now, userId, lastReadAt)
          .first();
        unreadCount = Number(unreadRow?.unread || 0);
      }
      const readTs = nowIso();
      await db
        .prepare(
          `INSERT INTO space_reads (space_id, user_id, last_read_at)
           VALUES (?, ?, ?)
           ON CONFLICT(space_id, user_id) DO UPDATE SET last_read_at = excluded.last_read_at`
        )
        .bind(spaceId, userId, readTs)
        .run();
    }
  }

  return c.json({ posts, pinnedPosts, hasMore, totalCount, unreadCount, lastReadAt, myRole: access.role, pendingDeleteRequests });
});

app.get('/spaces/:id/gallery', requireAuth, async (c) => {
  const userId = c.get('userId');
  const spaceId = c.req.param('id');
  const page = Math.max(0, parseInt(c.req.query('page') || '0', 10) || 0);
  const limit = 20;
  const offset = page * limit;
  const db = c.env.DB;

  const space = await db.prepare('SELECT id, user_id FROM spaces WHERE id = ?').bind(spaceId).first();
  const access = await getSpaceAccess(db, space, userId);
  if (!access.allowed) {
    return c.json({ error: 'Space not available' }, 404);
  }

  const now = nowIso();
  const { results } = await db
    .prepare(
      `SELECT id, title, body, date_tag, ${PUBLISHED_AT_SQL} AS created_at
       FROM posts
       WHERE deleted_at IS NULL
         AND space_id = ?
         AND is_draft = 0
         AND (scheduled_at IS NULL OR scheduled_at <= ?)
         AND (passphrase_hash IS NULL OR passphrase_hash = '')
         AND (unlock_at IS NULL OR unlock_at <= ?)
         AND instr(LOWER(body), '<img') > 0
       ORDER BY is_pinned DESC, ${PUBLISHED_AT_SQL} DESC
       LIMIT ? OFFSET ?`
    )
    .bind(spaceId, now, now, limit + 1, offset)
    .all();

  const rows = results || [];
  const hasMore = rows.length > limit;
  const slice = hasMore ? rows.slice(0, limit) : rows;
  const photos = [];
  const seen = new Set();
  const imgRe = /<img[^>]+src=["']([^"']+)["'][^>]*>/gi;

  for (const row of slice) {
    let match;
    imgRe.lastIndex = 0;
    while ((match = imgRe.exec(row.body || '')) !== null) {
      const src = match[1];
      if (!src || seen.has(`${row.id}:${src}`)) continue;
      seen.add(`${row.id}:${src}`);
      photos.push({
        src,
        postId: row.id,
        title: row.title || 'Untitled',
        date: row.date_tag || (row.created_at || '').slice(0, 10),
      });
    }
  }

  return c.json({ photos, page, hasMore });
});

app.get('/spaces/:id/calendar', requireAuth, async (c) => {
  const userId = c.get('userId');
  const spaceId = c.req.param('id');
  const rawYear = (c.req.query('year') || '').trim();
  const currentYear = new Date().getFullYear();
  if (!/^\d{4}$/.test(rawYear)) {
    return c.json({ error: 'Valid 4-digit year is required' }, 400);
  }
  const year = Number(rawYear) <= currentYear ? rawYear : String(currentYear);
  const includeAll = c.req.query('includeAll') === '1';
  const db = c.env.DB;

  const space = await db.prepare('SELECT id, user_id FROM spaces WHERE id = ?').bind(spaceId).first();
  const access = await getSpaceAccess(db, space, userId);
  if (!access.allowed) {
    return c.json({ error: 'Space not available' }, 404);
  }

  const payload = await buildCalendarPayload(db, {
    scopeWhere: 'space_id = ?',
    scopeParams: [spaceId],
    year,
    includeAll,
    viewerId: userId,
  });

  return c.json(payload);
});

app.post('/spaces/:id/read', requireAuth, async (c) => {
  const userId = c.get('userId');
  const spaceId = c.req.param('id');
  const db = c.env.DB;

  const space = await db.prepare('SELECT id, user_id FROM spaces WHERE id = ?').bind(spaceId).first();
  if (!(await canAccessSpace(db, space, userId))) {
    return c.json({ error: 'Space not available' }, 404);
  }

  const readTs = nowIso();
  await db
    .prepare(
      `INSERT INTO space_reads (space_id, user_id, last_read_at)
       VALUES (?, ?, ?)
       ON CONFLICT(space_id, user_id) DO UPDATE SET last_read_at = excluded.last_read_at`
    )
    .bind(spaceId, userId, readTs)
    .run();

  return c.json({ ok: true, last_read_at: readTs });
});

app.get('/spaces/:id/members', requireAuth, async (c) => {
  const userId = c.get('userId');
  const spaceId = c.req.param('id');
  const db = c.env.DB;

  const space = await db.prepare('SELECT id FROM spaces WHERE id = ? AND user_id = ?').bind(spaceId, userId).first();
  if (!space) {
    return c.json({ error: 'Space not found' }, 404);
  }

  const { results } = await db
    .prepare(
      `SELECT sm.*, p.id AS profile_id, p.display_name, p.avatar_url
       FROM space_members sm
       LEFT JOIN profiles p ON LOWER(p.username) = LOWER(sm.member_username)
       WHERE sm.space_id = ?
       ORDER BY sm.created_at ASC`
    )
    .bind(spaceId)
    .all();

  return c.json({ members: results || [] });
});

app.post('/spaces/:id/members', requireAuth, async (c) => {
  const userId = c.get('userId');
  const spaceId = c.req.param('id');
  const db = c.env.DB;
  const body = await c.req.json().catch(() => ({}));
  const usernameInput = typeof body.username === 'string' ? body.username.trim() : '';
  const role = body.role === 'contributor' ? 'contributor' : 'reader';

  if (!usernameInput) {
    return c.json({ error: 'Username is required' }, 400);
  }

  const space = await db.prepare('SELECT id FROM spaces WHERE id = ? AND user_id = ?').bind(spaceId, userId).first();
  if (!space) {
    return c.json({ error: 'Space not found' }, 404);
  }

  const targetProfile = await db
    .prepare('SELECT id, username, display_name, avatar_url FROM profiles WHERE LOWER(username) = LOWER(?)')
    .bind(usernameInput)
    .first();
  if (!targetProfile) {
    return c.json({ error: 'Username not found' }, 404);
  }
  if (targetProfile.id === userId) {
    return c.json({ error: 'You already own this space' }, 400);
  }
  if (await isUserBlockedBetween(db, userId, targetProfile.id)) {
    return c.json({ error: 'Cannot add this person because one of you has blocked the other' }, 403);
  }

  const existing = await db
    .prepare('SELECT id FROM space_members WHERE space_id = ? AND LOWER(member_username) = LOWER(?)')
    .bind(spaceId, targetProfile.username)
    .first();
  if (existing) {
    return c.json({ error: 'This person is already added to the space' }, 409);
  }

  const id = crypto.randomUUID();
  const createdAt = nowIso();
  await db
    .prepare('INSERT INTO space_members (id, space_id, member_username, role, added_by, created_at) VALUES (?, ?, ?, ?, ?, ?)')
    .bind(id, spaceId, targetProfile.username, role, userId, createdAt)
    .run();

  await logActivity(db, userId, 'space_member_added', `Added @${targetProfile.username} (${role}) to space`);

  const member = await db.prepare('SELECT * FROM space_members WHERE id = ?').bind(id).first();
  return c.json(
    {
      member: member
        ? {
            ...member,
            profile_id: targetProfile.id,
            display_name: targetProfile.display_name,
            avatar_url: targetProfile.avatar_url,
          }
        : member,
    },
    201
  );
});

app.put('/spaces/:id/members/:username', requireAuth, async (c) => {
  const userId = c.get('userId');
  const spaceId = c.req.param('id');
  const username = decodeURIComponent(c.req.param('username'));
  const db = c.env.DB;
  const body = await c.req.json().catch(() => ({}));
  const role = body.role === 'contributor' ? 'contributor' : body.role === 'reader' ? 'reader' : null;

  if (!role) {
    return c.json({ error: 'Role must be reader or contributor' }, 400);
  }

  const space = await db.prepare('SELECT id FROM spaces WHERE id = ? AND user_id = ?').bind(spaceId, userId).first();
  if (!space) {
    return c.json({ error: 'Space not found' }, 404);
  }

  const res = await db
    .prepare('UPDATE space_members SET role = ? WHERE space_id = ? AND LOWER(member_username) = LOWER(?)')
    .bind(role, spaceId, username)
    .run();

  if (!res.meta?.changes) {
    return c.json({ error: 'Member not found' }, 404);
  }

  await logActivity(db, userId, 'space_member_role_changed', `Changed @${username} to ${role}`);
  return c.json({ ok: true, role });
});

app.delete('/spaces/:id/members/:username', requireAuth, async (c) => {
  const userId = c.get('userId');
  const spaceId = c.req.param('id');
  const username = decodeURIComponent(c.req.param('username'));
  const db = c.env.DB;

  const space = await db.prepare('SELECT id FROM spaces WHERE id = ? AND user_id = ?').bind(spaceId, userId).first();
  if (!space) {
    return c.json({ error: 'Space not found' }, 404);
  }

  await db
    .prepare('DELETE FROM space_members WHERE space_id = ? AND LOWER(member_username) = LOWER(?)')
    .bind(spaceId, username)
    .run();

  await logActivity(db, userId, 'space_member_removed', `Removed @${username} from space`);
  return c.json({ ok: true });
});

// ── Shared Space Link Routes ──

app.get('/shared/:shareLink', requireAuth, async (c) => {
  const userId = c.get('userId');
  const shareLink = c.req.param('shareLink');
  const db = c.env.DB;

  const space = await db.prepare('SELECT id, user_id FROM spaces WHERE share_link = ?').bind(shareLink).first();
  if (!(await canAccessSpace(db, space, userId))) {
    return c.json({ error: 'Space unavailable' }, 404);
  }

  return c.json({ space: { id: space.id } });
});

app.get('/shared/:shareLink/post/:postId', requireAuth, async (c) => {
  const userId = c.get('userId');
  const shareLink = c.req.param('shareLink');
  const postId = c.req.param('postId');
  const db = c.env.DB;

  const space = await db.prepare('SELECT id, user_id FROM spaces WHERE share_link = ?').bind(shareLink).first();
  if (!(await canAccessSpace(db, space, userId))) {
    return c.json({ exists: false });
  }

  const now = nowIso();
  const post = await db
    .prepare('SELECT id FROM posts WHERE id = ? AND space_id = ? AND deleted_at IS NULL AND (is_draft = 0 OR user_id = ?) AND (scheduled_at IS NULL OR scheduled_at <= ? OR user_id = ?)')
    .bind(postId, space.id, userId, now, userId)
    .first();

  return c.json({ exists: Boolean(post) });
});

// ── People Routes ──

async function buildPeopleList(db, userId, targetUsername = null) {
  const blockedSet = await getBlockedUserIdsSet(db, userId);
  const { results: ownedSpaces } = await db
    .prepare('SELECT id, name, icon FROM spaces WHERE user_id = ? ORDER BY name ASC')
    .bind(userId)
    .all();

  const spaces = ownedSpaces || [];
  if (spaces.length === 0) return [];

  const spaceIds = spaces.map((s) => s.id);
  const spacesById = new Map(spaces.map((s) => [s.id, s]));

  const members = [];
  for (let i = 0; i < spaceIds.length; i += 50) {
    const chunk = spaceIds.slice(i, i + 50);
    const placeholders = chunk.map(() => '?').join(',');
    let sql = `SELECT space_id, member_username FROM space_members WHERE space_id IN (${placeholders})`;
    const params = [...chunk];
    if (targetUsername) {
      sql += ' AND LOWER(member_username) = LOWER(?)';
      params.push(targetUsername);
    }
    sql += ' ORDER BY member_username ASC';
    const { results } = await db.prepare(sql).bind(...params).all();
    members.push(...(results || []));
  }

  if (members.length === 0) return [];

  const usernames = [...new Set(members.map((m) => m.member_username).filter(Boolean))];
  const profilesByUsername = new Map();
  for (let i = 0; i < usernames.length; i += 50) {
    const chunk = usernames.slice(i, i + 50);
    const placeholders = chunk.map(() => '?').join(',');
    const { results } = await db
      .prepare(`SELECT id, username, display_name, avatar_url FROM profiles WHERE username IN (${placeholders})`)
      .bind(...chunk)
      .all();
    for (const p of results || []) {
      profilesByUsername.set(p.username.toLowerCase(), p);
    }
  }

  const peopleMap = new Map();
  for (const m of members) {
    const key = m.member_username.toLowerCase();
    const prof = profilesByUsername.get(key);
    if (prof?.id && blockedSet.has(prof.id)) continue;
    const space = spacesById.get(m.space_id);
    if (!space) continue;
    if (!peopleMap.has(key)) {
      peopleMap.set(key, { canonicalUsername: m.member_username, spaces: new Map() });
    }
    peopleMap.get(key).spaces.set(space.id, space);
  }

  return [...peopleMap.entries()]
    .map(([lowerKey, entry]) => {
      const profile = profilesByUsername.get(lowerKey);
      const username = profile?.username || entry.canonicalUsername;
      const personSpaces = [...entry.spaces.values()];
      return {
        id: profile?.id || '',
        username,
        displayName: profile?.display_name || username,
        avatarUrl: profile?.avatar_url || '',
        spaceCount: personSpaces.length,
        spaces: personSpaces,
      };
    })
    .sort((a, b) => (a.displayName || a.username).localeCompare(b.displayName || b.username));
}

app.get('/people', requireAuth, async (c) => {
  const userId = c.get('userId');
  const people = await buildPeopleList(c.env.DB, userId);
  return c.json({ people });
});

app.get('/people/blocked', requireAuth, async (c) => {
  const userId = c.get('userId');
  const db = c.env.DB;
  const { results } = await db
    .prepare(
      `SELECT ub.blocked_id AS id, COALESCE(p.username, ub.blocked_username) AS username,
              COALESCE(p.display_name, p.username, ub.blocked_username) AS display_name,
              p.avatar_url, ub.created_at
       FROM user_blocks ub
       LEFT JOIN profiles p ON p.id = ub.blocked_id
       WHERE ub.blocker_id = ?
       ORDER BY ub.created_at DESC`
    )
    .bind(userId)
    .all();

  return c.json({ blocked: results || [] });
});

app.post('/people/block', requireAuth, async (c) => {
  const userId = c.get('userId');
  const db = c.env.DB;
  const body = await c.req.json().catch(() => ({}));
  const usernameInput = typeof body.username === 'string' ? body.username.trim() : '';
  const userIdInput = typeof body.user_id === 'string' ? body.user_id.trim() : '';

  if (!usernameInput && !userIdInput) {
    return c.json({ error: 'Username is required' }, 400);
  }

  const targetProfile = userIdInput
    ? await db.prepare('SELECT id, username, display_name, avatar_url FROM profiles WHERE id = ?').bind(userIdInput).first()
    : await db.prepare('SELECT id, username, display_name, avatar_url FROM profiles WHERE LOWER(username) = LOWER(?)').bind(usernameInput).first();

  if (!targetProfile) {
    return c.json({ error: 'User not found' }, 404);
  }
  if (targetProfile.id === userId) {
    return c.json({ error: 'You cannot block yourself' }, 400);
  }

  const myUsername = await getMyUsername(db, userId);
  const now = nowIso();
  const stmts = [
    db
      .prepare('INSERT OR REPLACE INTO user_blocks (blocker_id, blocked_id, blocked_username, created_at) VALUES (?, ?, ?, ?)')
      .bind(userId, targetProfile.id, targetProfile.username, now),
    db
      .prepare(
        `DELETE FROM space_members
         WHERE LOWER(member_username) = LOWER(?)
           AND space_id IN (SELECT id FROM spaces WHERE user_id = ?)`
      )
      .bind(targetProfile.username, userId),
    db
      .prepare(
        `DELETE FROM space_reads
         WHERE user_id = ? AND space_id IN (SELECT id FROM spaces WHERE user_id = ?)`
      )
      .bind(targetProfile.id, userId),
    db
      .prepare(
        `DELETE FROM post_editors
         WHERE user_id = ? AND post_id IN (SELECT id FROM posts WHERE user_id = ?)`
      )
      .bind(targetProfile.id, userId),
  ];

  if (myUsername) {
    stmts.push(
      db
        .prepare(
          `DELETE FROM space_members
           WHERE LOWER(member_username) = LOWER(?)
             AND space_id IN (SELECT id FROM spaces WHERE user_id = ?)`
        )
        .bind(myUsername, targetProfile.id),
      db
        .prepare(
          `DELETE FROM space_reads
           WHERE user_id = ? AND space_id IN (SELECT id FROM spaces WHERE user_id = ?)`
        )
        .bind(userId, targetProfile.id),
      db
        .prepare(
          `DELETE FROM post_editors
           WHERE user_id = ? AND post_id IN (SELECT id FROM posts WHERE user_id = ?)`
        )
        .bind(userId, targetProfile.id)
    );
  }

  await db.batch(stmts);
  await logActivity(db, userId, 'user_blocked', `Blocked @${targetProfile.username}`);

  return c.json({
    ok: true,
    blocked: {
      id: targetProfile.id,
      username: targetProfile.username,
      display_name: targetProfile.display_name || targetProfile.username,
      avatar_url: targetProfile.avatar_url || null,
      created_at: now,
    },
  });
});

app.delete('/people/block/:username', requireAuth, async (c) => {
  const userId = c.get('userId');
  const targetUsername = decodeURIComponent(c.req.param('username'));
  const db = c.env.DB;

  const res = await db
    .prepare('DELETE FROM user_blocks WHERE blocker_id = ? AND LOWER(blocked_username) = LOWER(?)')
    .bind(userId, targetUsername)
    .run();

  if (res.meta?.changes) {
    await logActivity(db, userId, 'user_unblocked', `Unblocked @${targetUsername}`);
  }
  return c.json({ ok: true });
});

app.get('/people/:username', requireAuth, async (c) => {
  const userId = c.get('userId');
  const targetUsername = decodeURIComponent(c.req.param('username'));
  const people = await buildPeopleList(c.env.DB, userId, targetUsername);
  if (people.length === 0) {
    return c.json({ error: 'Person not found in your spaces' }, 404);
  }
  return c.json({ person: people[0] });
});

// ── Media Upload & Delete Routes (Images & Voice Memo Audio) ──

function matchesMediaSignature(mimeType, bytes) {
  if (!bytes || bytes.byteLength < 8) return false;
  if (mimeType === 'image/png') {
    return bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47;
  }
  if (mimeType === 'image/jpeg') {
    return bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
  }
  if (mimeType === 'image/gif') {
    return bytes[0] === 0x47 && bytes[1] === 0x49 && bytes[2] === 0x46 && bytes[3] === 0x38;
  }
  if (mimeType === 'image/webp') {
    return (
      bytes.byteLength >= 12 &&
      bytes[0] === 0x52 && bytes[1] === 0x49 && bytes[2] === 0x46 && bytes[3] === 0x46 &&
      bytes[8] === 0x57 && bytes[9] === 0x45 && bytes[10] === 0x42 && bytes[11] === 0x50
    );
  }
  if (mimeType === 'image/avif' || mimeType === 'audio/mp4') {
    return (
      bytes.byteLength >= 12 &&
      bytes[4] === 0x66 && bytes[5] === 0x74 && bytes[6] === 0x79 && bytes[7] === 0x70
    );
  }
  if (mimeType === 'audio/webm') {
    return bytes[0] === 0x1a && bytes[1] === 0x45 && bytes[2] === 0xdf && bytes[3] === 0xa3;
  }
  if (mimeType === 'audio/ogg') {
    return bytes[0] === 0x4f && bytes[1] === 0x67 && bytes[2] === 0x67 && bytes[3] === 0x53;
  }
  if (mimeType === 'audio/wav') {
    return (
      bytes.byteLength >= 12 &&
      bytes[0] === 0x52 && bytes[1] === 0x49 && bytes[2] === 0x46 && bytes[3] === 0x46 &&
      bytes[8] === 0x57 && bytes[9] === 0x41 && bytes[10] === 0x56 && bytes[11] === 0x45
    );
  }
  if (mimeType === 'audio/mpeg') {
    const isId3 = bytes[0] === 0x49 && bytes[1] === 0x44 && bytes[2] === 0x33;
    const isFrameSync = bytes[0] === 0xff && (bytes[1] & 0xe0) === 0xe0;
    return isId3 || isFrameSync;
  }
  return false;
}

async function handleMediaUpload(c) {
  const userId = c.get('userId');
  const formData = await c.req.formData().catch(() => null);
  const file = formData?.get('file');

  if (!file || typeof file === 'string') {
    return c.json({ error: 'Media file is required' }, 400);
  }

  const mimeType = normalizeMimeType(file.type);
  const ext = ALLOWED_MEDIA_TYPES[mimeType];
  if (!ext) {
    return c.json(
      { error: 'Allowed formats: PNG, JPEG, WebP, GIF, AVIF images and WebM, M4A, MP3, OGG, WAV audio' },
      400
    );
  }

  const buffer = await file.arrayBuffer();
  const headerBytes = new Uint8Array(buffer.slice(0, 16));
  if (!matchesMediaSignature(mimeType, headerBytes)) {
    return c.json({ error: 'Uploaded file content does not match its declared media type' }, 400);
  }
  const key = `${userId}/${crypto.randomUUID()}.${ext}`;

  if (c.env.IMAGES) {
    if (buffer.byteLength > R2_MAX_IMAGE_BYTES) {
      return c.json({ error: 'File must be 5 MB or smaller' }, 400);
    }
    await c.env.IMAGES.put(key, buffer, {
      httpMetadata: { contentType: mimeType },
    });
  } else {
    if (buffer.byteLength > D1_MAX_IMAGE_BYTES) {
      return c.json(
        { error: 'File must be 2 MB or smaller (or enable R2 storage for up to 5 MB)' },
        400
      );
    }
    const bytes = new Uint8Array(buffer);
    if (bytes.byteLength <= D1_CHUNK_BYTES) {
      await c.env.DB.prepare('INSERT INTO media (key, user_id, content_type, data) VALUES (?, ?, ?, ?)')
        .bind(key, userId, mimeType, bytes)
        .run();
    } else {
      const stmts = [
        c.env.DB.prepare('INSERT INTO media (key, user_id, content_type, data) VALUES (?, ?, ?, ?)')
          .bind(key, userId, mimeType, new Uint8Array(0)),
      ];
      let idx = 0;
      for (let offset = 0; offset < bytes.byteLength; offset += D1_CHUNK_BYTES) {
        stmts.push(
          c.env.DB.prepare('INSERT INTO media_chunks (key, idx, data) VALUES (?, ?, ?)')
            .bind(key, idx, bytes.subarray(offset, offset + D1_CHUNK_BYTES))
        );
        idx++;
      }
      await c.env.DB.batch(stmts);
    }
  }

  return c.json({ url: `/api/images/serve/${key}`, content_type: mimeType }, 201);
}

app.post('/images', requireAuth, handleMediaUpload);
app.post('/media', requireAuth, handleMediaUpload);

app.delete('/images/*', requireAuth, async (c) => {
  const userId = c.get('userId');
  const key = decodeURIComponent(c.req.path.replace(/^\/api\/images\//, ''));
  if (!key || !key.startsWith(`${userId}/`)) {
    return c.json({ error: 'Forbidden' }, 403);
  }

  if (c.env.IMAGES) {
    await c.env.IMAGES.delete(key);
  }
  await c.env.DB.prepare('DELETE FROM media WHERE key = ? AND user_id = ?').bind(key, userId).run();
  return c.json({ ok: true });
});

// ── Data Export & Import Routes ──

app.get('/data/export', requireAuth, async (c) => {
  const userId = c.get('userId');
  const db = c.env.DB;
  const from = (c.req.query('from') || '').trim();
  const to = (c.req.query('to') || '').trim();
  const dateRe = /^\d{4}-\d{2}-\d{2}$/;

  if ((from && !dateRe.test(from)) || (to && !dateRe.test(to))) {
    return c.json({ error: 'Export date range must use YYYY-MM-DD format' }, 400);
  }
  if (from && to && from > to) {
    return c.json({ error: 'Start date must be on or before end date' }, 400);
  }

  let postsSql = 'SELECT * FROM posts WHERE user_id = ? AND deleted_at IS NULL';
  const postsParams = [userId];
  if (from) {
    postsSql += " AND COALESCE(NULLIF(date_tag, ''), substr(created_at, 1, 10)) >= ?";
    postsParams.push(from);
  }
  if (to) {
    postsSql += " AND COALESCE(NULLIF(date_tag, ''), substr(created_at, 1, 10)) <= ?";
    postsParams.push(to);
  }
  postsSql += ' ORDER BY created_at DESC';

  const [userRow, profile, tagsRes, spacesRes, postsRes] = await Promise.all([
    db.prepare('SELECT id, email, password_hash FROM users WHERE id = ?').bind(userId).first(),
    db.prepare('SELECT * FROM profiles WHERE id = ?').bind(userId).first(),
    db.prepare('SELECT * FROM tags WHERE user_id = ? ORDER BY created_at ASC').bind(userId).all(),
    db.prepare('SELECT * FROM spaces WHERE user_id = ? ORDER BY created_at ASC').bind(userId).all(),
    db.prepare(postsSql).bind(...postsParams).all(),
  ]);

  const rawPosts = postsRes.results || [];
  const postTags = [];
  for (let i = 0; i < rawPosts.length; i += 50) {
    const chunk = rawPosts.slice(i, i + 50).map((p) => p.id);
    const placeholders = chunk.map(() => '?').join(',');
    const { results } = await db
      .prepare(`SELECT post_id, tag_id FROM post_tags WHERE post_id IN (${placeholders})`)
      .bind(...chunk)
      .all();
    postTags.push(...(results || []));
  }

  const isFiltered = Boolean(from || to);
  let exportedSpaces = spacesRes.results || [];
  let exportedTags = tagsRes.results || [];

  if (isFiltered) {
    const usedSpaceIds = new Set(rawPosts.map((p) => p.space_id).filter(Boolean));
    exportedSpaces = exportedSpaces.filter((s) => usedSpaceIds.has(s.id));

    const usedTagIds = new Set(postTags.map((pt) => pt.tag_id).filter(Boolean));
    for (const s of exportedSpaces) {
      if (s.tag_id) usedTagIds.add(s.tag_id);
    }
    exportedTags = exportedTags.filter((t) => usedTagIds.has(t.id));
  }

  const spaces = exportedSpaces.map((s) => ({
    ...s,
    show_in_menu: Boolean(s.show_in_menu),
  }));

  const posts = rawPosts.map((p) => ({
    ...p,
    is_markdown: Boolean(p.is_markdown),
    is_draft: Boolean(p.is_draft),
    is_pinned: Boolean(p.is_pinned),
  }));

  await logActivity(db, userId, 'data_exported', `Exported ${posts.length} entry(s)`);

  return c.json({
    version: 2,
    exported_at: nowIso(),
    ...(isFiltered ? { export_range: { from: from || null, to: to || null } } : {}),
    profile: formatProfileForClient(profile, userRow),
    tags: exportedTags,
    spaces,
    posts,
    post_tags: postTags,
  });
});

app.post('/data/import', requireAuth, async (c) => {
  const userId = c.get('userId');
  const db = c.env.DB;
  const data = await c.req.json().catch(() => null);

  if (!data || !data.version) {
    return c.json({ error: 'Invalid export file' }, 400);
  }

  const [existingTagsRes, existingSpacesRes, existingPostsRes] = await Promise.all([
    db.prepare('SELECT id, name FROM tags WHERE user_id = ?').bind(userId).all(),
    db.prepare('SELECT id, name FROM spaces WHERE user_id = ?').bind(userId).all(),
    db
      .prepare('SELECT id, title, date_tag, created_at, space_id FROM posts WHERE user_id = ? AND deleted_at IS NULL')
      .bind(userId)
      .all(),
  ]);
  const tagNameMap = new Map((existingTagsRes.results || []).map((t) => [t.name, t.id]));
  const tagIdMap = new Map();

  const tagInserts = [];
  for (const tag of data.tags || []) {
    const name = typeof tag.name === 'string' ? tag.name.trim().slice(0, 20) : '';
    if (!name) continue;
    if (tagNameMap.has(name)) {
      if (tag.id) tagIdMap.set(tag.id, tagNameMap.get(name));
      continue;
    }
    const newId = crypto.randomUUID();
    const pillColor = HEX_COLOR_RE.test(tag.pill_color || '') ? tag.pill_color : '#3b82f6';
    const textColor = HEX_COLOR_RE.test(tag.text_color || '') ? tag.text_color : '#ffffff';
    tagNameMap.set(name, newId);
    if (tag.id) tagIdMap.set(tag.id, newId);
    tagInserts.push(
      db
        .prepare('INSERT INTO tags (id, user_id, name, pill_color, text_color, created_at) VALUES (?, ?, ?, ?, ?, ?)')
        .bind(newId, userId, name, pillColor, textColor, tag.created_at || nowIso())
    );
  }

  const spaceNameMap = new Map(
    (existingSpacesRes.results || []).map((s) => [s.name.trim().toLowerCase(), s.id])
  );
  const spaceIdMap = new Map();
  const spaceInserts = [];
  for (const space of data.spaces || []) {
    const name = typeof space.name === 'string' ? space.name.trim() : '';
    if (!name) continue;
    const nameKey = name.toLowerCase();
    if (spaceNameMap.has(nameKey)) {
      if (space.id) spaceIdMap.set(space.id, spaceNameMap.get(nameKey));
      continue;
    }
    const newId = crypto.randomUUID();
    spaceNameMap.set(nameKey, newId);
    if (space.id) spaceIdMap.set(space.id, newId);
    const mappedTagId = space.tag_id ? tagIdMap.get(space.tag_id) || null : null;
    spaceInserts.push(
      db
        .prepare(
          'INSERT INTO spaces (id, user_id, name, icon, tag_id, show_in_menu, share_link, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)'
        )
        .bind(
          newId,
          userId,
          name,
          space.icon || '',
          mappedTagId,
          space.show_in_menu === false || space.show_in_menu === 0 ? 0 : 1,
          crypto.randomUUID(),
          space.created_at || nowIso()
        )
    );
  }

  const existingPostIdSet = new Set();
  const existingSignatureSet = new Set();
  const buildPostSignature = (title, dateTag, createdAt, spaceId) =>
    `${String(title || '').trim().toLowerCase()}|${dateTag || ''}|${String(createdAt || '').slice(0, 19)}|${spaceId || ''}`;

  for (const ep of existingPostsRes.results || []) {
    existingPostIdSet.add(ep.id);
    existingSignatureSet.add(buildPostSignature(ep.title, ep.date_tag, ep.created_at, ep.space_id));
  }

  const postIdMap = new Map();
  const postInserts = [];
  let skippedPosts = 0;

  for (const post of data.posts || []) {
    const mappedSpaceId = post.space_id ? spaceIdMap.get(post.space_id) || null : null;
    const postTitle = typeof post.title === 'string' ? post.title : '';
    const postCreatedAt = post.created_at || nowIso();
    const signature = buildPostSignature(postTitle, post.date_tag || null, postCreatedAt, mappedSpaceId);

    if ((post.id && existingPostIdSet.has(post.id)) || existingSignatureSet.has(signature)) {
      skippedPosts += 1;
      continue;
    }

    existingSignatureSet.add(signature);
    const newId = crypto.randomUUID();
    if (post.id) postIdMap.set(post.id, newId);
    const parsedVanish =
      post.vanish_at !== undefined && post.vanish_at !== null && post.vanish_at !== ''
        ? parseIsoTimestampInput(post.vanish_at, 'vanish date/time')
        : { value: null };
    const parsedUnlock =
      post.unlock_at !== undefined && post.unlock_at !== null && post.unlock_at !== ''
        ? parseIsoTimestampInput(post.unlock_at, 'unlock date/time')
        : { value: null };
    const parsedScheduled =
      post.scheduled_at !== undefined && post.scheduled_at !== null && post.scheduled_at !== ''
        ? parseIsoTimestampInput(post.scheduled_at, 'scheduled date/time')
        : { value: null };
    const parsedMood = validateMood(post.mood);

    postInserts.push(
      db
        .prepare(
          `INSERT INTO posts (
            id, user_id, title, subtitle, body, is_markdown, is_draft, is_pinned,
            passphrase_hash, encrypted_body, recovery_key_wrap, date_tag, vanish_at, unlock_at, scheduled_at, mood, space_id, created_at, updated_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
        )
        .bind(
          newId,
          userId,
          postTitle,
          typeof post.subtitle === 'string' ? post.subtitle : '',
          post.passphrase_hash ? '' : typeof post.body === 'string' ? post.body : '',
          post.is_markdown ? 1 : 0,
          post.is_draft ? 1 : 0,
          post.is_pinned ? 1 : 0,
          post.passphrase_hash || null,
          post.encrypted_body || null,
          post.recovery_key_wrap || null,
          post.date_tag || null,
          parsedVanish.value || null,
          parsedUnlock.value || null,
          parsedScheduled.value || null,
          parsedMood.value || null,
          mappedSpaceId,
          postCreatedAt,
          post.updated_at || postCreatedAt
        )
    );
  }

  const postTagInserts = [];
  const seenPairs = new Set();
  for (const pt of data.post_tags || []) {
    const newPostId = postIdMap.get(pt.post_id);
    const newTagId = tagIdMap.get(pt.tag_id);
    if (!newPostId || !newTagId) continue;
    const pairKey = `${newPostId}:${newTagId}`;
    if (seenPairs.has(pairKey)) continue;
    seenPairs.add(pairKey);
    postTagInserts.push(
      db.prepare('INSERT OR IGNORE INTO post_tags (post_id, tag_id) VALUES (?, ?)').bind(newPostId, newTagId)
    );
  }

  const allStmts = [...tagInserts, ...spaceInserts, ...postInserts, ...postTagInserts];
  for (let i = 0; i < allStmts.length; i += 50) {
    await db.batch(allStmts.slice(i, i + 50));
  }

  await logActivity(
    db,
    userId,
    'data_imported',
    `Imported ${postInserts.length} entry(s), skipped ${skippedPosts} duplicate(s)`
  );

  return c.json({
    ok: true,
    imported: {
      tags: tagInserts.length,
      spaces: spaceInserts.length,
      posts: postInserts.length,
    },
    skipped: {
      posts: skippedPosts,
    },
  });
});

app.notFound((c) => c.json({ error: 'API endpoint not found', code: 'NOT_FOUND' }, 404));

app.onError((err, c) => {
  if (err instanceof SearchSyntaxError || err?.code === 'INVALID_SEARCH_SYNTAX') {
    return c.json({ error: err.message, code: 'INVALID_SEARCH_SYNTAX' }, 400);
  }
  console.error('API Error:', err);
  return c.json({ error: 'An unexpected server error occurred. Please try again.', code: 'INTERNAL_ERROR' }, 500);
});

export const onRequest = handle(app);
