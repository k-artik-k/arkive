import { useRef, useState } from 'react';
import { useAuth } from '../contexts/AuthContext';
import { useFocusTrap } from '../hooks/useFocusTrap';
import Avatar from './Avatar';
import './AppLockOverlay.css';

export default function AppLockOverlay() {
  const { user, profile, unlockApp, signOut } = useAuth();
  const [pin, setPin] = useState('');
  const [error, setError] = useState('');
  const [verifying, setVerifying] = useState(false);
  const cardRef = useRef(null);
  useFocusTrap(cardRef, { active: true });

  const displayName = profile?.display_name || profile?.username || user?.email?.split('@')[0] || 'User';
  const identiconSeed = profile?.id || user?.id || profile?.username || 'default';
  const hasPin = Boolean(profile?.has_app_pin);

  async function handleUnlock(e) {
    e.preventDefault();
    const cleaned = pin.trim();
    if (!cleaned) {
      setError('Enter your PIN.');
      return;
    }
    setError('');
    setVerifying(true);
    try {
      await unlockApp(cleaned);
      setPin('');
    } catch (err) {
      setError(err.message || 'Incorrect PIN');
    } finally {
      setVerifying(false);
    }
  }

  return (
    <div className="app-lock-screen" role="dialog" aria-modal="true" aria-label="Diary locked">
      <div ref={cardRef} tabIndex={-1} className="app-lock-card">
        <div className="app-lock-avatar">
          <Avatar avatarUrl={profile?.avatar_url} identiconValue={identiconSeed} size={56} alt={displayName} />
        </div>
        <h2 className="app-lock-title">arKive is Locked</h2>
        <p className="app-lock-subtitle">
          Enter your PIN to unlock {displayName}&apos;s diary
        </p>

        {hasPin && (
          <form onSubmit={handleUnlock} className="app-lock-form">
            <label htmlFor="app-lock-pin" className="sr-only">App Lock PIN</label>
            <input
              id="app-lock-pin"
              type="password"
              inputMode="numeric"
              value={pin}
              onChange={(e) => setPin(e.target.value)}
              placeholder="Enter PIN"
              autoFocus
              disabled={verifying}
            />
            {error && <div className="app-lock-error">{error}</div>}
            <button type="submit" className="btn-primary app-lock-submit" disabled={verifying}>
              {verifying ? 'Unlocking...' : 'Unlock with PIN'}
            </button>
          </form>
        )}

        {!hasPin && error && <div className="app-lock-error" style={{ marginTop: 10 }}>{error}</div>}

        <button type="button" className="app-lock-signout" onClick={signOut}>
          Sign out instead
        </button>
      </div>
    </div>
  );
}
