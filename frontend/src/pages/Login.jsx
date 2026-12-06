import { useState } from 'react';
import { api, saveSession } from '../api.js';

export default function Login({ onLogin, onBack }) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit(e) {
    e.preventDefault();
    setBusy(true); setError('');
    try {
      const s = await api('/auth/login', { method: 'POST', body: { email, password } });
      saveSession(s);
      onLogin(s);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="login">
      <div className="panel">
        <div className="brand">Smart<span>Mart</span></div>
        <p className="empty">Staff sign in</p>
        {error && <div className="msg err" role="alert">{error}</div>}
        <form onSubmit={submit}>
          <label>Email
            <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} required autoFocus />
          </label>
          <label>Password
            <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} required />
          </label>
          <button className="primary" disabled={busy}>{busy ? 'Signing in...' : 'Sign in'}</button>
        </form>
        {onBack && <p><button className="link" onClick={onBack}>← Back to the shop</button></p>}
      </div>
    </div>
  );
}
