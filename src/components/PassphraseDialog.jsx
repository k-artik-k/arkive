import { useId, useRef, useState } from 'react';
import { useFocusTrap } from '../hooks/useFocusTrap';

export default function PassphraseDialog({
  mode = 'unlock',
  showForgotOption = false,
  canRecover = false,
  hasPassword = false,
  hasRecoveryCode = false,
  onSubmit,
  onRecoverCredentials,
  onRecoverWithGoogle,
  onCancel,
}) {
  const modalRef = useRef(null);
  const titleId = useId();
  useFocusTrap(modalRef, { active: true, onEscape: onCancel });
  const [passphrase, setPassphrase] = useState('');
  const [confirm, setConfirm] = useState('');
  const [recoverView, setRecoverView] = useState(false);
  const [recoverMethod, setRecoverMethod] = useState(hasPassword ? 'password' : 'code');
  const [accountPassword, setAccountPassword] = useState('');
  const [recoveryCode, setRecoveryCode] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit() {
    if (!passphrase) {
      setError('Passphrase is required');
      return;
    }
    if (mode === 'set' && passphrase !== confirm) {
      setError('Passphrases do not match');
      return;
    }

    setSubmitting(true);
    setError('');
    try {
      const result = await onSubmit(passphrase);
      if (result && typeof result === 'string') {
        setError(result);
      }
    } catch (err) {
      setError(err?.message || 'Unable to verify passphrase');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleRecoverSubmit() {
    if (!onRecoverCredentials) return;
    if (recoverMethod === 'password' && !accountPassword) {
      setError('Enter your account password');
      return;
    }
    if (recoverMethod === 'code' && !recoveryCode.trim()) {
      setError('Enter your recovery code');
      return;
    }

    setSubmitting(true);
    setError('');
    try {
      const payload =
        recoverMethod === 'password'
          ? { password: accountPassword }
          : { recovery_code: recoveryCode.trim() };
      const result = await onRecoverCredentials(payload);
      if (result && typeof result === 'string') {
        setError(result);
      }
    } catch (err) {
      setError(err?.message || 'Recovery verification failed.');
    } finally {
      setSubmitting(false);
    }
  }

  if (mode === 'unlock' && recoverView) {
    return (
      <div className="modal-overlay" onClick={onCancel}>
        <div
          ref={modalRef}
          role="dialog"
          aria-modal="true"
          aria-labelledby={titleId}
          tabIndex={-1}
          className="modal-content"
          onClick={(e) => e.stopPropagation()}
        >
          <h3 id={titleId}>Recover Locked Post</h3>

          {!canRecover ? (
            <>
              <p style={{ color: 'var(--text-secondary)', fontSize: 13, marginBottom: 14, lineHeight: 1.55 }}>
                This post was locked with an older encryption format before recovery support was added, so its encrypted content cannot be decrypted without the original passphrase.
              </p>
              <div className="modal-actions">
                <button
                  type="button"
                  className="btn btn-ghost"
                  onClick={() => {
                    setRecoverView(false);
                    setError('');
                  }}
                >
                  Back to passphrase
                </button>
                <button type="button" className="btn btn-primary" onClick={onCancel}>
                  Close
                </button>
              </div>
            </>
          ) : (
            <>
              <p style={{ color: 'var(--text-secondary)', fontSize: 13, marginBottom: 12, lineHeight: 1.5 }}>
                Verify your account identity to unlock this post and set a new passphrase.
              </p>

              {(hasPassword || hasRecoveryCode) && (
                <div className="feed-filters" style={{ marginBottom: 12 }}>
                  {hasPassword && (
                    <button
                      type="button"
                      className={`feed-filter-btn ${recoverMethod === 'password' ? 'active' : ''}`}
                      onClick={() => {
                        setRecoverMethod('password');
                        setError('');
                      }}
                    >
                      Account password
                    </button>
                  )}
                  <button
                    type="button"
                    className={`feed-filter-btn ${recoverMethod === 'code' ? 'active' : ''}`}
                    onClick={() => {
                      setRecoverMethod('code');
                      setError('');
                    }}
                  >
                    Recovery code
                  </button>
                </div>
              )}

              {recoverMethod === 'password' && hasPassword ? (
                <>
                  <label htmlFor="recover-account-password" className="sr-only">Account password</label>
                  <input
                    id="recover-account-password"
                    type="password"
                    placeholder="Account password"
                    value={accountPassword}
                    onChange={(e) => {
                      setAccountPassword(e.target.value);
                      setError('');
                    }}
                    onKeyDown={(e) => e.key === 'Enter' && !submitting && handleRecoverSubmit()}
                    style={{ width: '100%', marginBottom: 8 }}
                    autoFocus
                  />
                </>
              ) : (
                <>
                  <label htmlFor="recover-code-input" className="sr-only">Recovery code</label>
                  <input
                    id="recover-code-input"
                    type="text"
                    placeholder="ARK-XXXX-XXXX-XXXX-XXXX"
                    value={recoveryCode}
                    onChange={(e) => {
                      setRecoveryCode(e.target.value);
                      setError('');
                    }}
                    onKeyDown={(e) => e.key === 'Enter' && !submitting && handleRecoverSubmit()}
                    style={{ width: '100%', marginBottom: 8 }}
                    autoFocus
                  />
                </>
              )}

              {onRecoverWithGoogle && (
                <button
                  type="button"
                  className="btn btn-ghost"
                  style={{ width: '100%', marginTop: 6 }}
                  onClick={onRecoverWithGoogle}
                  disabled={submitting}
                >
                  Verify with Google
                </button>
              )}

              {error && <p style={{ color: 'var(--danger)', fontSize: 13, marginTop: 10 }}>{error}</p>}

              <div className="modal-actions">
                <button
                  type="button"
                  className="btn btn-ghost"
                  onClick={() => {
                    setRecoverView(false);
                    setError('');
                  }}
                  disabled={submitting}
                >
                  Back
                </button>
                <button
                  type="button"
                  className="btn btn-primary"
                  onClick={handleRecoverSubmit}
                  disabled={submitting}
                >
                  {submitting ? 'Verifying...' : 'Recover Post'}
                </button>
              </div>
            </>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="modal-overlay" onClick={onCancel}>
      <div
        ref={modalRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
        className="modal-content"
        onClick={(e) => e.stopPropagation()}
      >
        <h3 id={titleId}>{mode === 'set' ? 'Set Passphrase' : 'Enter Passphrase'}</h3>
        <p style={{ color: 'var(--text-secondary)', fontSize: 13, marginBottom: 12 }}>
          {mode === 'set'
            ? 'This post will be encrypted. You can also recover it with your account credentials if forgotten.'
            : 'This post is locked. Enter the passphrase to view it.'}
        </p>
        <label htmlFor="passphrase-dialog-input" className="sr-only">Passphrase</label>
        <input
          id="passphrase-dialog-input"
          type="password"
          placeholder="Passphrase"
          value={passphrase}
          onChange={(e) => { setPassphrase(e.target.value); setError(''); }}
          onKeyDown={(e) => e.key === 'Enter' && !submitting && handleSubmit()}
          style={{ width: '100%', marginBottom: 8 }}
          autoFocus
        />
        {mode === 'set' && (
          <>
            <label htmlFor="passphrase-dialog-confirm" className="sr-only">Confirm passphrase</label>
            <input
              id="passphrase-dialog-confirm"
              type="password"
              placeholder="Confirm passphrase"
              value={confirm}
              onChange={(e) => { setConfirm(e.target.value); setError(''); }}
              onKeyDown={(e) => e.key === 'Enter' && !submitting && handleSubmit()}
              style={{ width: '100%', marginBottom: 8 }}
            />
          </>
        )}
        {mode === 'unlock' && showForgotOption && (
          <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: 2 }}>
            <button
              type="button"
              onClick={() => {
                setRecoverView(true);
                setError('');
              }}
              style={{ fontSize: 12, color: 'var(--text-secondary)', opacity: 0.85, textDecoration: 'underline' }}
            >
              Forgot passphrase?
            </button>
          </div>
        )}
        {error && <p style={{ color: 'var(--danger)', fontSize: 13, marginTop: 8 }}>{error}</p>}
        <div className="modal-actions">
          <button type="button" className="btn btn-ghost" onClick={onCancel} disabled={submitting}>Cancel</button>
          <button type="button" className="btn btn-primary" onClick={handleSubmit} disabled={submitting}>
            {submitting ? 'Working...' : mode === 'set' ? 'Lock Post' : 'Unlock'}
          </button>
        </div>
      </div>
    </div>
  );
}
