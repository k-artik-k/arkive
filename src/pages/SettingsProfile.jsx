import { useEffect, useRef, useState } from 'react';
import { useAuth } from '../contexts/AuthContext';
import { AVATAR_ACCEPT, uploadProfilePhoto } from '../utils/avatarUpload';
import { exportAllData, importData, resolveExportRange } from '../utils/exportImport';
import Avatar from '../components/Avatar';
import AvatarPreviewModal from '../components/AvatarPreviewModal';
import SettingsShell from '../components/SettingsShell';

export default function SettingsProfile() {
  const {
    user,
    profile,
    updateProfile,
    updateUsername,
    updatePassword,
    generateRecoveryCode,
    deleteAccount,
    signOut,
  } = useAuth();
  const [username, setUsername] = useState('');
  const [usernameState, setUsernameState] = useState({ error: '', success: '', saving: false });
  const [avatarState, setAvatarState] = useState({ error: '', success: '', saving: false });
  const [showAvatarPreview, setShowAvatarPreview] = useState(false);
  const avatarFileInputRef = useRef(null);
  const [password, setPassword] = useState('');
  const [passwordConfirm, setPasswordConfirm] = useState('');
  const [passwordState, setPasswordState] = useState({ error: '', success: '', saving: false });
  const [recoveryState, setRecoveryState] = useState({ error: '', success: '', code: '', saving: false });

  const now = new Date();
  const defaultMonth = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
  const defaultYear = String(now.getFullYear());
  const defaultDate = `${defaultMonth}-${String(now.getDate()).padStart(2, '0')}`;

  const [exportMode, setExportMode] = useState('all');
  const [exportMonth, setExportMonth] = useState(defaultMonth);
  const [exportFromMonth, setExportFromMonth] = useState(defaultMonth);
  const [exportToMonth, setExportToMonth] = useState(defaultMonth);
  const [exportYear, setExportYear] = useState(defaultYear);
  const [exportFromDate, setExportFromDate] = useState(defaultDate);
  const [exportToDate, setExportToDate] = useState(defaultDate);
  const [dataState, setDataState] = useState({ error: '', success: '', working: false });

  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [deleteInput, setDeleteInput] = useState('');
  const [deleteState, setDeleteState] = useState({ error: '', saving: false });

  const currentUsername =
    profile?.username ||
    profile?.display_name ||
    user?.email?.split('@')[0] ||
    'user';
  const identiconSeed = profile?.id || user?.id || profile?.username || 'default';

  useEffect(() => {
    setUsername(currentUsername);
  }, [currentUsername]);

  const deleteMatches = deleteInput.trim() === currentUsername;

  async function handleUsernameSave() {
    const nextUsername = username.trim();
    if (!nextUsername) {
      setUsernameState({ error: 'Username is required.', success: '', saving: false });
      return;
    }

    if (nextUsername === profile?.username) {
      setUsernameState({ error: '', success: 'Username is already up to date.', saving: false });
      return;
    }

    setUsernameState({ error: '', success: '', saving: true });
    const { error } = await updateUsername(nextUsername);

    if (error) {
      setUsernameState({ error: error.message || 'Unable to update username.', success: '', saving: false });
      return;
    }

    setUsernameState({ error: '', success: 'Username updated successfully.', saving: false });
  }

  async function handleUseIdenticon() {
    setAvatarState({ error: '', success: '', saving: true });
    const { error } = await updateProfile({ avatar_url: null });
    if (error) {
      setAvatarState({ error: error.message || 'Unable to update profile picture.', success: '', saving: false });
      return;
    }
    setAvatarState({ error: '', success: 'Switched to identicon.', saving: false });
  }

  async function handlePhotoUpload(file) {
    setAvatarState({ error: '', success: '', saving: true });
    const result = await uploadProfilePhoto(file, updateProfile);
    if (result.error) {
      setAvatarState({
        error: result.error.message || 'Unable to upload profile photo.',
        success: '',
        saving: false,
      });
      return result;
    }
    setAvatarState({ error: '', success: 'Profile photo updated.', saving: false });
    return result;
  }

  async function handlePhotoInputChange(event) {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    await handlePhotoUpload(file);
  }

  async function handlePasswordSave() {
    if (!password || password.length < 6) {
      setPasswordState({ error: 'Password must be at least 6 characters.', success: '', saving: false });
      return;
    }

    if (password !== passwordConfirm) {
      setPasswordState({ error: 'Passwords do not match.', success: '', saving: false });
      return;
    }

    setPasswordState({ error: '', success: '', saving: true });
    const { error } = await updatePassword(password);

    if (error) {
      setPasswordState({ error: error.message || 'Unable to update password.', success: '', saving: false });
      return;
    }

    setPassword('');
    setPasswordConfirm('');
    setPasswordState({ error: '', success: 'Password updated successfully.', saving: false });
  }

  async function handleGenerateRecoveryCode() {
    setRecoveryState({ error: '', success: '', code: '', saving: true });
    const { data, error } = await generateRecoveryCode();
    if (error || !data?.recovery_code) {
      setRecoveryState({
        error: error?.message || 'Could not generate recovery code.',
        success: '',
        code: '',
        saving: false,
      });
      return;
    }
    setRecoveryState({
      error: '',
      success: 'Save this recovery code somewhere safe. It will only be shown once.',
      code: data.recovery_code,
      saving: false,
    });
  }

  async function handleCopyRecoveryCode() {
    if (!recoveryState.code) return;
    try {
      await navigator.clipboard.writeText(recoveryState.code);
      setRecoveryState((prev) => ({ ...prev, success: 'Recovery code copied to clipboard.' }));
    } catch {
      setRecoveryState((prev) => ({ ...prev, error: 'Could not copy automatically. Please copy it manually.' }));
    }
  }

  async function handleExport() {
    setDataState({ error: '', success: '', working: true });
    try {
      const range = resolveExportRange(exportMode, {
        month: exportMonth,
        fromMonth: exportFromMonth,
        toMonth: exportToMonth,
        year: exportYear,
        from: exportFromDate,
        to: exportToDate,
      });
      const { count } = await exportAllData(range);
      setDataState({
        error: '',
        success: `Export downloaded (${count} ${count === 1 ? 'post' : 'posts'}).`,
        working: false,
      });
    } catch (error) {
      setDataState({ error: error.message || 'Export failed.', success: '', working: false });
    }
  }

  async function handleImport() {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = '.json';
    input.onchange = async (event) => {
      const file = event.target.files?.[0];
      if (!file) return;

      setDataState({ error: '', success: '', working: true });
      try {
        const result = await importData(file);
        const imported = result?.imported;
        const summary = imported
          ? `Imported ${imported.posts} posts, ${imported.spaces} spaces, and ${imported.tags} tags.`
          : 'Data imported successfully.';
        setDataState({ error: '', success: summary, working: false });
        window.dispatchEvent(new Event('arkive:sidebar-refresh'));
      } catch (error) {
        setDataState({ error: `Import failed: ${error.message}`, success: '', working: false });
      }
    };
    input.click();
  }

  async function handleDeleteAccount() {
    if (!deleteMatches) {
      setDeleteState({ error: 'Type your username exactly to continue.', saving: false });
      return;
    }

    setDeleteState({ error: '', saving: true });
    const { error } = await deleteAccount();

    if (error) {
      setDeleteState({
        error: error.message || 'Unable to delete account.',
        saving: false,
      });
    }
  }

  const exportYears = Array.from({ length: 12 }, (_, i) => String(now.getFullYear() - 8 + i));

  return (
    <SettingsShell title="Profile">
      <section className="settings-card">
        <h2 className="settings-card-title">Profile Picture</h2>
        <div className="settings-avatar-row">
          <button
            type="button"
            className="settings-avatar-btn"
            onClick={() => setShowAvatarPreview(true)}
            title="View profile picture"
            aria-label="View profile picture"
          >
            <Avatar
              avatarUrl={profile?.avatar_url}
              identiconValue={identiconSeed}
              size={64}
              alt="Profile picture"
            />
          </button>
          <div className="settings-avatar-info">
            <div className="settings-avatar-label">
              {profile?.avatar_url ? 'Custom profile picture' : 'Generated identicon'}
            </div>
            <div className="settings-avatar-actions">
              <input
                ref={avatarFileInputRef}
                type="file"
                accept={AVATAR_ACCEPT}
                className="sr-only"
                onChange={handlePhotoInputChange}
              />
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => avatarFileInputRef.current?.click()}
                disabled={avatarState.saving}
              >
                {avatarState.saving ? 'Saving...' : profile?.avatar_url ? 'Change photo' : 'Choose photo'}
              </button>
              <button
                type="button"
                className="btn btn-ghost"
                onClick={() => setShowAvatarPreview(true)}
              >
                View picture
              </button>
              {profile?.avatar_url && (
                <button
                  type="button"
                  className="btn btn-ghost"
                  onClick={handleUseIdenticon}
                  disabled={avatarState.saving}
                >
                  Use identicon
                </button>
              )}
            </div>
          </div>
        </div>
        {avatarState.error && <p className="settings-note error">{avatarState.error}</p>}
        {avatarState.success && <p className="settings-note success">{avatarState.success}</p>}
      </section>

      <section className="settings-card">
        <h2 className="settings-card-title">Account</h2>
        <div className="settings-form-grid">
          <div className="settings-field">
            <span className="settings-label">Username</span>
            <input value={username} onChange={(event) => setUsername(event.target.value)} />
          </div>
          <div className="settings-field">
            <span className="settings-label">Email</span>
            <input value={user?.email || ''} disabled />
          </div>
        </div>
        {usernameState.error && <p className="settings-note error">{usernameState.error}</p>}
        {usernameState.success && <p className="settings-note success">{usernameState.success}</p>}
        <div className="settings-inline-actions">
          <button className="btn btn-primary" onClick={handleUsernameSave} disabled={usernameState.saving}>
            {usernameState.saving ? 'Saving...' : 'Save'}
          </button>
        </div>
      </section>

      <section className="settings-card">
        <h2 className="settings-card-title">Password</h2>
        <div className="settings-form-grid">
          <div className="settings-field">
            <span className="settings-label">New Password</span>
            <input type="password" value={password} onChange={(event) => setPassword(event.target.value)} />
          </div>
          <div className="settings-field">
            <span className="settings-label">Confirm Password</span>
            <input type="password" value={passwordConfirm} onChange={(event) => setPasswordConfirm(event.target.value)} />
          </div>
        </div>
        {passwordState.error && <p className="settings-note error">{passwordState.error}</p>}
        {passwordState.success && <p className="settings-note success">{passwordState.success}</p>}
        <div className="settings-inline-actions">
          <button className="btn btn-primary" onClick={handlePasswordSave} disabled={passwordState.saving}>
            {passwordState.saving ? 'Updating...' : 'Update'}
          </button>
        </div>
      </section>

      <section className="settings-card">
        <h2 className="settings-card-title">Post Lock Recovery</h2>
        <p className="settings-note" style={{ marginTop: 0, marginBottom: 12 }}>
          {profile?.has_recovery_code
            ? 'A personal recovery code is active. You can also recover locked posts using your account password or Google verification.'
            : 'Generate a backup recovery code so you can unlock locked posts if you ever forget their passphrase.'}
        </p>

        {recoveryState.code && (
          <div className="settings-recovery-box">
            <code className="settings-recovery-code">{recoveryState.code}</code>
            <button type="button" className="btn btn-ghost" onClick={handleCopyRecoveryCode}>
              Copy
            </button>
          </div>
        )}

        {recoveryState.error && <p className="settings-note error">{recoveryState.error}</p>}
        {recoveryState.success && <p className="settings-note success">{recoveryState.success}</p>}

        <div className="settings-inline-actions">
          <button
            type="button"
            className="btn btn-ghost"
            onClick={handleGenerateRecoveryCode}
            disabled={recoveryState.saving}
          >
            {recoveryState.saving
              ? 'Generating...'
              : profile?.has_recovery_code
                ? 'Regenerate recovery code'
                : 'Generate recovery code'}
          </button>
        </div>
      </section>

      <section className="settings-card">
        <h2 className="settings-card-title">Data</h2>

        <div className="settings-export-panel">
          <div className="settings-form-grid">
            <label className="settings-field">
              <span className="settings-label">Export range</span>
              <select value={exportMode} onChange={(e) => { setExportMode(e.target.value); setDataState({ error: '', success: '', working: false }); }}>
                <option value="all">All data</option>
                <option value="week">Last 7 days (1 week)</option>
                <option value="last30">Last 30 days (1 month)</option>
                <option value="single-month">Single month</option>
                <option value="month-range">Range of months</option>
                <option value="year">Single year</option>
                <option value="custom">Custom date range</option>
              </select>
            </label>

            {exportMode === 'single-month' && (
              <label className="settings-field">
                <span className="settings-label">Month</span>
                <input type="month" value={exportMonth} onChange={(e) => setExportMonth(e.target.value)} />
              </label>
            )}

            {exportMode === 'year' && (
              <label className="settings-field">
                <span className="settings-label">Year</span>
                <select value={exportYear} onChange={(e) => setExportYear(e.target.value)}>
                  {exportYears.map((y) => (
                    <option key={y} value={y}>{y}</option>
                  ))}
                </select>
              </label>
            )}
          </div>

          {exportMode === 'month-range' && (
            <div className="settings-form-grid" style={{ marginTop: 12 }}>
              <label className="settings-field">
                <span className="settings-label">From month</span>
                <input type="month" value={exportFromMonth} onChange={(e) => setExportFromMonth(e.target.value)} />
              </label>
              <label className="settings-field">
                <span className="settings-label">To month</span>
                <input type="month" value={exportToMonth} onChange={(e) => setExportToMonth(e.target.value)} />
              </label>
            </div>
          )}

          {exportMode === 'custom' && (
            <div className="settings-form-grid" style={{ marginTop: 12 }}>
              <label className="settings-field">
                <span className="settings-label">From date</span>
                <input type="date" value={exportFromDate} onChange={(e) => setExportFromDate(e.target.value)} />
              </label>
              <label className="settings-field">
                <span className="settings-label">To date</span>
                <input type="date" value={exportToDate} onChange={(e) => setExportToDate(e.target.value)} />
              </label>
            </div>
          )}
        </div>

        <div className="settings-tools">
          <button className="btn btn-ghost" onClick={handleExport} disabled={dataState.working}>
            {dataState.working ? 'Working...' : 'Export'}
          </button>
          <button className="btn btn-ghost" onClick={handleImport} disabled={dataState.working}>Import</button>
          <button className="btn btn-danger" onClick={signOut}>Sign out</button>
        </div>
        {dataState.error && <p className="settings-note error">{dataState.error}</p>}
        {dataState.success && <p className="settings-note success">{dataState.success}</p>}
      </section>

      <section className="settings-card settings-danger-card">
        <h2 className="settings-card-title">Danger</h2>
        <div className="settings-danger-body">
          <p className="settings-note">
            Delete your account and all of your owned data permanently. This cannot be undone.
          </p>

          {!showDeleteConfirm ? (
            <div className="settings-inline-actions">
              <button className="btn btn-danger" onClick={() => setShowDeleteConfirm(true)}>
                Delete account
              </button>
            </div>
          ) : (
            <div className="settings-danger-confirm">
              <div className="settings-field">
                <span className="settings-label">Type your username to confirm</span>
                <input
                  value={deleteInput}
                  onChange={(event) => setDeleteInput(event.target.value)}
                  placeholder={currentUsername}
                />
              </div>

              {deleteState.error && <p className="settings-note error">{deleteState.error}</p>}

              <div className="settings-danger-actions">
                <button
                  className="btn btn-danger"
                  onClick={handleDeleteAccount}
                  disabled={deleteState.saving || !deleteMatches}
                >
                  {deleteState.saving ? 'Deleting...' : 'Delete permanently'}
                </button>
                <button
                  className="btn btn-ghost"
                  onClick={() => {
                    setShowDeleteConfirm(false);
                    setDeleteInput('');
                    setDeleteState({ error: '', saving: false });
                  }}
                >
                  Cancel
                </button>
              </div>
            </div>
          )}
        </div>
      </section>
      {showAvatarPreview && (
        <AvatarPreviewModal
          avatarUrl={profile?.avatar_url}
          identiconValue={identiconSeed}
          title={profile?.display_name || currentUsername}
          subtitle={`@${currentUsername}`}
          onUploadPhoto={handlePhotoUpload}
          onUseIdenticon={profile?.avatar_url ? handleUseIdenticon : undefined}
          usingIdenticonSaving={avatarState.saving}
          onClose={() => setShowAvatarPreview(false)}
        />
      )}
    </SettingsShell>
  );
}
