import { useEffect, useRef, useState } from 'react';
import './SearchSyntaxHelp.css';

const EXAMPLES = [
  { syntax: 'a && b', desc: 'Must contain both terms' },
  { syntax: 'a || b', desc: 'Contains either term' },
  { syntax: '!word  or  -word', desc: 'Exclude entries with word' },
  { syntax: '(a || b) && !c', desc: 'Group logic with parentheses' },
  { syntax: '"exact phrase"', desc: 'Match literal phrase' },
  { syntax: '/pattern/i', desc: 'JavaScript RegExp match' },
  { syntax: 'tag:name  mood:calm', desc: 'Filter by tag, mood, title:, body:, date:, space:' },
  { syntax: 'has:pin  has:audio', desc: 'Flags: pin, draft, lock, timelock, vanish, image, audio' },
];

export default function SearchSyntaxHelp({ onInsert }) {
  const [open, setOpen] = useState(false);
  const wrapRef = useRef(null);

  useEffect(() => {
    if (!open) return undefined;
    function onDocClick(e) {
      if (wrapRef.current && !wrapRef.current.contains(e.target)) {
        setOpen(false);
      }
    }
    function onKey(e) {
      if (e.key === 'Escape') setOpen(false);
    }
    document.addEventListener('mousedown', onDocClick);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDocClick);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  function pick(syntax) {
    const sample = syntax.split(/\s{2,}/)[0];
    onInsert?.(sample);
    setOpen(false);
  }

  return (
    <div className="search-help-wrap" ref={wrapRef}>
      <button
        type="button"
        className={`search-help-btn ${open ? 'active' : ''}`}
        onClick={() => setOpen((prev) => !prev)}
        title="Search operators & regex guide"
        aria-label="Search operators and regex syntax"
        aria-expanded={open}
      >
        .*
      </button>

      {open && (
        <div className="search-help-popover" role="dialog" aria-label="Search syntax reference">
          <div className="search-help-title">Power Search Syntax</div>
          <div className="search-help-list">
            {EXAMPLES.map((ex) => (
              <button
                key={ex.syntax}
                type="button"
                className="search-help-item"
                onClick={() => pick(ex.syntax)}
              >
                <code>{ex.syntax}</code>
                <span>{ex.desc}</span>
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
