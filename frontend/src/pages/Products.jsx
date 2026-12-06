import { useEffect, useState } from 'react';
import { api, money } from '../api.js';

const EMPTY = { sku: '', name: '', category: '', price: '', quantity: '', reorder_level: '10', expiry_date: '', image_url: '' };

export default function Products({ user }) {
  const [products, setProducts] = useState([]);
  const [form, setForm] = useState(EMPTY);
  const [editing, setEditing] = useState(null); // product id being edited
  const [error, setError] = useState('');
  const [note, setNote] = useState('');
  const canDelete = ['Admin', 'Manager'].includes(user.role);

  const load = () => api('/products').then(setProducts).catch((e) => setError(e.message));
  useEffect(() => { load(); }, []);
  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });

  async function save(e) {
    e.preventDefault();
    setError(''); setNote('');
    try {
      if (editing) {
        await api(`/products/${editing}`, { method: 'PUT', body: form });
        setNote('Product updated');
      } else {
        await api('/products', { method: 'POST', body: form });
        setNote('Product added');
      }
      setForm(EMPTY); setEditing(null); load();
    } catch (err) { setError(err.message); }
  }

  function edit(p) {
    setEditing(p.id); setNote(''); setError('');
    setForm({ sku: p.sku, name: p.name, category: p.category || '', price: p.price, quantity: '', reorder_level: p.reorder_level, expiry_date: p.expiry_date || '', image_url: p.image_url || '' });
  }

  async function remove(p) {
    if (!window.confirm(`Remove ${p.name} from the catalogue?`)) return;
    try { await api(`/products/${p.id}`, { method: 'DELETE' }); load(); } catch (err) { setError(err.message); }
  }

  return (
    <>
      <h1>Products</h1>
      {error && <div className="msg err" role="alert">{error}</div>}
      {note && <div className="msg ok" role="status">{note}</div>}

      <form className="panel" onSubmit={save}>
        <h2>{editing ? 'Edit product' : 'Add a product'}</h2>
        <div className="row">
          <label>SKU<input value={form.sku} onChange={set('sku')} disabled={!!editing} required /></label>
          <label>Name<input value={form.name} onChange={set('name')} required /></label>
          <label>Category<input value={form.category} onChange={set('category')} /></label>
          <label>Price (₹)<input type="number" min="0" step="0.01" value={form.price} onChange={set('price')} required /></label>
          {!editing && <label>Opening stock<input type="number" min="0" step="1" value={form.quantity} onChange={set('quantity')} /></label>}
          <label>Reorder at<input type="number" min="0" step="1" value={form.reorder_level} onChange={set('reorder_level')} /></label>
          <label>Expiry date<input type="date" value={form.expiry_date} onChange={set('expiry_date')} /></label>
          <label>Picture link<input type="url" placeholder="https://..." value={form.image_url} onChange={set('image_url')} /></label>
          <button className="primary">{editing ? 'Save changes' : 'Add product'}</button>
          {editing && <button type="button" onClick={() => { setEditing(null); setForm(EMPTY); }}>Cancel</button>}
        </div>
      </form>

      <div className="panel table-wrap">
        {!products.length ? <p className="empty">No products yet. Add the first one above.</p> : (
          <table>
            <thead><tr><th>SKU</th><th>Name</th><th>Category</th><th className="num">Price</th><th className="num">In stock</th><th>Expiry</th><th /></tr></thead>
            <tbody>{products.map((p) => (
              <tr key={p.id}>
                <td>{p.sku}</td><td>{p.name}</td><td>{p.category}</td>
                <td className="num">{money(p.price)}</td>
                <td className="num">
                  <span className={'pill' + (p.quantity === 0 ? ' out' : p.quantity <= p.reorder_level ? ' low' : '')}>{p.quantity}</span>
                </td>
                <td>{p.expiry_date || '-'}</td>
                <td>
                  <button className="link" onClick={() => edit(p)}>Edit</button>
                  {canDelete && <button className="link danger" onClick={() => remove(p)}>Remove</button>}
                </td>
              </tr>
            ))}</tbody>
          </table>
        )}
      </div>
    </>
  );
}
