import { useState, useEffect, useRef, useCallback } from 'react';
import { apiGetPinnedPosts, apiGetPosts } from '../api';
import { useAuth } from '../contexts/AuthContext';
import PostCard from '../components/PostCard';
import PinnedPostsRail from '../components/PinnedPostsRail';
import TagPill from '../components/TagPill';
import ErrorPage from './ErrorPage';
import { sortPostsByCreatedAt } from '../utils/postOrdering';
import './Home.css';

export default function Home({ searchQuery = '' }) {
  const { user } = useAuth();
  const [posts, setPosts] = useState([]);
  const [pinnedPosts, setPinnedPosts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [hasMore, setHasMore] = useState(false);
  const [error, setError] = useState('');
  const [draftsOnly, setDraftsOnly] = useState(false);
  const [selectedTag, setSelectedTag] = useState(null);

  const loadingRef = useRef(null);
  const pageRef = useRef(0);
  const hasMoreRef = useRef(false);
  const loadingMoreRef = useRef(false);
  const queryKeyRef = useRef('');

  const activeTagId = selectedTag?.id || '';

  const loadInitial = useCallback(async () => {
    if (!user) return;
    const key = `${user.id}:${searchQuery}:${activeTagId}:${draftsOnly}`;
    queryKeyRef.current = key;
    pageRef.current = 0;
    hasMoreRef.current = false;
    loadingMoreRef.current = false;

    setLoading(true);
    setLoadingMore(false);
    setError('');
    setPosts([]);
    setPinnedPosts([]);
    setHasMore(false);

    try {
      const [{ posts: postData = [], hasMore: more = false }, { posts: pinnedData = [] }] =
        await Promise.all([
          apiGetPosts({ page: 0, search: searchQuery, tag: activeTagId, drafts: draftsOnly }),
          apiGetPinnedPosts({ search: searchQuery, tag: activeTagId, drafts: draftsOnly }),
        ]);

      if (queryKeyRef.current !== key) return;
      setPosts(postData);
      setPinnedPosts(sortPostsByCreatedAt(pinnedData));
      hasMoreRef.current = more;
      setHasMore(more);
    } catch (err) {
      if (queryKeyRef.current !== key) return;
      setError(err.message || 'Unable to load posts.');
      hasMoreRef.current = false;
      setHasMore(false);
    } finally {
      if (queryKeyRef.current === key) {
        setLoading(false);
      }
    }
  }, [user, searchQuery, activeTagId, draftsOnly]);

  useEffect(() => {
    loadInitial();
  }, [loadInitial]);

  useEffect(() => {
    function handleVanishRefresh() {
      loadInitial();
    }
    window.addEventListener('arkive:posts-refresh', handleVanishRefresh);
    return () => window.removeEventListener('arkive:posts-refresh', handleVanishRefresh);
  }, [loadInitial]);

  const loadMorePosts = useCallback(async () => {
    if (!user || !hasMoreRef.current || loadingMoreRef.current) return;

    const key = queryKeyRef.current;
    const nextPage = pageRef.current + 1;
    loadingMoreRef.current = true;
    setLoadingMore(true);

    try {
      const { posts: data = [], hasMore: more = false } = await apiGetPosts({
        page: nextPage,
        search: searchQuery,
        tag: activeTagId,
        drafts: draftsOnly,
      });

      if (queryKeyRef.current !== key) return;
      pageRef.current = nextPage;
      hasMoreRef.current = more;
      setHasMore(more);
      setPosts((prev) => {
        const seen = new Set(prev.map((item) => item.id));
        const additions = data.filter((item) => !seen.has(item.id));
        return [...prev, ...additions];
      });
    } catch {
      if (queryKeyRef.current !== key) return;
      hasMoreRef.current = false;
      setHasMore(false);
    } finally {
      if (queryKeyRef.current === key) {
        loadingMoreRef.current = false;
        setLoadingMore(false);
      }
    }
  }, [user, searchQuery, activeTagId, draftsOnly]);

  useEffect(() => {
    const sentinel = loadingRef.current;
    if (!sentinel || loading) return undefined;

    const scrollRoot = sentinel.closest('.layout-main') || null;
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting && hasMoreRef.current && !loadingMoreRef.current) {
          loadMorePosts();
        }
      },
      { root: scrollRoot, rootMargin: '240px 0px', threshold: 0 }
    );

    observer.observe(sentinel);
    return () => observer.disconnect();
  }, [loading, posts.length, hasMore, loadMorePosts]);

  function getPostTags(post) {
    return post.post_tags?.map((pt) => pt.tags).filter(Boolean) || [];
  }

  function handlePostDeleted(postId) {
    setPosts((prev) => prev.filter((post) => post.id !== postId));
    setPinnedPosts((prev) => prev.filter((post) => post.id !== postId));
  }

  function handlePostUpdated(updatedPost, updatedTags) {
    const nextPost = {
      ...updatedPost,
      post_tags: updatedTags.map((tag) => ({ tag_id: tag.id, tags: tag })),
    };

    setPosts((prev) => prev.map((post) => (post.id === updatedPost.id ? nextPost : post)));

    setPinnedPosts((prev) => {
      const others = prev.filter((post) => post.id !== updatedPost.id);
      return updatedPost.is_pinned ? sortPostsByCreatedAt([nextPost, ...others]) : others;
    });
  }

  function handleTagClick(tag) {
    setSelectedTag((prev) => (prev?.id === tag.id ? null : tag));
  }

  if (error) {
    return (
      <ErrorPage
        embedded
        code="500"
        title="Unable to load posts"
        description={error}
        onRetry={() => window.location.reload()}
      />
    );
  }

  const filterBar = (
    <div className="feed-filters">
      <button
        type="button"
        className={`feed-filter-btn ${!draftsOnly ? 'active' : ''}`}
        onClick={() => setDraftsOnly(false)}
      >
        All
      </button>
      <button
        type="button"
        className={`feed-filter-btn ${draftsOnly ? 'active' : ''}`}
        onClick={() => setDraftsOnly(true)}
      >
        Drafts
      </button>
      {selectedTag && (
        <div className="feed-filter-tag">
          <TagPill
            name={selectedTag.name}
            pillColor={selectedTag.pill_color}
            textColor={selectedTag.text_color}
            onRemove={() => setSelectedTag(null)}
          />
        </div>
      )}
    </div>
  );

  if (!loading && posts.length === 0 && pinnedPosts.length === 0) {
    return (
      <div className="home-page">
        <div className="home-feed">{filterBar}</div>
        <div className="home-empty">
          <h2>{searchQuery || selectedTag || draftsOnly ? 'No posts found' : 'No posts yet'}</h2>
          <p>
            {searchQuery
              ? `No posts matching "${searchQuery}"`
              : draftsOnly
                ? 'You have no saved drafts.'
                : selectedTag
                  ? `No posts tagged "${selectedTag.name}".`
                  : 'Click + to create your first post'}
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="home-page">
      <PinnedPostsRail posts={pinnedPosts} createPath="/create" createLabel="New Post" />

      <div className="home-feed">
        {filterBar}
        {posts.map((post, i) => (
          <div key={post.id}>
            <PostCard
              post={post}
              tags={getPostTags(post)}
              onDeleted={handlePostDeleted}
              onUpdated={handlePostUpdated}
              onTagClick={handleTagClick}
            />
            {i < posts.length - 1 && <hr className="post-separator" />}
          </div>
        ))}
        <div ref={loadingRef} className="home-pagination">
          {(loading || loadingMore) && <div className="home-loading">Loading...</div>}
          {!loading && !loadingMore && hasMore && (
            <button type="button" className="btn btn-ghost" onClick={loadMorePosts}>
              Load more
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
