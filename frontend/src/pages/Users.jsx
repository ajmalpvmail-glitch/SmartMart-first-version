import { useEffect, useState } from 'react';
import { api } from '../api.js';

const ADMIN_ROLES = ['Staff', 'Delivery', 'Cashier', 'Inventory', 'Manager', 'Admin'];
const MANAGER_ROLES = ['Staff', 'Delivery', 'Cashier', 'Inventory'];
const INFO = {
  Admin: 'Everything',
  Manager: 'Dashboard, checkout, products, stock, sales, add staff accounts',
  Cashier: 'Checkout only',
  Inventory: 'Stock keeper: dashboard, products, stock, all online orders',
  Staff: 'Sees only the items to pack and how many are left; marks packed',
  Delivery: 'Sees packed orders with customer address; send out, mark delivered',
};
const EMPTY = { name: '', email: '', password: '', role: 'Staff' };

export default function Users({ user }) {
  const ROLES = user.role === 'Admin' ? ADMIN_ROLES : MANAGER_ROLES;
  const [users, setUsers] = useState([]);
  const [form, setForm] = useState(EMPTY);
  const [error, setError] = useState('');
  const [note, setNote] = useState('');

  const load = () => api('/auth/users').then(setUsers).catch((e) => setError(e.message));
  useEffect(() => { load(); }, []);
  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });

  async function create(e) {
    e.preventDefault();
    setError(''); setNote('');
    try {
      await api('/auth/users', { method: 'POST', body: form });
      setNote(`${form.role} account created for ${form.name}`);
      setForm(EMPTY); load();
    } catch (err) { setError(err.message); }
  }

  return (
    <>
      <h1>Staff accounts</h1>
      {error && <div className="msg err" role="alert">{error}</div>}
      {note && <div className="msg ok" role="status">{note}</div>}

      <form className="panel" onSubmit={create}>
        <h2>Add a staff member</h2>
        <div className="row">
          <label>Name<input value={form.name} onChange={set('name')} required /></label>
          <label>Email<input type="email" value={form.email} onChange={set('email')} required /></label>
          <label>Password (8+ characters)<input type="password" minLength={8} value={form.password} onChange={set('password')} required /></label>
          <label>Role
            <select value={form.role} onChange={set('role')}>{ROLES.map((r) => <option key={r}>{r}</option>)}</select>
          </label>
          <button className="primary">Create account</button>
        </div>
        <p className="empty">{form.role}: {INFO[form.role]}</p>
      </form>

      <div className="panel table-wrap">
        <table>
          <thead><tr><th>Name</th><th>Email</th><th>Role</th></tr></thead>
          <tbody>{users.map((u) => <tr key={u.id}><td>{u.name}</td><td>{u.email}</td><td>{u.role}</td></tr>)}</tbody>
        </table>
      </div>
    </>
  );
}
