import React, { useEffect, useState } from 'react';
import { callApi } from '../api';

export default function LoginPage({ onSuccess, notify }) {
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  // Silently warm up Apps Script container while user types credentials (eliminates cold-start delay)
  useEffect(() => {
    callApi('apiPing').catch(() => {});
  }, []);

  const handleSubmit = (e) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    callApi('apiLogin', { identifier: identifier.trim(), password })
      .then((data) => onSuccess(data))
      .catch((err) => {
        setError(err.message);
        notify(err.message, 'error');
      })
      .finally(() => setLoading(false));
  };

  return (
    <div className="login-shell">
      <div className="glass-card login-card page-enter">
        <div className="brand" style={{ marginBottom: 14 }}>
          <div className="brand-icon" aria-hidden="true">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2">
              <path d="M22 10v6M2 10l10-5 10 5-10 5z" />
              <path d="M6 12v5c3 3 9 3 12 0v-5" />
            </svg>
          </div>
          <span>Student Activity Portal</span>
        </div>
        <p className="muted" style={{ marginTop: 0 }}>Sign in with your Admin ID, Viewer ID, or Student Roll Number.</p>
        <form onSubmit={handleSubmit}>
          <div className="field">
            <label htmlFor="loginId">Roll Number / Login ID</label>
            <input id="loginId" type="text" value={identifier} onChange={(e) => setIdentifier(e.target.value)} placeholder="e.g. ADMIN01 or STU101" required autoFocus />
          </div>
          <div className="field">
            <label htmlFor="loginPw">Password</label>
            <input id="loginPw" type="password" value={password} onChange={(e) => setPassword(e.target.value)} placeholder="Enter password" required />
          </div>
          <button type="submit" className="btn btn-primary" disabled={loading} style={{ width: '100%', marginTop: 6 }}>
            {loading ? 'Signing in...' : 'Sign In'}
          </button>
          {error && <div role="alert" style={{ color: 'var(--coral)', fontSize: '0.86rem', fontWeight: 700, marginTop: 10 }}>{error}</div>}
        </form>
      </div>
    </div>
  );
}
