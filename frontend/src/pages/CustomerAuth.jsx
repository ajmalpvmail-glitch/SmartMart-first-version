import { useState } from 'react';
import { api, saveSession } from '../api.js';

export default function CustomerAuth({ onDone, onCancel }) {
  const [mode, setMode] = useState('login'); // login | register
  const [f, setF] = useState({ name: '', email: '', phone: '', password: '' });
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });

  async function submit(e) {
    e.preventDefault();
    setBusy(true); setError('');
    try {
      const s = await api(mode === 'login' ? '/shop/login' : '/shop/register', { method: 'POST', body: f });
      saveSession(s);
      onDone(s);
    } catch (err) { setError(err.message); } finally { setBusy(false); }
  }

  return (
    <div className="panel" style={{ maxWidth: 400, margin: '24px auto' }}>
      <h2>{mode === 'login' ? 'Sign in to order' : 'Create your account'}</h2>
      {error && <div className="msg err" role="alert">{error}</div>}
      <form onSubmit={submit} className="stack">
        {mode === 'register' && <label>Name<input value={f.name} onChange={set('name')} required /></label>}
        <label>Email<input type="email" value={f.email} onChange={set('email')} required /></label>
        {mode === 'register' && <label>Phone<input type="tel" value={f.phone} onChange={set('phone')} /></label>}
        <label>Password{mode === 'register' && ' (8+ characters)'}
          <input type="password" value={f.password} onChange={set('password')} required minLength={mode === 'register' ? 8 : 1} />
        </label>
        <button className="primary" disabled={busy}>{busy ? 'Please wait...' : mode === 'login' ? 'Sign in' : 'Create account'}</button>
      </form>
      <p>
        <button className="link" onClick={() => { setMode(mode === 'login' ? 'register' : 'login'); setError(''); }}>
          {mode === 'login' ? 'New here? Create an account' : 'Already have an account? Sign in'}
        </button>
        <button className="link" onClick={onCancel}>Back to shop</button>
      </p>
    </div>
  );
}
