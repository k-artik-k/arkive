export default function OpenBookIllustration({ variant = 'missing' }) {
  return (
    <div className={`openbook-art openbook-${variant}`} aria-hidden="true">
      <svg viewBox="0 0 156 106" fill="none" className="openbook-svg">
        <ellipse cx="78" cy="92" rx="56" ry="5" fill="rgba(0,0,0,0.38)" />

        {/* Left open cover + page */}
        <path
          d="M16 24 C38 18, 60 20, 78 27 L78 82 C60 76, 38 74, 16 80 Z"
          fill="#12161a"
          stroke="#464d56"
          strokeWidth="1.5"
          strokeLinejoin="round"
        />
        <path
          d="M21 26 C40 20, 60 22, 77 28 L77 80 C60 74, 40 72, 21 78 Z"
          fill="#181d23"
          stroke="#d5dbe2"
          strokeWidth="1.35"
          strokeLinejoin="round"
        />
        <g stroke="#7d8792" strokeWidth="1.15" strokeLinecap="round">
          <path d="M31 38 C43 35, 56 35, 67 38" />
          <path d="M31 46 C43 43, 56 43, 67 46" />
          <path d="M31 54 C42 51, 51 51, 61 53" />
          <path d="M31 62 C41 60, 50 60, 58 61" />
        </g>

        {/* Right open cover + base page */}
        <path
          d="M78 27 C96 20, 118 18, 140 24 L140 80 C118 74, 96 76, 78 82 Z"
          fill="#12161a"
          stroke="#464d56"
          strokeWidth="1.5"
          strokeLinejoin="round"
        />
        <path
          d="M79 28 C96 22, 116 20, 135 26 L135 78 C116 72, 96 74, 79 80 Z"
          fill="#181d23"
          stroke="#d5dbe2"
          strokeWidth="1.35"
          strokeLinejoin="round"
        />

        {/* Turning / drifting page */}
        <g className="openbook-flutter-leaf">
          <path
            d="M78 27 C95 19, 114 18, 132 25 L132 76 C114 70, 95 72, 78 80 Z"
            fill="#1f252c"
            stroke="#f1f5f9"
            strokeWidth="1.4"
            strokeLinejoin="round"
          />
          {variant === 'missing' && (
            <path
              className="openbook-dashed-trace"
              d="M90 42 C102 39, 113 40, 123 43 M90 52 C99 50, 108 50, 116 52"
              stroke="var(--accent, #b94d3f)"
              strokeWidth="1.3"
              strokeDasharray="3 3"
              strokeLinecap="round"
            />
          )}
          {variant === 'sealed' && (
            <g transform="translate(99, 39)" stroke="var(--accent, #b94d3f)" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round">
              <rect x="0" y="6" width="14" height="10" rx="2" fill="#181d23" />
              <path d="M3.5 6V3.5a3.5 3.5 0 0 1 7 0V6" />
            </g>
          )}
          {(variant === 'broken' || variant === 'network') && (
            <path
              className="openbook-crinkle"
              d="M92 40 L102 46 L112 39 L121 45"
              stroke="var(--accent, #b94d3f)"
              strokeWidth="1.4"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          )}
        </g>

        {/* Central spine + subtle terracotta ribbon */}
        <line x1="78" y1="27" x2="78" y2="82" stroke="#d5dbe2" strokeWidth="1.5" strokeLinecap="round" />
        <path
          className="openbook-ribbon"
          d="M75.5 80 L75.5 96 L78 93.2 L80.5 96 L80.5 80 Z"
          fill="var(--accent, #b94d3f)"
        />
      </svg>
    </div>
  );
}
