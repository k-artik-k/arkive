import { useEffect, useRef, useState } from 'react';
import './ThemedSelect.css';

export default function ThemedSelect({
  id,
  value = '',
  onChange,
  options = [],
  placeholder = 'Select...',
  disabled = false,
  compact = false,
  className = '',
  ariaLabel = '',
}) {
  const triggerRef = useRef(null);
  const menuRef = useRef(null);
  const [open, setOpen] = useState(false);
  const [pos, setPos] = useState({ top: 0, left: 0, minWidth: 140 });

  const normalizedValue = String(value ?? '');
  const selectedOption = options.find((opt) => String(opt.value) === normalizedValue) || null;

  function computePosition() {
    const el = triggerRef.current;
    if (!el || typeof window === 'undefined') return;
    const rect = el.getBoundingClientRect();
    const menuWidth = Math.max(rect.width, compact ? 110 : 170);
    const maxMenuH = 240;
    let left = rect.left;
    if (left + menuWidth > window.innerWidth - 10) {
      left = Math.max(10, window.innerWidth - menuWidth - 10);
    }
    let top = rect.bottom + 4;
    if (top + maxMenuH > window.innerHeight - 10 && rect.top > maxMenuH + 12) {
      top = Math.max(10, rect.top - Math.min(maxMenuH, options.length * 34 + 10) - 4);
    }
    setPos({ top, left, minWidth: rect.width });
  }

  function handleToggle() {
    if (disabled) return;
    if (!open) computePosition();
    setOpen((prev) => !prev);
  }

  useEffect(() => {
    if (!open) return undefined;
    function onOutside(e) {
      if (menuRef.current?.contains(e.target) || triggerRef.current?.contains(e.target)) {
        return;
      }
      setOpen(false);
    }
    function onKey(e) {
      if (e.key === 'Escape') {
        setOpen(false);
        triggerRef.current?.focus();
      }
    }
    function onScrollOrResize() {
      const el = triggerRef.current;
      if (!el || typeof window === 'undefined') return;
      const rect = el.getBoundingClientRect();
      const menuWidth = Math.max(rect.width, compact ? 110 : 170);
      const maxMenuH = 240;
      let left = rect.left;
      if (left + menuWidth > window.innerWidth - 10) {
        left = Math.max(10, window.innerWidth - menuWidth - 10);
      }
      let top = rect.bottom + 4;
      if (top + maxMenuH > window.innerHeight - 10 && rect.top > maxMenuH + 12) {
        top = Math.max(10, rect.top - Math.min(maxMenuH, options.length * 34 + 10) - 4);
      }
      setPos({ top, left, minWidth: rect.width });
    }
    document.addEventListener('mousedown', onOutside);
    document.addEventListener('keydown', onKey);
    window.addEventListener('resize', onScrollOrResize);
    window.addEventListener('scroll', onScrollOrResize, true);
    return () => {
      document.removeEventListener('mousedown', onOutside);
      document.removeEventListener('keydown', onKey);
      window.removeEventListener('resize', onScrollOrResize);
      window.removeEventListener('scroll', onScrollOrResize, true);
    };
  }, [open, compact, options.length]);

  function handlePick(opt) {
    if (opt.disabled) return;
    onChange?.(String(opt.value));
    setOpen(false);
  }

  return (
    <div className={`themed-select ${compact ? 'compact' : ''} ${className}`.trim()}>
      <button
        ref={triggerRef}
        id={id}
        type="button"
        disabled={disabled}
        className={`themed-select-trigger ${open ? 'open' : ''} ${!selectedOption ? 'placeholder' : ''}`}
        onClick={handleToggle}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={ariaLabel || placeholder}
      >
        <span className="themed-select-label">
          {selectedOption ? selectedOption.label : placeholder}
        </span>
        <svg className="themed-select-chevron" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <polyline points="6 9 12 15 18 9" />
        </svg>
      </button>

      {open && (
        <div
          ref={menuRef}
          className="themed-select-menu"
          role="listbox"
          aria-label={ariaLabel || placeholder}
          style={{
            top: pos.top,
            left: pos.left,
            minWidth: pos.minWidth,
          }}
        >
          {options.length === 0 ? (
            <div className="themed-select-empty">No options</div>
          ) : (
            options.map((opt) => {
              const isSelected = String(opt.value) === normalizedValue;
              return (
                <button
                  key={String(opt.value)}
                  type="button"
                  role="option"
                  aria-selected={isSelected}
                  disabled={Boolean(opt.disabled)}
                  className={`themed-select-option ${isSelected ? 'selected' : ''} ${opt.disabled ? 'disabled' : ''}`}
                  onClick={() => handlePick(opt)}
                >
                  <span>{opt.label}</span>
                  {isSelected && (
                    <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                      <polyline points="20 6 9 17 4 12" />
                    </svg>
                  )}
                </button>
              );
            })
          )}
        </div>
      )}
    </div>
  );
}
