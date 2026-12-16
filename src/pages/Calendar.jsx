import { useState, useEffect } from 'react';
import { apiGetCalendarPosts } from '../api';
import { useAuth } from '../contexts/AuthContext';
import { getMoodOption, MOOD_OPTIONS } from '../utils/preferences';
import CalendarGrid from '../components/CalendarGrid';
import './Calendar.css';

export default function Calendar() {
  const { user } = useAuth();
  const currentYear = new Date().getFullYear();
  const [year, setYear] = useState(currentYear);
  const [years, setYears] = useState([currentYear]);
  const [posts, setPosts] = useState([]);
  const [stats, setStats] = useState({ totalEntries: 0, activeDays: 0, longestStreak: 0, moodCounts: {} });
  const [includeAll, setIncludeAll] = useState(true);
  const [includeShared, setIncludeShared] = useState(false);
  const [moodFilter, setMoodFilter] = useState('');

  useEffect(() => {
    if (!user) return undefined;
    let cancelled = false;

    async function fetchDiaryPosts() {
      try {
        const res = await apiGetCalendarPosts(year, {
          includeAll,
          includeShared,
          mood: moodFilter,
        });
        if (cancelled) return;
        setPosts(res.posts || []);
        if (Array.isArray(res.years) && res.years.length > 0) {
          setYears(res.years);
        }
        if (res.stats) {
          setStats(res.stats);
        }
      } catch {
        if (!cancelled) setPosts([]);
      }
    }

    fetchDiaryPosts();
    return () => {
      cancelled = true;
    };
  }, [user, year, includeAll, includeShared, moodFilter]);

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

          <select
            className="calendar-mood-filter"
            value={moodFilter}
            onChange={(e) => setMoodFilter(e.target.value)}
            aria-label="Filter calendar by mood"
          >
            <option value="">All moods</option>
            {MOOD_OPTIONS.map((m) => (
              <option key={m.value} value={m.value}>
                {m.emoji} {m.label}
              </option>
            ))}
          </select>

          <div className="calendar-year-picker">
            <select value={year} onChange={(e) => setYear(parseInt(e.target.value, 10))}>
              {years.map((y) => <option key={y} value={y}>{y}</option>)}
            </select>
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
                <span>{info.emoji}</span>
                <span>{info.label}</span>
                <strong>{count}</strong>
              </button>
            );
          })}
        </div>
      )}

      <CalendarGrid year={year} posts={posts} />
    </div>
  );
}
