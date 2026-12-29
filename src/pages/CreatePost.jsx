import { useState, useEffect, useMemo, useRef } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import {
  apiCreatePost,
  apiCreateTemplate,
  apiGetSpaces,
  apiGetTags,
  apiGetTemplates,
} from '../api';
import { useAuth } from '../contexts/AuthContext';
import RichTextEditor from '../components/RichTextEditor';
import TagPill from '../components/TagPill';
import PassphraseDialog from '../components/PassphraseDialog';
import EntrySuggestions from '../components/EntrySuggestions';
import ThemedDatePicker from '../components/ThemedDatePicker';
import ThemedSelect from '../components/ThemedSelect';
import { SpaceIcon } from '../components/MetaGlyphs';
import { sanitizeHTML } from '../utils/sanitize';
import { formatLocalDateTag, parseDiaryDate } from '../utils/dateHelpers';
import { lockPostBody } from '../utils/postCrypto';
import { trainFromEntry } from '../utils/suggestions';
import { formatSpaceOptionLabel } from '../utils/preferences';
import { invalidateFeedCache } from '../utils/scrollAndCache';
import { BUILTIN_TEMPLATES } from '../utils/postTemplates';
import { resolveVanishAt, VANISH_PRESETS } from '../utils/vanishHelpers';
import './CreatePost.css';

function getDraftStorageKey(userId) {
  return `arkive_draft:${userId || 'anon'}:new`;
}

