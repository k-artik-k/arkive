import { useCallback, useEffect, useState } from 'react';
import { apiBlockUser, apiGetBlockedUsers, apiUnblockUser } from '../api';
import Avatar from '../components/Avatar';
import ConfirmDialog from '../components/ConfirmDialog';
import PeopleManager from '../components/PeopleManager';
import SettingsShell from '../components/SettingsShell';
import { invalidateFeedCache } from '../utils/scrollAndCache';
import { notifyToast } from '../utils/toast';

export default function SettingsPeople() {
  const [blockedUsers, setBlockedUsers] = useState([]);
  const [blockInput, setBlockInput] = useState('');
  const [blockBusy, setBlockBusy] = useState(false);
  const [blockMsg, setBlockMsg] = useState({ type: '', text: '' });
  const [confirmUnblock, setConfirmUnblock] = useState('');

  const loadBlocked = useCallback(async () => {
    try {
      const { blocked = [] } = await apiGetBlockedUsers();
      setBlockedUsers(blocked);
    } catch {
      setBlockedUsers([]);
    }
  }, []);

  useEffect(() => {
    loadBlocked();
    window.addEventListener('arkive:blocked-updated', loadBlocked);
    return () => window.removeEventListener('arkive:blocked-updated', loadBlocked);
  }, [loadBlocked]);

  async function handleBlockSubmit(e) {
    e.preventDefault();
    const clean = blockInput.trim().replace(/^@/, '');
    if (!clean) return;
    setBlockBusy(true);
    setBlockMsg({ type: '', text: '' });
    try {
      await apiBlockUser(clean);
      setBlockInput('');
      setBlockMsg({ type: 'success', text: `Blocked @${clean}.` });
      notifyToast(`Blocked @${clean}.`, 'info');
      invalidateFeedCache();
      window.dispatchEvent(new Event('arkive:sidebar-refresh'));
      await loadBlocked();
    } catch (err) {
      setBlockMsg({ type: 'error', text: err.message || 'Could not block user.' });
    } finally {
      setBlockBusy(false);
    }
  }

  async function handleUnblock(username) {
    setBlockBusy(true);
    setBlockMsg({ type: '', text: '' });
    try {
      await apiUnblockUser(username);
      setBlockMsg({ type: 'success', text: `Unblocked @${username}.` });
      notifyToast(`Unblocked @${username}.`, 'success');
      await loadBlocked();
    } catch (err) {
      setBlockMsg({ type: 'error', text: err.message || 'Could not unblock user.' });
    } finally {
      setBlockBusy(false);
    }
  }

  return (
    <SettingsShell title="People">
      <section className="settings-card">
        <PeopleManager />
      </section>

      <section className="settings-card">
        <h2 className="settings-card-title">Blocked Users</h2>
        <p className="settings-note" style={{ marginTop: 0, marginBottom: 14 }}>
          Blocked users cannot view or be added to your shared spaces, and any mutual space shares are removed immediately.
        </p>

        <form className="settings-tool-row" onSubmit={handleBlockSubmit}>
          <input
            className="settings-tool-input"
            type="text"
            aria-label="Username to block"
            placeholder="Exact @username to block"
            value={blockInput}
            onChange={(e) => {
              setBlockInput(e.target.value);
              setBlockMsg({ type: '', text: '' });
            }}
          />
          <button type="submit" className="btn btn-danger" disabled={blockBusy || !blockInput.trim()}>
            {blockBusy ? 'Blocking...' : 'Block user'}
          </button>
        </form>

        {blockMsg.text && (
          <p className={`settings-tool-note ${blockMsg.type === 'error' ? 'error' : 'success'}`}>
            {blockMsg.text}
          </p>
        )}

        <div className="settings-tool-list" style={{ marginTop: 14 }}>
          {blockedUsers.map((entry) => (
            <div key={entry.id} className="settings-tool-item">
              <div className="settings-tool-person">
                <div className="settings-tool-person-avatar">
                  <Avatar
                    avatarUrl={entry.avatar_url || ''}
                    identiconValue={entry.id || entry.username}
                    size={32}
                    alt={entry.display_name || entry.username}
                  />
                </div>
                <div className="settings-tool-main">
                  <span className="settings-tool-name">@{entry.username}</span>
                  {entry.display_name && entry.display_name !== entry.username && (
                    <span className="settings-tool-meta">{entry.display_name}</span>
                  )}
                </div>
              </div>
              <div className="settings-tool-item-actions">
                <button
                  type="button"
                  className="settings-tool-link"
                  disabled={blockBusy}
                  onClick={() => setConfirmUnblock(entry.username)}
                >
                  Unblock
                </button>
              </div>
            </div>
          ))}
          {blockedUsers.length === 0 && (
            <p className="settings-tool-empty">No blocked users.</p>
          )}
        </div>
      </section>

      {confirmUnblock && (
        <ConfirmDialog
          title={`Unblock @${confirmUnblock}?`}
          message={`Allow @${confirmUnblock} to interact with you in shared spaces again? Existing removed memberships are not automatically re-added.`}
          confirmText="Unblock"
          onConfirm={() => {
            const target = confirmUnblock;
            setConfirmUnblock('');
            handleUnblock(target);
          }}
          onCancel={() => setConfirmUnblock('')}
        />
      )}
    </SettingsShell>
  );
}
