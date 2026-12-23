import { useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import Avatar from './Avatar';
import './ProfileMenu.css';

export default function ProfileMenu({ onClose }) {
  const navigate = useNavigate();
  const location = useLocation();
  const { user, profile, lockApp, signOut } = useAuth();

  const currentUsername =
    profile?.username ||
    profile?.display_name ||
    user?.email?.split('@')[0] ||
    'user';
  const identiconSeed = profile?.id || user?.id || profile?.username || 'default';

  function openPage(path) {
    navigate(path);
    onClose?.();
  }

  function isActiveRoute(path) {
    return location.pathname === path;
  }

  async function handleSignOut() {
    await signOut();
    onClose?.();
  }

  function handleLockApp() {
    lockApp();
    onClose?.();
  }

  return (
    <div className="profile-menu">
      <div
        className="profile-menu-profile"
        role="button"
        tabIndex={0}
        onClick={() => openPage('/settings/profile')}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            openPage('/settings/profile');
          }
        }}
        style={{ cursor: 'pointer' }}
        title="Open Profile settings"
      >
        <div className="profile-menu-avatar-btn" aria-hidden="true">
          <Avatar
            avatarUrl={profile?.avatar_url}
            identiconValue={identiconSeed}
            size={36}
            alt="Profile picture"
          />
        </div>
        <div className="profile-menu-identity">
          <div className="profile-menu-username">{currentUsername}</div>
        </div>
      </div>

      <div className="profile-menu-sep" />

      <button type="button" className={`profile-menu-item ${isActiveRoute('/settings/profile') ? 'active' : ''}`} onClick={() => openPage('/settings/profile')}>
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M20 21a8 8 0 0 0-16 0"/><circle cx="12" cy="7" r="4"/></svg>
        Profile
      </button>
      <button type="button" className={`profile-menu-item ${isActiveRoute('/settings/people') ? 'active' : ''}`} onClick={() => openPage('/settings/people')}>
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75"/></svg>
        People
      </button>
      <button type="button" className={`profile-menu-item ${isActiveRoute('/settings/spaces') ? 'active' : ''}`} onClick={() => openPage('/settings/spaces')}>
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z"/></svg>
        Spaces
      </button>
      <button type="button" className={`profile-menu-item ${isActiveRoute('/settings/tags') ? 'active' : ''}`} onClick={() => openPage('/settings/tags')}>
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M20.59 13.41l-7.17 7.17a2 2 0 0 1-2.83 0L2 12V2h10l8.59 8.59a2 2 0 0 1 0 2.82z"/><line x1="7" y1="7" x2="7.01" y2="7"/></svg>
        Tags
      </button>
      <button type="button" className={`profile-menu-item ${isActiveRoute('/trash') ? 'active' : ''}`} onClick={() => openPage('/trash')}>
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/><path d="M10 11v6"/><path d="M14 11v6"/></svg>
        Trash
      </button>

      <div className="profile-menu-sep" />

      {profile?.has_app_pin && (
        <button type="button" className="profile-menu-item" onClick={handleLockApp}>
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><rect x="3" y="11" width="18" height="11" rx="2" ry="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/></svg>
          Lock app
        </button>
      )}
      <button type="button" className="profile-menu-item" onClick={handleSignOut} style={{ color: 'var(--danger)' }}>
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9"/></svg>
        Sign out
      </button>
    </div>
  );
}
