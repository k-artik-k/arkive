import { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { useNavigationType } from 'react-router-dom';
import { apiGetCalendarPosts } from '../api';
import { useAuth } from '../contexts/AuthContext';
import { getMoodOption, MOOD_OPTIONS } from '../utils/preferences';
import { getFeedCache, setFeedCache } from '../utils/scrollAndCache';
import CalendarGrid from '../components/CalendarGrid';
import ThemedDatePicker from '../components/ThemedDatePicker';
import ThemedSelect from '../components/ThemedSelect';
import { MoodIcon } from '../components/MetaGlyphs';
import ErrorPage from './ErrorPage';
import './Calendar.css';

function buildDefaultYears(anchorYear) {
  const maxY = anchorYear + 2;
  const minY = Math.min(1970, anchorYear - 50);
  const list = [];
  for (let y = maxY; y >= minY; y -= 1) {
    list.push(y);
  }
  return list;
}

export default function Calendar() {
  const { user } = useAuth();
  const navigationType = useNavigationType();
  const restorePopRef = useRef(navigationType === 'POP');
  const savedCalUi = restorePopRef.current ? getFeedCache('calendar:ui') : null;
  const currentYear = new Date().getFullYear();
  const [year, setYear] = useState(() => savedCalUi?.year ?? currentYear);
  const [years, setYears] = useState(() => buildDefaultYears(currentYear));
  const [activeYears, setActiveYears] = useState([]);
  const [posts, setPosts] = useState([]);
  const [stats, setStats] = useState({ totalEntries: 0, activeDays: 0, longestStreak: 0, moodCounts: {} });
  const [includeAll, setIncludeAll] = useState(() => (savedCalUi ? Boolean(savedCalUi.includeAll) : true));
  const [includeShared, setIncludeShared] = useState(() => Boolean(savedCalUi?.includeShared));
  const [moodFilter, setMoodFilter] = useState(() => savedCalUi?.moodFilter || '');
  const [selectedDate, setSelectedDate] = useState(() => savedCalUi?.selectedDate || '');
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState(null);

  useEffect(() => {
    setFeedCache('calendar:ui', { year, includeAll, includeShared, moodFilter, selectedDate });
  }, [year, includeAll, includeShared, moodFilter, selectedDate]);

  const fetchDiaryPosts = useCallback(async (forceRefresh = false) => {
    if (!user) return;
    const isForced = forceRefresh === true;
    const cacheKey = `calendar:${user.id}:${year}:${includeAll}:${includeShared}:${moodFilter}`;

    if (!isForced && restorePopRef.current) {
      restorePopRef.current = false;
      const cached = getFeedCache(cacheKey);
      if (cached) {
        setPosts(cached.posts || []);
        if (Array.isArray(cached.years) && cached.years.length > 0) setYears(cached.years);
        if (Array.isArray(cached.activeYears)) setActiveYears(cached.activeYears);
        if (cached.stats) setStats(cached.stats);
        setLoadError(null);
        setLoading(false);
        return;
      }
    }
    restorePopRef.current = false;

    setLoading(true);
    setLoadError(null);
    try {
      const res = await apiGetCalendarPosts(year, {
        includeAll,
        includeShared,
        mood: moodFilter,
      });
      setPosts(res.posts || []);
      if (Array.isArray(res.years) && res.years.length > 0) {
        setYears(res.years);
      }
      if (Array.isArray(res.activeYears)) {
        setActiveYears(res.activeYears);
      }
      if (res.stats) {
        setStats(res.stats);
      }
      setFeedCache(cacheKey, {
        posts: res.posts || [],
        years: res.years,
        activeYears: res.activeYears,
        stats: res.stats,
      });
    } catch (err) {
      setPosts([]);
      setLoadError({
        code: err?.isNetworkError || err?.isTimeout ? 'network' : String(err?.status || '500'),
        message: err?.message || 'Unable to load Calendar entries.',
      });
    } finally {
      setLoading(false);
    }
  }, [user, year, includeAll, includeShared, moodFilter]);

  useEffect(() => {
    fetchDiaryPosts();
  }, [fetchDiaryPosts]);

  const activeYearSet = useMemo(() => new Set(activeYears), [activeYears]);
  const minAvailableYear = years.length > 0 ? years[years.length - 1] : 1970;
  const maxAvailableYear = years.length > 0 ? years[0] : currentYear + 2;

  function handleJumpToDate(dateStr) {
    if (!dateStr) {
      setSelectedDate('');
      return;
    }
    const targetYear = parseInt(dateStr.slice(0, 4), 10);
    if (!Number.isNaN(targetYear) && targetYear !== year) {
      setYear(targetYear);
    }
    setSelectedDate(dateStr);
  }

  function handleChangeYear(nextYear) {
    setYear(nextYear);
    setSelectedDate('');
  }

  if (loadError) {
    return (
      <ErrorPage
        embedded
        code={loadError.code}
        title="Unable to load Calendar"
        description={loadError.message}
        onRetry={fetchDiaryPosts}
      />
    );
  }

  const activeMoodEntries = Object.entries(stats.moodCounts || {}).sort((a, b) => b[1] - a[1]);

  return (
    <div className="calendar-page">
      <div className="calendar-header">
        <div>
          <h1>Calendar</h1>
          <div className="calendar-stats-row">
            <span>{stats.totalEntries} {stats.totalEntries === 1 ? 'entry' : 'entries'}</span>
            <span>·</span>
            <span>{stats.activeDays} active {stats.activeDays === 1 ? 'day' : 'days'}</span>
            <span>·</span>
            <span>Longest streak: {stats.longestStreak}d</span>
          </div>
          {activeYears.length > 0 && (
            <div className="calendar-active-years">
              <span className="calendar-active-years-label">Years with entries:</span>
              {activeYears.map((y) => (
                <button
                  key={y}
                  type="button"
                  className={`calendar-year-chip ${year === y ? 'active' : ''}`}
                  onClick={() => handleChangeYear(y)}
                >
                  {y}
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="calendar-controls">
          <button
            type="button"
            className={`feed-filter-btn ${includeAll ? 'active' : ''}`}
            onClick={() => setIncludeAll((prev) => !prev)}
            title="Show undated entries by their creation date"
          >
            All entries
          </button>
          <button
            type="button"
            className={`feed-filter-btn ${includeShared ? 'active' : ''}`}
            onClick={() => setIncludeShared((prev) => !prev)}
            title="Include entries from shared spaces"
          >
            Include shared
          </button>

          <ThemedSelect
            compact
            className="calendar-mood-filter"
            value={moodFilter}
            onChange={(nextVal) => setMoodFilter(nextVal)}
            ariaLabel="Filter calendar by mood"
            options={[
              { value: '', label: 'All moods' },
              ...MOOD_OPTIONS.map((m) => ({ value: m.value, label: m.label })),
            ]}
          />

          <div className="calendar-date-jump">
            <ThemedDatePicker
              mode="date"
              value={selectedDate}
              onChange={handleJumpToDate}
              placeholder="Read date..."
              clearable
              ariaLabel="Jump to date to read entries"
            />
          </div>

          <div className="calendar-year-picker">
            <button
              type="button"
              className="calendar-year-step"
              onClick={() => handleChangeYear(Math.max(minAvailableYear, year - 1))}
              disabled={year <= minAvailableYear}
              aria-label="Previous year"
              title="Previous year"
            >
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><polyline points="15 18 9 12 15 6" /></svg>
            </button>
            <ThemedSelect
              compact
              className="calendar-year-select"
              value={year}
              onChange={(nextVal) => handleChangeYear(parseInt(nextVal, 10))}
              ariaLabel="Select year"
              options={years.map((y) => ({
                value: y,
                label: activeYearSet.has(y) ? `${y} ·` : String(y),
              }))}
            />
            <button
              type="button"
              className="calendar-year-step"
              onClick={() => handleChangeYear(Math.min(maxAvailableYear, year + 1))}
              disabled={year >= maxAvailableYear}
              aria-label="Next year"
              title="Next year"
            >
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><polyline points="9 18 15 12 9 6" /></svg>
            </button>
          </div>
        </div>
      </div>

      {activeMoodEntries.length > 0 && (
        <div className="calendar-mood-insights">
          {activeMoodEntries.map(([moodKey, count]) => {
            const info = getMoodOption(moodKey);
            if (!info) return null;
            const active = moodFilter === moodKey;
            return (
              <button
                key={moodKey}
                type="button"
                className={`calendar-mood-chip ${active ? 'active' : ''}`}
                onClick={() => setMoodFilter((prev) => (prev === moodKey ? '' : moodKey))}
              >
                <MoodIcon mood={moodKey} size={13} />
                <span>{info.label}</span>
                <strong>{count}</strong>
              </button>
            );
          })}
        </div>
      )}

      <CalendarGrid
        year={year}
        posts={posts}
        loading={loading}
        selectedDate={selectedDate}
        onSelectDate={setSelectedDate}
      />
    </div>
  );
}
