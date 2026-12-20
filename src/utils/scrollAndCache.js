const MAX_SCROLL_ENTRIES = 60;
const MAX_FEED_CACHE_ENTRIES = 25;
const FEED_CACHE_TTL_MS = 5 * 60 * 1000;

const scrollPositions = new Map();
const feedCache = new Map();

function trimMap(map, maxEntries) {
  while (map.size > maxEntries) {
    const oldestKey = map.keys().next().value;
    map.delete(oldestKey);
  }
}

export function makeRouteKey(pathname, search = '') {
  return `${pathname || '/'}${search || ''}`;
}

export function saveScrollPosition(routeKey, scrollTop) {
  if (!routeKey) return;
  const value = Math.max(0, Number(scrollTop) || 0);
  if (scrollPositions.has(routeKey)) {
    scrollPositions.delete(routeKey);
  }
  scrollPositions.set(routeKey, value);
  trimMap(scrollPositions, MAX_SCROLL_ENTRIES);
}

export function getSavedScrollPosition(routeKey) {
  if (!routeKey) return 0;
  return scrollPositions.get(routeKey) ?? 0;
}

export function setFeedCache(cacheKey, value) {
  if (!cacheKey || !value) return;
  if (feedCache.has(cacheKey)) {
    feedCache.delete(cacheKey);
  }
  feedCache.set(cacheKey, {
    ...value,
    savedAt: Date.now(),
  });
  trimMap(feedCache, MAX_FEED_CACHE_ENTRIES);
}

export function getFeedCache(cacheKey) {
  if (!cacheKey) return null;
  const entry = feedCache.get(cacheKey);
  if (!entry) return null;
  if (Date.now() - entry.savedAt > FEED_CACHE_TTL_MS) {
    feedCache.delete(cacheKey);
    return null;
  }
  return entry;
}

export function invalidateFeedCache(prefix = '') {
  if (!prefix) {
    feedCache.clear();
    return;
  }
  for (const key of [...feedCache.keys()]) {
    if (key.startsWith(prefix)) {
      feedCache.delete(key);
    }
  }
}

export function updatePostInFeedCache(updatedPost) {
  if (!updatedPost?.id) return;
  for (const [key, entry] of feedCache.entries()) {
    let changed = false;
    const nextEntry = { ...entry };
    if (Array.isArray(entry.posts)) {
      const idx = entry.posts.findIndex((p) => p.id === updatedPost.id);
      if (idx !== -1) {
        nextEntry.posts = entry.posts.map((p) => (p.id === updatedPost.id ? { ...p, ...updatedPost } : p));
        changed = true;
      }
    }
    if (Array.isArray(entry.pinnedPosts)) {
      const existsPinned = entry.pinnedPosts.some((p) => p.id === updatedPost.id);
      if (existsPinned || updatedPost.is_pinned) {
        const others = entry.pinnedPosts.filter((p) => p.id !== updatedPost.id);
        nextEntry.pinnedPosts = updatedPost.is_pinned ? [{ ...updatedPost }, ...others] : others;
        changed = true;
      }
    }
    if (changed) {
      feedCache.set(key, nextEntry);
    }
  }
}

export function removePostFromFeedCache(postId) {
  if (!postId) return;
  for (const [key, entry] of feedCache.entries()) {
    let changed = false;
    const nextEntry = { ...entry };
    if (Array.isArray(entry.posts) && entry.posts.some((p) => p.id === postId)) {
      nextEntry.posts = entry.posts.filter((p) => p.id !== postId);
      changed = true;
    }
    if (Array.isArray(entry.pinnedPosts) && entry.pinnedPosts.some((p) => p.id === postId)) {
      nextEntry.pinnedPosts = entry.pinnedPosts.filter((p) => p.id !== postId);
      changed = true;
    }
    if (changed) {
      feedCache.set(key, nextEntry);
    }
  }
}
