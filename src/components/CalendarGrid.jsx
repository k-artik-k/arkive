import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { formatDate, getDaysInMonth, getFirstDayOfMonth, MONTH_ABBR, parseDateTag } from '../utils/dateHelpers';
import { getMoodOption } from '../utils/preferences';
import { CloseIcon, MoodIcon, SealedIcon } from './MetaGlyphs';
import './CalendarGrid.css';

const WEEKDAYS = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'];

function toDateStr(year, month, day) {
  return `${year}-${String(month + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

function formatReadableDayHeading(dateStr) {
  const parsed = parseDateTag(dateStr);
  if (!parsed) return dateStr;
  const d = new Date(parsed.year, parsed.month, parsed.day);
  return d.toLocaleDateString('en-US', {
    weekday: 'long',
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  });
}

export default function CalendarGrid({
  year,
  posts = [],
  loading = false,
  selectedDate = '',
  onSelectDate,
  canCreate = true,
  createUrlForDate,
}) {
  const navigate = useNavigate();
  const [hoveredDay, setHoveredDay] = useState(null);

  const postMap = useMemo(() => {
    const map = {};
    posts.forEach((post) => {
      const parsed = parseDateTag(post.date_tag);
      if (parsed) {
        const key = toDateStr(parsed.year, parsed.month, parsed.day);
        if (!map[key]) map[key] = [];
        map[key].push(post);
      }
    });
    return map;
  }, [posts]);

  const activeDayKeys = useMemo(() => Object.keys(postMap).sort(), [postMap]);

  const showDayReader =
    Boolean(selectedDate) && selectedDate.startsWith(`${year}-`);
  const selectedDayPosts = showDayReader ? postMap[selectedDate] || [] : [];
  const activeDayIdx = showDayReader ? activeDayKeys.indexOf(selectedDate) : -1;

  useEffect(() => {
    if (!showDayReader) return undefined;
    function onKeyDown(e) {
      if (e.key === 'Escape') {
        onSelectDate?.('');
      }
    }
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [showDayReader, onSelectDate]);

  function stepActiveDay(direction) {
    if (activeDayKeys.length === 0) return;
    if (activeDayIdx >= 0) {
      const nextIdx = activeDayIdx + direction;
      if (nextIdx >= 0 && nextIdx < activeDayKeys.length) {
        onSelectDate?.(activeDayKeys[nextIdx]);
      }
      return;
    }
    if (direction < 0) {
      const earlier = [...activeDayKeys].reverse().find((k) => k < selectedDate);
      if (earlier) onSelectDate?.(earlier);
    } else {
      const later = activeDayKeys.find((k) => k > selectedDate);
      if (later) onSelectDate?.(later);
    }
  }

  const prevActiveDayAvailable =
    activeDayKeys.length > 0 &&
    (activeDayIdx > 0 || (activeDayIdx === -1 && activeDayKeys.some((k) => k < selectedDate)));
  const nextActiveDayAvailable =
    activeDayKeys.length > 0 &&
    ((activeDayIdx >= 0 && activeDayIdx < activeDayKeys.length - 1) ||
      (activeDayIdx === -1 && activeDayKeys.some((k) => k > selectedDate)));

  const today = new Date();

  return (
    <>
      <div className="calendar-grid">
        {Array.from({ length: 12 }, (_, month) => {
          const days = getDaysInMonth(year, month);
          const firstDay = getFirstDayOfMonth(year, month);

          return (
            <div key={month} className="calendar-month">
              <div className="calendar-month-title">{MONTH_ABBR[month]}</div>
              <div className="calendar-weekdays">
                {WEEKDAYS.map((d) => <span key={d}>{d}</span>)}
              </div>
              <div className="calendar-days">
                {Array.from({ length: firstDay }, (_, i) => (
                  <span key={`e-${i}`} className="calendar-day" />
                ))}
                {Array.from({ length: days }, (_, i) => {
                  const day = i + 1;
                  const dateKey = toDateStr(year, month, day);
                  const dayPosts = postMap[dateKey];
                  const hasPosts = Boolean(dayPosts && dayPosts.length > 0);
                  const isToday =
                    today.getFullYear() === year &&
                    today.getMonth() === month &&
                    today.getDate() === day;
                  const isSelected = selectedDate === dateKey;
                  const hoverKey = `${month}-${day}`;

                  return (
                    <span
                      key={day}
                      role="button"
                      tabIndex={0}
                      className={`calendar-day calendar-day-btn ${hasPosts ? 'has-post' : ''} ${isToday && !hasPosts ? 'today' : ''} ${isSelected ? 'selected' : ''}`}
                      onMouseEnter={() => hasPosts && setHoveredDay(hoverKey)}
                      onMouseLeave={() => setHoveredDay(null)}
                      onClick={() => onSelectDate?.(dateKey)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          onSelectDate?.(dateKey);
                        }
                      }}
                      title={hasPosts ? `${dayPosts.length} ${dayPosts.length === 1 ? 'entry' : 'entries'} — click to read` : `Click to read or write for ${dateKey}`}
                      style={{ position: 'relative' }}
                    >
                      {day}
                      {hoveredDay === hoverKey && hasPosts && (
                        <span className="calendar-tooltip">
                          {dayPosts.map((p) => {
                            const mInfo = getMoodOption(p.mood);
                            return (
                              <span key={p.id} className="calendar-tooltip-item">
                                {mInfo ? `[${mInfo.label}] ` : ''}{p.title || 'Untitled'}
                              </span>
                            );
                          })}
                        </span>
                      )}
                    </span>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>

      {showDayReader && (
        <div className="modal-overlay" onClick={() => onSelectDate?.('')}>
          <div
            className="modal-content calendar-day-reader-modal"
            onClick={(e) => e.stopPropagation()}
            role="dialog"
            aria-modal="true"
            aria-label={`Entries on ${selectedDate}`}
          >
            <div className="calendar-day-reader-header">
              <div>
                <p className="calendar-day-reader-kicker">{selectedDate}</p>
                <h3>{formatReadableDayHeading(selectedDate)}</h3>
              </div>
              <button
                type="button"
                className="calendar-day-reader-close"
                onClick={() => onSelectDate?.('')}
                aria-label="Close day view"
              >
                <CloseIcon size={16} />
              </button>
            </div>

            {activeDayKeys.length > 0 && (
              <div className="calendar-day-reader-nav">
                <button
                  type="button"
                  className="btn btn-ghost calendar-day-nav-btn"
                  onClick={() => stepActiveDay(-1)}
                  disabled={!prevActiveDayAvailable}
                >
                  Prev entry day
                </button>
                <span className="calendar-day-reader-count">
                  {loading
                    ? 'Loading...'
                    : `${selectedDayPosts.length} ${selectedDayPosts.length === 1 ? 'entry' : 'entries'}`}
                </span>
                <button
                  type="button"
                  className="btn btn-ghost calendar-day-nav-btn"
                  onClick={() => stepActiveDay(1)}
                  disabled={!nextActiveDayAvailable}
                >
                  Next entry day
                </button>
              </div>
            )}

            <div className="calendar-day-picker-list">
              {loading && (
                <div className="calendar-day-empty">Loading entries for this day...</div>
              )}

              {!loading && selectedDayPosts.length === 0 && (
                <div className="calendar-day-empty">
                  No diary entries recorded for this date yet.
                </div>
              )}

              {!loading &&
                selectedDayPosts.map((item) => {
                  const moodInfo = getMoodOption(item.mood);
                  return (
                    <button
                      key={item.id}
                      type="button"
                      className="calendar-day-picker-item"
                      onClick={() => navigate(`/post/${item.id}`)}
                    >
                      <div className="calendar-day-entry-top">
                        <span className="calendar-day-entry-title">{item.title || 'Untitled'}</span>
                        <div className="calendar-day-entry-badges">
                          {item.is_time_locked && (
                            <span className="calendar-day-badge">
                              <SealedIcon size={11} />
                              <span>Sealed</span>
                            </span>
                          )}
                          {item.is_locked && (
                            <span className="calendar-day-badge">Locked</span>
                          )}
                          {item.is_shared && (
                            <span className="calendar-day-badge">Shared</span>
                          )}
                          {moodInfo && (
                            <span className="calendar-day-badge">
                              <MoodIcon mood={item.mood} size={11} />
                              <span>{moodInfo.label}</span>
                            </span>
                          )}
                        </div>
                      </div>
                      {item.subtitle && (
                        <div className="calendar-day-entry-subtitle">{item.subtitle}</div>
                      )}
                      <div className="calendar-day-entry-preview">
                        {item.is_time_locked
                          ? `Time-locked letter — unlocks on ${formatDate(item.unlock_at)}`
                          : item.is_locked
                            ? 'Encrypted entry — open and enter passphrase to read'
                            : item.preview || 'Open entry to read full content'}
                      </div>
                    </button>
                  );
                })}
            </div>

            <div className="modal-actions" style={{ justifyContent: canCreate ? 'space-between' : 'flex-end' }}>
              {canCreate && (
                <button
                  type="button"
                  className="btn btn-primary"
                  onClick={() => navigate(createUrlForDate ? createUrlForDate(selectedDate) : `/create?date=${selectedDate}`)}
                >
                  Write for this date
                </button>
              )}
              <button type="button" className="btn btn-ghost" onClick={() => onSelectDate?.('')}>
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
