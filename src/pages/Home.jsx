import { useState, useEffect, useRef, useCallback } from 'react';
import { Link, useNavigationType, useSearchParams } from 'react-router-dom';
import {
  apiBulkPosts,
  apiCreatePost,
  apiGetMomentum,
  apiGetOnThisDayPosts,
  apiGetPinnedPosts,
  apiGetPosts,
  apiGetSpaces,
  apiGetTags,
} from '../api';
import { useAuth } from '../contexts/AuthContext';
import PostCard from '../components/PostCard';
import PinnedPostsRail from '../components/PinnedPostsRail';
import StreakModal, { AchievementGlyph } from '../components/StreakModal';
import TagPill from '../components/TagPill';
import ConfirmDialog from '../components/ConfirmDialog';
import LoadingSkeleton from '../components/LoadingSkeleton';
import { ClockArchiveIcon } from '../components/MetaGlyphs';
import ErrorPage from './ErrorPage';
import ThemedSelect from '../components/ThemedSelect';
import { formatLocalDateTag } from '../utils/dateHelpers';
import { formatSpaceOptionLabel } from '../utils/preferences';
import { sortPostsByCreatedAt } from '../utils/postOrdering';
import { sanitizeHTML, sanitizeText } from '../utils/sanitize';
import {
  getFeedCache,
  invalidateFeedCache,
  removePostFromFeedCache,
  setFeedCache,
  updatePostInFeedCache,
} from '../utils/scrollAndCache';
import { syncWidgetFromApp } from '../utils/widgetSync';
import { notifyError, notifyToast } from '../utils/toast';
import './Home.css';

const DAILY_PROMPTS = [
  'What felt heavier or lighter today?',
  'One small detail from today worth keeping.',
  'What is quietly taking up space in your head?',
  'One small moment worth remembering today.',
  'What would make tomorrow feel like a win?',
  'If nobody else read this, what would you say?',
  'A conversation you keep replaying, and why.',
  'Something ordinary today that surprised you.',
  'Where did your energy go without you noticing?',
  'What are you avoiding naming out loud right now?',
  'One boundary you are glad you kept recently.',
  'What did today teach you about your own pace?',
  'A habit that helped you this week, even slightly.',
  'Something you want your next-month self to remember.',
  'Who crossed your mind today, and what reminded you?',
  'What felt unfinished when the day wrapped up?',
  'One honest sentence about how this week is actually going.',
  'A quiet win nobody else saw today.',
  'What deserves less of your worry tomorrow?',
  'How does tonight feel different from a month ago?',
];

function getLast7LocalDays() {
  const days = [];
  const base = new Date();
  base.setHours(12, 0, 0, 0);
  const letters = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];
  for (let i = 6; i >= 0; i -= 1) {
    const d = new Date(base.getTime() - i * 86400000);
    days.push({
      date: formatLocalDateTag(d),
      label: letters[d.getDay()],
      isToday: i === 0,
    });
  }
  return days;
}

