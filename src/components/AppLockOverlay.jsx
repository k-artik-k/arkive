import { useState } from 'react';
import { useAuth } from '../contexts/AuthContext';
import Avatar from './Avatar';
import './AppLockOverlay.css';

export default function AppLockOverlay() {
  const { user, profile, unlockApp, signOut } = useAuth();
  const [pin, setPin] = useState('');
  const [error, setError] = useState('');
  const [verifying, setVerifying] = useState(false);

  const displayName = profile?.display_name || profile?.username || user?.email?.split('@')[0] || 'User';
  const identiconSeed = profile?.id || user?.id || profile?.username || 'default';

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
      <div className="app-lock-card">
        <div className="app-lock-avatar">
          <Avatar avatarUrl={profile?.avatar_url} identiconValue={identiconSeed} size={56} alt={displayName} />
        </div>
        <h2 className="app-lock-title">arKive is Locked</h2>
        <p className="app-lock-subtitle">Enter your PIN to unlock {displayName}&apos;s diary</p>

        <form onSubmit={handleUnlock} className="app-lock-form">
          <input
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
            {verifying ? 'Unlocking...' : 'Unlock'}
          </button>
        </form>

        <button type="button" className="app-lock-signout" onClick={signOut}>
          Sign out instead
        </button>
      </div>
    </div>
  );
}
