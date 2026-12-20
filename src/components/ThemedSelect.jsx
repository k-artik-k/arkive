import { useCallback, useEffect, useId, useRef, useState } from 'react';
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
  const typeStateRef = useRef({ query: '', timeout: null });
  const listboxId = useId();
  const [open, setOpen] = useState(false);
  const [highlightedIndex, setHighlightedIndex] = useState(-1);
  const [pos, setPos] = useState({ top: 0, left: 0, minWidth: 140 });

  const normalizedValue = String(value ?? '');
  const selectedIndex = options.findIndex((opt) => String(opt.value) === normalizedValue);
  const selectedOption = selectedIndex >= 0 ? options[selectedIndex] : null;

  const findNextEnabledIndex = useCallback(
    (startIndex, step) => {
      if (options.length === 0) return -1;
      for (let i = 0; i < options.length; i += 1) {
        const idx = (startIndex + i * step + options.length) % options.length;
        if (!options[idx]?.disabled) return idx;
      }
      return -1;
    },
    [options]
  );

  function getInitialFocusIndex() {
    if (selectedIndex >= 0 && !options[selectedIndex]?.disabled) {
      return selectedIndex;
    }
    return findNextEnabledIndex(0, 1);
  }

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

  function openMenu() {
    computePosition();
    setHighlightedIndex(getInitialFocusIndex());
    setOpen(true);
  }

  function handleToggle() {
    if (disabled) return;
    if (open) {
      setOpen(false);
    } else {
      openMenu();
    }
  }

  const handlePick = useCallback(
    (opt) => {
      if (!opt || opt.disabled) return;
      onChange?.(String(opt.value));
      setOpen(false);
      triggerRef.current?.focus();
    },
    [onChange]
  );

  useEffect(() => {
    if (!open || highlightedIndex < 0) return;
    const optEl = menuRef.current?.querySelector(`[data-option-index="${highlightedIndex}"]`);
    optEl?.scrollIntoView?.({ block: 'nearest' });
  }, [open, highlightedIndex]);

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
        e.preventDefault();
        e.stopPropagation();
        setOpen(false);
        triggerRef.current?.focus();
        return;
      }
      if (e.key === 'Tab') {
        setOpen(false);
        return;
      }
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        setHighlightedIndex((prev) => findNextEnabledIndex(prev < 0 ? 0 : prev + 1, 1));
        return;
      }
      if (e.key === 'ArrowUp') {
        e.preventDefault();
        setHighlightedIndex((prev) =>
          findNextEnabledIndex(prev < 0 ? options.length - 1 : prev - 1, -1)
        );
        return;
      }
      if (e.key === 'Home') {
        e.preventDefault();
        setHighlightedIndex(findNextEnabledIndex(0, 1));
        return;
      }
      if (e.key === 'End') {
        e.preventDefault();
        setHighlightedIndex(findNextEnabledIndex(options.length - 1, -1));
        return;
      }
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        if (highlightedIndex >= 0 && options[highlightedIndex]) {
          handlePick(options[highlightedIndex]);
        }
        return;
      }
      if (e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey) {
        if (typeStateRef.current.timeout) {
          window.clearTimeout(typeStateRef.current.timeout);
        }
        typeStateRef.current.query += e.key.toLowerCase();
        typeStateRef.current.timeout = window.setTimeout(() => {
          typeStateRef.current.query = '';
        }, 500);
        const query = typeStateRef.current.query;
        const matchIdx = options.findIndex(
          (opt) => !opt.disabled && String(opt.label).toLowerCase().startsWith(query)
        );
        if (matchIdx >= 0) {
          setHighlightedIndex(matchIdx);
        }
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
  }, [open, compact, options, highlightedIndex, findNextEnabledIndex, handlePick]);

  function handleTriggerKeyDown(e) {
    if (disabled || open) return;
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      openMenu();
    }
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
        onKeyDown={handleTriggerKeyDown}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={open ? listboxId : undefined}
        aria-activedescendant={open && highlightedIndex >= 0 ? `${listboxId}-opt-${highlightedIndex}` : undefined}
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
          id={listboxId}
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
            options.map((opt, idx) => {
              const isSelected = String(opt.value) === normalizedValue;
              const isHighlighted = idx === highlightedIndex;
              return (
                <button
                  key={String(opt.value)}
                  id={`${listboxId}-opt-${idx}`}
                  data-option-index={idx}
                  type="button"
                  role="option"
                  aria-selected={isSelected}
                  disabled={Boolean(opt.disabled)}
                  tabIndex={-1}
                  className={`themed-select-option ${isSelected ? 'selected' : ''} ${isHighlighted ? 'highlighted' : ''} ${opt.disabled ? 'disabled' : ''}`}
                  onMouseEnter={() => !opt.disabled && setHighlightedIndex(idx)}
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
