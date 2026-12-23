import { useCallback, useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import {
  apiAddSpaceMember,
  apiGetSpace,
  apiGetSpaceMembers,
  apiGetTags,
  apiLeaveSpace,
  apiMarkSpaceRead,
  apiRegenerateSpaceLink,
  apiRemoveSpaceMember,
  apiUpdateSpace,
  apiUpdateSpaceMemberRole,
  apiUpdateSpacePreferences,
} from '../api';
import { useAuth } from '../contexts/AuthContext';
import Avatar from '../components/Avatar';
import AvatarPreviewModal from '../components/AvatarPreviewModal';
import ConfirmDialog from '../components/ConfirmDialog';
import LoadingSkeleton from '../components/LoadingSkeleton';
import { SpaceIcon } from '../components/MetaGlyphs';
import SpaceIconPicker from '../components/SpaceIconPicker';
import ThemedSelect from '../components/ThemedSelect';
import ErrorPage from './ErrorPage';
import { getSharedSpaceUrl } from '../utils/appLinks';
import { hasEmojiChars } from '../utils/preferences';
import { notifyToast } from '../utils/toast';
import './SpaceSettings.css';

export default function SpaceSettings() {
  const { id } = useParams();
  const { user } = useAuth();
  const navigate = useNavigate();

  const [loading, setLoading] = useState(true);
  const [errorInfo, setErrorInfo] = useState(null);
  const [space, setSpace] = useState(null);
  const [tags, setTags] = useState([]);

  // Owner identity settings
  const [name, setName] = useState('');
  const [icon, setIcon] = useState('');
  const [tagId, setTagId] = useState('');
  const [showInMenu, setShowInMenu] = useState(true);
  const [showCalendar, setShowCalendar] = useState(true);
  const [savingGeneral, setSavingGeneral] = useState(false);
  const [generalNote, setGeneralNote] = useState({ type: '', text: '' });

  // Owner sharing settings
  const [copiedLink, setCopiedLink] = useState(false);
  const [confirmRegen, setConfirmRegen] = useState(false);
  const [savingShare, setSavingShare] = useState(false);
  const [shareNote, setShareNote] = useState({ type: '', text: '' });

  // Owner members settings
  const [members, setMembers] = useState([]);
  const [newUsername, setNewUsername] = useState('');
  const [newRole, setNewRole] = useState('reader');
  const [memberBusy, setMemberBusy] = useState(false);
  const [memberNote, setMemberNote] = useState({ type: '', text: '' });
  const [previewMember, setPreviewMember] = useState(null);
  const [confirmRemoveUsername, setConfirmRemoveUsername] = useState('');

  // Member view preferences
  const [prefBusy, setPrefBusy] = useState(false);
  const [prefNote, setPrefNote] = useState({ type: '', text: '' });
  const [confirmLeave, setConfirmLeave] = useState(false);

  const loadData = useCallback(async () => {
    if (!user?.id) return;
    setLoading(true);
    setErrorInfo(null);
    try {
      const [{ space: spaceData }, { tags: tagData = [] }] = await Promise.all([
        apiGetSpace(id),
        apiGetTags().catch(() => ({ tags: [] })),
      ]);
      if (!spaceData) {
        setErrorInfo({ code: '404', message: 'Space not found.' });
        return;
      }
      setSpace(spaceData);
      setTags([...tagData].sort((a, b) => a.name.localeCompare(b.name)));
      setName(spaceData.name || '');
      setIcon(hasEmojiChars(spaceData.icon) ? '' : spaceData.icon || '');
      setTagId(spaceData.tag_id || '');
      setShowInMenu(Boolean(spaceData.show_in_menu));
      setShowCalendar(spaceData.show_calendar !== false);

      if (spaceData.user_id === user.id) {
        const { members: memberList = [] } = await apiGetSpaceMembers(id).catch(() => ({ members: [] }));
        setMembers(memberList);
      } else {
        setMembers([]);
      }
    } catch (err) {
      setErrorInfo({
        code: err?.isNetworkError || err?.isTimeout ? 'network' : String(err?.status || '403'),
        message: err?.message || 'This space is not available to your account.',
      });
    } finally {
      setLoading(false);
    }
  }, [id, user?.id]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const isOwner = space?.user_id === user?.id;
  const myRole = space?.my_role || (isOwner ? 'owner' : 'reader');
  const shareUrl = space?.share_link ? getSharedSpaceUrl(space.share_link) : '';

  async function handleSaveGeneral(e) {
    e.preventDefault();
    const trimmed = name.trim();
    if (!trimmed) {
      setGeneralNote({ type: 'error', text: 'Space name is required.' });
      return;
    }
    setSavingGeneral(true);
    setGeneralNote({ type: '', text: '' });
    try {
      const { space: updated } = await apiUpdateSpace(id, {
        name: trimmed,
        icon: icon || '',
        tag_id: tagId || null,
        show_in_menu: showInMenu,
      });
      if (updated) {
        setSpace((prev) => ({ ...prev, ...updated }));
      }
      setGeneralNote({ type: 'success', text: 'Space settings saved.' });
      window.dispatchEvent(new Event('arkive:sidebar-refresh'));
    } catch (err) {
      setGeneralNote({ type: 'error', text: err?.message || 'Could not update space.' });
    } finally {
      setSavingGeneral(false);
    }
  }

  async function handleCopyLink() {
    if (!shareUrl) return;
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopiedLink(true);
      setShareNote({ type: 'success', text: 'Invite link copied.' });
      setTimeout(() => setCopiedLink(false), 2000);
    } catch {
      setShareNote({ type: 'error', text: 'Could not copy invite link.' });
    }
  }

  async function handleRegenerateLink() {
    setSavingShare(true);
    setShareNote({ type: '', text: '' });
    try {
      const { space: updated } = await apiRegenerateSpaceLink(id);
      if (updated) {
        setSpace((prev) => ({ ...prev, ...updated }));
      }
      setShareNote({ type: 'success', text: 'New invite link generated. Previous links are now invalid.' });
      notifyToast('New invite link generated.', 'success');
    } catch (err) {
      setShareNote({ type: 'error', text: err?.message || 'Could not generate a new link.' });
    } finally {
      setSavingShare(false);
      setConfirmRegen(false);
    }
  }

  async function handleToggleShowCalendar(nextChecked) {
    setShowCalendar(nextChecked);
    setSavingShare(true);
    setShareNote({ type: '', text: '' });
    try {
      const { space: updated } = await apiUpdateSpace(id, { show_calendar: nextChecked });
      if (updated) {
        setSpace((prev) => ({ ...prev, ...updated }));
      }
      setShareNote({
        type: 'success',
        text: nextChecked
          ? 'Calendar tab will show to shared members whenever dated entries exist.'
          : 'Calendar tab hidden on this space.',
      });
    } catch (err) {
      setShowCalendar(!nextChecked);
      setShareNote({ type: 'error', text: err?.message || 'Could not update calendar visibility.' });
    } finally {
      setSavingShare(false);
    }
  }

  async function handleAddMember() {
    const clean = newUsername.trim();
    if (!clean) {
      setMemberNote({ type: 'error', text: 'Enter an exact username.' });
      return;
    }
    setMemberBusy(true);
    setMemberNote({ type: '', text: '' });
    try {
      const { member } = await apiAddSpaceMember(id, clean, newRole);
      if (member) {
        setMembers((prev) => [...prev, member]);
      } else {
        const res = await apiGetSpaceMembers(id);
        setMembers(res.members || []);
      }
      setNewUsername('');
      setNewRole('reader');
      setMemberNote({ type: 'success', text: `Added @${clean}.` });
      window.dispatchEvent(new Event('arkive:sidebar-refresh'));
    } catch (err) {
      setMemberNote({ type: 'error', text: err?.message || 'Could not add member.' });
    } finally {
      setMemberBusy(false);
    }
  }

  async function handleRoleChange(usernameVal, nextRole) {
    setMemberNote({ type: '', text: '' });
    try {
      await apiUpdateSpaceMemberRole(id, usernameVal, nextRole);
      setMembers((prev) =>
        prev.map((m) => (m.member_username === usernameVal ? { ...m, role: nextRole } : m))
      );
      setMemberNote({ type: 'success', text: `Updated @${usernameVal} to ${nextRole}.` });
    } catch (err) {
      setMemberNote({ type: 'error', text: err?.message || 'Could not update member role.' });
    }
  }

  async function handleRemoveMember(usernameVal) {
    setMemberNote({ type: '', text: '' });
    try {
      await apiRemoveSpaceMember(id, usernameVal);
      setMembers((prev) => prev.filter((m) => m.member_username !== usernameVal));
      setMemberNote({ type: 'success', text: `Removed @${usernameVal}.` });
      window.dispatchEvent(new Event('arkive:sidebar-refresh'));
    } catch (err) {
      setMemberNote({ type: 'error', text: err?.message || 'Could not remove member.' });
    }
  }

  async function handleTogglePreference(field) {
    if (!space) return;
    const nextVal = !space[field];
    setPrefBusy(true);
    setPrefNote({ type: '', text: '' });
    try {
      const res = await apiUpdateSpacePreferences(id, { [field]: nextVal });
      setSpace((prev) => ({
        ...prev,
        hidden: res.hidden,
        muted: res.muted,
      }));
      setPrefNote({
        type: 'success',
        text:
          field === 'hidden'
            ? nextVal
              ? 'Space hidden from your sidebar.'
              : 'Space shown in your sidebar.'
            : nextVal
              ? 'Unread badge muted for this space.'
              : 'Unread badge enabled for this space.',
      });
      window.dispatchEvent(new Event('arkive:sidebar-refresh'));
    } catch (err) {
      setPrefNote({ type: 'error', text: err?.message || 'Could not update preference.' });
    } finally {
      setPrefBusy(false);
    }
  }

  async function handleMarkRead() {
    setPrefBusy(true);
    setPrefNote({ type: '', text: '' });
    try {
      await apiMarkSpaceRead(id);
      setPrefNote({ type: 'success', text: 'Marked all entries in this space as read.' });
      window.dispatchEvent(new Event('arkive:sidebar-refresh'));
    } catch (err) {
      setPrefNote({ type: 'error', text: err?.message || 'Could not mark space as read.' });
    } finally {
      setPrefBusy(false);
    }
  }

  async function handleLeaveSpace() {
    setPrefBusy(true);
    try {
      await apiLeaveSpace(id);
      window.dispatchEvent(new Event('arkive:sidebar-refresh'));
      notifyToast('Left shared space.', 'success');
      navigate('/');
    } catch (err) {
      setPrefNote({ type: 'error', text: err?.message || 'Could not leave space.' });
      setConfirmLeave(false);
    } finally {
      setPrefBusy(false);
    }
  }

  if (errorInfo) {
    return (
      <ErrorPage
        embedded
        code={errorInfo.code}
        title="Space settings unavailable"
        description={errorInfo.message}
        onRetry={loadData}
      />
    );
  }

  if (loading && !space) {
    return (
      <div className="space-settings-page">
        <LoadingSkeleton variant="page" label="Loading space settings" />
      </div>
    );
  }

  return (
    <div className="space-settings-page">
      <div className="space-settings-header">
        <button
          type="button"
          className="space-settings-back"
          onClick={() => navigate(`/space/${id}`)}
          aria-label="Back to space"
        >
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <path d="M19 12H5M12 19l-7-7 7-7" />
          </svg>
        </button>

        <div className="space-settings-heading">
          <h1 className="space-settings-title">
            <SpaceIcon icon={space?.icon} size={20} />
            <span>{space?.name} · Settings</span>
          </h1>
          <span className="space-settings-role-chip">
            {isOwner ? 'Owner' : myRole === 'contributor' ? 'Shared · Contributor' : 'Shared · Reader'}
          </span>
        </div>
      </div>

      {isOwner ? (
        <div className="space-settings-stack">
          <section className="settings-card">
            <h2 className="settings-card-title">1. Identity &amp; Appearance</h2>
            <form onSubmit={handleSaveGeneral}>
              <div className="settings-form-grid">
                <div className="settings-field">
                  <span className="settings-label">Space name</span>
                  <input
                    type="text"
                    value={name}
                    onChange={(e) => {
                      setName(e.target.value);
                      setGeneralNote({ type: '', text: '' });
                    }}
                    placeholder="Space name"
                    maxLength={80}
                  />
                </div>
                <div className="settings-field">
                  <span className="settings-label">Default linked tag</span>
                  <ThemedSelect
                    value={tagId}
                    onChange={(nextVal) => {
                      setTagId(nextVal);
                      setGeneralNote({ type: '', text: '' });
                    }}
                    ariaLabel="Default linked tag"
                    options={[
                      { value: '', label: 'None' },
                      ...tags.map((t) => ({ value: t.id, label: t.name })),
                    ]}
                  />
                </div>
              </div>

              <div className="settings-field" style={{ marginTop: 14 }}>
                <span className="settings-label">Default Icon</span>
                <SpaceIconPicker
                  value={icon}
                  onChange={(nextIcon) => {
                    setIcon(nextIcon);
                    setGeneralNote({ type: '', text: '' });
                  }}
                />
              </div>

              <label className="settings-check-row" style={{ marginTop: 14 }}>
                <input
                  type="checkbox"
                  checked={showInMenu}
                  onChange={(e) => {
                    setShowInMenu(e.target.checked);
                    setGeneralNote({ type: '', text: '' });
                  }}
                />
                <span>Show in sidebar menu</span>
              </label>

              {generalNote.text && (
                <p className={`settings-note ${generalNote.type}`}>{generalNote.text}</p>
              )}

              <div className="settings-inline-actions">
                <button type="submit" className="btn btn-primary" disabled={savingGeneral}>
                  {savingGeneral ? 'Saving...' : 'Save changes'}
                </button>
              </div>
            </form>
          </section>

          <section className="settings-card">
            <h2 className="settings-card-title">2. Sharing &amp; Invite Link</h2>
            <div className="space-settings-link-row">
              <input
                type="text"
                className="space-settings-link-input"
                value={shareUrl}
                readOnly
                aria-label="Share invite link"
              />
              <button type="button" className="btn btn-ghost" onClick={handleCopyLink}>
                {copiedLink ? 'Copied' : 'Copy link'}
              </button>
              <button
                type="button"
                className="btn btn-outline"
                disabled={savingShare}
                onClick={() => setConfirmRegen(true)}
              >
                New link
              </button>
            </div>

            <label className="settings-check-row" style={{ marginTop: 14 }}>
              <input
                type="checkbox"
                checked={showCalendar}
                disabled={savingShare}
                onChange={(e) => handleToggleShowCalendar(e.target.checked)}
              />
              <span>Show Calendar tab to shared members (when dated entries exist)</span>
            </label>

            {shareNote.text && (
              <p className={`settings-note ${shareNote.type}`}>{shareNote.text}</p>
            )}
          </section>

          <section className="settings-card">
            <h2 className="settings-card-title">3. Members &amp; Permissions</h2>
            <div className="space-settings-add-row">
              <input
                type="text"
                placeholder="Exact @username"
                value={newUsername}
                onChange={(e) => {
                  setNewUsername(e.target.value);
                  setMemberNote({ type: '', text: '' });
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    handleAddMember();
                  }
                }}
              />
              <ThemedSelect
                className="space-settings-role-select"
                value={newRole}
                onChange={setNewRole}
                ariaLabel="Member permission role"
                options={[
                  { value: 'reader', label: 'Reader (view only)' },
                  { value: 'contributor', label: 'Contributor (can post & edit)' },
                ]}
              />
              <button
                type="button"
                className="btn btn-primary"
                disabled={memberBusy}
                onClick={handleAddMember}
              >
                Add
              </button>
            </div>

            {memberNote.text && (
              <p className={`settings-note ${memberNote.type}`}>{memberNote.text}</p>
            )}

            <div className="settings-tool-list" style={{ marginTop: 14 }}>
              {members.length === 0 ? (
                <p className="settings-tool-empty">Only you have access to this space right now.</p>
              ) : (
                members.map((member) => {
                  const displayName = member.display_name || member.member_username;
                  const hasDistinctName =
                    member.display_name &&
                    member.display_name.toLowerCase() !== member.member_username.toLowerCase();
                  return (
                    <div key={member.id} className="settings-tool-item">
                      <div className="settings-tool-item-main">
                        <button
                          type="button"
                          className="settings-tool-avatar-btn"
                          onClick={() => setPreviewMember(member)}
                          title="View picture"
                        >
                          <Avatar
                            avatarUrl={member.avatar_url}
                            identiconValue={member.profile_id || member.member_username}
                            size={32}
                            alt={displayName}
                          />
                        </button>
                        <div className="settings-tool-item-copy">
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
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </section>
        </div>
      ) : (
        <div className="space-settings-stack">
          <section className="settings-card">
            <h2 className="settings-card-title">4. Your View Preferences</h2>
            <div className="space-settings-pref-list">
              <label className="settings-check-row">
                <input
                  type="checkbox"
                  checked={Boolean(space?.muted)}
                  disabled={prefBusy}
                  onChange={() => handleTogglePreference('muted')}
                />
                <span>Mute unread badge on sidebar for this space</span>
              </label>

              <label className="settings-check-row">
                <input
                  type="checkbox"
                  checked={Boolean(space?.hidden)}
                  disabled={prefBusy}
                  onChange={() => handleTogglePreference('hidden')}
                />
                <span>Hide space from sidebar menu (unhide anytime in Profile -&gt; Spaces)</span>
              </label>
            </div>

            {prefNote.text && (
              <p className={`settings-note ${prefNote.type}`}>{prefNote.text}</p>
            )}

            <div className="settings-inline-actions" style={{ marginTop: 14 }}>
              <button
                type="button"
                className="btn btn-ghost"
                disabled={prefBusy}
                onClick={handleMarkRead}
              >
                Mark all as read
              </button>
              <button
                type="button"
                className="btn btn-danger"
                disabled={prefBusy}
                onClick={() => setConfirmLeave(true)}
              >
                Leave shared space
              </button>
            </div>
          </section>
        </div>
      )}

      {confirmRegen && (
        <ConfirmDialog
          title="Generate New Invite Link"
          message="Create a brand-new share link for this space? Previous share links will stop working immediately."
          confirmText="Generate new link"
          onConfirm={handleRegenerateLink}
          onCancel={() => setConfirmRegen(false)}
        />
      )}

      {confirmLeave && (
        <ConfirmDialog
          title="Leave Shared Space"
          message={`Remove "${space?.name}" from your shared spaces? Your own entries in it will stay attached to your account.`}
          confirmText="Leave space"
          danger
          onConfirm={handleLeaveSpace}
          onCancel={() => setConfirmLeave(false)}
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
            handleRemoveMember(target);
          }}
          onCancel={() => setConfirmRemoveUsername('')}
        />
      )}

      {previewMember && (
        <AvatarPreviewModal
          avatarUrl={previewMember.avatar_url}
          identiconValue={previewMember.profile_id || previewMember.member_username}
          title={previewMember.display_name || previewMember.member_username}
          subtitle={`@${previewMember.member_username}`}
          onClose={() => setPreviewMember(null)}
        />
      )}
    </div>
  );
}