export default function Home({ searchQuery = '', initialTagId = '' }) {
  const { user, profile, biometricEnabled } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();
  const navigationType = useNavigationType();
  const restorePopRef = useRef(navigationType === 'POP');
  const savedUiState = restorePopRef.current ? getFeedCache('home:ui') : null;
  const [posts, setPosts] = useState([]);
  const [pinnedPosts, setPinnedPosts] = useState([]);
  const [onThisDayPosts, setOnThisDayPosts] = useState([]);
  const [allTags, setAllTags] = useState([]);
  const [allSpaces, setAllSpaces] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [hasMore, setHasMore] = useState(false);
  const [errorInfo, setErrorInfo] = useState(null);
  const [searchSyntaxError, setSearchSyntaxError] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState(searchQuery);
  const [draftsOnly, setDraftsOnly] = useState(() => Boolean(savedUiState?.draftsOnly));
  const [scheduledOnly, setScheduledOnly] = useState(() => Boolean(savedUiState?.scheduledOnly));
  const [selectedTag, setSelectedTag] = useState(() => savedUiState?.selectedTag || null);

  // Quick thought bar & momentum
  const [quickText, setQuickText] = useState('');
  const [quickSaving, setQuickSaving] = useState(false);
  const [momentum, setMomentum] = useState(null);
  const [showStreakModal, setShowStreakModal] = useState(false);
  const [streakCelebrate, setStreakCelebrate] = useState(false);
  const [newlyUnlocked, setNewlyUnlocked] = useState([]);
  const [promptIndex, setPromptIndex] = useState(() => new Date().getDate() % DAILY_PROMPTS.length);
  const quickInputRef = useRef(null);
  const celebrateTimerRef = useRef(null);

  // Bulk select state
  const [selectMode, setSelectMode] = useState(false);
  const [selectedIds, setSelectedIds] = useState(new Set());
  const [bulkSpaceId, setBulkSpaceId] = useState('');
  const [bulkTagId, setBulkTagId] = useState('');
  const [bulkBusy, setBulkBusy] = useState(false);
  const [confirmBulkTrash, setConfirmBulkTrash] = useState(false);

  const loadingRef = useRef(null);
  const pageRef = useRef(0);
  const hasMoreRef = useRef(false);
  const loadingMoreRef = useRef(false);
  const queryKeyRef = useRef('');

  const activeTagId = selectedTag?.id || initialTagId || '';
  const isFiltering = Boolean(debouncedSearch || activeTagId || draftsOnly || scheduledOnly);

  useEffect(() => {
    if (searchParams.get('quick') === '1') {
      window.requestAnimationFrame(() => quickInputRef.current?.focus?.());
      const next = new URLSearchParams(searchParams);
      next.delete('quick');
      setSearchParams(next, { replace: true });
    }
  }, [searchParams, setSearchParams]);

  useEffect(() => {
    if (!profile?.id || loading) return;
    if (isFiltering) return;
    syncWidgetFromApp({
      profile,
      momentum,
      latestPost: posts[0] || null,
      biometricEnabled,
    });
  }, [profile, momentum, posts, biometricEnabled, isFiltering, loading]);

  useEffect(() => {
    if (!searchQuery) {
      setDebouncedSearch('');
      return undefined;
    }
    const timer = setTimeout(() => setDebouncedSearch(searchQuery.trim()), 220);
    return () => clearTimeout(timer);
  }, [searchQuery]);

  const processMomentumUpdate = useCallback((momRes) => {
    if (!momRes) return;
    setMomentum(momRes);
    if (!user?.id) return;
    const key = `arkive_momentum_seen:${user.id}`;
    const unlockedIds = (momRes.achievements || []).filter((a) => a.unlocked).map((a) => a.id);
    try {
      const raw = localStorage.getItem(key);
      const nextBaseline = {
        date: momRes.today || '',
        todayCount: Number(momRes.todayCount || 0),
        currentStreak: Number(momRes.currentStreak || 0),
        unlockedIds,
      };
      if (!raw) {
        localStorage.setItem(key, JSON.stringify(nextBaseline));
        return;
      }
      const prev = JSON.parse(raw);
      const prevUnlocked = new Set(Array.isArray(prev.unlockedIds) ? prev.unlockedIds : []);
      const unlockedNow = (momRes.achievements || []).filter((a) => a.unlocked && !prevUnlocked.has(a.id));
      const extendedStreak = Boolean(
        momRes.postedToday &&
          ((Number(momRes.currentStreak || 0) > Number(prev.currentStreak || 0)) ||
            (prev.date !== momRes.today && Number(momRes.todayCount || 0) > 0) ||
            (prev.date === momRes.today && Number(prev.todayCount || 0) === 0 && Number(momRes.todayCount || 0) > 0))
      );
      localStorage.setItem(key, JSON.stringify(nextBaseline));
      if (extendedStreak || unlockedNow.length > 0) {
        setStreakCelebrate(true);
        clearTimeout(celebrateTimerRef.current);
        celebrateTimerRef.current = setTimeout(() => setStreakCelebrate(false), 2600);
      }
      if (unlockedNow.length > 0) {
        setNewlyUnlocked(unlockedNow);
      }
    } catch {
      // ignore storage quota errors
    }
  }, [user?.id]);

  useEffect(() => () => clearTimeout(celebrateTimerRef.current), []);

  const loadMomentum = useCallback(async () => {
    if (!user?.id) return;
    try {
      const days = getLast7LocalDays();
      const res = await apiGetMomentum(days.map((d) => d.date));
      processMomentumUpdate(res);
    } catch {
      // non-fatal momentum fetch
    }
  }, [user?.id, processMomentumUpdate]);

  // Load tags, writable spaces, momentum, and On This Day memories
  useEffect(() => {
    if (!user?.id) return;
    let cancelled = false;
    const now = new Date();
    const monthDay = `${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
    const year = String(now.getFullYear());
    const days = getLast7LocalDays();

    Promise.all([
      apiGetTags().catch(() => ({ tags: [] })),
      apiGetSpaces().catch(() => ({ owned: [], shared: [] })),
      apiGetOnThisDayPosts({ monthDay, year }).catch(() => ({ posts: [] })),
      apiGetMomentum(days.map((d) => d.date)).catch(() => null),
    ]).then(([tagRes, spaceRes, otdRes, momRes]) => {
      if (cancelled) return;
      const tags = tagRes.tags || [];
      setAllTags([...tags].sort((a, b) => a.name.localeCompare(b.name)));
      const writable = [...(spaceRes.owned || []), ...(spaceRes.shared || []).filter((s) => s.my_role === 'contributor')];
      setAllSpaces(writable);
      setOnThisDayPosts(otdRes.posts || []);
      if (momRes) processMomentumUpdate(momRes);
    });

    return () => {
      cancelled = true;
    };
  }, [user?.id, processMomentumUpdate]);

  // Sync URL ?tag=... parameter to selectedTag chip
  useEffect(() => {
    if (!initialTagId) {
      if (!restorePopRef.current) {
        setSelectedTag(null);
      }
      return;
    }
    const found = allTags.find((t) => t.id === initialTagId);
    if (found) {
      setSelectedTag(found);
    }
  }, [initialTagId, allTags]);

  useEffect(() => {
    setFeedCache('home:ui', { draftsOnly, scheduledOnly, selectedTag });
  }, [draftsOnly, scheduledOnly, selectedTag]);

  const loadInitial = useCallback(async (forceRefresh = false) => {
    if (!user?.id) return;
    const isForced = forceRefresh === true;
    const excludePinned = !isFiltering;
    const key = `${user.id}:${debouncedSearch}:${activeTagId}:${draftsOnly}:${scheduledOnly}:${excludePinned}`;

    if (!isForced && restorePopRef.current) {
      restorePopRef.current = false;
      const cached = getFeedCache(`home:${key}`);
      if (cached) {
        queryKeyRef.current = key;
        pageRef.current = cached.page ?? 0;
        hasMoreRef.current = Boolean(cached.hasMore);
        loadingMoreRef.current = false;
        setPosts(cached.posts || []);
        setPinnedPosts(cached.pinnedPosts || []);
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
    setHasMore(false);

    try {
      const [{ posts: postData = [], hasMore: more = false }, { posts: pinnedData = [] }] =
        await Promise.all([
          apiGetPosts({
            page: 0,
            search: debouncedSearch,
            tag: activeTagId,
            drafts: draftsOnly,
            scheduled: scheduledOnly,
            excludePinned,
          }),
          apiGetPinnedPosts({
            search: debouncedSearch,
            tag: activeTagId,
            drafts: draftsOnly,
            scheduled: scheduledOnly,
          }),
        ]);

      if (queryKeyRef.current !== key) return;
      setPosts(postData);
      setPinnedPosts(isFiltering ? [] : sortPostsByCreatedAt(pinnedData));
      hasMoreRef.current = more;
      setHasMore(more);
    } catch (err) {
      if (queryKeyRef.current !== key) return;
      if (err?.code === 'INVALID_SEARCH_SYNTAX') {
        setSearchSyntaxError(err.message);
      } else {
        setErrorInfo({
          code: err?.isNetworkError || err?.isTimeout ? 'network' : String(err?.status || '500'),
          message: err?.message || 'Unable to load posts.',
        });
      }
      hasMoreRef.current = false;
      setHasMore(false);
    } finally {
      if (queryKeyRef.current === key) {
        setLoading(false);
      }
    }
  }, [user?.id, debouncedSearch, activeTagId, draftsOnly, scheduledOnly, isFiltering]);

  useEffect(() => {
    loadInitial();
  }, [loadInitial]);

  useEffect(() => {
    if (loading || !user || !queryKeyRef.current) return;
    setFeedCache(`home:${queryKeyRef.current}`, {
      posts,
      pinnedPosts,
      page: pageRef.current,
      hasMore,
    });
  }, [loading, user, posts, pinnedPosts, hasMore]);

  useEffect(() => {
    function handleRefresh() {
      invalidateFeedCache('home:');
      loadInitial(true);
      loadMomentum();
    }
    window.addEventListener('arkive:posts-refresh', handleRefresh);
    return () => window.removeEventListener('arkive:posts-refresh', handleRefresh);
  }, [loadInitial, loadMomentum]);

  const loadMorePosts = useCallback(async () => {
    if (!user?.id || !hasMoreRef.current || loadingMoreRef.current) return;

    const excludePinned = !isFiltering;
    const key = queryKeyRef.current;
    const nextPage = pageRef.current + 1;
    loadingMoreRef.current = true;
    setLoadingMore(true);

    try {
      const { posts: data = [], hasMore: more = false } = await apiGetPosts({
        page: nextPage,
        search: debouncedSearch,
        tag: activeTagId,
        drafts: draftsOnly,
        scheduled: scheduledOnly,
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
  }, [user?.id, debouncedSearch, activeTagId, draftsOnly, scheduledOnly, isFiltering]);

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
    removePostFromFeedCache(postId);
    loadMomentum();
  }

  function handlePostUpdated(updatedPost, updatedTags) {
    const nextPost = {
      ...updatedPost,
      post_tags: updatedTags.map((tag) => ({ tag_id: tag.id, tags: tag })),
    };
    updatePostInFeedCache(nextPost);

    if (!isFiltering && updatedPost.is_pinned) {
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
      return updatedPost.is_pinned && !isFiltering ? sortPostsByCreatedAt([nextPost, ...others]) : others;
    });
  }

  function handleTagClick(tag) {
    setSelectedTag((prev) => (prev?.id === tag.id ? null : tag));
  }

  async function handleQuickThoughtSubmit(e) {
    e.preventDefault();
    const trimmed = quickText.trim();
    if (!trimmed) return;

    setQuickSaving(true);
    try {
      const firstLine = trimmed.split(/\r?\n/)[0].slice(0, 72);
      const htmlBody = sanitizeHTML(`<p>${sanitizeText(trimmed)}</p>`);
      const { post: created } = await apiCreatePost({
        title: firstLine,
        subtitle: '',
        body: htmlBody,
        is_markdown: false,
        is_draft: false,
        date_tag: formatLocalDateTag(new Date()),
        client_today: formatLocalDateTag(new Date()),
        quick_thought: true,
      });
      if (created) {
        setPosts((prev) => [created, ...prev]);
        setQuickText('');
        invalidateFeedCache('space:');
        notifyToast('Saved to Quick Thoughts.', 'success');
        window.dispatchEvent(new Event('arkive:sidebar-refresh'));
        window.dispatchEvent(new Event('arkive:post-created'));
        loadMomentum();
      }
    } catch (err) {
      notifyError(err);
    } finally {
      setQuickSaving(false);
    }
  }

  function toggleSelectId(postId) {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(postId)) next.delete(postId);
      else next.add(postId);
      return next;
    });
  }

  async function runBulkAction(action, extra = {}) {
    const ids = [...selectedIds];
    if (ids.length === 0) return;
    setBulkBusy(true);
    try {
      const res = await apiBulkPosts({ post_ids: ids, action, ...extra });
      setSelectedIds(new Set());
      setSelectMode(false);
      setConfirmBulkTrash(false);
      invalidateFeedCache();
      if (res?.pending_approval_count > 0) {
        notifyToast(
          `${res.pending_approval_count} shared post(s) require approval from space members before deletion.`,
          'info'
        );
        window.dispatchEvent(new Event('arkive:sidebar-refresh'));
      }
      await loadInitial(true);
    } catch (err) {
      notifyError(err);
    } finally {
      setBulkBusy(false);
    }
  }

  if (errorInfo) {
    return (
      <ErrorPage
        embedded
        code={errorInfo.code}
        title="Unable to load posts"
        description={errorInfo.message}
        onRetry={loadInitial}
      />
    );
  }

  const filterBar = (
    <div className="feed-filters">
      <button
        type="button"
        className={`feed-filter-btn ${!draftsOnly && !scheduledOnly ? 'active' : ''}`}
        onClick={() => {
          setDraftsOnly(false);
          setScheduledOnly(false);
        }}
      >
        My Entries
      </button>
      <button
        type="button"
        className={`feed-filter-btn ${draftsOnly ? 'active' : ''}`}
        onClick={() => {
          setDraftsOnly(true);
          setScheduledOnly(false);
        }}
      >
        Drafts
      </button>
      <button
        type="button"
        className={`feed-filter-btn ${scheduledOnly ? 'active' : ''}`}
        onClick={() => {
          setDraftsOnly(false);
          setScheduledOnly(true);
        }}
      >
        Scheduled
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

      <button
        type="button"
        className={`feed-filter-btn home-select-toggle ${selectMode ? 'active' : ''}`}
        onClick={() => {
          setSelectMode((prev) => !prev);
          setSelectedIds(new Set());
        }}
      >
        {selectMode ? 'Done selecting' : 'Select'}
      </button>
    </div>
  );

  const last7Days = getLast7LocalDays();
  const momentumCountMap = new Map((momentum?.last7 || []).map((item) => [item.date, item.count]));
  const currentPrompt = DAILY_PROMPTS[promptIndex % DAILY_PROMPTS.length];
  const achievementsList = Array.isArray(momentum?.achievements) ? momentum.achievements : [];
  const unlockedAchievementCount = achievementsList.filter((a) => a.unlocked).length;

  function handleUsePrompt() {
    setQuickText((prev) => (prev.trim() ? prev : `${currentPrompt} — `));
    quickInputRef.current?.focus();
  }

  const momentumStrip = momentum && !isFiltering && (
    <>
      <div className={`home-momentum-bar ${streakCelebrate ? 'celebrating' : ''}`}>
        <div className="home-momentum-left">
          <button
            type="button"
            className="home-streak-trigger"
            onClick={() => setShowStreakModal(true)}
            title="View streaks and achievements"
          >
            <div className="home-streak-dots" aria-label="Last 7 days writing cadence">
              {last7Days.map((day) => {
                const cnt = momentumCountMap.get(day.date) || 0;
                return (
                  <span
                    key={day.date}
                    className={`home-streak-day ${cnt > 0 ? 'done' : ''} ${day.isToday ? 'today' : ''} ${day.isToday && cnt > 0 && streakCelebrate ? 'pulse' : ''}`}
                    title={`${day.date}: ${cnt} ${cnt === 1 ? 'entry' : 'entries'}`}
                  >
                    {day.label}
                  </span>
                );
              })}
            </div>
            <div className="home-momentum-stats">
              <span className="home-momentum-streak">
                <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d="M12 2c.5 4-2 6-2 9a4 4 0 0 0 8 0c0-2-1-4-2-5 0 2-1.5 3-2.5 3 .5-2.5.5-5-1.5-7z" />
                  <path d="M8.5 14.5A4.5 4.5 0 0 0 13 21a4.5 4.5 0 0 0 4.5-4.5" />
                </svg>
                <span>
                  {momentum.currentStreak > 0
                    ? `${momentum.currentStreak}d streak`
                    : 'Start your streak'}
                </span>
              </span>
              <span className="home-momentum-sep">·</span>
              <span>{momentum.monthEntries} this month</span>
              {achievementsList.length > 0 && (
                <>
                  <span className="home-momentum-sep">·</span>
                  <span className="home-achievement-pill">
                    {unlockedAchievementCount}/{achievementsList.length} badges
                  </span>
                </>
              )}
            </div>
          </button>
        </div>

        <div className="home-momentum-prompt">
          <button
            type="button"
            className="home-prompt-use"
            onClick={handleUsePrompt}
            title="Use this reflection prompt"
          >
            {currentPrompt}
          </button>
          <button
            type="button"
            className="home-prompt-next"
            onClick={() => setPromptIndex((prev) => (prev + 1) % DAILY_PROMPTS.length)}
            title="Next prompt"
            aria-label="Next reflection prompt"
          >
            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round">
              <polyline points="23 4 23 10 17 10" />
              <path d="M20.49 15a9 9 0 1 1-2.12-9.36L23 10" />
            </svg>
          </button>
        </div>
      </div>

      {newlyUnlocked.length > 0 && (
        <div className="home-achievement-banner" role="status">
          <div className="home-achievement-banner-left">
            <span className="home-achievement-banner-icon">
              <AchievementGlyph icon={newlyUnlocked[0].icon} size={15} />
            </span>
            <div className="home-achievement-banner-copy">
              <strong>
                {newlyUnlocked.length === 1
                  ? `Milestone unlocked: ${newlyUnlocked[0].title}`
                  : `${newlyUnlocked.length} milestones unlocked`}
              </strong>
              <span>{newlyUnlocked[0].description}</span>
            </div>
          </div>
          <div className="home-achievement-banner-actions">
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => setShowStreakModal(true)}
            >
              View badges
            </button>
            <button
              type="button"
              className="btn btn-ghost"
              onClick={() => setNewlyUnlocked([])}
              aria-label="Dismiss milestone notification"
            >
              Dismiss
            </button>
          </div>
        </div>
      )}
    </>
  );

  const quickThoughtBar = (
    <form className="home-quick-bar" onSubmit={handleQuickThoughtSubmit}>
      <input
        ref={quickInputRef}
        type="text"
        className="home-quick-input"
        value={quickText}
        onChange={(e) => setQuickText(e.target.value)}
        placeholder="Quick thought for today..."
        maxLength={500}
        disabled={quickSaving}
      />
      <button type="submit" className="btn btn-primary home-quick-submit" disabled={quickSaving || !quickText.trim()}>
        {quickSaving ? 'Saving...' : 'Save'}
      </button>
    </form>
  );

  const onThisDayCard = onThisDayPosts.length > 0 && !isFiltering && (
    <div className="home-otd-card">
      <div className="home-otd-header">
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
          <ClockArchiveIcon size={14} />
          <span>On this day in past years</span>
        </span>
      </div>
      <div className="home-otd-list">
        {onThisDayPosts.map((item) => {
          const itemYear = (item.date_tag || item.created_at || '').slice(0, 4);
          return (
            <Link key={item.id} to={`/post/${item.id}`} className="home-otd-item">
              <span className="home-otd-year">{itemYear}</span>
              <span className="home-otd-title">{item.title || 'Untitled'}</span>
            </Link>
          );
        })}
      </div>
    </div>
  );

  const ownedVisiblePosts = posts.filter((p) => p.user_id === user?.id);

  const bulkBar = selectMode && (
    <div className="home-bulk-bar">
      <span className="home-bulk-count">{selectedIds.size} selected</span>
      <button
        type="button"
        className="btn btn-ghost"
        onClick={() => setSelectedIds(new Set(ownedVisiblePosts.map((p) => p.id)))}
      >
        Select all ({ownedVisiblePosts.length})
      </button>
      <button type="button" className="btn btn-ghost" disabled={bulkBusy || selectedIds.size === 0} onClick={() => runBulkAction('pin')}>
        Pin
      </button>
      <button type="button" className="btn btn-ghost" disabled={bulkBusy || selectedIds.size === 0} onClick={() => runBulkAction('unpin')}>
        Unpin
      </button>
      <div className="home-bulk-group">
        <ThemedSelect
          compact
          className="home-bulk-select"
          value={bulkSpaceId}
          onChange={(nextVal) => setBulkSpaceId(nextVal)}
          ariaLabel="Move selected to space"
          options={[
            { value: '', label: 'Move to space...' },
            { value: '__none__', label: 'Private (no space)' },
            ...allSpaces.map((s) => ({
              value: s.id,
              label: formatSpaceOptionLabel(s),
            })),
          ]}
        />
        <button
          type="button"
          className="btn btn-ghost"
          disabled={bulkBusy || selectedIds.size === 0 || !bulkSpaceId}
          onClick={() => runBulkAction('move_space', { space_id: bulkSpaceId === '__none__' ? null : bulkSpaceId })}
        >
          Move
        </button>
      </div>
      {allTags.length > 0 && (
        <div className="home-bulk-group">
          <ThemedSelect
            compact
            className="home-bulk-select"
            value={bulkTagId}
            onChange={(nextVal) => setBulkTagId(nextVal)}
            ariaLabel="Add tag to selected"
            options={[
              { value: '', label: 'Add tag...' },
              ...allTags.map((t) => ({ value: t.id, label: t.name })),
            ]}
          />
          <button
            type="button"
            className="btn btn-ghost"
            disabled={bulkBusy || selectedIds.size === 0 || !bulkTagId}
            onClick={() => runBulkAction('add_tag', { tag_id: bulkTagId })}
          >
            Tag
          </button>
        </div>
      )}
      <button
        type="button"
        className="btn btn-danger"
        disabled={bulkBusy || selectedIds.size === 0}
        onClick={() => setConfirmBulkTrash(true)}
      >
        Move to Trash
      </button>
    </div>
  );

  if (!loading && posts.length === 0 && pinnedPosts.length === 0) {
    return (
      <div className="home-page">
        <div className="home-feed">
          {momentumStrip}
          {quickThoughtBar}
          {onThisDayCard}
          {filterBar}
          {searchSyntaxError && (
            <div className="home-search-error" role="alert">
              <strong>Search syntax:</strong> {searchSyntaxError}
            </div>
          )}
        </div>
        {!searchSyntaxError && (
          <div className="home-empty">
            <h2>{isFiltering ? 'No posts found' : 'No posts yet'}</h2>
            <p>
              {debouncedSearch
                ? `No posts matching ${debouncedSearch}`
                : draftsOnly
                  ? 'You have no saved drafts.'
                  : scheduledOnly
                    ? 'You have no scheduled posts.'
                    : selectedTag
                      ? `No posts tagged "${selectedTag.name}".`
                      : 'Click + or write a quick thought above to start your diary'}
            </p>
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="home-page">
      <PinnedPostsRail posts={pinnedPosts} createPath="/create" createLabel="New Post" />

      <div className="home-feed">
        {momentumStrip}
        {quickThoughtBar}
        {onThisDayCard}
        {filterBar}
        {searchSyntaxError && (
          <div className="home-search-error" role="alert">
            <strong>Search syntax:</strong> {searchSyntaxError}
          </div>
        )}
        {bulkBar}
        {posts.map((post, i) => (
          <div key={post.id}>
            <PostCard
              post={post}
              tags={getPostTags(post)}
              onDeleted={handlePostDeleted}
              onUpdated={handlePostUpdated}
              onTagClick={handleTagClick}
              selectable={selectMode && post.user_id === user?.id}
              selected={selectedIds.has(post.id)}
              onToggleSelect={toggleSelectId}
              showAuthor={false}
            />
            {i < posts.length - 1 && <hr className="post-separator" />}
          </div>
        ))}
        <div ref={loadingRef} className="home-pagination">
          {loading && <LoadingSkeleton variant="feed" count={3} label="Loading entries" />}
          {!loading && loadingMore && <LoadingSkeleton variant="feed" count={1} label="Loading more entries" />}
          {!loading && !loadingMore && hasMore && (
            <button type="button" className="btn btn-ghost" onClick={loadMorePosts}>
              Load more
            </button>
          )}
        </div>
      </div>

      {confirmBulkTrash && (
        <ConfirmDialog
          title="Move Selected to Trash"
          message={`Move ${selectedIds.size} selected entry(s) to Trash? You can restore them within 30 days.`}
          confirmText="Move to Trash"
          danger
          onConfirm={() => runBulkAction('trash')}
          onCancel={() => setConfirmBulkTrash(false)}
        />
      )}

      {showStreakModal && momentum && (
        <StreakModal
          momentum={momentum}
          newlyUnlockedIds={newlyUnlocked.map((a) => a.id)}
          onClose={() => {
            setShowStreakModal(false);
            setNewlyUnlocked([]);
          }}
        />
      )}
    </div>
  );
}
