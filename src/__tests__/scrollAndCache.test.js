import { describe, it, expect, beforeEach } from 'vitest';
import {
  getFeedCache,
  getSavedScrollPosition,
  invalidateFeedCache,
  makeRouteKey,
  removePostFromFeedCache,
  saveScrollPosition,
  setFeedCache,
  updatePostInFeedCache,
} from '../utils/scrollAndCache';

describe('scrollAndCache store', () => {
  beforeEach(() => {
    invalidateFeedCache();
  });

  it('preserves and clamps route scroll positions independently', () => {
    const homeKey = makeRouteKey('/', '');
    const spaceKey = makeRouteKey('/space/s1', '?view=posts');

    saveScrollPosition(homeKey, 842);
    saveScrollPosition(spaceKey, -40);

    expect(getSavedScrollPosition(homeKey)).toBe(842);
    expect(getSavedScrollPosition(spaceKey)).toBe(0);
    expect(getSavedScrollPosition('/missing')).toBe(0);
  });

  it('stores, updates, and removes cached posts across feeds without clobbering scroll lists', () => {
    setFeedCache('home:all', {
      posts: [
        { id: 'p1', title: 'Old title', is_pinned: false },
        { id: 'p2', title: 'Second entry', is_pinned: false },
      ],
      pinnedPosts: [],
      page: 2,
      hasMore: true,
    });

    updatePostInFeedCache({ id: 'p1', title: 'Updated title', is_pinned: true });
    let cached = getFeedCache('home:all');
    expect(cached.posts[0].title).toBe('Updated title');
    expect(cached.pinnedPosts).toHaveLength(1);
    expect(cached.page).toBe(2);

    removePostFromFeedCache('p2');
    cached = getFeedCache('home:all');
    expect(cached.posts.map((p) => p.id)).toEqual(['p1']);

    invalidateFeedCache('home:');
    expect(getFeedCache('home:all')).toBeNull();
  });
});
