import './LoadingSkeleton.css';

export default function LoadingSkeleton({ variant = 'feed', count = 3, label = 'Loading content' }) {
  if (variant === 'post') {
    return (
      <div className="skeleton-wrap" role="status" aria-busy="true" aria-label={label}>
        <div className="skeleton-block skeleton-nav" />
        <div className="skeleton-block skeleton-title-lg" />
        <div className="skeleton-block skeleton-meta" />
        <div className="skeleton-paragraph">
          <div className="skeleton-block skeleton-line" />
          <div className="skeleton-block skeleton-line" />
          <div className="skeleton-block skeleton-line short" />
          <div className="skeleton-block skeleton-line" />
          <div className="skeleton-block skeleton-line medium" />
        </div>
        <span className="sr-only">{label}</span>
      </div>
    );
  }

  if (variant === 'profile') {
    return (
      <div className="skeleton-wrap" role="status" aria-busy="true" aria-label={label}>
        <div className="skeleton-profile-header">
          <div className="skeleton-block skeleton-avatar" />
          <div className="skeleton-profile-meta">
            <div className="skeleton-block skeleton-title-sm" />
            <div className="skeleton-block skeleton-line short" />
          </div>
        </div>
        <div className="skeleton-card">
          <div className="skeleton-block skeleton-line medium" />
          <div className="skeleton-block skeleton-line" />
        </div>
        <span className="sr-only">{label}</span>
      </div>
    );
  }

  if (variant === 'page') {
    return (
      <div className="skeleton-page" role="status" aria-busy="true" aria-label={label}>
        <div className="skeleton-wrap" style={{ width: 'min(100%, 720px)' }}>
          <div className="skeleton-block skeleton-title-sm" />
          <div className="skeleton-card">
            <div className="skeleton-block skeleton-line medium" />
            <div className="skeleton-block skeleton-line" />
            <div className="skeleton-block skeleton-line short" />
          </div>
        </div>
        <span className="sr-only">{label}</span>
      </div>
    );
  }

  return (
    <div className="skeleton-feed" role="status" aria-busy="true" aria-label={label}>
      {Array.from({ length: count }, (_, idx) => (
        <div key={idx} className="skeleton-card">
          <div className="skeleton-block skeleton-title-sm" />
          <div className="skeleton-block skeleton-line" />
          <div className="skeleton-block skeleton-line short" />
        </div>
      ))}
      <span className="sr-only">{label}</span>
    </div>
  );
}
