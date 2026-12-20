import { useState, useEffect, useCallback } from 'react';
import { apiCreateTag, apiDeleteTag, apiGetTags, apiUpdateTag } from '../api';
import { useAuth } from '../contexts/AuthContext';
import TagPill from './TagPill';
import ConfirmDialog from './ConfirmDialog';
import SettingsItemMenu from './SettingsItemMenu';
import './SettingsManager.css';

const DEFAULT_COLORS = [
  '#3b82f6', '#ef4444', '#22c55e', '#f59e0b', '#8b5cf6',
  '#ec4899', '#06b6d4', '#f97316', '#6366f1', '#14b8a6',
  '#e11d48', '#84cc16', '#0ea5e9', '#a855f7', '#8b4513', '#64748b',
];

export default function TagManager() {
  const { user } = useAuth();
  const [tags, setTags] = useState([]);
  const [confirmDeleteTag, setConfirmDeleteTag] = useState(null);
  const [name, setName] = useState('');
  const [pillColor, setPillColor] = useState('#3b82f6');
  const [textColor, setTextColor] = useState('#ffffff');
  const [hexInput, setHexInput] = useState('');
  const [editingId, setEditingId] = useState(null);
  const [feedback, setFeedback] = useState({ type: '', text: '' });

  const fetchTags = useCallback(async () => {
    try {
      const { tags: data = [] } = await apiGetTags();
      setTags(data);
    } catch {
      setTags([]);
    }
  }, []);

  useEffect(() => {
    if (user) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      fetchTags();
    }
  }, [user, fetchTags]);

  function resetForm() {
    setName('');
    setPillColor('#3b82f6');
    setTextColor('#ffffff');
    setEditingId(null);
    setHexInput('');
  }

  async function handleSave() {
    const nextName = name.trim();

    if (!nextName || nextName.length > 20) {
      setFeedback({ type: 'error', text: 'Use 1 to 20 characters.' });
      return;
    }

    try {
      if (editingId) {
        await apiUpdateTag(editingId, { name: nextName, pill_color: pillColor, text_color: textColor });
      } else {
        await apiCreateTag({ name: nextName, pill_color: pillColor, text_color: textColor });
      }
      setFeedback({ type: 'success', text: editingId ? 'Tag updated.' : 'Tag created.' });
      resetForm();
      await fetchTags();
    } catch (error) {
      setFeedback({ type: 'error', text: error.message || 'Could not save tag.' });
    }
  }

  async function handleDelete(id) {
    try {
      await apiDeleteTag(id);
      setFeedback({ type: 'success', text: 'Tag deleted.' });
      await fetchTags();
    } catch (error) {
      setFeedback({ type: 'error', text: error.message || 'Could not delete tag.' });
    }
  }

  function startEdit(tag) {
    setEditingId(tag.id);
    setName(tag.name);
    setPillColor(tag.pill_color);
    setTextColor(tag.text_color);
    setHexInput(tag.pill_color);
    setFeedback({ type: '', text: '' });
  }

  return (
    <div className="settings-tool">
      <div className="settings-tool-form">
        <label className="settings-tool-field">
          <span className="settings-tool-label">Name</span>
          <input
            className="settings-tool-input"
            type="text"
            placeholder="Tag name"
            value={name}
            onChange={(event) => {
              setName(event.target.value.slice(0, 20));
              setFeedback({ type: '', text: '' });
            }}
          />
        </label>

        <div className="settings-tool-swatches">
          {DEFAULT_COLORS.map((color) => (
            <button
              key={color}
              type="button"
              className={`settings-tool-swatch ${pillColor === color ? 'active' : ''}`}
              onClick={() => {
                setPillColor(color);
                setHexInput(color);
                setFeedback({ type: '', text: '' });
              }}
              style={{ background: color }}
              aria-label={`Use ${color}`}
            />
          ))}
        </div>

        <div className="settings-tool-inline">
          <input
            className="settings-tool-input"
            type="text"
            placeholder="#hex"
            value={hexInput}
            onChange={(event) => {
              const value = event.target.value;
              setHexInput(value);
              if (/^#[0-9a-fA-F]{6}$/.test(value)) {
                setPillColor(value);
              }
              setFeedback({ type: '', text: '' });
            }}
          />
          <input
            className="settings-tool-inline-color"
            type="color"
            value={textColor}
            onChange={(event) => {
              setTextColor(event.target.value);
              setFeedback({ type: '', text: '' });
            }}
            title="Text color"
          />
        </div>

        <div className="settings-tool-preview">
          <TagPill name={name || 'Tag'} pillColor={pillColor} textColor={textColor} />
        </div>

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
        {tags.map((tag) => (
          <div key={tag.id} className="settings-tool-item">
            <div className="settings-tool-main">
              <TagPill name={tag.name} pillColor={tag.pill_color} textColor={tag.text_color} />
            </div>
            <div className="settings-tool-item-actions">
              <SettingsItemMenu
                items={[
                  { label: 'Edit', onSelect: () => startEdit(tag) },
                  { label: 'Delete', danger: true, onSelect: () => setConfirmDeleteTag(tag) },
                ]}
              />
            </div>
          </div>
        ))}

        {tags.length === 0 && <p className="settings-tool-empty">No tags yet.</p>}
      </div>

      {confirmDeleteTag && (
        <ConfirmDialog
          title="Delete tag?"
          message={`Delete the tag "${confirmDeleteTag.name}"? Entries will keep their content, but the tag will be removed from all entries.`}
          confirmText="Delete tag"
          danger
          onConfirm={() => {
            const targetId = confirmDeleteTag.id;
            setConfirmDeleteTag(null);
            handleDelete(targetId);
          }}
          onCancel={() => setConfirmDeleteTag(null)}
        />
      )}
    </div>
  );
}
