import { useState, useEffect, useCallback } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { apiCreateSpace, apiGetPeople, apiGetSpaces } from '../api';
import { useAuth } from '../contexts/AuthContext';
import Avatar from './Avatar';
import './Sidebar.css';

const DEFAULT_SPACE_ICON = '📁';

export default function Sidebar({
  collapsed,
  onToggle,
  isMobile = false,
  mobileOpen = false,
  onMobileClose,
}) {
  const navigate = useNavigate();
  const location = useLocation();
  const { user } = useAuth();
  const [ownedSpaces, setOwnedSpaces] = useState([]);
  const [sharedSpaces, setSharedSpaces] = useState([]);
  const [people, setPeople] = useState([]);
  const [showCreateSpace, setShowCreateSpace] = useState(false);
  const [newSpaceName, setNewSpaceName] = useState('');
  const [newSpaceIcon, setNewSpaceIcon] = useState(DEFAULT_SPACE_ICON);

  const loadSidebarData = useCallback(async () => {
    if (!user?.id) return;
    try {
      const [{ owned = [], shared = [] }, { people: peopleData = [] }] = await Promise.all([
        apiGetSpaces(),
        apiGetPeople(),
      ]);
      const visibleOwned = owned.filter((space) => space.show_in_menu);
      const visibleShared = shared.filter(
        (space) => !space.hidden && (space.show_in_menu || space.unread_count > 0)
      );
      setOwnedSpaces(visibleOwned);
      setSharedSpaces(visibleShared);
      setPeople(peopleData);
      const totalUnread = visibleShared.reduce((sum, space) => sum + Number(space.unread_count || 0), 0);
      window.dispatchEvent(new CustomEvent('arkive:unread-spaces', { detail: { totalUnread } }));
    } catch {
      // Non-fatal sidebar load error
    }
  }, [user?.id]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    loadSidebarData();

    function handleRefresh() {
      loadSidebarData();
    }

    function handleVisibility() {
      if (document.visibilityState === 'visible') {
        loadSidebarData();
      }
    }

    const pollTimer = window.setInterval(loadSidebarData, 45000);
    window.addEventListener('arkive:sidebar-refresh', handleRefresh);
    window.addEventListener('focus', handleRefresh);
    document.addEventListener('visibilitychange', handleVisibility);
    return () => {
      window.clearInterval(pollTimer);
      window.removeEventListener('arkive:sidebar-refresh', handleRefresh);
      window.removeEventListener('focus', handleRefresh);
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, [loadSidebarData]);

  function navigateTo(path) {
    navigate(path);
    if (isMobile) {
      onMobileClose?.();
    }
  }

  function isActive(path) {
    return location.pathname === path;
  }

  async function handleCreateSpace() {
    if (!newSpaceName.trim()) return;

    try {
      await apiCreateSpace({
        name: newSpaceName.trim(),
        icon: newSpaceIcon || DEFAULT_SPACE_ICON,
        show_in_menu: true,
      });
      setNewSpaceName('');
      setNewSpaceIcon(DEFAULT_SPACE_ICON);
      setShowCreateSpace(false);
      await loadSidebarData();
    } catch {
      // Space name validation handled silently here; full form is in Settings
    }
  }

  function handleToggle() {
    onToggle?.();
  }

  function renderSpaceItem(space, isShared = false) {
    const unreadCount = isShared ? Number(space.unread_count || 0) : 0;
    return (
      <button
        key={space.id}
        className={`sidebar-item ${isActive(`/space/${space.id}`) ? 'active' : ''} ${unreadCount > 0 ? 'has-unread' : ''}`}
        onClick={() => navigateTo(`/space/${space.id}`)}
        title={
          isShared
            ? `${space.name}${unreadCount > 0 ? ` (${unreadCount} new)` : ''} (shared with you)`
            : space.name
        }
      >
        <span className="sidebar-item-icon">
          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z" />
          </svg>
          {unreadCount > 0 && <span className="sidebar-item-unread-dot" aria-hidden="true" />}
        </span>
        <span className="sidebar-item-content">
          <span className="sidebar-item-label-group">
            <span className="sidebar-item-label">{space.name}</span>
            {unreadCount > 0 && (
              <span className="sidebar-item-unread-count" aria-label={`${unreadCount} unread`}>
                ({unreadCount})
              </span>
            )}
          </span>
          {isShared && <span className="sidebar-item-badge">shared</span>}
        </span>
      </button>
    );
  }

  function renderPersonItem(person) {
    const encodedUsername = encodeURIComponent(person.username);

    return (
      <button
        key={person.username}
        className={`sidebar-item ${isActive(`/people/${encodedUsername}`) ? 'active' : ''}`}
        onClick={() => navigateTo(`/people/${encodedUsername}`)}
        title={person.displayName || person.username}
      >
        <span className="sidebar-item-icon sidebar-person-icon">
          <span className="sidebar-person-avatar">
            <Avatar avatarUrl={person.avatarUrl} identiconValue={person.id || person.username} size={18} />
          </span>
        </span>
        <span className="sidebar-item-content">
          <span className="sidebar-item-label">{person.displayName || person.username}</span>
          <span className="sidebar-item-badge sidebar-item-count">
            {person.spaceCount} {person.spaceCount === 1 ? 'space' : 'spaces'}
          </span>
        </span>
      </button>
    );
  }

  const sidebarClass = `sidebar ${collapsed && !isMobile ? 'collapsed' : ''} ${isMobile && mobileOpen ? 'open' : ''}`;
  const showSectionLabels = !collapsed || isMobile;

  return (
    <div className="sidebar-wrapper">
      <div className={sidebarClass}>
        <nav className="sidebar-nav">
          <button
            className={`sidebar-item ${isActive('/') ? 'active' : ''}`}
            onClick={() => navigateTo('/')}
          >
            <span className="sidebar-item-icon">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" />
                <polyline points="9 22 9 12 15 12 15 22" />
              </svg>
            </span>
            <span className="sidebar-item-label">Home</span>
          </button>

          <button
            className={`sidebar-item ${isActive('/calendar') ? 'active' : ''}`}
            onClick={() => navigateTo('/calendar')}
          >
            <span className="sidebar-item-icon">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <rect x="3" y="4" width="18" height="18" rx="2" ry="2" />
                <line x1="16" y1="2" x2="16" y2="6" />
                <line x1="8" y1="2" x2="8" y2="6" />
                <line x1="3" y1="10" x2="21" y2="10" />
              </svg>
            </span>
            <span className="sidebar-item-label">Calendar</span>
          </button>

          <button
            className={`sidebar-item ${isActive('/trash') ? 'active' : ''}`}
            onClick={() => navigateTo('/trash')}
          >
            <span className="sidebar-item-icon">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <polyline points="3 6 5 6 21 6" />
                <path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6" />
                <path d="M10 11v6" />
                <path d="M14 11v6" />
              </svg>
            </span>
            <span className="sidebar-item-label">Trash</span>
          </button>

          {ownedSpaces.length > 0 && <div className="sidebar-space-divider" />}

          {ownedSpaces.length > 0 && showSectionLabels && (
            <div className="sidebar-section-label">Your Spaces</div>
          )}
          {ownedSpaces.map((space) => renderSpaceItem(space))}

          {sharedSpaces.length > 0 && <div className="sidebar-space-divider" />}

          {sharedSpaces.length > 0 && showSectionLabels && (
            <div className="sidebar-section-label">Shared With You</div>
          )}
          {sharedSpaces.map((space) => renderSpaceItem(space, true))}

          {people.length > 0 && <div className="sidebar-space-divider" />}

          {people.length > 0 && showSectionLabels && (
            <div className="sidebar-section-label">People</div>
          )}
          {people.map((person) => renderPersonItem(person))}
        </nav>

        {!collapsed && (
          <div className="sidebar-footer">
            {showCreateSpace ? (
              <div style={{ padding: '0 8px', width: '100%' }}>
                <input
                  type="text"
                  placeholder="Space name"
                  value={newSpaceName}
                  onChange={(e) => setNewSpaceName(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && handleCreateSpace()}
                  style={{ width: '100%', marginBottom: 8, fontSize: 13 }}
                  autoFocus
                />
                <div style={{ display: 'flex', gap: 4 }}>
                  <input
                    type="text"
                    value={newSpaceIcon}
                    onChange={(e) => setNewSpaceIcon(e.target.value)}
                    style={{ width: 60, fontSize: 12 }}
                    title="Space icon"
                  />
                  <button className="btn btn-primary" style={{ flex: 1, fontSize: 12, padding: '4px 8px' }} onClick={handleCreateSpace}>
                    Create
                  </button>
                  <button className="btn btn-ghost" style={{ fontSize: 12, padding: '4px 8px' }} onClick={() => setShowCreateSpace(false)}>
                    <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5"><line x1="18" y1="6" x2="6" y2="18" /><line x1="6" y1="6" x2="18" y2="18" /></svg>
                  </button>
                </div>
              </div>
            ) : (
              <button className="sidebar-add-btn" onClick={() => setShowCreateSpace(true)} title="Create space">
                <svg className="sidebar-add-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.25" strokeLinecap="round" aria-hidden="true">
                  <path d="M12 5v14M5 12h14" />
                </svg>
              </button>
            )}
          </div>
        )}
      </div>

      {!isMobile && (
        <div className="sidebar-toggle">
          <button className="sidebar-toggle-btn" onClick={handleToggle} title={collapsed ? 'Expand menu' : 'Collapse menu'}>
            <svg className="hamburger-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round">
              <line x1="3" y1="6" x2="21" y2="6" />
              <line x1="3" y1="12" x2="21" y2="12" />
              <line x1="3" y1="18" x2="21" y2="18" />
            </svg>
          </button>
        </div>
      )}

      {isMobile && (
        <div
          className={`sidebar-overlay ${mobileOpen ? 'visible' : ''}`}
          onClick={() => onMobileClose?.()}
        />
      )}
    </div>
  );
}
