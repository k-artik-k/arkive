import { useEffect, useState } from 'react';
import './StartupSplash.css';

export default function StartupSplash({ onDone }) {
  const [leaving, setLeaving] = useState(false);

  useEffect(() => {
    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

    const leaveDelay = prefersReduced ? 180 : 1020;
    const unmountDelay = prefersReduced ? 360 : 1340;

    const leaveTimer = window.setTimeout(() => setLeaving(true), leaveDelay);
    const doneTimer = window.setTimeout(() => onDone?.(), unmountDelay);

    function handleSkip(e) {
      if (e.type === 'keydown' && e.key !== 'Escape' && e.key !== 'Enter' && e.key !== ' ') return;
      setLeaving(true);
      window.setTimeout(() => onDone?.(), 180);
    }

    window.addEventListener('keydown', handleSkip);
    return () => {
      window.clearTimeout(leaveTimer);
      window.clearTimeout(doneTimer);
      window.removeEventListener('keydown', handleSkip);
    };
  }, [onDone]);

  return (
    <div
      className={`startup-splash ${leaving ? 'leaving' : ''}`}
      onClick={() => {
        setLeaving(true);
        window.setTimeout(() => onDone?.(), 180);
      }}
      aria-hidden="true"
    >
      <div className="startup-splash-inner">
        <div className="startup-book-stage">
          <svg className="startup-book-svg" viewBox="0 0 140 96" fill="none">
            {/* Soft under-shadow along spine */}
            <ellipse cx="70" cy="84" rx="52" ry="4" fill="rgba(0,0,0,0.45)" />

            {/* Left board + resting left page */}
            <path
              d="M16 20 C34 15, 54 16, 70 23 L70 76 C54 70, 34 69, 16 74 Z"
              fill="#14181c"
              stroke="#3e444b"
              strokeWidth="1.5"
              strokeLinejoin="round"
            />
            <path
              className="startup-left-page"
              d="M20 22 C36 17, 54 18, 69 24 L69 74 C54 68, 36 67, 20 72 Z"
              fill="#191e24"
              stroke="#d5dbe2"
              strokeWidth="1.4"
              strokeLinejoin="round"
            />
            <g className="startup-ink-lines-left" stroke="#8b95a1" strokeWidth="1.2" strokeLinecap="round">
              <path d="M29 33 C40 30, 51 30, 61 33" />
              <path d="M29 41 C40 38, 51 38, 61 41" />
              <path d="M29 49 C40 46, 48 46, 56 48" />
              <path d="M29 57 C40 54, 51 54, 61 57" />
            </g>

            {/* Right base cover */}
            <path
              d="M70 23 C86 16, 106 15, 124 20 L124 74 C106 69, 86 70, 70 76 Z"
              fill="#14181c"
              stroke="#3e444b"
              strokeWidth="1.5"
              strokeLinejoin="round"
            />
            <path
              d="M71 24 C86 18, 104 17, 120 22 L120 72 C104 67, 86 68, 71 74 Z"
              fill="#191e24"
              stroke="#d5dbe2"
              strokeWidth="1.4"
              strokeLinejoin="round"
            />

            {/* Right ink lines */}
            <g className="startup-ink-lines-right" stroke="#8b95a1" strokeWidth="1.2" strokeLinecap="round">
              <path d="M79 33 C89 30, 100 30, 111 33" />
              <path d="M79 41 C89 38, 100 38, 111 41" />
              <path d="M79 49 C88 46, 98 46, 106 48" />
            </g>

            {/* Articulated turning page leaf */}
            <g className="startup-turning-leaf">
              <path
                d="M70 23 C86 16, 104 17, 119 22 L119 72 C104 67, 86 68, 70 75 Z"
                fill="#20262d"
                stroke="#f1f5f9"
                strokeWidth="1.5"
                strokeLinejoin="round"
              />
            </g>

            {/* Central spine crease + hanging terracotta bookmark ribbon */}
            <line x1="70" y1="23" x2="70" y2="76" stroke="#d5dbe2" strokeWidth="1.5" strokeLinecap="round" />
            <path
              className="startup-ribbon"
              d="M67.5 74 L67.5 88 L70 85.4 L72.5 88 L72.5 74 Z"
              fill="var(--accent, #b94d3f)"
            />
          </svg>
        </div>

        <div className="startup-wordmark">arKive</div>
      </div>
    </div>
  );
}
