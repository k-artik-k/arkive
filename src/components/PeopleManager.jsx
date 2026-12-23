import { useState, useEffect, useCallback, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  apiAddSpaceMember,
  apiBlockUser,
  apiGetSpaceMembers,
  apiGetSpaces,
  apiRemoveSpaceMember,
  apiUpdateSpaceMemberRole,
} from '../api';
import { invalidateFeedCache } from '../utils/scrollAndCache';
import { notifyToast } from '../utils/toast';
import { useAuth } from '../contexts/AuthContext';
import { getSharedSpaceUrl } from '../utils/appLinks';
import Avatar from './Avatar';
import AvatarPreviewModal from './AvatarPreviewModal';
import ConfirmDialog from './ConfirmDialog';
import { formatSpaceOptionLabel } from '../utils/preferences';
import ThemedSelect from './ThemedSelect';
import './SettingsManager.css';

export default function PeopleManager() {
  const navigate = useNavigate();
  const { user } = useAuth();
  const [spaces, setSpaces] = useState([]);
  const [selectedSpace, setSelectedSpace] = useState('');
  const [members, setMembers] = useState([]);
  const [newUsername, setNewUsername] = useState('');
  const [newRole, setNewRole] = useState('reader');
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [previewMember, setPreviewMember] = useState(null);
  const [confirmRemoveUsername, setConfirmRemoveUsername] = useState('');
  const [confirmBlockUsername, setConfirmBlockUsername] = useState('');

  const selectedSpaceItem = useMemo(
    () => spaces.find((space) => space.id === selectedSpace) || null,
    [spaces, selectedSpace]
  );

  const fetchSpaces = useCallback(async () => {
    if (!user) return;
    try {
      const { owned = [] } = await apiGetSpaces();
      setSpaces([...owned].sort((a, b) => a.name.localeCompare(b.name)));
    } catch {
      setSpaces([]);
    }
  }, [user]);

  const fetchMembers = useCallback(async () => {
    if (!selectedSpace) {
      setMembers([]);
      return;
    }

    try {
      const { members: data = [] } = await apiGetSpaceMembers(selectedSpace);
      setMembers(data);
    } catch {
      setMembers([]);
    }
  }, [selectedSpace]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    fetchSpaces();
  }, [fetchSpaces]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    fetchMembers();
  }, [fetchMembers]);

  useEffect(() => {
    if (!selectedSpace && spaces.length > 0) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setSelectedSpace(spaces[0].id);
      return;
    }

    if (selectedSpace && !spaces.some((space) => space.id === selectedSpace)) {
      setSelectedSpace(spaces[0]?.id || '');
    }
  }, [selectedSpace, spaces]);

  async function handleAdd() {
    const username = newUsername.trim();
    if (!username || !selectedSpace) return;

    setMessage('');
    setError('');

    try {
      await apiAddSpaceMember(selectedSpace, username, newRole);
      setNewUsername('');
      setMessage(`Person added as ${newRole}.`);
      await fetchMembers();
      window.dispatchEvent(new Event('arkive:sidebar-refresh'));
    } catch (insertError) {
      setError(insertError.message || 'Could not add this person.');
    }
  }

  async function handleRoleChange(memberUsername, role) {
    setError('');
    setMessage('');
    try {
      await apiUpdateSpaceMemberRole(selectedSpace, memberUsername, role);
      setMessage(`Updated ${memberUsername} to ${role}.`);
      await fetchMembers();
    } catch (err) {
      setError(err.message || 'Could not update role.');
    }
  }

  async function handleRemove(memberUsername) {
    try {
      await apiRemoveSpaceMember(selectedSpace, memberUsername);
      await fetchMembers();
      window.dispatchEvent(new Event('arkive:sidebar-refresh'));
    } catch (err) {
      setError(err.message || 'Could not remove person.');
    }
  }

  async function handleBlockMember(memberUsername) {
    setError('');
    setMessage('');
    try {
      await apiBlockUser(memberUsername);
      invalidateFeedCache();
      setMessage(`Blocked @${memberUsername}.`);
      notifyToast(`Blocked @${memberUsername}.`, 'info');
      await fetchMembers();
      window.dispatchEvent(new Event('arkive:sidebar-refresh'));
      window.dispatchEvent(new Event('arkive:blocked-updated'));
    } catch (err) {
      setError(err.message || 'Could not block user.');
    }
  }

  async function handleCopyLink() {
    if (!selectedSpaceItem?.share_link) return;

    try {
      await navigator.clipboard.writeText(getSharedSpaceUrl(selectedSpaceItem.share_link));
      setMessage('Link copied.');
      setError('');
    } catch {
      setError('Could not copy link.');
      setMessage('');
    }
  }

  return (
    <div className="settings-tool">
      <div className="settings-tool-form">
        <div className="settings-tool-row">
          <ThemedSelect
            value={selectedSpace}
            onChange={(nextVal) => {
              setSelectedSpace(nextVal);
              setError('');
              setMessage('');
            }}
            placeholder="Select space"
            ariaLabel="Select space"
            options={[
              { value: '', label: 'Select space' },
              ...spaces.map((space) => ({
                value: space.id,
                label: formatSpaceOptionLabel(space),
              })),
            ]}
          />

          {selectedSpaceItem && (
            <button className="btn btn-ghost" onClick={handleCopyLink}>
              Copy link
            </button>
          )}
        </div>

        {selectedSpace && (
          <div className="settings-tool-row">
            <input
              className="settings-tool-input"
              type="text"
              aria-label="Member username"
              placeholder="Exact username"
              value={newUsername}
              onChange={(event) => {
                setNewUsername(event.target.value);
                setError('');
                setMessage('');
              }}
              onKeyDown={(event) => event.key === 'Enter' && handleAdd()}
            />
            <ThemedSelect
              className="settings-tool-role-select"
              value={newRole}
              onChange={(nextVal) => setNewRole(nextVal)}
              ariaLabel="Member permission role"
              options={[
                { value: 'reader', label: 'Reader (view only)' },
                { value: 'contributor', label: 'Contributor (can post & edit)' },
              ]}
            />
            <button className="btn btn-primary" onClick={handleAdd}>Add</button>
          </div>
        )}

        {error && <p className="settings-tool-note error">{error}</p>}
        {message && <p className="settings-tool-note success">{message}</p>}
      </div>

      <div className="settings-tool-list">
        {members.map((member) => {
          const displayName = member.display_name || member.member_username;
          const hasDistinctName = member.display_name && member.display_name !== member.member_username;
          return (
            <div key={member.id} className="settings-tool-item">
              <div className="settings-tool-person">
                <button
                  type="button"
                  className="settings-tool-person-avatar"
                  onClick={() => setPreviewMember(member)}
                  title="View profile picture"
                  aria-label={`View ${displayName} profile picture`}
                >
                  <Avatar
                    avatarUrl={member.avatar_url || ''}
                    identiconValue={member.profile_id || member.member_username}
                    size={32}
                    alt={`${displayName} profile picture`}
                  />
                </button>
                <div className="settings-tool-main">
                  <button
                    type="button"
                    className="settings-tool-name settings-tool-person-link"
                    onClick={() => navigate(`/people/${encodeURIComponent(member.member_username)}`)}
                  >
                    {displayName}
                  </button>
                  {hasDistinctName && (
                    <span className="settings-tool-meta">@{member.member_username}</span>
                  )}
                </div>
              </div>
              <div className="settings-tool-item-actions">
                <ThemedSelect
                  compact
                  className="settings-tool-inline-select"
                  value={member.role === 'contributor' ? 'contributor' : 'reader'}
                  onChange={(nextVal) => handleRoleChange(member.member_username, nextVal)}
                  ariaLabel={`Role for ${displayName}`}
                  options={[
                    { value: 'reader', label: 'Reader' },
                    { value: 'contributor', label: 'Contributor' },
                  ]}
                />
                <button
                  type="button"
                  className="settings-tool-link"
                  onClick={() => setPreviewMember(member)}
                >
                  View picture
                </button>
                <button
                  type="button"
                  className="settings-tool-link danger"
                  onClick={() => setConfirmRemoveUsername(member.member_username)}
                >
                  Remove
                </button>
                <button
                  type="button"
                  className="settings-tool-link danger"
                  onClick={() => setConfirmBlockUsername(member.member_username)}
                >
                  Block
                </button>
              </div>
            </div>
          );
        })}

        {selectedSpace && members.length === 0 && <p className="settings-tool-empty">No people yet.</p>}
        {!selectedSpace && spaces.length > 0 && <p className="settings-tool-empty">Choose a space.</p>}
        {spaces.length === 0 && <p className="settings-tool-empty">Create a space first.</p>}
      </div>
      {previewMember && (
        <AvatarPreviewModal
          avatarUrl={previewMember.avatar_url || ''}
          identiconValue={previewMember.profile_id || previewMember.member_username}
          title={previewMember.display_name || previewMember.member_username}
          subtitle={
            previewMember.display_name && previewMember.display_name !== previewMember.member_username
              ? `@${previewMember.member_username}`
              : previewMember.member_username
          }
          onClose={() => setPreviewMember(null)}
        />
      )}
      {confirmRemoveUsername && (
        <ConfirmDialog
          title="Remove member?"
          message={`Remove @${confirmRemoveUsername} from this shared space? They will immediately lose access.`}
          confirmText="Remove member"
          danger
          onConfirm={() => {
            const target = confirmRemoveUsername;
            setConfirmRemoveUsername('');
            handleRemove(target);
          }}
          onCancel={() => setConfirmRemoveUsername('')}
        />
      )}
      {confirmBlockUsername && (
        <ConfirmDialog
          title={`Block @${confirmBlockUsername}?`}
          message={`Blocking @${confirmBlockUsername} removes them from all of your shared spaces, removes you from theirs, and stops future invites or interactions between you.`}
          confirmText="Block user"
          danger
          onConfirm={() => {
            const target = confirmBlockUsername;
            setConfirmBlockUsername('');
            handleBlockMember(target);
          }}
          onCancel={() => setConfirmBlockUsername('')}
        />
      )}
    </div>
  );
}
