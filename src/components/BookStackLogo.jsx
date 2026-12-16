export default function BookStackLogo({ size = 24, className = '' }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 36 36"
      fill="none"
      className={className}
      aria-hidden="true"
    >
      {/* Bottom volume (3D isometric wireframe) */}
      <path
        d="M4.5 22.5 L18 16.4 L31.5 22.5 L18 28.6 Z"
        fill="var(--bg-surface, #131619)"
        stroke="currentColor"
        strokeWidth="1.45"
        strokeLinejoin="round"
      />
      <path
        d="M4.5 22.5 V27 L18 33.1 V28.6"
        fill="var(--bg, #0e1113)"
        stroke="currentColor"
        strokeWidth="1.45"
        strokeLinejoin="round"
      />
      <path
        d="M18 33.1 L31.5 27 V22.5"
        stroke="currentColor"
        strokeWidth="1.45"
        strokeLinejoin="round"
      />
      <path
        d="M20.2 30.2 L29.6 26"
        stroke="currentColor"
        strokeOpacity="0.45"
        strokeWidth="1.05"
        strokeLinecap="round"
      />
      {/* Terracotta bookmark ribbon */}
      <path d="M22.8 30.8 V34.8 L24.3 33.6 L25.8 34.8 V29.4" fill="var(--accent, #b94d3f)" />

      {/* Middle volume */}
      <path
        d="M6.5 16.4 L18 11.2 L29.5 16.4 L18 21.6 Z"
        fill="var(--bg-elevated, #171b1f)"
        stroke="currentColor"
        strokeWidth="1.45"
        strokeLinejoin="round"
      />
      <path
        d="M6.5 16.4 V20.3 L18 25.5 V21.6"
        fill="var(--bg-surface, #131619)"
        stroke="currentColor"
        strokeWidth="1.45"
        strokeLinejoin="round"
      />
      <path
        d="M18 25.5 L29.5 20.3 V16.4"
        stroke="currentColor"
        strokeWidth="1.45"
        strokeLinejoin="round"
      />
      <path
        d="M9.4 19.7 L14.4 22"
        stroke="var(--accent, #b94d3f)"
        strokeWidth="1.7"
        strokeLinecap="round"
      />

      {/* Top compact journal */}
      <path
        d="M8.5 10.6 L18 6.2 L27.5 10.6 L18 15 Z"
        fill="var(--bg-elevated, #171b1f)"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinejoin="round"
      />
      <path
        d="M8.5 10.6 V14 L18 18.4 V15"
        fill="var(--bg-surface, #131619)"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinejoin="round"
      />
      <path
        d="M18 18.4 L27.5 14 V10.6"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinejoin="round"
      />
      <path
        d="M13.6 10.6 L18 8.6 L22.4 10.6 L18 12.6 Z"
        stroke="currentColor"
        strokeOpacity="0.52"
        strokeWidth="1.05"
        strokeLinejoin="round"
      />
    </svg>
  );
}
