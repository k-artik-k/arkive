import { useEffect, useRef, useState } from 'react';
import { useAuth } from '../contexts/AuthContext';
import { apiExportData, apiGetActivityLogs, apiGetSpaces } from '../api';
import { AVATAR_ACCEPT, uploadProfilePhoto } from '../utils/avatarUpload';
import { buildYearOptions } from '../utils/dateHelpers';
import {
  exportAllData,
  exportMarkdownData,
  exportPrintableHtml,
  importData,
  importMarkdownDiary,
  resolveExportRange,
} from '../utils/exportImport';
import {
  ACCENT_PRESETS,
  DEFAULT_PREFERENCES,
  applyPreferencesToDocument,
  mergePreferences,
  THEME_OPTIONS,
} from '../utils/preferences';
import {
  getPersonalModelSummary,
  resetPersonalModel,
  trainFromEntriesBatch,
} from '../utils/suggestions';
import Avatar from '../components/Avatar';
import AvatarPreviewModal from '../components/AvatarPreviewModal';
import ConfirmDialog from '../components/ConfirmDialog';
import SettingsShell from '../components/SettingsShell';
import ThemedDatePicker from '../components/ThemedDatePicker';
import ThemedSelect from '../components/ThemedSelect';

export default function SettingsProfile() {
  const {
    user,
    profile,
    updateProfile,
    updateUsername,
    updatePassword,
    setAppPin,
    lockApp,
    signOutAllDevices,
    generateRecoveryCode,
    deleteAccount,
    signOut,
  } = useAuth();

  const [username, setUsername] = useState('');
  const [activeTab, setActiveTab] = useState('profile'); // 'profile' | 'security' | 'data'
  const [confirmRegenerateRecovery, setConfirmRegenerateRecovery] = useState(false);
  const [usernameState, setUsernameState] = useState({ error: '', success: '', saving: false });
  const [avatarState, setAvatarState] = useState({ error: '', success: '', saving: false });
  const [showAvatarPreview, setShowAvatarPreview] = useState(false);
  const avatarFileInputRef = useRef(null);

  const [appearanceState, setAppearanceState] = useState({ error: '', success: '', saving: false });
  const [customAccentPreview, setCustomAccentPreview] = useState('');
  const accentTimerRef = useRef(null);

  // Customizable reminder state
  const [remEnabled, setRemEnabled] = useState(false);
  const [remTime, setRemTime] = useState('22:00');
  const [remPhrase, setRemPhrase] = useState(DEFAULT_PREFERENCES.reminder.phrase);
  const [remSkipPosted, setRemSkipPosted] = useState(true);
  const [remBrowserNotif, setRemBrowserNotif] = useState(false);
  const [remState, setRemState] = useState({ error: '', success: '', saving: false });

  // App PIN & Sessions state
  const [pinInput, setPinInput] = useState('');
  const [pinConfirm, setPinConfirm] = useState('');
  const [currentPinOrPass, setCurrentPinOrPass] = useState('');
  const [pinState, setPinState] = useState({ error: '', success: '', saving: false });
  const [sessionState, setSessionState] = useState({ error: '', success: '', saving: false });
  const [activityOpen, setActivityOpen] = useState(false);
  const [activityLogs, setActivityLogs] = useState([]);
  const [activityLoading, setActivityLoading] = useState(false);

  const [currentPassword, setCurrentPassword] = useState('');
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
  const [importSpaceTarget, setImportSpaceTarget] = useState('__keep__');
  const [ownedSpaces, setOwnedSpaces] = useState([]);
  const [dataState, setDataState] = useState({ error: '', success: '', working: false });
  const [modelSummary, setModelSummary] = useState(() => getPersonalModelSummary(user?.id));
  const [modelState, setModelState] = useState({ error: '', success: '', working: false });

  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [deleteInput, setDeleteInput] = useState('');
  const [deleteState, setDeleteState] = useState({ error: '', saving: false });

  const currentUsername =
    profile?.username ||
    profile?.display_name ||
    user?.email?.split('@')[0] ||
    'user';
  const identiconSeed = profile?.id || user?.id || profile?.username || 'default';
  const prefs = mergePreferences(profile?.preferences);

  useEffect(() => {
    setUsername(currentUsername);
  }, [currentUsername]);

  useEffect(() => {
    const r = mergePreferences(profile?.preferences).reminder;
    setRemEnabled(r.enabled);
    setRemTime(r.time);
    setRemPhrase(r.phrase);
    setRemSkipPosted(r.skipIfPostedToday);
    setRemBrowserNotif(r.browserNotifications);
  }, [profile?.preferences]);

  useEffect(() => {
    setCustomAccentPreview(prefs.accentColor || DEFAULT_PREFERENCES.accentColor);
  }, [prefs.accentColor]);

  useEffect(() => () => clearTimeout(accentTimerRef.current), []);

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

  async function handlePreferencePatch(patch, setStatusFn = setAppearanceState, okMessage = 'Preferences saved.') {
    setStatusFn({ error: '', success: '', saving: true });
    const { error } = await updateProfile({ preferences: patch });
    if (error) {
      setStatusFn({ error: error.message || 'Unable to save preferences.', success: '', saving: false });
      return false;
    }
    setStatusFn({ error: '', success: okMessage, saving: false });
    return true;
  }

  async function handleBrowserNotifToggle(checked) {
    if (checked && typeof window !== 'undefined' && 'Notification' in window) {
      if (Notification.permission === 'default') {
        try {
          const res = await Notification.requestPermission();
          if (res !== 'granted') {
            setRemState({
              error: 'Notification permission was not granted. The in-app reminder banner will still work.',
              success: '',
              saving: false,
            });
            setRemBrowserNotif(false);
            return;
          }
        } catch {
          setRemBrowserNotif(false);
          return;
        }
      } else if (Notification.permission === 'denied') {
        setRemState({
          error: 'Browser notifications are blocked for this site. Enable them in browser settings or use the in-app banner.',
          success: '',
          saving: false,
        });
        setRemBrowserNotif(false);
        return;
      }
    }
    setRemBrowserNotif(checked);
  }

  async function handleSaveReminder() {
    const cleanedPhrase = remPhrase.trim() || DEFAULT_PREFERENCES.reminder.phrase;
    setRemPhrase(cleanedPhrase);
    const saved = await handlePreferencePatch(
      {
        reminder: {
          enabled: remEnabled,
          time: remTime || '22:00',
          phrase: cleanedPhrase,
          skipIfPostedToday: remSkipPosted,
          browserNotifications: remBrowserNotif,
        },
      },
      setRemState,
      remEnabled
        ? `Reminder saved for ${remTime || '22:00'}: "${cleanedPhrase}"`
        : 'Reminder preferences saved (disabled).'
    );
    if (saved) {
      if (profile?.id) {
        try {
          const today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
          localStorage.removeItem(`arkive_reminder_dismissed:${profile.id}:${today}`);
        } catch {
          // ignore
        }
      }
      window.dispatchEvent(new Event('arkive:reminder-updated'));
    }
  }

  function handleTestReminder() {
    const phrase = remPhrase.trim() || DEFAULT_PREFERENCES.reminder.phrase;
    if (typeof window !== 'undefined' && 'Notification' in window && Notification.permission === 'granted') {
      new Notification('arKive Reminder Preview', { body: phrase });
      setRemState({ error: '', success: `Sent preview notification: "${phrase}"`, saving: false });
      return;
    }
    setRemState({
      error: '',
      success: `Preview banner phrase: "${phrase}" (Enable browser notifications if you also want desktop popups.)`,
      saving: false,
    });
  }

  useEffect(() => {
    if (activeTab !== 'data') return;
    let cancelled = false;
    setModelSummary(getPersonalModelSummary(user?.id));
    apiGetSpaces()
      .then((res) => {
        if (!cancelled) setOwnedSpaces(res?.owned || []);
      })
      .catch(() => {
        if (!cancelled) setOwnedSpaces([]);
      });
    return () => {
      cancelled = true;
    };
  }, [activeTab, user?.id]);

  const isLockConfigured = Boolean(profile?.has_app_pin);

  async function handleSavePin(e) {
    e.preventDefault();
    const trimmed = pinInput.trim();
    if (!trimmed || trimmed.length < 4 || trimmed.length > 12 || /\s/.test(trimmed)) {
      setPinState({ error: 'PIN must be 4 to 12 characters with no spaces.', success: '', saving: false });
      return;
    }
    if (trimmed !== pinConfirm.trim()) {
      setPinState({ error: 'PIN and confirm PIN do not match.', success: '', saving: false });
      return;
    }
    setPinState({ error: '', success: '', saving: true });
    const payload = { pin: trimmed };
    if (profile?.has_app_pin) {
      payload.current_pin = currentPinOrPass;
      payload.password = currentPinOrPass;
    }
    const { error } = await setAppPin(payload);
    if (error) {
      setPinState({ error: error.message || 'Unable to set PIN.', success: '', saving: false });
      return;
    }
    setPinInput('');
    setPinConfirm('');
    setCurrentPinOrPass('');
    setPinState({ error: '', success: 'App Lock PIN saved.', saving: false });
  }

  async function handleRemovePin() {
    if (!currentPinOrPass.trim()) {
      setPinState({ error: 'Enter your current PIN (or account password) above to remove the lock.', success: '', saving: false });
      return;
    }
    setPinState({ error: '', success: '', saving: true });
    const { error } = await setAppPin({
      pin: '',
      current_pin: currentPinOrPass,
      password: currentPinOrPass,
    });
    if (error) {
      setPinState({ error: error.message || 'Unable to remove PIN.', success: '', saving: false });
      return;
    }
    setPinInput('');
    setPinConfirm('');
    setCurrentPinOrPass('');
    setPinState({ error: '', success: 'App Lock PIN removed.', saving: false });
  }

  async function handleSignOutOtherDevices() {
    setSessionState({ error: '', success: '', saving: true });
    const { error } = await signOutAllDevices({ includeCurrent: false });
    if (error) {
      setSessionState({ error: error.message || 'Could not revoke other sessions.', success: '', saving: false });
      return;
    }
    setSessionState({
      error: '',
      success: 'All other browsers and devices have been signed out. This session remains active.',
      saving: false,
    });
    if (activityOpen) loadActivity();
  }

  async function loadActivity() {
    setActivityLoading(true);
    try {
      const res = await apiGetActivityLogs();
      setActivityLogs(res.logs || []);
    } catch {
      setActivityLogs([]);
    } finally {
      setActivityLoading(false);
    }
  }

  function handleToggleActivity() {
    const next = !activityOpen;
    setActivityOpen(next);
    if (next) loadActivity();
  }

  async function handlePasswordSave() {
    if (profile?.has_password && !currentPassword) {
      setPasswordState({ error: 'Enter your current password.', success: '', saving: false });
      return;
    }

    if (!password || password.length < 6) {
      setPasswordState({ error: 'Password must be at least 6 characters.', success: '', saving: false });
      return;
    }

    if (password !== passwordConfirm) {
      setPasswordState({ error: 'Passwords do not match.', success: '', saving: false });
      return;
    }

    setPasswordState({ error: '', success: '', saving: true });
    const { error } = await updatePassword(password, currentPassword);

    if (error) {
      setPasswordState({ error: error.message || 'Unable to update password.', success: '', saving: false });
      return;
    }

    setCurrentPassword('');
    setPassword('');
    setPasswordConfirm('');
    setPasswordState({
      error: '',
      success: profile?.has_password
        ? 'Password updated cleanly (other sessions signed out).'
        : 'Password set successfully.',
      saving: false,
    });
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

  function buildRangeOrThrow() {
    return resolveExportRange(exportMode, {
      month: exportMonth,
      fromMonth: exportFromMonth,
      toMonth: exportToMonth,
      year: exportYear,
      from: exportFromDate,
      to: exportToDate,
    });
  }

  async function handleExportJson() {
    setDataState({ error: '', success: '', working: true });
    try {
      const range = buildRangeOrThrow();
      const { count } = await exportAllData(range);
      setDataState({
        error: '',
        success: `JSON export downloaded (${count} ${count === 1 ? 'post' : 'posts'}).`,
        working: false,
      });
    } catch (error) {
      setDataState({ error: error.message || 'Export failed.', success: '', working: false });
    }
  }

  async function handleExportMarkdown() {
    setDataState({ error: '', success: '', working: true });
    try {
      const range = buildRangeOrThrow();
      const { count } = await exportMarkdownData(range);
      setDataState({
        error: '',
        success: `Markdown export downloaded (${count} ${count === 1 ? 'entry' : 'entries'}).`,
        working: false,
      });
    } catch (error) {
      setDataState({ error: error.message || 'Markdown export failed.', success: '', working: false });
    }
  }

  async function handleExportPrintable() {
    setDataState({ error: '', success: '', working: true });
    try {
      const range = buildRangeOrThrow();
      const { count } = await exportPrintableHtml(range);
      setDataState({
        error: '',
        success: `Prepared printable view (${count} ${count === 1 ? 'entry' : 'entries'}). Use browser Print -> Save as PDF.`,
        working: false,
      });
    } catch (error) {
      setDataState({ error: error.message || 'Printable export failed.', success: '', working: false });
    }
  }

  function resolveImportOptions() {
    if (importSpaceTarget === '__private__') return { forcePrivate: true };
    if (importSpaceTarget === '__keep__') return {};
    return { targetSpaceName: importSpaceTarget };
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
        const result = await importData(file, resolveImportOptions());
        const imported = result?.imported;
        const skipped = result?.skipped;
        const summary = imported
          ? `Imported ${imported.posts} posts${skipped?.posts ? ` (skipped ${skipped.posts} duplicate${skipped.posts === 1 ? '' : 's'})` : ''}, ${imported.spaces} spaces, and ${imported.tags} tags.`
          : 'Data imported successfully.';
        setDataState({ error: '', success: summary, working: false });
        window.dispatchEvent(new Event('arkive:sidebar-refresh'));
      } catch (error) {
        setDataState({ error: `Import failed: ${error.message}`, success: '', working: false });
      }
    };
    input.click();
  }

  async function handleImportMarkdown() {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = '.md,.txt,text/markdown,text/plain';
    input.onchange = async (event) => {
      const file = event.target.files?.[0];
      if (!file) return;

      setDataState({ error: '', success: '', working: true });
      try {
        const opts = importSpaceTarget === '__keep__' ? { forcePrivate: true } : resolveImportOptions();
        const result = await importMarkdownDiary(file, opts);
        const imported = result?.imported;
        const skipped = result?.skipped;
        const summary = imported
          ? `Imported ${imported.posts} Markdown entries${skipped?.posts ? ` (skipped ${skipped.posts} duplicate${skipped.posts === 1 ? '' : 's'})` : ''}.`
          : 'Markdown diary imported successfully.';
        setDataState({ error: '', success: summary, working: false });
        window.dispatchEvent(new Event('arkive:sidebar-refresh'));
      } catch (error) {
        setDataState({ error: `Markdown import failed: ${error.message}`, success: '', working: false });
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

  const exportYears = buildYearOptions(1970, now.getFullYear()).map((y) => String(y));

  const profileTabs = [
    { id: 'profile', label: 'Profile & Appearance' },
    { id: 'security', label: 'Security & Recovery' },
    { id: 'data', label: 'Reminders & Data' },
  ];

  function handleTabKeyDown(e, index) {
    if (e.key === 'ArrowRight') {
      e.preventDefault();
      setActiveTab(profileTabs[(index + 1) % profileTabs.length].id);
    } else if (e.key === 'ArrowLeft') {
      e.preventDefault();
      setActiveTab(profileTabs[(index - 1 + profileTabs.length) % profileTabs.length].id);
    }
  }

  async function handleTrainSuggestionModel() {
    if (!user?.id) return;
    setModelState({ error: '', success: '', working: true });
    try {
      const exported = await apiExportData();
      const { trainedCount, skippedCount } = trainFromEntriesBatch(user.id, exported?.posts || []);
      setModelSummary(getPersonalModelSummary(user.id));
      setModelState({
        error: '',
        success:
          trainedCount > 0
            ? `Trained locally on ${trainedCount} new ${trainedCount === 1 ? 'entry' : 'entries'}${skippedCount ? ` (${skippedCount} skipped or already seen)` : ''}. Only anonymous weights are stored.`
            : 'No new eligible entries to learn from right now.',
        working: false,
      });
    } catch (err) {
      setModelState({ error: err?.message || 'Unable to train local suggestion model.', success: '', working: false });
    }
  }

  function handleResetSuggestionModel() {
    resetPersonalModel(user?.id);
    setModelSummary(getPersonalModelSummary(user?.id));
    setModelState({ error: '', success: 'Personal suggestion weights cleared from this browser.', working: false });
  }

  return (
    <SettingsShell title="Profile">
      <div className="settings-tabs" role="tablist" aria-label="Profile settings sections">
        {profileTabs.map((tab, index) => (
          <button
            key={tab.id}
            type="button"
            role="tab"
            id={`profile-tab-${tab.id}`}
            aria-selected={activeTab === tab.id}
            tabIndex={activeTab === tab.id ? 0 : -1}
            className={`settings-tab ${activeTab === tab.id ? 'active' : ''}`}
            onClick={() => setActiveTab(tab.id)}
            onKeyDown={(e) => handleTabKeyDown(e, index)}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {activeTab === 'profile' && (
      <>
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
                aria-label="Upload profile picture"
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
          <label className="settings-field" htmlFor="profile-username">
            <span className="settings-label">Username</span>
            <input
              id="profile-username"
              value={username}
              onChange={(event) => setUsername(event.target.value)}
            />
          </label>
          <label className="settings-field" htmlFor="profile-email">
            <span className="settings-label">Email</span>
            <input id="profile-email" value={user?.email || ''} disabled />
          </label>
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
        <h2 className="settings-card-title">Appearance, Theme &amp; Accent</h2>
        <p className="settings-note" style={{ marginTop: 0, marginBottom: 14 }}>
          Synced across all your signed-in browsers and devices.
        </p>

        <div className="settings-field" style={{ marginBottom: 16 }}>
          <span className="settings-label">Color theme</span>
          <div className="settings-theme-grid" role="radiogroup" aria-label="Color theme">
            {THEME_OPTIONS.map((themeOpt) => {
              const selected = prefs.theme === themeOpt.id;
              return (
                <button
                  key={themeOpt.id}
                  type="button"
                  role="radio"
                  aria-checked={selected}
                  disabled={appearanceState.saving}
                  className={`settings-theme-card ${selected ? 'active' : ''}`}
                  onClick={() => handlePreferencePatch({ theme: themeOpt.id }, setAppearanceState, `${themeOpt.label} theme applied.`)}
                >
                  <span className="settings-theme-swatches" aria-hidden="true">
                    {themeOpt.swatches.map((hex) => (
                      <span
                        key={hex}
                        className="settings-theme-swatch-chip"
                        style={{ backgroundColor: hex }}
                      />
                    ))}
                  </span>
                  <span className="settings-theme-name">{themeOpt.label}</span>
                  <span className="settings-theme-desc">{themeOpt.description}</span>
                </button>
              );
            })}
          </div>
        </div>

        <div className="settings-accent-block">
          <span className="settings-label">Accent color</span>
          <div className="settings-accent-row" role="group" aria-label="Accent color">
            {ACCENT_PRESETS.map((preset) => {
              const selected = (prefs.accentColor || '').toLowerCase() === preset.value;
              return (
                <button
                  key={preset.value}
                  type="button"
                  className={`settings-accent-swatch ${selected ? 'active' : ''}`}
                  style={{ backgroundColor: preset.value }}
                  aria-label={`${preset.label} accent color`}
                  aria-pressed={selected}
                  disabled={appearanceState.saving}
                  title={preset.label}
                  onClick={() => handlePreferencePatch({ accentColor: preset.value }, setAppearanceState, `${preset.label} accent applied.`)}
                >
                  {selected && (
                    <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3">
                      <polyline points="20 6 9 17 4 12" />
                    </svg>
                  )}
                </button>
              );
            })}
            <label className="settings-accent-custom">
              <input
                type="color"
                aria-label="Custom accent color"
                value={customAccentPreview || prefs.accentColor || DEFAULT_PREFERENCES.accentColor}
                onChange={(e) => {
                  const nextHex = e.target.value;
                  setCustomAccentPreview(nextHex);
                  applyPreferencesToDocument({ ...prefs, accentColor: nextHex });
                  clearTimeout(accentTimerRef.current);
                  accentTimerRef.current = setTimeout(() => {
                    handlePreferencePatch({ accentColor: nextHex }, setAppearanceState, 'Custom accent applied.');
                  }, 240);
                }}
              />
              <span>Custom</span>
            </label>
            {prefs.accentColor !== DEFAULT_PREFERENCES.accentColor && (
              <button
                type="button"
                className="btn btn-ghost"
                disabled={appearanceState.saving}
                onClick={() => handlePreferencePatch({ accentColor: DEFAULT_PREFERENCES.accentColor }, setAppearanceState, 'Reset to default Terracotta accent.')}
              >
                Reset
              </button>
            )}
          </div>
        </div>

        <div className="settings-form-grid">
          <div className="settings-field">
            <span className="settings-label">Reading font</span>
            <ThemedSelect
              value={prefs.readingFont}
              disabled={appearanceState.saving}
              ariaLabel="Reading font"
              onChange={(nextVal) => handlePreferencePatch({ readingFont: nextVal }, setAppearanceState, 'Reading font updated.')}
              options={[
                { value: 'sans', label: 'Sans-serif (IBM Plex)' },
                { value: 'serif', label: 'Serif (Georgia Book)' },
                { value: 'mono', label: 'Monospace (Typewriter)' },
              ]}
            />
          </div>
          <div className="settings-field">
            <span className="settings-label">Reading width</span>
            <ThemedSelect
              value={prefs.readingWidth}
              disabled={appearanceState.saving}
              ariaLabel="Reading width"
              onChange={(nextVal) => handlePreferencePatch({ readingWidth: nextVal }, setAppearanceState, 'Reading width updated.')}
              options={[
                { value: 'standard', label: 'Standard (860px)' },
                { value: 'wide', label: 'Wide (1120px)' },
              ]}
            />
          </div>
        </div>
        {appearanceState.error && <p className="settings-note error">{appearanceState.error}</p>}
        {appearanceState.success && <p className="settings-note success">{appearanceState.success}</p>}
      </section>
      </>
      )}

      {activeTab === 'data' && (
      <section className="settings-card">
        <h2 className="settings-card-title">Daily Writing Reminder</h2>
        <p className="settings-note" style={{ marginTop: 0, marginBottom: 12 }}>
          Customize your own reminder words and schedule. When active, arKive nudges you in the app (and via browser notification if allowed) if you haven&apos;t written yet.
        </p>

        <label className="settings-check-row" style={{ marginTop: 0, marginBottom: 14 }}>
          <input
            type="checkbox"
            checked={remEnabled}
            onChange={(e) => setRemEnabled(e.target.checked)}
          />
          <span>Enable daily reminder</span>
        </label>

        <div className="settings-form-grid">
          <label className="settings-field">
            <span className="settings-label">Custom reminder words / phrase</span>
            <input
              type="text"
              maxLength={120}
              value={remPhrase}
              onChange={(e) => setRemPhrase(e.target.value)}
              placeholder="diary rayu bro"
            />
          </label>
          <label className="settings-field">
            <span className="settings-label">Daily reminder time</span>
            <ThemedDatePicker
              mode="time"
              value={remTime}
              onChange={setRemTime}
              placeholder="22:00"
              ariaLabel="Daily reminder time"
            />
          </label>
        </div>

        <label className="settings-check-row">
          <input
            type="checkbox"
            checked={remSkipPosted}
            onChange={(e) => setRemSkipPosted(e.target.checked)}
          />
          <span>Skip reminder if I already created an entry today</span>
        </label>

        <label className="settings-check-row">
          <input
            type="checkbox"
            checked={remBrowserNotif}
            onChange={(e) => handleBrowserNotifToggle(e.target.checked)}
          />
          <span>Also show a desktop/browser notification when arKive is open</span>
        </label>

        {remState.error && <p className="settings-note error">{remState.error}</p>}
        {remState.success && <p className="settings-note success">{remState.success}</p>}

        <div className="settings-inline-actions">
          <button
            type="button"
            className="btn btn-primary"
            onClick={handleSaveReminder}
            disabled={remState.saving}
          >
            {remState.saving ? 'Saving...' : 'Save reminder'}
          </button>
          <button
            type="button"
            className="btn btn-ghost"
            onClick={handleTestReminder}
          >
            Preview phrase
          </button>
        </div>
      </section>
      )}

      {activeTab === 'security' && (
      <>
      <section className="settings-card">
        <h2 className="settings-card-title">App Lock PIN &amp; Sessions</h2>
        <div className="settings-badge-row">
          <span className={`settings-status-badge ${isLockConfigured ? 'active' : ''}`}>
            {profile?.has_app_pin ? 'App Lock PIN Active' : 'App Lock Off'}
          </span>
          {isLockConfigured && (
            <button type="button" className="btn btn-ghost" onClick={lockApp}>
              Lock now
            </button>
          )}
        </div>

        <form onSubmit={handleSavePin}>
          <div className="settings-form-grid">
            {profile?.has_app_pin && (
              <label className="settings-field">
                <span className="settings-label">Current PIN or account password</span>
                <input
                  type="password"
                  value={currentPinOrPass}
                  onChange={(e) => setCurrentPinOrPass(e.target.value)}
                  placeholder="Required to change or remove"
                />
              </label>
            )}
            <label className="settings-field">
              <span className="settings-label">{profile?.has_app_pin ? 'New PIN (4-12 chars)' : 'Set App PIN (4-12 chars)'}</span>
              <input
                type="password"
                inputMode="numeric"
                value={pinInput}
                onChange={(e) => setPinInput(e.target.value)}
                placeholder="e.g. 2580"
              />
            </label>
            <label className="settings-field">
              <span className="settings-label">Confirm PIN</span>
              <input
                type="password"
                inputMode="numeric"
                value={pinConfirm}
                onChange={(e) => setPinConfirm(e.target.value)}
                placeholder="Re-enter PIN"
              />
            </label>
            <div className="settings-field">
              <span className="settings-label">Auto-lock after inactivity</span>
              <ThemedSelect
                value={prefs.autoLockMinutes}
                ariaLabel="Auto-lock after inactivity"
                onChange={(nextVal) => handlePreferencePatch({ autoLockMinutes: Number(nextVal) }, setPinState, 'Auto-lock timer updated.')}
                options={[
                  { value: 0, label: 'Manual / on new tab only' },
                  { value: 1, label: '1 minute' },
                  { value: 5, label: '5 minutes' },
                  { value: 15, label: '15 minutes' },
                  { value: 30, label: '30 minutes' },
                ]}
              />
            </div>
          </div>
          {pinState.error && <p className="settings-note error">{pinState.error}</p>}
          {pinState.success && <p className="settings-note success">{pinState.success}</p>}
          <div className="settings-inline-actions">
            <button type="submit" className="btn btn-primary" disabled={pinState.saving}>
              {pinState.saving ? 'Saving...' : profile?.has_app_pin ? 'Update PIN' : 'Enable App Lock'}
            </button>
            {profile?.has_app_pin && (
              <button
                type="button"
                className="btn btn-ghost"
                onClick={handleRemovePin}
                disabled={pinState.saving}
              >
                Remove PIN
              </button>
            )}
          </div>
        </form>

        <div className="settings-inline-actions" style={{ marginTop: 18 }}>
          <button
            type="button"
            className="btn btn-ghost"
            onClick={handleSignOutOtherDevices}
            disabled={sessionState.saving}
          >
            {sessionState.saving ? 'Revoking...' : 'Sign out all other devices'}
          </button>
          <button
            type="button"
            className="btn btn-ghost"
            onClick={handleToggleActivity}
          >
            {activityOpen ? 'Hide security log' : 'View security log'}
          </button>
        </div>
        {sessionState.error && <p className="settings-note error">{sessionState.error}</p>}
        {sessionState.success && <p className="settings-note success">{sessionState.success}</p>}

        {activityOpen && (
          <div className="settings-activity-list">
            {activityLoading && <div className="settings-activity-row">Loading activity...</div>}
            {!activityLoading && activityLogs.length === 0 && (
              <div className="settings-activity-row">No recorded security activity yet.</div>
            )}
            {!activityLoading &&
              activityLogs.map((log) => (
                <div key={log.id} className="settings-activity-row">
                  <span className="settings-activity-action">{log.action.replace(/_/g, ' ')}</span>
                  <span className="settings-activity-detail">{log.detail}</span>
                  <span className="settings-activity-time">{new Date(log.created_at).toLocaleString()}</span>
                </div>
              ))}
          </div>
        )}
      </section>

      <section className="settings-card">
        <h2 className="settings-card-title">Password</h2>
        <div className="settings-form-grid">
          {profile?.has_password && (
            <label className="settings-field" htmlFor="profile-current-password">
              <span className="settings-label">Current Password</span>
              <input
                id="profile-current-password"
                type="password"
                value={currentPassword}
                onChange={(event) => setCurrentPassword(event.target.value)}
                placeholder="Required to update password"
              />
            </label>
          )}
          <label className="settings-field" htmlFor="profile-new-password">
            <span className="settings-label">New Password</span>
            <input
              id="profile-new-password"
              type="password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
            />
          </label>
          <label className="settings-field" htmlFor="profile-confirm-password">
            <span className="settings-label">Confirm Password</span>
            <input
              id="profile-confirm-password"
              type="password"
              value={passwordConfirm}
              onChange={(event) => setPasswordConfirm(event.target.value)}
            />
          </label>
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
            onClick={() => {
              if (profile?.has_recovery_code) {
                setConfirmRegenerateRecovery(true);
              } else {
                handleGenerateRecoveryCode();
              }
            }}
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
      </>
      )}

      {activeTab === 'data' && (
      <>
      <section className="settings-card">
        <h2 className="settings-card-title">Data &amp; Backups</h2>

        <div className="settings-export-panel">
          <div className="settings-form-grid">
            <div className="settings-field">
              <span className="settings-label">Export range</span>
              <ThemedSelect
                value={exportMode}
                ariaLabel="Export range"
                onChange={(nextVal) => {
                  setExportMode(nextVal);
                  setDataState({ error: '', success: '', working: false });
                }}
                options={[
                  { value: 'all', label: 'All data' },
                  { value: 'week', label: 'Last 7 days (1 week)' },
                  { value: 'last30', label: 'Last 30 days (1 month)' },
                  { value: 'single-month', label: 'Single month' },
                  { value: 'month-range', label: 'Range of months' },
                  { value: 'year', label: 'Single year' },
                  { value: 'custom', label: 'Custom date range' },
                ]}
              />
            </div>

            {exportMode === 'single-month' && (
              <div className="settings-field">
                <span className="settings-label">Month</span>
                <ThemedDatePicker
                  mode="month"
                  value={exportMonth}
                  onChange={setExportMonth}
                  placeholder="Select month"
                  disableFuture
                  ariaLabel="Export month"
                />
              </div>
            )}

            {exportMode === 'year' && (
              <div className="settings-field">
                <span className="settings-label">Year</span>
                <ThemedSelect
                  value={exportYear}
                  ariaLabel="Export year"
                  onChange={(nextVal) => setExportYear(nextVal)}
                  options={exportYears.map((y) => ({ value: String(y), label: String(y) }))}
                />
              </div>
            )}
          </div>

          {exportMode === 'month-range' && (
            <div className="settings-form-grid" style={{ marginTop: 12 }}>
              <label className="settings-field">
                <span className="settings-label">From month</span>
                <ThemedDatePicker
                  mode="month"
                  value={exportFromMonth}
                  onChange={setExportFromMonth}
                  placeholder="From month"
                  disableFuture
                  ariaLabel="From month"
                />
              </label>
              <label className="settings-field">
                <span className="settings-label">To month</span>
                <ThemedDatePicker
                  mode="month"
                  value={exportToMonth}
                  onChange={setExportToMonth}
                  placeholder="To month"
                  disableFuture
                  ariaLabel="To month"
                />
              </label>
            </div>
          )}

          {exportMode === 'custom' && (
            <div className="settings-form-grid" style={{ marginTop: 12 }}>
              <label className="settings-field">
                <span className="settings-label">From date</span>
                <ThemedDatePicker
                  mode="date"
                  value={exportFromDate}
                  onChange={setExportFromDate}
                  placeholder="Start date"
                  disableFuture
                  ariaLabel="Export start date"
                />
              </label>
              <label className="settings-field">
                <span className="settings-label">To date</span>
                <ThemedDatePicker
                  mode="date"
                  value={exportToDate}
                  onChange={setExportToDate}
                  placeholder="End date"
                  disableFuture
                  ariaLabel="Export end date"
                />
              </label>
            </div>
          )}
        </div>

        <div className="settings-form-grid" style={{ marginTop: 14 }}>
          <div className="settings-field">
            <span className="settings-label">Import target space</span>
            <ThemedSelect
              value={importSpaceTarget}
              ariaLabel="Import target space"
              onChange={(nextVal) => {
                setImportSpaceTarget(nextVal);
                setDataState({ error: '', success: '', working: false });
              }}
              options={[
                { value: '__keep__', label: 'Keep space from JSON file' },
                { value: '__private__', label: 'Private only (no space)' },
                ...ownedSpaces.map((sp) => ({ value: sp.name, label: sp.name })),
              ]}
            />
          </div>
        </div>

        <div className="settings-tools">
          <button className="btn btn-ghost" onClick={handleExportJson} disabled={dataState.working}>
            {dataState.working ? 'Working...' : 'Export JSON'}
          </button>
          <button className="btn btn-ghost" onClick={handleExportMarkdown} disabled={dataState.working}>
            Export Markdown (.md)
          </button>
          <button className="btn btn-ghost" onClick={handleExportPrintable} disabled={dataState.working}>
            Printable / PDF
          </button>
          <button className="btn btn-ghost" onClick={handleImport} disabled={dataState.working}>Import JSON</button>
          <button className="btn btn-ghost" onClick={handleImportMarkdown} disabled={dataState.working}>Import Markdown (.md)</button>
          <button className="btn btn-danger" onClick={signOut}>Sign out</button>
        </div>
        {dataState.error && <p className="settings-note error">{dataState.error}</p>}
        {dataState.success && <p className="settings-note success">{dataState.success}</p>}
      </section>

      <section className="settings-card">
        <h2 className="settings-card-title">Personal Suggestion Model</h2>
        <p className="settings-note" style={{ marginTop: 0, marginBottom: 12 }}>
          Learns your preferred title and subtitle styles on this device using a small local ranking model.
          Only anonymous hashed feature weights and counts are stored in this browser — no diary text leaves
          your device, and no external models or servers are used.
        </p>
        <p className="settings-note" style={{ marginTop: 0, marginBottom: 12 }}>
          {modelSummary.isActive
            ? `Trained on ${modelSummary.trainedEntries} ${modelSummary.trainedEntries === 1 ? 'entry' : 'entries'} · ${modelSummary.titleAccepted + modelSummary.subtitleAccepted} accepted picks${modelSummary.topTitleStyle ? ` · top style: ${modelSummary.topTitleStyle}` : ''}${modelSummary.avgTitleWords ? ` · avg title: ${modelSummary.avgTitleWords} words` : ''}.`
            : 'Not trained yet. Click Learn from my entries, or simply keep using suggestions and saving posts.'}
        </p>
        <div className="settings-inline-actions">
          <button
            type="button"
            className="btn btn-primary"
            onClick={handleTrainSuggestionModel}
            disabled={modelState.working}
          >
            {modelState.working ? 'Learning...' : 'Learn from my entries'}
          </button>
          <button
            type="button"
            className="btn btn-ghost"
            onClick={handleResetSuggestionModel}
            disabled={modelState.working || !modelSummary.isActive}
          >
            Reset model
          </button>
        </div>
        {modelState.error && <p className="settings-note error">{modelState.error}</p>}
        {modelState.success && <p className="settings-note success">{modelState.success}</p>}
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
              <label className="settings-field" htmlFor="profile-delete-confirm">
                <span className="settings-label">Type your username to confirm</span>
                <input
                  id="profile-delete-confirm"
                  value={deleteInput}
                  onChange={(event) => setDeleteInput(event.target.value)}
                  placeholder={currentUsername}
                />
              </label>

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
      </>
      )}
      {confirmRegenerateRecovery && (
        <ConfirmDialog
          title="Regenerate recovery code?"
          message="Your existing backup recovery code will stop working immediately once a new code is created."
          confirmText="Regenerate code"
          danger
          onConfirm={() => {
            setConfirmRegenerateRecovery(false);
            handleGenerateRecoveryCode();
          }}
          onCancel={() => setConfirmRegenerateRecovery(false)}
        />
      )}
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
