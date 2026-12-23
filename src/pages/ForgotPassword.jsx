import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { apiForgotPasswordReset } from '../api';
import BookStackLogo from '../components/BookStackLogo';
import './Login.css';

export default function ForgotPassword() {
  const navigate = useNavigate();
  const [identifier, setIdentifier] = useState('');
  const [recoveryCode, setRecoveryCode] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e) {
    e.preventDefault();
    const idTrim = identifier.trim();
    const codeTrim = recoveryCode.trim();
    if (!idTrim || !codeTrim || !newPassword) {
      setError('Fill in your username or email, recovery code, and new password.');
      return;
    }
    if (newPassword.length < 6 || newPassword.length > 128) {
      setError('New password must be between 6 and 128 characters.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }

    setLoading(true);
    setError('');
    setSuccess('');
    try {
      await apiForgotPasswordReset({
        identifier: idTrim,
        recovery_code: codeTrim,
        new_password: newPassword,
      });
      setSuccess('Password updated. Redirecting you to sign in...');
      window.setTimeout(() => {
        navigate('/login', { replace: true });
      }, 1100);
    } catch (err) {
      setError(err.message || 'Could not reset password.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="auth-container">
      <div className="auth-card">
        <div className="auth-brand">
          <BookStackLogo size={32} />
        </div>
        <h1 className="auth-title">Reset password</h1>
        <p className="auth-subtitle">
          Enter your username or email and the account recovery code saved from Security settings.
        </p>

        <form className="auth-form" onSubmit={handleSubmit}>
          <label htmlFor="forgot-identifier" className="sr-only">Username or email</label>
          <input
            id="forgot-identifier"
            type="text"
            placeholder="Username or email"
            autoComplete="username"
            value={identifier}
            onChange={(e) => setIdentifier(e.target.value)}
            disabled={loading}
          />
          <label htmlFor="forgot-recovery-code" className="sr-only">Account recovery code</label>
          <input
            id="forgot-recovery-code"
            type="text"
            placeholder="Recovery code (ARK-XXXX-XXXX-XXXX-XXXX)"
            autoComplete="off"
            value={recoveryCode}
            onChange={(e) => setRecoveryCode(e.target.value)}
            disabled={loading}
          />
          <label htmlFor="forgot-new-password" className="sr-only">New password</label>
          <input
            id="forgot-new-password"
            type="password"
            placeholder="New password (min 6 chars)"
            autoComplete="new-password"
            value={newPassword}
            onChange={(e) => setNewPassword(e.target.value)}
            disabled={loading}
          />
          <label htmlFor="forgot-confirm-password" className="sr-only">Confirm new password</label>
          <input
            id="forgot-confirm-password"
            type="password"
            placeholder="Confirm new password"
            autoComplete="new-password"
            value={confirmPassword}
            onChange={(e) => setConfirmPassword(e.target.value)}
            disabled={loading}
          />
          {error && <p className="auth-error">{error}</p>}
          {success && <p className="auth-success">{success}</p>}
          <button
            className="btn btn-primary"
            style={{ width: '100%', padding: '10px' }}
            type="submit"
            disabled={loading}
          >
            {loading ? 'Updating...' : 'Reset Password'}
          </button>
        </form>

        <p className="auth-helper-note">
          Signed up with Google? You can always continue with Google on the sign-in page without a password.
        </p>

        <div className="auth-link">
          Remembered your password? <Link to="/login">Back to sign in</Link>
        </div>
      </div>
    </div>
  );
}
