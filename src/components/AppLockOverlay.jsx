import { useCallback, useEffect, useRef, useState } from 'react';
import { useAuth } from '../contexts/AuthContext';
import { useFocusTrap } from '../hooks/useFocusTrap';
import Avatar from './Avatar';
import './AppLockOverlay.css';

export default function AppLockOverlay() {
  const {
    user,
    profile,
    biometricAvailable,
    biometricEnabled,
    unlockApp,
    unlockWithBiometrics,
    signOut,
  } = useAuth();
  const [pin, setPin] = useState('');
  const [error, setError] = useState('');
  const [verifying, setVerifying] = useState(false);
  const promptedOnceRef = useRef(false);
  const cardRef = useRef(null);
  useFocusTrap(cardRef, { active: true });

  const displayName = profile?.display_name || profile?.username || user?.email?.split('@')[0] || 'User';
  const identiconSeed = profile?.id || user?.id || profile?.username || 'default';
  const canUseBiometrics = Boolean(biometricAvailable && biometricEnabled);
  const hasPin = Boolean(profile?.has_app_pin);

  const handleBiometricUnlock = useCallback(async () => {
    setError('');
    setVerifying(true);
    try {
      await unlockWithBiometrics();
    } catch (err) {
      if (err?.message && !/cancel/i.test(err.message)) {
        setError(err.message);
      }
    } finally {
      setVerifying(false);
    }
  }, [unlockWithBiometrics]);

  useEffect(() => {
    if (canUseBiometrics && !promptedOnceRef.current) {
      promptedOnceRef.current = true;
      handleBiometricUnlock();
    }
  }, [canUseBiometrics, handleBiometricUnlock]);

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
          {hasPin
            ? `Verify biometrics or enter your PIN to unlock ${displayName}'s diary`
            : `Verify fingerprint or biometric to unlock ${displayName}'s diary`}
        </p>

        {canUseBiometrics && (
          <button
            type="button"
            className="app-lock-biometric-btn"
            onClick={handleBiometricUnlock}
            disabled={verifying}
          >
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M12 10a2 2 0 0 0-2 2c0 1.02-.1 2.51-.26 4" />
              <path d="M14 13.12c0 2.38 0 6.38-1 8.88" />
              <path d="M17.29 21.02c.12-.6.43-2.3.5-3.02" />
              <path d="M2 12a10 10 0 0 1 18-6" />
              <path d="M2 16h.01" />
              <path d="M21.8 16c.2-2 .131-5.354 0-6" />
              <path d="M5 19.5C5.5 18 6 15 6 12a6 6 0 0 1 .34-2" />
              <path d="M8.65 22c.21-.66.45-1.32.57-2" />
              <path d="M9 6.8a6 6 0 0 1 9 5.2v2" />
            </svg>
            <span>Unlock with Fingerprint</span>
          </button>
        )}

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
              autoFocus={!canUseBiometrics}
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
