import { useRef } from 'react';
import { useFocusTrap } from '../hooks/useFocusTrap';
import { CloseIcon } from './MetaGlyphs';
import './StreakModal.css';

export default function StreakModal({ momentum, onClose }) {
  const modalRef = useRef(null);
  useFocusTrap(modalRef, { active: true, onEscape: onClose });

  const currentStreak = Number(momentum?.currentStreak || 0);
  const longestStreak = Number(momentum?.longestStreak || 0);
  const totalEntries = Number(momentum?.totalEntries || 0);
  const monthEntries = Number(momentum?.monthEntries || 0);

  const ringRadius = 35;
  const circumference = 2 * Math.PI * ringRadius;
  const goal = Math.max(7, currentStreak || 7);
  const ratio = Math.min(1, goal > 0 ? currentStreak / goal : 0);
  const dashOffset = circumference * (1 - ratio);

  return (
    <div className="modal-overlay" onClick={onClose} role="dialog" aria-modal="true" aria-label="Writing Streak">
      <div ref={modalRef} tabIndex={-1} className="modal-content streak-modal" onClick={(e) => e.stopPropagation()}>
        <div className="streak-modal-header">
          <h3>Writing Streak</h3>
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
      </div>
    </div>
  );
}
