export default function BookStackLogo({ size = 22, className = '' }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 32 32"
      fill="none"
      className={className}
      aria-hidden="true"
    >
      {/* Bottom volume */}
      <rect
        x="3.5"
        y="21"
        width="24"
        height="5.5"
        rx="1.6"
        fill="var(--bg-elevated, #171b1f)"
        stroke="currentColor"
        strokeWidth="1.6"
      />
      <line x1="8" y1="23.75" x2="23.5" y2="23.75" stroke="currentColor" strokeOpacity="0.48" strokeWidth="1.2" strokeLinecap="round" />
      <path d="M21.5 26.5V30L23 28.9L24.5 30V26.5" fill="var(--accent, #b94d3f)" />

      {/* Middle volume */}
      <rect
        x="5.5"
        y="13.5"
        width="21"
        height="5.5"
        rx="1.6"
        fill="var(--bg-surface, #131619)"
        stroke="currentColor"
        strokeWidth="1.6"
      />
      <rect x="6.7" y="14.5" width="3.2" height="3.5" rx="0.6" fill="var(--accent, #b94d3f)" />
      <line x1="12" y1="16.25" x2="23" y2="16.25" stroke="currentColor" strokeOpacity="0.6" strokeWidth="1.2" strokeLinecap="round" />

      {/* Top volume */}
      <rect
        x="7"
        y="6"
        width="17.5"
        height="5.5"
        rx="1.6"
        fill="var(--bg-elevated, #171b1f)"
        stroke="currentColor"
        strokeWidth="1.6"
      />
      <line x1="10.5" y1="8.75" x2="21.2" y2="8.75" stroke="currentColor" strokeOpacity="0.82" strokeWidth="1.2" strokeLinecap="round" />
    </svg>
  );
}
