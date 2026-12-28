import { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import { useParams, useNavigate, useNavigationType } from 'react-router-dom';
import {
  apiGetSpace,
  apiGetSpaceCalendar,
  apiGetSpaceGallery,
  apiGetSpacePosts,
  apiRespondDeleteRequest,
} from '../api';
import { useAuth } from '../contexts/AuthContext';
import { notifyError, notifyToast } from '../utils/toast';
import { useFocusTrap } from '../hooks/useFocusTrap';
import PostCard from '../components/PostCard';
import PinnedPostsRail from '../components/PinnedPostsRail';
import CalendarGrid from '../components/CalendarGrid';
import TagPill from '../components/TagPill';
import ThemedDatePicker from '../components/ThemedDatePicker';
import ThemedSelect from '../components/ThemedSelect';
import { SpaceIcon } from '../components/MetaGlyphs';
import ErrorPage from './ErrorPage';
import LoadingSkeleton from '../components/LoadingSkeleton';
import { getSharedSpaceUrl } from '../utils/appLinks';
import { resolveMediaUrl } from '../utils/nativeMobile';
import { buildYearOptions } from '../utils/dateHelpers';
import { sortPostsByCreatedAt } from '../utils/postOrdering';
import {
  getFeedCache,
  invalidateFeedCache,
  removePostFromFeedCache,
  setFeedCache,
  updatePostInFeedCache,
} from '../utils/scrollAndCache';
import './SpacePage.css';

function buildSpaceDefaultYears(anchorYear) {
  return buildYearOptions(1970, anchorYear);
}

export default function SpacePage() {
  const { id } = useParams();
  const { user } = useAuth();
  const navigate = useNavigate();
  const navigationType = useNavigationType();
  const restorePopRef = useRef(navigationType === 'POP');
  const prevIdRef = useRef(id);
  const savedUi = restorePopRef.current ? getFeedCache(`space:ui:${id}`) : null;
  const [space, setSpace] = useState(null);
  const [myRole, setMyRole] = useState('owner');
  const [posts, setPosts] = useState([]);
  const [pinnedPosts, setPinnedPosts] = useState([]);
  const [totalCount, setTotalCount] = useState(0);
  const [newSinceVisit, setNewSinceVisit] = useState(0);
  const [lastReadAt, setLastReadAt] = useState(null);
  const [pendingDeleteRequests, setPendingDeleteRequests] = useState([]);
  const [deleteVoteBusyId, setDeleteVoteBusyId] = useState('');
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [hasMore, setHasMore] = useState(false);
  const [errorInfo, setErrorInfo] = useState(null);
  const [searchSyntaxError, setSearchSyntaxError] = useState('');
  const [copied, setCopied] = useState(false);
  const [selectedTag, setSelectedTag] = useState(() => savedUi?.selectedTag || null);
  const [searchInput, setSearchInput] = useState(() => savedUi?.searchInput || '');
  const [spaceSearch, setSpaceSearch] = useState(() => savedUi?.spaceSearch || '');
  const [activeTab, setActiveTab] = useState(() => savedUi?.activeTab || 'posts'); // 'posts' | 'gallery' | 'calendar'
  const [lightboxPhoto, setLightboxPhoto] = useState(null);
  const lightboxRef = useRef(null);
  const [galleryPhotos, setGalleryPhotos] = useState([]);
  const [galleryPage, setGalleryPage] = useState(0);
  const [galleryHasMore, setGalleryHasMore] = useState(false);
  const [galleryLoading, setGalleryLoading] = useState(false);
  const [galleryLoadingMore, setGalleryLoadingMore] = useState(false);

  useFocusTrap(lightboxRef, {
    active: Boolean(lightboxPhoto),
    onEscape: () => setLightboxPhoto(null),
  });

  const currentYear = new Date().getFullYear();
  const [calYear, setCalYear] = useState(currentYear);
  const [calYears, setCalYears] = useState(() => buildSpaceDefaultYears(currentYear));
  const [calActiveYears, setCalActiveYears] = useState([]);
  const [calPosts, setCalPosts] = useState([]);
  const [calStats, setCalStats] = useState({ totalEntries: 0, activeDays: 0, longestStreak: 0 });
  const [calSelectedDate, setCalSelectedDate] = useState('');
  const [calLoading, setCalLoading] = useState(false);

  const loadingRef = useRef(null);
  const pageRef = useRef(0);
  const hasMoreRef = useRef(false);
  const loadingMoreRef = useRef(false);
  const queryKeyRef = useRef('');

  const activeTagId = selectedTag?.id || '';
  const isFiltering = Boolean(activeTagId || spaceSearch);

  useEffect(() => {
    if (prevIdRef.current === id) return;
    prevIdRef.current = id;
    setSelectedTag(null);
    setSearchInput('');
    setSpaceSearch('');
    setActiveTab('posts');
    setCalSelectedDate('');
  }, [id]);

  useEffect(() => {
    setFeedCache(`space:ui:${id}`, { selectedTag, searchInput, spaceSearch, activeTab });
  }, [id, selectedTag, searchInput, spaceSearch, activeTab]);

  // Debounce search inside space
  useEffect(() => {
    const timer = setTimeout(() => {
      setSpaceSearch(searchInput.trim());
    }, 220);
    return () => clearTimeout(timer);
  }, [searchInput]);

  const loadInitialSpaceAndPosts = useCallback(async (forceRefresh = false) => {
    if (!user) return;
    const isForced = forceRefresh === true;
    const excludePinned = !isFiltering;
    const key = `${user.id}:${id}:${activeTagId}:${spaceSearch}:${excludePinned}`;

    if (!isForced && restorePopRef.current) {
      restorePopRef.current = false;
      const cached = getFeedCache(`space:${key}`);
      if (cached) {
        queryKeyRef.current = key;
        pageRef.current = cached.page ?? 0;
        hasMoreRef.current = Boolean(cached.hasMore);
        loadingMoreRef.current = false;
        setSpace(cached.space || null);
        setMyRole(cached.myRole || 'owner');
        setPosts(cached.posts || []);
        setPinnedPosts(cached.pinnedPosts || []);
        setTotalCount(cached.totalCount || 0);
        setNewSinceVisit(cached.newSinceVisit || 0);
        setLastReadAt(cached.lastReadAt || null);
        setPendingDeleteRequests(cached.pendingDeleteRequests || []);
        setHasMore(Boolean(cached.hasMore));
        setErrorInfo(null);
        setSearchSyntaxError('');
        setLoading(false);
        return;
      }
    }
    restorePopRef.current = false;

    queryKeyRef.current = key;
    pageRef.current = 0;
    hasMoreRef.current = false;
    loadingMoreRef.current = false;

    setLoading(true);
    setLoadingMore(false);
    setErrorInfo(null);
    setSearchSyntaxError('');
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
          lastReadAt: prevLastReadAt = null,
          myRole: role = 'owner',
          pendingDeleteRequests: pendingReqs = [],
        },
      ] = await Promise.all([
        apiGetSpace(id),
        apiGetSpacePosts(id, {
          page: 0,
          tag: activeTagId,
          search: spaceSearch,
          excludePinned,
        }),
      ]);

      if (queryKeyRef.current !== key) return;
      setSpace(spaceData);
      setMyRole(role || spaceData?.my_role || 'owner');
      setPosts(postData);
      setPinnedPosts(isFiltering ? [] : sortPostsByCreatedAt(pinnedData));
      setTotalCount(typeof count === 'number' ? count : postData.length);
      setNewSinceVisit(Number(unreadCount || 0));
      setLastReadAt(prevLastReadAt);
      setPendingDeleteRequests(pendingReqs || []);
      hasMoreRef.current = more;
      setHasMore(more);
      if (spaceData && spaceData.user_id !== user.id) {
        window.dispatchEvent(new Event('arkive:sidebar-refresh'));
      }
    } catch (err) {
      if (queryKeyRef.current !== key) return;
      if (err?.code === 'INVALID_SEARCH_SYNTAX') {
        setSearchSyntaxError(err.message);
      } else {
        setErrorInfo({
          code: err?.isNetworkError || err?.isTimeout ? 'network' : String(err?.status || '403'),
          message: err?.message || 'This space is not available to your account.',
        });
      }
    } finally {
      if (queryKeyRef.current === key) {
        setLoading(false);
      }
    }
  }, [id, user, activeTagId, spaceSearch, isFiltering]);

  useEffect(() => {
    loadInitialSpaceAndPosts();
  }, [loadInitialSpaceAndPosts]);

  useEffect(() => {
    if (loading || !user || !space || !queryKeyRef.current) return;
    setFeedCache(`space:${queryKeyRef.current}`, {
      space,
      myRole,
      posts,
      pinnedPosts,
      totalCount,
      newSinceVisit,
      lastReadAt,
      pendingDeleteRequests,
      page: pageRef.current,
      hasMore,
    });
  }, [loading, user, space, myRole, posts, pinnedPosts, totalCount, newSinceVisit, lastReadAt, pendingDeleteRequests, hasMore]);

  useEffect(() => {
    function handleVanishRefresh() {
      invalidateFeedCache(`space:`);
      loadInitialSpaceAndPosts(true);
    }
    window.addEventListener('arkive:posts-refresh', handleVanishRefresh);
    return () => window.removeEventListener('arkive:posts-refresh', handleVanishRefresh);
  }, [loadInitialSpaceAndPosts]);

  const loadMorePosts = useCallback(async () => {
    if (!user || !space || !hasMoreRef.current || loadingMoreRef.current) return;

    const excludePinned = !isFiltering;
    const key = queryKeyRef.current;
    const nextPage = pageRef.current + 1;
    loadingMoreRef.current = true;
    setLoadingMore(true);

    try {
      const { posts: data = [], hasMore: more = false } = await apiGetSpacePosts(id, {
        page: nextPage,
        tag: activeTagId,
        search: spaceSearch,
        excludePinned,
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
  }, [user, space, id, activeTagId, spaceSearch, isFiltering]);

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
    setPendingDeleteRequests((prev) => prev.filter((req) => req.post_id !== postId));
    setTotalCount((prev) => Math.max(0, prev - 1));
    removePostFromFeedCache(postId);
    window.dispatchEvent(new Event('arkive:sidebar-refresh'));
  }

  function handlePostUpdated(updatedPost, updatedTags) {
    const nextPost = {
      ...updatedPost,
      post_tags: updatedTags.map((tag) => ({ tag_id: tag.id, tags: tag })),
    };
    updatePostInFeedCache(nextPost);

    if (updatedPost.space_id !== id || (!isFiltering && updatedPost.is_pinned)) {
      setPosts((prev) => prev.filter((post) => post.id !== updatedPost.id));
    } else {
      setPosts((prev) => {
        const exists = prev.some((p) => p.id === updatedPost.id);
        if (!exists) return [nextPost, ...prev];
        return prev.map((post) => (post.id === updatedPost.id ? nextPost : post));
      });
    }

    setPinnedPosts((prev) => {
      const others = prev.filter((post) => post.id !== updatedPost.id);
      if (updatedPost.space_id !== id || !updatedPost.is_pinned || isFiltering) {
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
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Clipboard blocked
    }
  }

  const loadSpaceCalendar = useCallback(async () => {
    if (!user || !space) return;
    setCalLoading(true);
    try {
      const res = await apiGetSpaceCalendar(id, calYear, {
        includeAll: false,
      });
      setCalPosts(res.posts || []);
      if (Array.isArray(res.years) && res.years.length > 0) {
        setCalYears(res.years);
      }
      if (Array.isArray(res.activeYears)) {
        setCalActiveYears(res.activeYears);
      }
      if (res.stats) {
        setCalStats(res.stats);
      }
    } catch {
      setCalPosts([]);
    } finally {
      setCalLoading(false);
    }
  }, [user, space, id, calYear]);

  useEffect(() => {
    if (activeTab === 'calendar') {
      loadSpaceCalendar();
    }
  }, [activeTab, loadSpaceCalendar]);

  const isOwner = space?.user_id === user?.id;
  const canWrite = isOwner || myRole === 'contributor';
  const showCalendarTab = Boolean(
    space?.is_shared && space?.has_dated_posts && space?.show_calendar !== false
  );
  const displayedCount = Math.max(totalCount, posts.length);

  const calActiveYearSet = useMemo(() => new Set(calActiveYears), [calActiveYears]);
  const calMinYear = calYears.length > 0 ? Math.min(...calYears) : 1970;
  const calMaxYear = calYears.length > 0 ? Math.max(...calYears) : currentYear;

  const loadSpaceGallery = useCallback(
    async (nextPage = 0, append = false) => {
      if (!user || !space) return;
      if (append) {
        setGalleryLoadingMore(true);
      } else {
        setGalleryLoading(true);
      }
      try {
        const res = await apiGetSpaceGallery(id, { page: nextPage });
        const items = (res.photos || []).map((item) => ({
          ...item,
          src: resolveMediaUrl(item.src),
        }));
        setGalleryPhotos((prev) => {
          if (!append) return items;
          const seen = new Set(prev.map((p) => `${p.postId}:${p.src}`));
          return [...prev, ...items.filter((item) => !seen.has(`${item.postId}:${item.src}`))];
        });
        setGalleryPage(nextPage);
        setGalleryHasMore(Boolean(res.hasMore));
      } catch {
        if (!append) {
          setGalleryPhotos([]);
          setGalleryHasMore(false);
        }
      } finally {
        setGalleryLoading(false);
        setGalleryLoadingMore(false);
      }
    },
    [user, space, id]
  );

  useEffect(() => {
    if (activeTab === 'gallery' && space) {
      loadSpaceGallery(0, false);
    }
  }, [activeTab, space, loadSpaceGallery]);

  function handleCalJumpToDate(dateStr) {
    if (!dateStr) {
      setCalSelectedDate('');
      return;
    }
    const y = parseInt(dateStr.slice(0, 4), 10);
    if (!Number.isNaN(y) && y !== calYear) {
      setCalYear(y);
    }
    setCalSelectedDate(dateStr);
  }

  function handleCalChangeYear(nextY) {
    setCalYear(nextY);
    setCalSelectedDate('');
  }

  // Locate index of first older/already-read post to render unread divider cleanly
  const firstReadIdx = useMemo(() => {
    if (isOwner || newSinceVisit <= 0 || !lastReadAt) return -1;
    let unreadSeen = 0;
    for (let i = 0; i < posts.length; i++) {
      const p = posts[i];
      const ts = p.published_at || p.updated_at || p.created_at;
      const isUnread = p.user_id !== user?.id && ts > lastReadAt;
      if (isUnread) {
        unreadSeen += 1;
      } else if (unreadSeen > 0) {
        return i;
      }
    }
    return -1;
  }, [posts, isOwner, newSinceVisit, lastReadAt, user?.id]);

  async function handleRespondSpaceDelete(postId, decision) {
    setDeleteVoteBusyId(postId);
    try {
      const res = await apiRespondDeleteRequest(postId, decision);
      if (res?.deleted) {
        handlePostDeleted(postId);
        setPendingDeleteRequests((prev) => prev.filter((r) => r.post_id !== postId));
        notifyToast('Shared post moved to Trash after acceptance.', 'success');
      } else if (res?.delete_request) {
        setPendingDeleteRequests((prev) =>
          prev.map((r) => (r.post_id === postId ? { ...r, ...res.delete_request } : r))
        );
        notifyToast('Accepted delete request. Waiting for remaining members.', 'info');
      } else {
        setPendingDeleteRequests((prev) => prev.filter((r) => r.post_id !== postId));
        notifyToast(decision === 'reject' ? 'Deletion declined.' : 'Delete request cancelled.', 'info');
      }
      window.dispatchEvent(new Event('arkive:sidebar-refresh'));
    } catch (err) {
      notifyError(err);
    } finally {
      setDeleteVoteBusyId('');
    }
  }

  if (errorInfo) {
    return (
      <ErrorPage
        embedded
        code={errorInfo.code}
        title={errorInfo.code === '403' || errorInfo.code === '404' ? 'Space unavailable' : 'Unable to load space'}
        description={errorInfo.message}
        onRetry={loadInitialSpaceAndPosts}
      />
    );
  }

  if (loading && !space) {
    return (
      <div className="space-page">
        <div className="space-page-feed">
          <LoadingSkeleton variant="feed" count={3} label="Loading space" />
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
            <h1 className="space-page-title" style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
              <SpaceIcon icon={space?.icon} size={20} />
              <span>{space?.name || 'Space'}</span>
            </h1>
            <div className="space-page-meta">
              <span className="space-page-chip">{displayedCount} {displayedCount === 1 ? 'post' : 'posts'}</span>
              <span className="space-page-chip">
                {isOwner ? 'Owner' : myRole === 'contributor' ? 'Shared · Contributor' : 'Shared · Reader'}
              </span>
              {!isOwner && newSinceVisit > 0 && (
                <span className="space-page-chip space-page-chip-unread">{newSinceVisit} new</span>
              )}
            </div>
          </div>
        </div>

        <div className="space-page-actions">
          {isOwner && (
            <button className="btn btn-ghost" onClick={handleCopyLink}>
              {copied ? 'Copied' : 'Copy link'}
            </button>
          )}
          <button className="btn btn-ghost" onClick={() => navigate(`/space/${id}/settings`)}>
            Settings
          </button>
          {canWrite && (
            <button className="btn btn-primary" onClick={() => navigate(`/create?space=${id}`)}>
              New Post
            </button>
          )}
        </div>
      </div>

      {!isFiltering && activeTab === 'posts' && (
        <PinnedPostsRail
          posts={pinnedPosts}
          createPath={canWrite ? `/create?space=${id}` : ''}
          createLabel="New Post"
        />
      )}

      <div className="space-page-feed">
        <div className="space-page-controls">
          <div className="space-page-tabs">
            <button
              type="button"
              className={`feed-filter-btn ${activeTab === 'posts' ? 'active' : ''}`}
              onClick={() => setActiveTab('posts')}
            >
              Posts
            </button>
            <button
              type="button"
              className={`feed-filter-btn ${activeTab === 'gallery' ? 'active' : ''}`}
              onClick={() => setActiveTab('gallery')}
            >
              Gallery ({galleryPhotos.length})
            </button>
            {showCalendarTab && (
              <button
                type="button"
                className={`feed-filter-btn ${activeTab === 'calendar' ? 'active' : ''}`}
                onClick={() => setActiveTab('calendar')}
              >
                Calendar
              </button>
            )}
          </div>

          {activeTab !== 'calendar' && (
            <div className="space-page-search-wrap">
              <input
                type="text"
                className="space-page-search"
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                placeholder="Search space"
              />
            </div>
          )}
        </div>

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

        {searchSyntaxError && (
          <div className="space-page-search-error" role="alert">
            <strong>Search syntax:</strong> {searchSyntaxError}
          </div>
        )}

        {activeTab === 'posts' && pendingDeleteRequests.length > 0 && (
          <div className="space-delete-approvals" role="region" aria-label="Pending delete approvals">
            {pendingDeleteRequests.map((req) => (
              <div key={req.id} className="space-delete-approval-card">
                <div className="space-delete-approval-copy">
                  <strong>Delete requested: {req.post_title}</strong>
                  <span>
                    By @{req.requester?.username || 'member'} · {req.approved_count}/{req.required_count} accepted
                    {req.pending_users?.length > 0
                      ? ` · Waiting for ${req.pending_users.map((u) => `@${u.username}`).join(', ')}`
                      : ''}
                  </span>
                </div>
                <div className="space-delete-approval-actions">
                  <button
                    type="button"
                    className="btn btn-ghost"
                    onClick={() => navigate(`/post/${req.post_id}`)}
                  >
                    Open
                  </button>
                  {req.can_vote && req.my_vote !== 'approve' && (
                    <button
                      type="button"
                      className="btn btn-danger"
                      disabled={deleteVoteBusyId === req.post_id}
                      onClick={() => handleRespondSpaceDelete(req.post_id, 'approve')}
                    >
                      Accept
                    </button>
                  )}
                  {req.can_vote && (
                    <button
                      type="button"
                      className="btn btn-ghost"
                      disabled={deleteVoteBusyId === req.post_id}
                      onClick={() => handleRespondSpaceDelete(req.post_id, 'reject')}
                    >
                      Decline
                    </button>
                  )}
                  {req.can_cancel && (
                    <button
                      type="button"
                      className="btn btn-ghost"
                      disabled={deleteVoteBusyId === req.post_id}
                      onClick={() => handleRespondSpaceDelete(req.post_id, 'cancel')}
                    >
                      Cancel
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}

        {activeTab === 'calendar' ? (
          <div className="space-calendar-panel">
            <div className="space-calendar-bar">
              <div className="space-calendar-stats">
                <span>{calStats.totalEntries} dated {calStats.totalEntries === 1 ? 'entry' : 'entries'}</span>
                <span>·</span>
                <span>{calStats.activeDays} active {calStats.activeDays === 1 ? 'day' : 'days'}</span>
                <span>·</span>
                <span>Streak: {calStats.longestStreak}d</span>
              </div>

              <div className="space-calendar-actions">
                <div className="space-calendar-jump">
                  <ThemedDatePicker
                    compact
                    mode="date"
                    value={calSelectedDate}
                    onChange={handleCalJumpToDate}
                    placeholder="Read date..."
                    disableFuture
                    clearable
                    ariaLabel="Jump to date in space calendar"
                  />
                </div>
                <div className="space-calendar-year-nav">
                  <button
                    type="button"
                    className="space-calendar-year-step"
                    onClick={() => handleCalChangeYear(Math.max(calMinYear, calYear - 1))}
                    disabled={calYear <= calMinYear}
                    aria-label="Previous year"
                  >
                    <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><polyline points="15 18 9 12 15 6" /></svg>
                  </button>
                  <div className="space-calendar-year-select">
                    <ThemedSelect
                      compact
                      value={String(calYear)}
                      onChange={(val) => handleCalChangeYear(parseInt(val, 10))}
                      ariaLabel="Select year"
                      options={calYears.map((y) => ({
                        value: String(y),
                        label: calActiveYearSet.has(y) ? `${y} ·` : String(y),
                      }))}
                    />
                  </div>
                  <button
                    type="button"
                    className="space-calendar-year-step"
                    onClick={() => handleCalChangeYear(Math.min(calMaxYear, calYear + 1))}
                    disabled={calYear >= calMaxYear}
                    aria-label="Next year"
                  >
                    <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><polyline points="9 18 15 12 9 6" /></svg>
                  </button>
                </div>
              </div>
            </div>

            {calActiveYears.length > 0 && (
              <div className="space-calendar-chips">
                {calActiveYears.map((y) => (
                  <button
                    key={y}
                    type="button"
                    className={`calendar-year-chip ${calYear === y ? 'active' : ''}`}
                    onClick={() => handleCalChangeYear(y)}
                  >
                    {y}
                  </button>
                ))}
              </div>
            )}

            <CalendarGrid
              year={calYear}
              posts={calPosts}
              loading={calLoading}
              selectedDate={calSelectedDate}
              onSelectDate={setCalSelectedDate}
              canCreate={canWrite}
              createUrlForDate={(d) => `/create?space=${id}&date=${d}`}
            />
          </div>
        ) : activeTab === 'gallery' ? (
          galleryLoading ? (
            <LoadingSkeleton variant="feed" count={2} label="Loading gallery" />
          ) : galleryPhotos.length === 0 ? (
            <div className="space-page-empty">
              <h2>No photos in this space yet</h2>
              <p>Images from unlocked entries in this space appear here automatically.</p>
            </div>
          ) : (
            <>
              <div className="space-gallery-grid">
                {galleryPhotos.map((photo, idx) => (
                  <button
                    key={`${photo.postId}-${idx}`}
                    type="button"
                    className="space-gallery-card"
                    onClick={() => setLightboxPhoto(photo)}
                    aria-label={`Open photo from ${photo.title}`}
                  >
                    <img src={photo.src} alt={photo.title} loading="lazy" />
                    <div className="space-gallery-caption">
                      <span>{photo.title}</span>
                      <span>{photo.date}</span>
                    </div>
                  </button>
                ))}
              </div>
              {galleryHasMore && (
                <div className="space-page-pagination">
                  <button
                    type="button"
                    className="btn btn-ghost"
                    disabled={galleryLoadingMore}
                    onClick={() => loadSpaceGallery(galleryPage + 1, true)}
                  >
                    {galleryLoadingMore ? 'Loading...' : 'Load more photos'}
                  </button>
                </div>
              )}
            </>
          )
        ) : (
          <>
            {posts.map((post, index) => (
              <div key={post.id}>
                {index === firstReadIdx && (
                  <div className="space-unread-divider">
                    <span>New posts above · Previously read below</span>
                  </div>
                )}
                <PostCard
                  post={post}
                  tags={getPostTags(post)}
                  onDeleted={handlePostDeleted}
                  onUpdated={(updatedPost, updatedTags) => {
                    handlePostUpdated(updatedPost, updatedTags);
                    if (updatedPost?.delete_request) {
                      setPendingDeleteRequests((prev) => {
                        const filtered = prev.filter((r) => r.post_id !== updatedPost.id);
                        return [
                          { ...updatedPost.delete_request, post_title: updatedPost.title || 'Untitled' },
                          ...filtered,
                        ];
                      });
                    }
                  }}
                  onTagClick={(tag) => setSelectedTag((prev) => (prev?.id === tag.id ? null : tag))}
                  showAuthor={!isOwner || post.user_id !== user?.id}
                  canEdit={canWrite && !post.passphrase_hash && !post.is_time_locked}
                  isSpaceOwner={isOwner}
                />
                {index < posts.length - 1 && index + 1 !== firstReadIdx && <hr className="post-separator" />}
              </div>
            ))}

            {!loading && posts.length === 0 && (
              <div className="space-page-empty">
                <h2>No posts found</h2>
                <p>
                  {isFiltering
                    ? 'Try clearing your search or tag filter.'
                    : canWrite
                      ? 'Start with a new post.'
                      : 'Nothing shared here yet.'}
                </p>
                {canWrite && !isFiltering && (
                  <button className="btn btn-primary" onClick={() => navigate(`/create?space=${id}`)}>
                    New Post
                  </button>
                )}
              </div>
            )}
          </>
        )}

        {activeTab === 'posts' && (
          <div ref={loadingRef} className="space-page-pagination">
            {loading && <LoadingSkeleton variant="feed" count={3} label="Loading entries" />}
            {!loading && loadingMore && <LoadingSkeleton variant="feed" count={1} label="Loading more entries" />}
            {!loading && !loadingMore && hasMore && (
              <button type="button" className="btn btn-ghost" onClick={loadMorePosts}>
                Load more
              </button>
            )}
          </div>
        )}
      </div>

      {lightboxPhoto && (
        <div
          className="space-gallery-lightbox"
          onClick={() => setLightboxPhoto(null)}
          role="dialog"
          aria-modal="true"
          aria-label={lightboxPhoto.title ? `Photo from ${lightboxPhoto.title}` : 'Photo preview'}
        >
          <div
            ref={lightboxRef}
            tabIndex={-1}
            className="space-gallery-lightbox-inner"
            onClick={(e) => e.stopPropagation()}
          >
            <img src={lightboxPhoto.src} alt={lightboxPhoto.title} />
            <div className="space-gallery-lightbox-footer">
              <span>{lightboxPhoto.title}</span>
              <div style={{ display: 'flex', gap: 8 }}>
                <button
                  type="button"
                  className="btn btn-primary"
                  onClick={() => navigate(`/post/${lightboxPhoto.postId}`)}
                >
                  Open entry
                </button>
                <button type="button" className="btn btn-ghost" onClick={() => setLightboxPhoto(null)}>
                  Close
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
