import { useRef } from 'react';
import { useFocusTrap } from '../hooks/useFocusTrap';
import { CloseIcon } from './MetaGlyphs';
import './StreakModal.css';

export function AchievementGlyph({ icon = 'star', size = 16 }) {
  switch (icon) {
    case 'feather':
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M20.24 12.24a6 6 0 0 0-8.49-8.49L5 10.5V19h8.5z" />
          <path d="M16 8 2 22" />
        </svg>
      );
    case 'flame':
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M12 2c.5 4-2 6-2 9a4 4 0 0 0 8 0c0-2-1-4-2-5 0 2-1.5 3-2.5 3 .5-2.5.5-5-1.5-7z" />
          <path d="M8.5 14.5A4.5 4.5 0 0 0 13 21a4.5 4.5 0 0 0 4.5-4.5" />
        </svg>
      );
    case 'book':
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20" />
          <path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z" />
        </svg>
      );
    case 'compass':
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <circle cx="12" cy="12" r="9" />
          <polygon points="15.8 8.2 13.7 13.7 8.2 15.8 10.3 10.3 15.8 8.2" />
        </svg>
      );
    case 'crown':
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="m3 8 4.5 4L12 5l4.5 7L21 8l-2 10H5L3 8z" />
        </svg>
      );
    case 'archive':
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M21 8v13H3V8" />
          <path d="M1 3h22v5H1z" />
          <path d="M10 12h4" />
        </svg>
      );
    default:
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <polygon points="12 3 14.5 9.2 21 9.6 16 14 17.6 20.5 12 17 6.4 20.5 8 14 3 9.6 9.5 9.2 12 3" />
        </svg>
      );
  }
}

export default function StreakModal({ momentum, newlyUnlockedIds = [], onClose }) {
  const modalRef = useRef(null);
  useFocusTrap(modalRef, { active: true, onEscape: onClose });

  const currentStreak = Number(momentum?.currentStreak || 0);
  const longestStreak = Number(momentum?.longestStreak || 0);
  const totalEntries = Number(momentum?.totalEntries || 0);
  const monthEntries = Number(momentum?.monthEntries || 0);
  const nextMilestone = momentum?.nextMilestone || null;
  const achievements = Array.isArray(momentum?.achievements) ? momentum.achievements : [];
  const unlockedCount = achievements.filter((a) => a.unlocked).length;
  const newlySet = new Set(newlyUnlockedIds);

  const ringRadius = 35;
  const circumference = 2 * Math.PI * ringRadius;
  const goal = nextMilestone?.metric === 'longestStreak' ? nextMilestone.target : Math.max(7, currentStreak || 7);
  const ratio = Math.min(1, goal > 0 ? currentStreak / goal : 0);
  const dashOffset = circumference * (1 - ratio);

  return (
    <div className="modal-overlay" onClick={onClose} role="dialog" aria-modal="true" aria-label="Streaks and Achievements">
      <div ref={modalRef} tabIndex={-1} className="modal-content streak-modal" onClick={(e) => e.stopPropagation()}>
        <div className="streak-modal-header">
          <h3>Streaks &amp; Achievements</h3>
          <button type="button" className="streak-modal-close" onClick={onClose} aria-label="Close">
            <CloseIcon size={15} />
          </button>
        </div>

        <div className="streak-hero">
          <div className="streak-ring-wrap">
            <svg width="84" height="84" viewBox="0 0 84 84" className="streak-ring-svg" aria-hidden="true">
              <circle cx="42" cy="42" r={ringRadius} fill="none" strokeWidth="6" className="streak-ring-track" />
              <circle
                cx="42"
                cy="42"
                r={ringRadius}
                fill="none"
                strokeWidth="6"
                className="streak-ring-arc"
                strokeDasharray={circumference}
                strokeDashoffset={dashOffset}
              />
            </svg>
            <div className="streak-ring-center">
              <span className="streak-ring-num">{currentStreak}</span>
              <span className="streak-ring-unit">{currentStreak === 1 ? 'day' : 'days'}</span>
            </div>
          </div>

          <div className="streak-hero-copy">
            <div className="streak-hero-title">
              {momentum?.postedToday
                ? 'Entry logged today'
                : currentStreak > 0
                  ? 'Write today to keep your streak going'
                  : 'Start your daily writing streak'}
            </div>
            <div className="streak-hero-sub">
              {nextMilestone
                ? `Next milestone: ${nextMilestone.title} (${nextMilestone.progress}/${nextMilestone.target})`
                : `All ${achievements.length} milestones unlocked`}
            </div>
            <div className="streak-metrics-row">
              <div className="streak-metric-pill">
                <span>Best streak</span>
                <strong>{longestStreak}d</strong>
              </div>
              <div className="streak-metric-pill">
                <span>This month</span>
                <strong>{monthEntries}</strong>
              </div>
              <div className="streak-metric-pill">
                <span>Total entries</span>
                <strong>{totalEntries}</strong>
              </div>
            </div>
          </div>
        </div>

        <h4 className="streak-section-title">
          Achievements ({unlockedCount}/{achievements.length})
        </h4>
        <div className="achievement-grid">
          {achievements.map((item) => {
            const pct = item.target > 0 ? Math.min(100, Math.round((item.progress / item.target) * 100)) : 0;
            return (
              <div
                key={item.id}
                className={`achievement-card ${item.unlocked ? 'unlocked' : ''} ${newlySet.has(item.id) ? 'newly-unlocked' : ''}`}
              >
                <div className="achievement-emblem">
                  <AchievementGlyph icon={item.icon} size={16} />
                </div>
                <div className="achievement-copy">
                  <div className="achievement-top">
                    <span className="achievement-name">{item.title}</span>
                    <span className="achievement-status">
                      {item.unlocked ? 'Unlocked' : `${item.progress}/${item.target}`}
                    </span>
                  </div>
                  <p className="achievement-desc">{item.description}</p>
                  <div className="achievement-progress-track">
                    <div className="achievement-progress-fill" style={{ width: `${pct}%` }} />
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
