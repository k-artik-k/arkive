import { useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  apiCreateSpace,
  apiDeleteSpace,
  apiGetSpaces,
  apiGetTags,
  apiRegenerateSpaceLink,
  apiUpdateSpace,
  apiUpdateSpacePreferences,
} from '../api';
import { useAuth } from '../contexts/AuthContext';
import { getSharedSpaceUrl } from '../utils/appLinks';
import { hasEmojiChars } from '../utils/preferences';
import { SpaceIcon } from './MetaGlyphs';
import ConfirmDialog from './ConfirmDialog';
import SpaceIconPicker from './SpaceIconPicker';
import SettingsItemMenu from './SettingsItemMenu';
import ThemedSelect from './ThemedSelect';
import './SettingsManager.css';

const DEFAULT_SPACE_ICON = '';

export default function SpaceManager() {
  const navigate = useNavigate();
  const { user } = useAuth();
  const [confirmDeleteSpace, setConfirmDeleteSpace] = useState(null);
  const [spaces, setSpaces] = useState([]);
  const [sharedSpaces, setSharedSpaces] = useState([]);
  const [tags, setTags] = useState([]);
  const [name, setName] = useState('');
  const [icon, setIcon] = useState(DEFAULT_SPACE_ICON);
  const [tagId, setTagId] = useState('');
  const [showInMenu, setShowInMenu] = useState(true);
  const [editingId, setEditingId] = useState(null);
  const [feedback, setFeedback] = useState({ type: '', text: '' });

  const fetchSpaces = useCallback(async () => {
    try {
      const { owned = [], shared = [] } = await apiGetSpaces();
      setSpaces(owned);
      setSharedSpaces(shared);
    } catch {
      setSpaces([]);
      setSharedSpaces([]);
    }
  }, []);

  const fetchTags = useCallback(async () => {
    try {
      const { tags: data = [] } = await apiGetTags();
      setTags([...data].sort((a, b) => a.name.localeCompare(b.name)));
    } catch {
      setTags([]);
    }
  }, []);

  useEffect(() => {
    if (!user) return;
    // eslint-disable-next-line react-hooks/set-state-in-effect
    fetchSpaces();
    fetchTags();
  }, [user, fetchSpaces, fetchTags]);

  function resetForm() {
    setName('');
    setIcon(DEFAULT_SPACE_ICON);
    setTagId('');
    setShowInMenu(true);
    setEditingId(null);
  }

  async function handleSave() {
    const nextName = name.trim();

    if (!nextName) {
      setFeedback({ type: 'error', text: 'Name is required.' });
      return;
    }

    const payload = {
      name: nextName,
      icon: icon || DEFAULT_SPACE_ICON,
      tag_id: tagId || null,
      show_in_menu: showInMenu,
    };

    try {
      if (editingId) {
        await apiUpdateSpace(editingId, payload);
      } else {
        await apiCreateSpace(payload);
      }
      setFeedback({ type: 'success', text: editingId ? 'Space updated.' : 'Space created.' });
      resetForm();
      await fetchSpaces();
      window.dispatchEvent(new Event('arkive:sidebar-refresh'));
    } catch (error) {
      setFeedback({ type: 'error', text: error.message || 'Could not save space.' });
    }
  }

  async function handleDelete(id) {
    try {
      await apiDeleteSpace(id);
      setFeedback({ type: 'success', text: 'Space deleted.' });
      await fetchSpaces();
      window.dispatchEvent(new Event('arkive:sidebar-refresh'));
    } catch (error) {
      setFeedback({ type: 'error', text: error.message || 'Could not delete space.' });
    }
  }

  async function handleRegenerateLink(id) {
    try {
      await apiRegenerateSpaceLink(id);
      setFeedback({ type: 'success', text: 'Invite link regenerated.' });
      await fetchSpaces();
    } catch (error) {
      setFeedback({ type: 'error', text: error.message || 'Could not regenerate link.' });
    }
  }

  async function handleUnhideShared(spaceId) {
    try {
      await apiUpdateSpacePreferences(spaceId, { hidden: false });
      setFeedback({ type: 'success', text: 'Space restored to sidebar.' });
      await fetchSpaces();
      window.dispatchEvent(new Event('arkive:sidebar-refresh'));
    } catch (error) {
      setFeedback({ type: 'error', text: error.message || 'Could not unhide space.' });
    }
  }

  function startEdit(space) {
    setEditingId(space.id);
    setName(space.name);
    setIcon(hasEmojiChars(space.icon) ? '' : space.icon || '');
    setTagId(space.tag_id || '');
    setShowInMenu(space.show_in_menu);
    setFeedback({ type: '', text: '' });
  }

  async function copyShareLink(space) {
    try {
      await navigator.clipboard.writeText(getSharedSpaceUrl(space.share_link));
      setFeedback({ type: 'success', text: 'Link copied.' });
    } catch {
      setFeedback({ type: 'error', text: 'Could not copy link.' });
    }
  }

  const hiddenShared = sharedSpaces.filter((s) => s.hidden);

  return (
    <div className="settings-tool">
      <div className="settings-tool-form">
        <label className="settings-tool-field">
          <span className="settings-tool-label">Name</span>
          <input
            className="settings-tool-input"
            type="text"
            placeholder="Space name"
            value={name}
            onChange={(event) => {
              setName(event.target.value);
              setFeedback({ type: '', text: '' });
            }}
          />
        </label>

        <div className="settings-tool-field">
          <span className="settings-tool-label">Default Icon</span>
          <SpaceIconPicker
            value={icon}
            onChange={(nextIcon) => {
              setIcon(nextIcon);
              setFeedback({ type: '', text: '' });
            }}
          />
        </div>

        <div className="settings-tool-field">
          <span className="settings-tool-label">Tag</span>
          <ThemedSelect
            value={tagId}
            onChange={(nextVal) => {
              setTagId(nextVal);
              setFeedback({ type: '', text: '' });
            }}
            ariaLabel="Tag"
            options={[
              { value: '', label: 'None' },
              ...tags.map((tag) => ({ value: tag.id, label: tag.name })),
            ]}
          />
        </div>

        <label className="settings-tool-toggle">
          <input
            type="checkbox"
            checked={showInMenu}
            onChange={(event) => {
              setShowInMenu(event.target.checked);
              setFeedback({ type: '', text: '' });
            }}
          />
          Show in sidebar
        </label>

        {feedback.text && (
          <p className={`settings-tool-note ${feedback.type}`}>{feedback.text}</p>
        )}

        <div className="settings-tool-actions">
          <button className="btn btn-primary" onClick={handleSave}>
            {editingId ? 'Save' : 'Create'}
          </button>
          {editingId && (
            <button className="btn btn-ghost" onClick={resetForm}>
              Cancel
            </button>
          )}
        </div>
      </div>

      <div className="settings-tool-list">
        {spaces.map((space) => (
          <div key={space.id} className="settings-tool-item">
            <div className="settings-tool-main">
              <div className="settings-tool-title-row">
                <span className="settings-tool-name" style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                  <SpaceIcon icon={space.icon} size={14} />
                  <span>{space.name}</span>
                </span>
                {!space.show_in_menu && <span className="settings-tool-chip">Hidden</span>}
              </div>
              {space.tags?.name && (
                <div className="settings-tool-meta">Tag · {space.tags.name}</div>
              )}
            </div>

            <div className="settings-tool-item-actions">
              <SettingsItemMenu
                items={[
                  { label: 'Open', onSelect: () => navigate(`/space/${space.id}`) },
                  { label: 'Copy link', onSelect: () => copyShareLink(space) },
                  { label: 'Regenerate link', onSelect: () => handleRegenerateLink(space.id) },
                  { label: 'Edit', onSelect: () => startEdit(space) },
                  { label: 'Delete', danger: true, onSelect: () => setConfirmDeleteSpace(space) },
                ]}
              />
            </div>
          </div>
        ))}

        {spaces.length === 0 && <p className="settings-tool-empty">No spaces yet.</p>}
      </div>

      {hiddenShared.length > 0 && (
        <div className="settings-tool-list" style={{ marginTop: 24 }}>
          <div className="settings-tool-label" style={{ marginBottom: 8 }}>Hidden Shared Spaces</div>
          {hiddenShared.map((space) => (
            <div key={space.id} className="settings-tool-item">
              <div className="settings-tool-main">
                <span className="settings-tool-name" style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                  <SpaceIcon icon={space.icon} size={14} />
                  <span>{space.name}</span>
                </span>
              </div>
              <div className="settings-tool-item-actions">
                <button type="button" className="settings-tool-link" onClick={() => handleUnhideShared(space.id)}>
                  Unhide
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {confirmDeleteSpace && (
        <ConfirmDialog
          title="Delete space?"
          message={`Delete "${confirmDeleteSpace.name}"? Entries inside it will remain private in your feed unless moved or deleted separately.`}
          confirmText="Delete space"
          danger
          onConfirm={() => {
            const targetId = confirmDeleteSpace.id;
            setConfirmDeleteSpace(null);
            handleDelete(targetId);
          }}
          onCancel={() => setConfirmDeleteSpace(null)}
        />
      )}
    </div>
  );
}
