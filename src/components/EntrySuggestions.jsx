import { useState } from 'react';
import { recordSuggestionChoice, suggestEntryMeta } from '../utils/suggestions';
import './EntrySuggestions.css';

export default function EntrySuggestions({
  body = '',
  title = '',
  subtitle = '',
  userId = '',
  onSelectTitle,
  onSelectSubtitle,
}) {
  const [open, setOpen] = useState(false);
  const [offset, setOffset] = useState(0);
  const [result, setResult] = useState(null);

  const hasExistingTitle = Boolean(String(title || '').trim());
  const hasExistingSubtitle = Boolean(String(subtitle || '').trim());

  function runSuggestions(nextOffset = 0) {
    const next = suggestEntryMeta({
      body,
      title,
      subtitle,
      offset: nextOffset,
      userId,
    });
    setOffset(nextOffset);
    setResult(next);
    setOpen(true);
  }

  function handleDismiss() {
    setOpen(false);
  }

  if (!open) {
    return (
      <div className="entry-suggestions">
        <div className="entry-suggestions-trigger-row">
          <button
            type="button"
            className="entry-suggestions-trigger"
            onClick={() => runSuggestions(0)}
          >
            Suggest title &amp; subtitle
          </button>
        </div>
      </div>
    );
  }

  const titles = result?.titles || [];
  const subtitles = result?.subtitles || [];
  const hasAny = titles.length > 0 || subtitles.length > 0;

  return (
    <div className="entry-suggestions">
      <div className="entry-suggestions-panel" role="region" aria-label="Title and subtitle suggestions">
        <div className="entry-suggestions-header">
          <span className="entry-suggestions-label">
            Local suggestions
            {result?.meta?.personalized && (
              <span className="entry-suggestions-meta">
                {result.meta.trainedEntries > 0
                  ? ` · trained on ${result.meta.trainedEntries}`
                  : ' · personalized'}
              </span>
            )}
          </span>
          <div className="entry-suggestions-actions">
            {result?.meta?.canRegenerate && (
              <button
                type="button"
                className="entry-suggestions-action"
                onClick={() => runSuggestions(offset + 1)}
              >
                Regenerate
              </button>
            )}
            <button
              type="button"
              className="entry-suggestions-action"
              onClick={handleDismiss}
            >
              Dismiss
            </button>
          </div>
        </div>

        {!hasAny ? (
          <p className="entry-suggestions-empty">
            Write a few more words in your entry, then try again.
          </p>
        ) : (
          <>
            {titles.length > 0 && (
              <div className="entry-suggestions-group">
                <div className="entry-suggestions-group-head">
                  <span>Title ideas</span>
                  {hasExistingTitle && <span>Clear title to apply</span>}
                </div>
                <div className="entry-suggestions-chips">
                  {titles.map((item) => (
                    <button
                      key={`t-${item.text}`}
                      type="button"
                      className="entry-suggestion-chip"
                      disabled={hasExistingTitle}
                      title={hasExistingTitle ? 'Clear the existing title before applying a suggestion' : item.style}
                      onClick={() => {
                        if (!hasExistingTitle) {
                          if (userId) {
                            recordSuggestionChoice(userId, { kind: 'title', chosen: item, shown: titles });
                          }
                          onSelectTitle?.(item.text);
                        }
                      }}
                    >
                      {item.text}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {subtitles.length > 0 && (
              <div className="entry-suggestions-group">
                <div className="entry-suggestions-group-head">
                  <span>Subtitle ideas</span>
                  {hasExistingSubtitle && <span>Clear subtitle to apply</span>}
                </div>
                <div className="entry-suggestions-chips">
                  {subtitles.map((item) => (
                    <button
                      key={`s-${item.text}`}
                      type="button"
                      className="entry-suggestion-chip subtitle"
                      disabled={hasExistingSubtitle}
                      title={hasExistingSubtitle ? 'Clear the existing subtitle before applying a suggestion' : item.style}
                      onClick={() => {
                        if (!hasExistingSubtitle) {
                          if (userId) {
                            recordSuggestionChoice(userId, { kind: 'subtitle', chosen: item, shown: subtitles });
                          }
                          onSelectSubtitle?.(item.text);
                        }
                      }}
                    >
                      {item.text}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}
