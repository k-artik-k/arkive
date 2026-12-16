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
import { MoodIcon, SpaceIcon } from '../components/MetaGlyphs';
import { sanitizeHTML } from '../utils/sanitize';
import { formatLocalDateTag, parseDiaryDate } from '../utils/dateHelpers';
import { lockPostBody } from '../utils/postCrypto';
import { formatSpaceOptionLabel, MOOD_OPTIONS } from '../utils/preferences';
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
  const tagDropdownRef = useRef(null);
  const dateInputRef = useRef(null);
  const vanishInputRef = useRef(null);
  const unlockInputRef = useRef(null);
  const appliedSpaceRef = useRef('');

  const [title, setTitle] = useState('');
  const [subtitle, setSubtitle] = useState('');
  const [body, setBody] = useState('');
  const [mood, setMood] = useState('');
  const [selectedTags, setSelectedTags] = useState([]);
  const [allTags, setAllTags] = useState([]);
  const [allSpaces, setAllSpaces] = useState([]);
  const [selectedSpaceId, setSelectedSpaceId] = useState(initialSpaceId);
  const [showTagDropdown, setShowTagDropdown] = useState(false);
  const [dateTag, setDateTag] = useState('');
  const [vanishMode, setVanishMode] = useState('off');
  const [vanishCustom, setVanishCustom] = useState('');
  const [unlockAtInput, setUnlockAtInput] = useState('');
  const [showPassphrase, setShowPassphrase] = useState(false);
  const [passphrase, setPassphrase] = useState(null);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState('');

  // Templates
  const [customTemplates, setCustomTemplates] = useState([]);
  const [showTemplateInput, setShowTemplateInput] = useState(false);
  const [newTemplateName, setNewTemplateName] = useState('');
  const [templateMsg, setTemplateMsg] = useState('');

  // Local draft auto-save recovery
  const [pendingLocalDraft, setPendingLocalDraft] = useState(null);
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
            mood,
            dateTag,
            selectedSpaceId,
            unlockAtInput,
            savedAt: new Date().toISOString(),
          })
        );
      } catch {
        // ignore storage quota error
      }
    }, 600);
    return () => clearTimeout(timer);
  }, [user?.id, title, subtitle, body, mood, dateTag, selectedSpaceId, unlockAtInput]);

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
    setMood(pendingLocalDraft.mood || '');
    setDateTag(pendingLocalDraft.dateTag || '');
    if (pendingLocalDraft.selectedSpaceId) setSelectedSpaceId(pendingLocalDraft.selectedSpaceId);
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
    if (tpl.mood) setMood(tpl.mood);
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
        mood,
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

  function openPicker(ref) {
    const input = ref?.current;
    if (!input) return;
    try {
      if (typeof input.showPicker === 'function') {
        input.showPicker();
        return;
      }
    } catch {
      // Fallback below if showPicker is restricted
    }
    input.focus();
    input.click();
  }

  async function handleSave(isDraft) {
    if (!title.trim()) {
      setSaveError('Title is required.');
      return;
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

      await apiCreatePost({
        title: title.trim(),
        subtitle: subtitle.trim(),
        body: passphraseHash ? '' : sanitizedBody,
        is_markdown: false,
        is_draft: isDraft,
        passphrase_hash: passphraseHash,
        encrypted_body: encryptedBody,
        recovery_key_wrap: recoveryKeyWrap,
        date_tag: dateTag || formatLocalDateTag(diaryDate),
        vanish_at: vanishAt,
        unlock_at: unlockAtIso,
        mood: mood || null,
        space_id: selectedSpaceId || null,
        tag_ids: selectedTags.map((tag) => tag.id),
      });

      discardLocalDraft();
      window.dispatchEvent(new Event('arkive:post-created'));
      navigate(selectedSpaceId ? `/space/${selectedSpaceId}` : '/');
    } catch (error) {
      setSaveError(error?.message || 'Could not save this post.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="create-post-page">
      <div className="create-post-header">
        <button className="create-post-back" onClick={() => navigate(-1)}>
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M19 12H5M12 19l-7-7 7-7" /></svg>
        </button>
        <div>
          <h1 className="create-post-heading">New Post</h1>
        </div>
        <div className="create-post-template-tools">
          <select
            className="create-post-template-select"
            value=""
            onChange={(e) => applyTemplate(e.target.value)}
            aria-label="Apply a template"
          >
            <option value="">Use template...</option>
            {allTemplates.map((tpl) => (
              <option key={tpl.id} value={tpl.id}>
                {tpl.name}
              </option>
            ))}
          </select>
          <button
            type="button"
            className="btn btn-ghost create-post-save-tpl-btn"
            onClick={() => setShowTemplateInput((prev) => !prev)}
          >
            Save template
          </button>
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
        <div className="create-post-meta-grid">
          <div className="create-post-meta-card">
            <label className="create-post-meta-label" htmlFor="post-space">Space</label>
            <select
              id="post-space"
              className="create-post-space-select"
              value={selectedSpaceId}
              onChange={(e) => {
                appliedSpaceRef.current = '';
                setSelectedSpaceId(e.target.value);
              }}
            >
              <option value="">Private only</option>
              {allSpaces.map((space) => (
                <option key={space.id} value={space.id}>
                  {formatSpaceOptionLabel(space, space.my_role === 'contributor' ? ' (Contributor)' : '')}
                </option>
              ))}
            </select>
            <p className="create-post-meta-hint">
              {selectedSpace
                ? `Posted inside ${selectedSpace.name}.`
                : 'Private.'}
            </p>
          </div>

          <div className="create-post-meta-card">
            <label className="create-post-meta-label" htmlFor="post-date">Date</label>
            <div className="create-post-picker-control">
              <input
                ref={dateInputRef}
                id="post-date"
                type="date"
                className="create-post-date-input create-post-picker-input"
                value={dateTag}
                onChange={(e) => setDateTag(e.target.value)}
              />
              {dateTag && (
                <button
                  type="button"
                  className="create-post-picker-clear"
                  onClick={() => setDateTag('')}
                  aria-label="Clear date"
                  title="Clear date"
                >
                  <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2">
                    <line x1="18" y1="6" x2="6" y2="18" />
                    <line x1="6" y1="6" x2="18" y2="18" />
                  </svg>
                </button>
              )}
              <button
                type="button"
                className="create-post-picker-btn"
                onClick={() => openPicker(dateInputRef)}
                aria-label="Choose date"
                title="Choose date"
              >
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <rect x="3" y="4" width="18" height="18" rx="2" ry="2" />
                  <line x1="16" y1="2" x2="16" y2="6" />
                  <line x1="8" y1="2" x2="8" y2="6" />
                  <line x1="3" y1="10" x2="21" y2="10" />
                </svg>
              </button>
            </div>
            <p className="create-post-meta-hint">Optional.</p>
          </div>

          <div className="create-post-meta-card">
            <label className="create-post-meta-label" htmlFor="post-vanish">Vanish mode</label>
            <select
              id="post-vanish"
              className="create-post-space-select"
              value={vanishMode}
              onChange={(e) => {
                setVanishMode(e.target.value);
                setSaveError('');
              }}
            >
              {VANISH_PRESETS.map((preset) => (
                <option key={preset.value} value={preset.value}>{preset.label}</option>
              ))}
            </select>
            {vanishMode === 'custom' && (
              <div className="create-post-picker-control" style={{ marginTop: 8 }}>
                <input
                  ref={vanishInputRef}
                  type="datetime-local"
                  className="create-post-date-input create-post-picker-input"
                  value={vanishCustom}
                  onChange={(e) => {
                    setVanishCustom(e.target.value);
                    setSaveError('');
                  }}
                />
                <button
                  type="button"
                  className="create-post-picker-btn"
                  onClick={() => openPicker(vanishInputRef)}
                  aria-label="Choose vanish date and time"
                  title="Choose vanish date and time"
                >
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <circle cx="12" cy="12" r="10" />
                    <polyline points="12 6 12 12 16 14" />
                  </svg>
                </button>
              </div>
            )}
            <p className="create-post-meta-hint">
              {vanishMode === 'off' ? 'Stays permanently.' : 'Asks confirmation before deleting.'}
            </p>
          </div>

          <div className="create-post-meta-card">
            <label className="create-post-meta-label" htmlFor="post-unlock">Time-lock (Future Me)</label>
            <div className="create-post-picker-control">
              <input
                ref={unlockInputRef}
                id="post-unlock"
                type="datetime-local"
                className="create-post-date-input create-post-picker-input"
                value={unlockAtInput}
                onChange={(e) => {
                  setUnlockAtInput(e.target.value);
                  setSaveError('');
                }}
              />
              {unlockAtInput && (
                <button
                  type="button"
                  className="create-post-picker-clear"
                  onClick={() => setUnlockAtInput('')}
                  aria-label="Clear time-lock"
                  title="Clear time-lock"
                >
                  <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2">
                    <line x1="18" y1="6" x2="6" y2="18" />
                    <line x1="6" y1="6" x2="18" y2="18" />
                  </svg>
                </button>
              )}
              <button
                type="button"
                className="create-post-picker-btn"
                onClick={() => openPicker(unlockInputRef)}
                aria-label="Choose unlock time"
                title="Choose unlock time"
              >
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <rect x="3" y="11" width="18" height="11" rx="2" ry="2" />
                  <path d="M7 11V7a5 5 0 0 1 10 0v4" />
                </svg>
              </button>
            </div>
            <p className="create-post-meta-hint">
              {unlockAtInput ? 'Sealed until unlock date.' : 'Open immediately.'}
            </p>
          </div>
        </div>

        {selectedSpace && (
          <div className="create-post-space-banner">
            <SpaceIcon icon={selectedSpace.icon} size={14} />
            <span>{selectedSpace.name}</span>
          </div>
        )}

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
              <span>Tags</span>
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

        <div className="create-post-mood-row" role="group" aria-label="Mood check-in">
          <span className="create-post-mood-label">Mood:</span>
          {MOOD_OPTIONS.map((m) => (
            <button
              key={m.value}
              type="button"
              className={`create-post-mood-pill ${mood === m.value ? 'active' : ''}`}
              onClick={() => setMood((prev) => (prev === m.value ? '' : m.value))}
            >
              <MoodIcon mood={m.value} size={13} />
              <span>{m.label}</span>
            </button>
          ))}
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
            {saving ? 'Posting...' : 'Post'}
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