export default function CreatePost() {
  const { user, profile } = useAuth();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const initialSpaceId = searchParams.get('space') || '';
  const rawInitialDate = searchParams.get('date') || '';
  const initialDate = /^\d{4}-\d{2}-\d{2}$/.test(rawInitialDate) ? rawInitialDate : '';
  const tagDropdownRef = useRef(null);
  const appliedSpaceRef = useRef('');

  const [title, setTitle] = useState('');
  const [subtitle, setSubtitle] = useState('');
  const [body, setBody] = useState('');
  const [selectedTags, setSelectedTags] = useState([]);
  const [allTags, setAllTags] = useState([]);
  const [allSpaces, setAllSpaces] = useState([]);
  const [selectedSpaceId, setSelectedSpaceId] = useState(initialSpaceId);
  const [showTagDropdown, setShowTagDropdown] = useState(false);
  const [dateTag, setDateTag] = useState(initialDate);
  const [scheduledAtInput, setScheduledAtInput] = useState('');
  const [vanishMode, setVanishMode] = useState('off');
  const [vanishCustom, setVanishCustom] = useState('');
  const [unlockAtInput, setUnlockAtInput] = useState('');
  const [showPassphrase, setShowPassphrase] = useState(false);
  const [passphrase, setPassphrase] = useState(null);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState('');

  // Templates & compact advanced options drawer
  const [showOptions, setShowOptions] = useState(false);
  const [customTemplates, setCustomTemplates] = useState([]);
  const [showTemplateInput, setShowTemplateInput] = useState(false);
  const [newTemplateName, setNewTemplateName] = useState('');
  const [templateMsg, setTemplateMsg] = useState('');

  // Local draft auto-save recovery
  const [pendingLocalDraft, setPendingLocalDraft] = useState(null);
  const [draftSavedAt, setDraftSavedAt] = useState('');
  const draftCheckDoneRef = useRef(false);

  useEffect(() => {
    if (!user) return;
    let cancelled = false;

    async function loadMeta() {
      try {
        const [{ tags = [] }, { owned = [], shared = [] }, { templates = [] }] = await Promise.all([
          apiGetTags(),
          apiGetSpaces(),
          apiGetTemplates().catch(() => ({ templates: [] })),
        ]);
        if (cancelled) return;
        setAllTags([...tags].sort((a, b) => a.name.localeCompare(b.name)));
        const writableShared = (shared || []).filter((s) => s.my_role === 'contributor');
        setAllSpaces([...owned, ...writableShared]);
        setCustomTemplates(templates || []);
      } catch {
        // ignore metadata load error
      }
    }

    loadMeta();
    return () => {
      cancelled = true;
    };
  }, [user]);

  // Check for previously auto-saved unsaved draft on mount
  useEffect(() => {
    if (!user?.id || draftCheckDoneRef.current) return;
    draftCheckDoneRef.current = true;
    try {
      const raw = localStorage.getItem(getDraftStorageKey(user.id));
      if (!raw) return;
      const parsed = JSON.parse(raw);
      if (parsed && (parsed.title || parsed.subtitle || parsed.body)) {
        setPendingLocalDraft(parsed);
      }
    } catch {
      // ignore corrupt storage
    }
  }, [user?.id]);

  // Auto-save draft changes locally (debounced)
  useEffect(() => {
    if (!user?.id) return undefined;
    const hasContent = Boolean(title.trim() || subtitle.trim() || (body && body !== '<p></p>'));
    if (!hasContent) return undefined;

    const timer = setTimeout(() => {
      try {
        localStorage.setItem(
          getDraftStorageKey(user.id),
          JSON.stringify({
            title,
            subtitle,
            body,
            dateTag,
            selectedSpaceId,
            scheduledAtInput,
            unlockAtInput,
            savedAt: new Date().toISOString(),
          })
        );
        setDraftSavedAt(new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }));
      } catch {
        // ignore storage quota error
      }
    }, 600);
    return () => clearTimeout(timer);
  }, [user?.id, title, subtitle, body, dateTag, selectedSpaceId, scheduledAtInput, unlockAtInput]);

  useEffect(() => {
    if (!selectedSpaceId || allTags.length === 0 || allSpaces.length === 0) return;
    if (appliedSpaceRef.current === selectedSpaceId) return;

    const linkedTagId = allSpaces.find((space) => space.id === selectedSpaceId)?.tag_id;
    appliedSpaceRef.current = selectedSpaceId;
    if (!linkedTagId) return;

    const tag = allTags.find((item) => item.id === linkedTagId);
    if (tag) {
      setSelectedTags((prev) => (prev.some((item) => item.id === tag.id) ? prev : [...prev, tag]));
    }
  }, [allSpaces, allTags, selectedSpaceId]);

  useEffect(() => {
    if (!selectedSpaceId || allSpaces.length === 0) return;
    const stillWritable = allSpaces.some((space) => space.id === selectedSpaceId);
    if (!stillWritable) {
      setSelectedSpaceId('');
    }
  }, [allSpaces, selectedSpaceId]);

  useEffect(() => {
    function handleClick(event) {
      if (tagDropdownRef.current && !tagDropdownRef.current.contains(event.target)) {
        setShowTagDropdown(false);
      }
    }

    document.addEventListener('mousedown', handleClick);
    return () => document.removeEventListener('mousedown', handleClick);
  }, []);

  const selectedSpace = useMemo(
    () => allSpaces.find((space) => space.id === selectedSpaceId) || null,
    [allSpaces, selectedSpaceId]
  );

  const allTemplates = useMemo(
    () => [...BUILTIN_TEMPLATES, ...customTemplates],
    [customTemplates]
  );

  function restoreLocalDraft() {
    if (!pendingLocalDraft) return;
    setTitle(pendingLocalDraft.title || '');
    setSubtitle(pendingLocalDraft.subtitle || '');
    setBody(pendingLocalDraft.body || '');
    setDateTag(pendingLocalDraft.dateTag || '');
    if (pendingLocalDraft.selectedSpaceId) setSelectedSpaceId(pendingLocalDraft.selectedSpaceId);
    setScheduledAtInput(pendingLocalDraft.scheduledAtInput || '');
    setUnlockAtInput(pendingLocalDraft.unlockAtInput || '');
    setPendingLocalDraft(null);
  }

  function discardLocalDraft() {
    if (user?.id) {
      try {
        localStorage.removeItem(getDraftStorageKey(user.id));
      } catch {
        // ignore
      }
    }
    setPendingLocalDraft(null);
  }

  function applyTemplate(templateId) {
    if (!templateId) return;
    const tpl = allTemplates.find((t) => t.id === templateId);
    if (!tpl) return;
    if (!subtitle.trim() && tpl.subtitle) setSubtitle(tpl.subtitle);
    if (tpl.body) setBody(tpl.body);
    setTemplateMsg(`Applied "${tpl.name}" template.`);
  }

  async function handleSaveCustomTemplate(e) {
    e.preventDefault();
    const trimmedName = newTemplateName.trim();
    if (!trimmedName) return;
    try {
      const { template } = await apiCreateTemplate({
        name: trimmedName,
        subtitle: subtitle.trim(),
        body: sanitizeHTML(body),
      });
      if (template) {
        setCustomTemplates((prev) => [template, ...prev]);
        setTemplateMsg(`Saved "${template.name}" to your templates.`);
      }
      setNewTemplateName('');
      setShowTemplateInput(false);
    } catch (err) {
      setTemplateMsg(err.message || 'Could not save template.');
    }
  }

  function toggleTag(tag) {
    setSelectedTags((prev) => {
      const exists = prev.find((item) => item.id === tag.id);
      if (exists) return prev.filter((item) => item.id !== tag.id);
      return [...prev, tag];
    });
  }

  async function handleSave(isDraft) {
    if (!title.trim()) {
      setSaveError('Title is required.');
      return;
    }

    const todayStr = formatLocalDateTag(new Date());
    if (dateTag && dateTag > todayStr) {
      setSaveError('Diary entry date cannot be in the future.');
      return;
    }

    let scheduledAtIso = null;
    if (!isDraft && scheduledAtInput) {
      const parsedScheduled = new Date(scheduledAtInput);
      if (Number.isNaN(parsedScheduled.getTime()) || parsedScheduled.getTime() <= Date.now()) {
        setSaveError('Scheduled publish date/time must be in the future.');
        return;
      }
      scheduledAtIso = parsedScheduled.toISOString();
    }

    if (vanishMode === 'custom') {
      if (!vanishCustom) {
        setSaveError('Select a custom vanish date and time, or set Vanish mode to Off.');
        return;
      }
      if (new Date(vanishCustom).getTime() <= Date.now()) {
        setSaveError('Vanish time must be in the future.');
        return;
      }
    }

    let unlockAtIso = null;
    if (unlockAtInput) {
      const parsedUnlock = new Date(unlockAtInput);
      if (Number.isNaN(parsedUnlock.getTime()) || parsedUnlock.getTime() <= Date.now()) {
        setSaveError('Time-lock unlock date/time must be in the future.');
        return;
      }
      unlockAtIso = parsedUnlock.toISOString();
    }

    setSaving(true);
    setSaveError('');

    const sanitizedBody = sanitizeHTML(body);
    const diaryDate = parseDiaryDate(title);
    const parsedDiaryTag = formatLocalDateTag(diaryDate);
    const effectiveDateTag =
      dateTag || (parsedDiaryTag && parsedDiaryTag <= todayStr ? parsedDiaryTag : null);
    const vanishAt = resolveVanishAt(vanishMode, vanishCustom);

    let passphraseHash = null;
    let encryptedBody = null;
    let recoveryKeyWrap = null;

    try {
      if (passphrase) {
        const locked = await lockPostBody(sanitizedBody, passphrase, profile?.recovery_public_key);
        passphraseHash = locked.passphraseHash;
        encryptedBody = locked.encryptedBody;
        recoveryKeyWrap = locked.recoveryKeyWrap;
      }

      const created = await apiCreatePost({
        title: title.trim(),
        subtitle: subtitle.trim(),
        body: passphraseHash ? '' : sanitizedBody,
        is_markdown: false,
        is_draft: isDraft,
        passphrase_hash: passphraseHash,
        encrypted_body: encryptedBody,
        recovery_key_wrap: recoveryKeyWrap,
        date_tag: effectiveDateTag,
        client_today: todayStr,
        scheduled_at: isDraft ? null : scheduledAtIso,
        vanish_at: vanishAt,
        unlock_at: unlockAtIso,
        space_id: selectedSpaceId || null,
        tag_ids: selectedTags.map((tag) => tag.id),
      });

      if (!isDraft && !passphraseHash && sanitizedBody) {
        trainFromEntry(user?.id, {
          id: created?.post?.id || created?.id,
          title: title.trim(),
          subtitle: subtitle.trim(),
          body: sanitizedBody,
          passphrase_hash: null,
          is_draft: false,
        });
      }

      discardLocalDraft();
      invalidateFeedCache();
      window.dispatchEvent(new Event('arkive:post-created'));
      navigate(selectedSpaceId ? `/space/${selectedSpaceId}` : '/');
    } catch (error) {
      setSaveError(error?.message || 'Could not save this post.');
    } finally {
      setSaving(false);
    }
  }

  const selectedVanishLabel = useMemo(() => {
    if (vanishMode === 'off') return '';
    if (vanishMode === 'custom') {
      return vanishCustom ? `Vanishes ${new Date(vanishCustom).toLocaleString()}` : 'Vanish: custom';
    }
    return `Vanish: ${VANISH_PRESETS.find((p) => p.value === vanishMode)?.label || vanishMode}`;
  }, [vanishMode, vanishCustom]);

  const activeOptionsCount =
    (vanishMode !== 'off' ? 1 : 0) +
    (unlockAtInput ? 1 : 0) +
    (scheduledAtInput ? 1 : 0);

  return (
    <div className="create-post-page">
      <div className="create-post-header">
        <button type="button" className="create-post-back" onClick={() => navigate(-1)} aria-label="Go back">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M19 12H5M12 19l-7-7 7-7" /></svg>
        </button>
        <div className="create-post-heading-group">
          <h1 className="create-post-heading">New Post</h1>
          {selectedSpace && (
            <span className="create-post-space-badge">
              <SpaceIcon icon={selectedSpace.icon} size={13} />
              <span>{selectedSpace.name}</span>
            </span>
          )}
        </div>
        <button
          type="button"
          className={`btn btn-ghost create-post-options-toggle ${showOptions || activeOptionsCount > 0 ? 'active' : ''}`}
          onClick={() => setShowOptions((prev) => !prev)}
          aria-expanded={showOptions}
        >
          <span>Options{activeOptionsCount > 0 ? ` (${activeOptionsCount})` : ''}</span>
          <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <polyline points={showOptions ? '18 15 12 9 6 15' : '6 9 12 15 18 9'} />
          </svg>
        </button>
      </div>

      {!showOptions && activeOptionsCount > 0 && (
        <div className="create-post-active-flags">
          {vanishMode !== 'off' && (
            <span className="create-post-flag-chip">
              <span>{selectedVanishLabel}</span>
              <button
                type="button"
                className="create-post-flag-clear"
                onClick={() => {
                  setVanishMode('off');
                  setVanishCustom('');
                }}
                aria-label="Clear vanish mode"
              >
                ×
              </button>
            </span>
          )}
          {scheduledAtInput && (
            <span className="create-post-flag-chip">
              <span>Scheduled for {new Date(scheduledAtInput).toLocaleString()}</span>
              <button
                type="button"
                className="create-post-flag-clear"
                onClick={() => setScheduledAtInput('')}
                aria-label="Clear scheduled publish time"
              >
                ×
              </button>
            </span>
          )}
          {unlockAtInput && (
            <span className="create-post-flag-chip">
              <span>Locked until {new Date(unlockAtInput).toLocaleString()}</span>
              <button
                type="button"
                className="create-post-flag-clear"
                onClick={() => setUnlockAtInput('')}
                aria-label="Clear time-lock"
              >
                ×
              </button>
            </span>
          )}
        </div>
      )}

      {showOptions && (
        <div className="create-post-options-panel">
          <div className="create-post-options-grid">
            <div className="create-post-option-field">
              <label className="create-post-meta-label" htmlFor="post-vanish">Vanish mode</label>
              <ThemedSelect
                id="post-vanish"
                compact
                value={vanishMode}
                onChange={(nextVal) => {
                  setVanishMode(nextVal);
                  setSaveError('');
                }}
                ariaLabel="Vanish mode"
                options={VANISH_PRESETS.map((preset) => ({
                  value: preset.value,
                  label: preset.label,
                }))}
              />
              {vanishMode === 'custom' && (
                <div className="create-post-option-sub">
                  <ThemedDatePicker
                    compact
                    mode="datetime"
                    value={vanishCustom}
                    onChange={(val) => {
                      setVanishCustom(val);
                      setSaveError('');
                    }}
                    placeholder="Future vanish time"
                    disablePast
                    clearable
                    ariaLabel="Choose vanish date and time"
                  />
                </div>
              )}
            </div>

            <div className="create-post-option-field">
              <label className="create-post-meta-label" htmlFor="post-schedule">Schedule publish</label>
              <ThemedDatePicker
                id="post-schedule"
                compact
                mode="datetime"
                value={scheduledAtInput}
                onChange={(val) => {
                  setScheduledAtInput(val);
                  setSaveError('');
                }}
                placeholder="Publish immediately"
                disablePast
                clearable
                ariaLabel="Schedule future publish date and time"
              />
            </div>

            <div className="create-post-option-field">
              <label className="create-post-meta-label" htmlFor="post-unlock">Time-lock (Future Me)</label>
              <ThemedDatePicker
                id="post-unlock"
                compact
                mode="datetime"
                value={unlockAtInput}
                onChange={(val) => {
                  setUnlockAtInput(val);
                  setSaveError('');
                }}
                placeholder="Open immediately"
                disablePast
                clearable
                ariaLabel="Choose future unlock time"
              />
            </div>

            <div className="create-post-option-field">
              <span className="create-post-meta-label">Templates</span>
              <div className="create-post-template-inline">
                <ThemedSelect
                  compact
                  value=""
                  onChange={(tplId) => applyTemplate(tplId)}
                  placeholder="Use template..."
                  ariaLabel="Apply a template"
                  options={[
                    { value: '', label: 'Use template...' },
                    ...allTemplates.map((tpl) => ({ value: tpl.id, label: tpl.name })),
                  ]}
                />
                <button
                  type="button"
                  className="btn btn-ghost create-post-save-tpl-btn"
                  onClick={() => setShowTemplateInput((prev) => !prev)}
                >
                  Save
                </button>
              </div>
            </div>
          </div>

          {showTemplateInput && (
            <form className="create-post-template-bar" onSubmit={handleSaveCustomTemplate}>
              <input
                type="text"
                value={newTemplateName}
                onChange={(e) => setNewTemplateName(e.target.value)}
                placeholder="Template name (e.g. Sunday Reset)"
                maxLength={60}
                autoFocus
              />
              <button type="submit" className="btn btn-primary" style={{ padding: '6px 12px', fontSize: 12 }}>
                Save
              </button>
              <button type="button" className="btn btn-ghost" style={{ padding: '6px 10px', fontSize: 12 }} onClick={() => setShowTemplateInput(false)}>
                Cancel
              </button>
            </form>
          )}
        </div>
      )}

      {templateMsg && <p className="create-post-template-msg">{templateMsg}</p>}

      {pendingLocalDraft && (
        <div className="create-post-draft-banner">
          <span>
            Unsaved local draft found from{' '}
            {pendingLocalDraft.savedAt ? new Date(pendingLocalDraft.savedAt).toLocaleString() : 'earlier'}.
          </span>
          <div className="create-post-draft-banner-actions">
            <button type="button" className="btn btn-primary" style={{ padding: '5px 10px', fontSize: 12 }} onClick={restoreLocalDraft}>
              Restore draft
            </button>
            <button type="button" className="btn btn-ghost" style={{ padding: '5px 10px', fontSize: 12 }} onClick={discardLocalDraft}>
              Discard
            </button>
          </div>
        </div>
      )}

      <div className="create-post-shell">
        <div className="create-post-title-row">
          <input
            className="create-post-title-input"
            type="text"
            placeholder="Title"
            value={title}
            onChange={(e) => {
              setTitle(e.target.value);
              setSaveError('');
            }}
          />

          <div className="create-post-tags-dropdown" ref={tagDropdownRef}>
            <button
              className="create-post-tags-btn"
              type="button"
              onClick={() => setShowTagDropdown((prev) => !prev)}
            >
              <span>Tags{selectedTags.length > 0 ? ` (${selectedTags.length})` : ''}</span>
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M6 9l6 6 6-6" />
              </svg>
            </button>

            {showTagDropdown && (
              <div className="tags-dropdown-menu">
                {allTags.length === 0 && (
                  <div style={{ padding: 8, fontSize: 12, color: 'var(--text-muted)', textAlign: 'center' }}>
                    No tags yet.
                  </div>
                )}

                {allTags.map((tag) => (
                  <div
                    key={tag.id}
                    className="tags-dropdown-item"
                    onClick={() => toggleTag(tag)}
                  >
                    <input type="checkbox" checked={!!selectedTags.find((item) => item.id === tag.id)} readOnly style={{ accentColor: tag.pill_color }} />
                    <TagPill name={tag.name} pillColor={tag.pill_color} textColor={tag.text_color} />
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        <div className="create-post-subtitle-row">
          <input
            className="create-post-subtitle-input"
            type="text"
            placeholder="Subtitle (optional)"
            value={subtitle}
            onChange={(e) => setSubtitle(e.target.value)}
          />
        </div>

        <EntrySuggestions
          body={body}
          title={title}
          subtitle={subtitle}
          userId={user?.id || ''}
          onSelectTitle={(nextTitle) => {
            if (!title.trim()) {
              setTitle(nextTitle);
              setSaveError('');
            }
          }}
          onSelectSubtitle={(nextSubtitle) => {
            if (!subtitle.trim()) setSubtitle(nextSubtitle);
          }}
        />

        <div className="create-post-toolbar">
          <ThemedSelect
            compact
            className="create-post-space-select"
            value={selectedSpaceId}
            onChange={(nextVal) => {
              appliedSpaceRef.current = '';
              setSelectedSpaceId(nextVal);
            }}
            ariaLabel="Space"
            options={[
              { value: '', label: 'Private only' },
              ...allSpaces.map((space) => ({
                value: space.id,
                label: formatSpaceOptionLabel(space, space.my_role === 'contributor' ? ' (Contributor)' : ''),
              })),
            ]}
          />

          <div className="create-post-date-field">
            <ThemedDatePicker
              id="post-date"
              compact
              mode="date"
              value={dateTag}
              onChange={(val) => {
                setDateTag(val);
                setSaveError('');
              }}
              placeholder="Date"
              disableFuture
              clearable
              ariaLabel="Entry date"
            />
          </div>
        </div>

        {selectedTags.length > 0 && (
          <div className="create-post-selected-tags">
            {selectedTags.map((tag) => (
              <TagPill key={tag.id} name={tag.name} pillColor={tag.pill_color} textColor={tag.text_color} onRemove={() => toggleTag(tag)} />
            ))}
          </div>
        )}

        <div className="create-post-editor-wrap">
          <RichTextEditor
            content={body}
            onChange={setBody}
            placeholder="Write..."
          />
        </div>

        {saveError && <p className="create-post-error">{saveError}</p>}

        <div className="create-post-actions">
          {draftSavedAt && (
            <span className="create-post-draft-status">Draft saved at {draftSavedAt}</span>
          )}
          <button
            type="button"
            className="btn btn-outline"
            onClick={() => {
              if (passphrase) {
                setPassphrase(null);
              } else {
                setShowPassphrase(true);
              }
            }}
          >
            {passphrase ? (
              <><svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><rect x="3" y="11" width="18" height="11" rx="2" /><path d="M7 11V7a5 5 0 0 1 10 0v4" /></svg> Locked</>
            ) : (
              <><svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><rect x="3" y="11" width="18" height="11" rx="2" /><path d="M7 11V7a5 5 0 0 1 5-5 5 5 0 0 1 5 5" /></svg> Lock</>
            )}
          </button>
          <button type="button" className="btn btn-ghost" onClick={() => handleSave(true)} disabled={saving}>
            Draft
          </button>
          <button type="button" className="btn btn-primary" onClick={() => handleSave(false)} disabled={saving}>
            {saving
              ? scheduledAtInput
                ? 'Scheduling...'
                : 'Posting...'
              : scheduledAtInput
                ? 'Schedule Post'
                : 'Post'}
          </button>
        </div>
      </div>

      {showPassphrase && (
        <PassphraseDialog
          mode="set"
          onSubmit={(value) => {
            setPassphrase(value);
            setShowPassphrase(false);
          }}
          onCancel={() => setShowPassphrase(false)}
        />
      )}
    </div>
  );
}
