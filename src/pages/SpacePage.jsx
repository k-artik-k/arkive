import { useState, useEffect, useRef, useCallback } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { apiGetSpace, apiGetSpacePosts } from '../api';
import { useAuth } from '../contexts/AuthContext';
import PostCard from '../components/PostCard';
import PinnedPostsRail from '../components/PinnedPostsRail';
import TagPill from '../components/TagPill';
import ErrorPage from './ErrorPage';
import { getSharedSpaceUrl } from '../utils/appLinks';
import { sortPostsByCreatedAt } from '../utils/postOrdering';
import './SpacePage.css';

export default function SpacePage() {
  const { id } = useParams();
  const { user } = useAuth();
  const navigate = useNavigate();
  const [space, setSpace] = useState(null);
  const [posts, setPosts] = useState([]);
  const [pinnedPosts, setPinnedPosts] = useState([]);
  const [totalCount, setTotalCount] = useState(0);
  const [newSinceVisit, setNewSinceVisit] = useState(0);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [hasMore, setHasMore] = useState(false);
  const [error, setError] = useState('');
  const [copied, setCopied] = useState(false);
  const [selectedTag, setSelectedTag] = useState(null);

  const loadingRef = useRef(null);
  const pageRef = useRef(0);
  const hasMoreRef = useRef(false);
  const loadingMoreRef = useRef(false);
  const queryKeyRef = useRef('');

  const activeTagId = selectedTag?.id || '';

  useEffect(() => {
    setSelectedTag(null);
  }, [id]);

  const loadInitialSpaceAndPosts = useCallback(async () => {
    if (!user) return;
    const key = `${user.id}:${id}:${activeTagId}`;
    queryKeyRef.current = key;
    pageRef.current = 0;
    hasMoreRef.current = false;
    loadingMoreRef.current = false;

    setLoading(true);
    setLoadingMore(false);
    setError('');
    setSpace(null);
    setPosts([]);
    setPinnedPosts([]);
    setTotalCount(0);
    setHasMore(false);

    try {
      const [
        { space: spaceData },
        {
          posts: postData = [],
          pinnedPosts: pinnedData = [],
          hasMore: more = false,
          totalCount: count,
          unreadCount = 0,
        },
      ] = await Promise.all([
        apiGetSpace(id),
        apiGetSpacePosts(id, { page: 0, tag: activeTagId }),
      ]);

      if (queryKeyRef.current !== key) return;
      setSpace(spaceData);
      setPosts(postData);
      setPinnedPosts(sortPostsByCreatedAt(pinnedData));
      setTotalCount(typeof count === 'number' ? count : postData.length);
      setNewSinceVisit(Number(unreadCount || 0));
      hasMoreRef.current = more;
      setHasMore(more);
      if (spaceData && spaceData.user_id !== user.id) {
        window.dispatchEvent(new Event('arkive:sidebar-refresh'));
      }
    } catch {
      if (queryKeyRef.current !== key) return;
      setError('This space is not available to your account.');
    } finally {
      if (queryKeyRef.current === key) {
        setLoading(false);
      }
    }
  }, [id, user, activeTagId]);

  useEffect(() => {
    loadInitialSpaceAndPosts();
  }, [loadInitialSpaceAndPosts]);

  useEffect(() => {
    function handleVanishRefresh() {
      loadInitialSpaceAndPosts();
    }
    window.addEventListener('arkive:posts-refresh', handleVanishRefresh);
    return () => window.removeEventListener('arkive:posts-refresh', handleVanishRefresh);
  }, [loadInitialSpaceAndPosts]);

  const loadMorePosts = useCallback(async () => {
    if (!user || !space || !hasMoreRef.current || loadingMoreRef.current) return;

    const key = queryKeyRef.current;
    const nextPage = pageRef.current + 1;
    loadingMoreRef.current = true;
    setLoadingMore(true);

    try {
      const { posts: data = [], hasMore: more = false } = await apiGetSpacePosts(id, {
        page: nextPage,
        tag: activeTagId,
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
  }, [user, space, id, activeTagId]);

  useEffect(() => {
    const sentinel = loadingRef.current;
    if (!sentinel || !space || loading) return undefined;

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
  }, [space, loading, posts.length, hasMore, loadMorePosts]);

  useEffect(() => {
    if (!copied) return undefined;
    const timeout = window.setTimeout(() => setCopied(false), 1800);
    return () => window.clearTimeout(timeout);
  }, [copied]);

  function getPostTags(post) {
    return post.post_tags?.map((item) => item.tags).filter(Boolean) || [];
  }

  function handlePostDeleted(postId) {
    setPosts((prev) => prev.filter((post) => post.id !== postId));
    setPinnedPosts((prev) => prev.filter((post) => post.id !== postId));
    setTotalCount((prev) => Math.max(0, prev - 1));
  }

  function handlePostUpdated(updatedPost, updatedTags) {
    const nextPost = {
      ...updatedPost,
      post_tags: updatedTags.map((tag) => ({ tag_id: tag.id, tags: tag })),
    };

    setPosts((prev) => {
      if (updatedPost.space_id !== id) {
        return prev.filter((post) => post.id !== updatedPost.id);
      }

      return prev.map((post) => (post.id === updatedPost.id ? nextPost : post));
    });

    setPinnedPosts((prev) => {
      const others = prev.filter((post) => post.id !== updatedPost.id);

      if (updatedPost.space_id !== id || !updatedPost.is_pinned) {
        return others;
      }

      return sortPostsByCreatedAt([nextPost, ...others]);
    });
  }

  async function handleCopyLink() {
    if (!space?.share_link) return;

    try {
      await navigator.clipboard.writeText(getSharedSpaceUrl(space.share_link));
      setCopied(true);
    } catch {
      // Clipboard blocked
    }
  }

  const isOwner = space?.user_id === user?.id;
  const displayedCount = Math.max(totalCount, posts.length);

  if (error) {
    return (
      <ErrorPage
        embedded
        code="403"
        title="Space unavailable"
        description={error}
      />
    );
  }

  if (loading && !space) {
    return (
      <div className="space-page">
        <div className="space-page-feed">
          <div className="space-page-loading">Loading...</div>
        </div>
      </div>
    );
  }

  return (
    <div className="space-page">
      <div className="space-page-header">
        <div className="space-page-heading">
          <button className="space-page-back" onClick={() => navigate(-1)} aria-label="Back">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <path d="M19 12H5M12 19l-7-7 7-7" />
            </svg>
          </button>

          <div className="space-page-heading-copy">
            <h1 className="space-page-title">{space?.icon} {space?.name || 'Space'}</h1>
            <div className="space-page-meta">
              <span className="space-page-chip">{displayedCount} {displayedCount === 1 ? 'post' : 'posts'}</span>
              <span className="space-page-chip">{isOwner ? 'Owner' : 'Shared'}</span>
              {!isOwner && newSinceVisit > 0 && (
                <span className="space-page-chip space-page-chip-unread">{newSinceVisit} new</span>
              )}
            </div>
          </div>
        </div>

        {isOwner && (
          <div className="space-page-actions">
            <button className="btn btn-ghost" onClick={handleCopyLink}>
              {copied ? 'Copied' : 'Copy link'}
            </button>
            <button className="btn btn-primary" onClick={() => navigate(`/create?space=${id}`)}>
              New Post
            </button>
          </div>
        )}
      </div>

      <PinnedPostsRail
        posts={pinnedPosts}
        createPath={isOwner ? `/create?space=${id}` : ''}
        createLabel="New Post"
      />

      <div className="space-page-feed">
        {selectedTag && (
          <div className="feed-filters">
            <TagPill
              name={selectedTag.name}
              pillColor={selectedTag.pill_color}
              textColor={selectedTag.text_color}
              onRemove={() => setSelectedTag(null)}
            />
          </div>
        )}

        {posts.map((post, index) => (
          <div key={post.id}>
            <PostCard
              post={post}
              tags={getPostTags(post)}
              onDeleted={handlePostDeleted}
              onUpdated={handlePostUpdated}
              onTagClick={(tag) => setSelectedTag((prev) => (prev?.id === tag.id ? null : tag))}
            />
            {index < posts.length - 1 && <hr className="post-separator" />}
          </div>
        ))}

        {!loading && posts.length === 0 && (
          <div className="space-page-empty">
            <h2>No posts yet</h2>
            <p>
              {selectedTag
                ? `No posts tagged "${selectedTag.name}".`
                : isOwner
                  ? 'Start with a new post.'
                  : 'Nothing shared here yet.'}
            </p>
            {isOwner && !selectedTag && (
              <button className="btn btn-primary" onClick={() => navigate(`/create?space=${id}`)}>
                New Post
              </button>
            )}
          </div>
        )}

        <div ref={loadingRef} className="space-page-pagination">
          {(loading || loadingMore) && <div className="space-page-loading">Loading...</div>}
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
