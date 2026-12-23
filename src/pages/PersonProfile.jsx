import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { apiBlockUser } from '../api';
import Avatar from '../components/Avatar';
import AvatarPreviewModal from '../components/AvatarPreviewModal';
import ConfirmDialog from '../components/ConfirmDialog';
import LoadingSkeleton from '../components/LoadingSkeleton';
import { SpaceIcon } from '../components/MetaGlyphs';
import { useAuth } from '../contexts/AuthContext';
import { fetchOwnedSpacePerson } from '../utils/peopleDirectory';
import { invalidateFeedCache } from '../utils/scrollAndCache';
import { notifyError, notifyToast } from '../utils/toast';
import './PersonProfile.css';

export default function PersonProfile() {
  const navigate = useNavigate();
  const { username: usernameParam } = useParams();
  const { user } = useAuth();
  const [person, setPerson] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [showAvatarPreview, setShowAvatarPreview] = useState(false);
  const [confirmBlock, setConfirmBlock] = useState(false);
  const [blocking, setBlocking] = useState(false);

  useEffect(() => {
    let cancelled = false;

    async function loadPerson() {
      if (!user?.id || !usernameParam) return;

      setLoading(true);
      setError('');

      const decodedUsername = decodeURIComponent(usernameParam);
      const result = await fetchOwnedSpacePerson(user.id, decodedUsername);

      if (cancelled) return;

      if (!result) {
        setPerson(null);
        setError('This person is not in your spaces.');
        setLoading(false);
        return;
      }

      setPerson(result);
      setLoading(false);
    }

    loadPerson();

    return () => {
      cancelled = true;
    };
  }, [user?.id, usernameParam]);

  if (loading) {
    return (
      <div className="person-profile-page">
        <div className="person-profile-card">
          <LoadingSkeleton variant="profile" label="Loading profile" />
        </div>
      </div>
    );
  }

  if (error || !person) {
    return (
      <div className="person-profile-page">
        <div className="person-profile-card">
          <button className="person-profile-back" onClick={() => navigate(-1)} aria-label="Back">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <path d="M19 12H5M12 19l-7-7 7-7" />
            </svg>
          </button>
          <h1 className="person-profile-title">Unavailable</h1>
          <p className="person-profile-copy">{error || 'Profile not available.'}</p>
        </div>
      </div>
    );
  }

  const hasDistinctDisplayName = person.displayName && person.displayName !== person.username;

  return (
    <div className="person-profile-page">
      <div className="person-profile-card">
        <button className="person-profile-back" onClick={() => navigate(-1)} aria-label="Back">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <path d="M19 12H5M12 19l-7-7 7-7" />
          </svg>
        </button>

        <div className="person-profile-hero">
          <button
            type="button"
            className="person-profile-avatar-btn"
            onClick={() => setShowAvatarPreview(true)}
            title="View profile picture"
            aria-label="View profile picture"
          >
            <div className="person-profile-avatar" style={{ width: 88, height: 88 }}>
              <Avatar
                avatarUrl={person.avatarUrl}
                identiconValue={person.id || person.username}
                size={88}
                alt={`${person.displayName || person.username} profile picture`}
              />
            </div>
          </button>

          <div className="person-profile-identity">
            <h1 className="person-profile-title">{person.displayName}</h1>
            {hasDistinctDisplayName && (
              <p className="person-profile-username">@{person.username}</p>
            )}
            {!hasDistinctDisplayName && (
              <p className="person-profile-username">{person.username}</p>
            )}
            <div className="person-profile-btn-row">
              <button
                type="button"
                className="btn btn-ghost person-profile-view-btn"
                onClick={() => setShowAvatarPreview(true)}
              >
                View picture
              </button>
              <button
                type="button"
                className="btn btn-outline person-profile-block-btn"
                onClick={() => setConfirmBlock(true)}
                disabled={blocking}
              >
                Block user
              </button>
            </div>
          </div>
        </div>

        <div className="person-profile-stat">
          <span className="person-profile-stat-label">Spaces</span>
          <strong className="person-profile-stat-value">{person.spaceCount}</strong>
        </div>

        <section className="person-profile-section">
          <h2 className="person-profile-section-title">In Your Spaces</h2>
          <div className="person-profile-space-list">
            {person.spaces.map((space) => (
              <button
                key={space.id}
                type="button"
                className="person-profile-space-item"
                onClick={() => navigate(`/space/${space.id}`)}
              >
                <span className="person-profile-space-icon">
                  <SpaceIcon icon={space.icon} size={14} />
                </span>
                <span className="person-profile-space-name">{space.name}</span>
              </button>
            ))}
          </div>
        </section>
      </div>
      {showAvatarPreview && (
        <AvatarPreviewModal
          avatarUrl={person.avatarUrl}
          identiconValue={person.id || person.username}
          title={person.displayName || person.username}
          subtitle={hasDistinctDisplayName ? `@${person.username}` : person.username}
          onClose={() => setShowAvatarPreview(false)}
        />
      )}
      {confirmBlock && (
        <ConfirmDialog
          title={`Block @${person.username}?`}
          message={`Blocking @${person.username} removes them from all your shared spaces, removes you from theirs, and blocks shared interactions.`}
          confirmText={blocking ? 'Blocking...' : 'Block user'}
          danger
          onConfirm={async () => {
            setBlocking(true);
            try {
              await apiBlockUser(person.username);
              invalidateFeedCache();
              window.dispatchEvent(new Event('arkive:sidebar-refresh'));
              notifyToast(`Blocked @${person.username}.`, 'info');
              navigate('/settings/people');
            } catch (err) {
              setConfirmBlock(false);
              notifyError(err);
            } finally {
              setBlocking(false);
            }
          }}
          onCancel={() => !blocking && setConfirmBlock(false)}
        />
      )}
    </div>
  );
}
