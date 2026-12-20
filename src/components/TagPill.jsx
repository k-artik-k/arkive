export default function TagPill({ name, pillColor, textColor, onClick, onRemove }) {
  const pillStyle = { backgroundColor: pillColor || '#3b82f6', color: textColor || '#ffffff' };

  if (onClick && !onRemove) {
    return (
      <button
        type="button"
        className="tag-pill clickable"
        style={pillStyle}
        onClick={(e) => {
          e.stopPropagation();
          onClick(e);
        }}
      >
        {name}
      </button>
    );
  }

  return (
    <span className="tag-pill" style={pillStyle}>
      {onClick ? (
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onClick(e);
          }}
          style={{
            background: 'none',
            border: 'none',
            color: 'inherit',
            font: 'inherit',
            padding: 0,
            cursor: 'pointer',
          }}
        >
          {name}
        </button>
      ) : (
        name
      )}
      {onRemove && (
        <button
          type="button"
          aria-label={`Remove ${name} tag`}
          onClick={(e) => {
            e.stopPropagation();
            onRemove();
          }}
          style={{
            marginLeft: 4,
            background: 'none',
            border: 'none',
            color: 'inherit',
            cursor: 'pointer',
            fontSize: 12,
            padding: '0 2px',
            opacity: 0.78,
          }}
        >
          &times;
        </button>
      )}
    </span>
  );
}
