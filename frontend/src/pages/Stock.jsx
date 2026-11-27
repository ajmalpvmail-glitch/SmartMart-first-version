import { useEffect, useState } from 'react';
import { api } from '../api.js';

export default function Stock() {
  const [products, setProducts] = useState([]);
  const [moves, setMoves] = useState([]);
  const [form, setForm] = useState({ product_id: '', change: '', reason: '' });
  const [error, setError] = useState('');
  const [note, setNote] = useState('');

  const load = () => Promise.all([api('/products'), api('/stock/movements')])
    .then(([p, m]) => { setProducts(p); setMoves(m); })
    .catch((e) => setError(e.message));
  useEffect(() => { load(); }, []);
  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });

  async function submit(e) {
    e.preventDefault();
    setError(''); setNote('');
    try {
      const r = await api('/stock/adjust', { method: 'POST', body: { ...form, product_id: Number(form.product_id), change: Number(form.change) } });
      setNote(`Stock updated. Now ${r.quantity} in stock.`);
      setForm({ product_id: form.product_id, change: '', reason: '' });
      load();
    } catch (err) { setError(err.message); }
  }

  return (
    <>
      <h1>Stock</h1>
      {error && <div className="msg err" role="alert">{error}</div>}
      {note && <div className="msg ok" role="status">{note}</div>}

      <form className="panel" onSubmit={submit}>
        <h2>Change stock</h2>
        <div className="row">
          <label>Product
            <select value={form.product_id} onChange={set('product_id')} required>
              <option value="">Choose a product</option>
              {products.map((p) => <option key={p.id} value={p.id}>{p.name} ({p.quantity} in stock)</option>)}
            </select>
          </label>
          <label>Change (use − to remove)<input type="number" step="1" value={form.change} onChange={set('change')} required /></label>
          <label>Reason<input value={form.reason} onChange={set('reason')} placeholder="New delivery, damaged, count fix" required /></label>
          <button className="primary">Save change</button>
        </div>
      </form>

      <div className="panel table-wrap">
        <h2>Recent stock movements</h2>
        {!moves.length ? <p className="empty">No movements yet.</p> : (
          <table>
            <thead><tr><th>When</th><th>Product</th><th className="num">Change</th><th>Type</th><th>Reference / reason</th><th>By</th></tr></thead>
            <tbody>{moves.map((m) => (
              <tr key={m.id}>
                <td>{new Date(m.created_at).toLocaleString('en-IN')}</td><td>{m.product}</td>
                <td className="num">{m.change_qty > 0 ? '+' : ''}{m.change_qty}</td>
                <td>{m.type}</td><td>{m.reference || m.reason || '-'}</td><td>{m.user}</td>
              </tr>
            ))}</tbody>
          </table>
        )}
      </div>
    </>
  );
}
