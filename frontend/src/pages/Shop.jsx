import { useEffect, useMemo, useState } from 'react';
import { api, money, clearSession } from '../api.js';
import CustomerAuth from './CustomerAuth.jsx';

const STEPS = ['PLACED', 'PACKED', 'OUT_FOR_DELIVERY', 'DELIVERED'];
const LABEL = { PLACED: 'Order placed', PACKED: 'Packed', OUT_FOR_DELIVERY: 'Out for delivery', DELIVERED: 'Delivered', CANCELLED: 'Cancelled' };

function Pic({ p }) {
  return (
    <div className="pic">
      <span>{p.name.charAt(0)}</span>
      {p.image_url && <img src={p.image_url} alt={p.name} loading="lazy" onError={(e) => { e.currentTarget.style.display = 'none'; }} />}
    </div>
  );
}

function StockPill({ qty }) {
  if (qty === 0) return <span className="pill out">Out of stock</span>;
  if (qty <= 5) return <span className="pill low">Only {qty} left</span>;
  return <span className="pill">{qty} in stock</span>;
}

export default function Shop({ session, onSession }) {
  const customer = session?.user;
  const [view, setView] = useState('shop'); // shop | auth | orders
  const [products, setProducts] = useState([]);
  const [cfg, setCfg] = useState({ delivery_fee: 40, free_delivery_above: 500 });
  const [q, setQ] = useState('');
  const [cat, setCat] = useState('All');
  const [cart, setCart] = useState({});
  const [form, setForm] = useState({ name: '', phone: '', address: '', payment_method: 'COD' });
  const [error, setError] = useState('');
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);

  const loadProducts = () => api('/shop/products').then(setProducts).catch((e) => setError(e.message));
  useEffect(() => { loadProducts(); api('/shop/config').then(setCfg).catch(() => {}); }, []);
  useEffect(() => { if (customer) setForm((f) => ({ ...f, name: f.name || customer.name })); }, [customer]);

  const byId = useMemo(() => Object.fromEntries(products.map((p) => [p.id, p])), [products]);
  const cats = ['All', ...new Set(products.map((p) => p.category).filter(Boolean))];
  const shown = products.filter((p) => (cat === 'All' || p.category === cat) && p.name.toLowerCase().includes(q.toLowerCase()));
  const lines = Object.entries(cart).map(([id, qty]) => ({ p: byId[id], qty })).filter((l) => l.p);
  const count = lines.reduce((n, l) => n + l.qty, 0);
  const subtotal = lines.reduce((t, l) => t + l.p.price * l.qty, 0);
  const fee = !lines.length || subtotal >= cfg.free_delivery_above ? 0 : cfg.delivery_fee;

  function change(p, d) {
    setError(''); setNote('');
    setCart((c) => {
      const next = (c[p.id] || 0) + d;
      const copy = { ...c };
      if (next <= 0) delete copy[p.id];
      else if (next > p.quantity) setError(`Only ${p.quantity} of ${p.name} in stock`);
      else copy[p.id] = next;
      return copy;
    });
  }

  async function placeOrder(e) {
    e.preventDefault();
    setBusy(true); setError('');
    try {
      const o = await api('/shop/orders', {
        method: 'POST',
        body: { ...form, items: lines.map((l) => ({ product_id: l.p.id, qty: l.qty })) },
      });
      setCart({}); setNote(`Order ${o.order_no} placed. Total ${money(o.total)}.`);
      loadProducts(); setView('orders');
    } catch (err) { setError(err.message); loadProducts(); } finally { setBusy(false); }
  }

  const signOut = () => { clearSession(); onSession(null); setView('shop'); };

  return (
    <div className="store">
      <header className="store-top">
        <div className="brand">Smart<span>Mart</span></div>
        <nav className="store-nav">
          <button className="link" onClick={() => setView('shop')}>Shop</button>
          {customer && <button className="link" onClick={() => { setNote(''); setView('orders'); }}>My orders</button>}
          {customer ? <button className="link" onClick={signOut}>Sign out ({customer.name})</button>
                    : <button className="link" onClick={() => setView('auth')}>Sign in / Register</button>}
        </nav>
      </header>

      <main className="store-main">
        {view === 'auth' && <CustomerAuth onDone={(s) => { onSession(s); setView('shop'); }} onCancel={() => setView('shop')} />}
        {view === 'orders' && <MyOrders note={note} />}
        {view === 'shop' && (
          <div className="store-grid">
            <section>
              <div className="row" style={{ marginBottom: 12 }}>
                <input placeholder="Search products" aria-label="Search products" value={q} onChange={(e) => setQ(e.target.value)} />
                <select aria-label="Category" value={cat} onChange={(e) => setCat(e.target.value)}>
                  {cats.map((c) => <option key={c}>{c}</option>)}
                </select>
              </div>
              {error && <div className="msg err" role="alert">{error}</div>}
              {!shown.length && <p className="empty">No products found.</p>}
              <div className="cards">
                {shown.map((p) => (
                  <article className="card" key={p.id}>
                    <Pic p={p} />
                    <strong>{p.name}</strong>
                    <span>{money(p.price)}</span>
                    <StockPill qty={p.quantity} />
                    <button className="primary" disabled={p.quantity === 0} onClick={() => change(p, 1)}>Add to cart</button>
                  </article>
                ))}
              </div>
            </section>

            <aside className="cart" aria-label="Your cart">
              <h2>Your cart ({count})</h2>
              {!lines.length ? <p className="empty">Add items to start your order.</p> : lines.map(({ p, qty }) => (
                <div className="cart-line" key={p.id}>
                  <span>{p.name}<br /><small>{money(p.price)} each</small></span>
                  <span className="qty">
                    <button aria-label={`Remove one ${p.name}`} onClick={() => change(p, -1)}>−</button>{qty}
                    <button aria-label={`Add one ${p.name}`} onClick={() => change(p, 1)}>+</button>
                  </span>
                </div>
              ))}
              {!!lines.length && (
                <>
                  <div className="sum"><span>Items</span><span>{money(subtotal)}</span></div>
                  <div className="sum"><span>Delivery</span><span>{fee ? money(fee) : 'Free'}</span></div>
                  <div className="sum big"><span>Total</span><span>{money(subtotal + fee)}</span></div>
                  {fee > 0 && <small className="empty">Free delivery above {money(cfg.free_delivery_above)}</small>}
                  {!customer ? (
                    <button className="tag" style={{ width: '100%', marginTop: 10 }} onClick={() => setView('auth')}>Sign in to order</button>
                  ) : (
                    <form onSubmit={placeOrder} className="stack" style={{ marginTop: 10 }}>
                      <label>Name<input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required /></label>
                      <label>Phone<input type="tel" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} required /></label>
                      <label>Delivery address
                        <textarea rows="3" value={form.address} onChange={(e) => setForm({ ...form, address: e.target.value })} required />
                      </label>
                      <label>Payment
                        <select value={form.payment_method} onChange={(e) => setForm({ ...form, payment_method: e.target.value })}>
                          <option value="COD">Cash on delivery</option><option value="UPI">UPI on delivery</option>
                        </select>
                      </label>
                      <button className="tag" disabled={busy}>{busy ? 'Placing order...' : 'Place order'}</button>
                    </form>
                  )}
                </>
              )}
            </aside>
          </div>
        )}
      </main>
    </div>
  );
}

function MyOrders({ note }) {
  const [orders, setOrders] = useState(null);
  const [error, setError] = useState('');
  const load = () => api('/shop/orders').then(setOrders).catch((e) => setError(e.message));
  useEffect(() => { load(); }, []);

  async function cancel(o) {
    if (!window.confirm(`Cancel order ${o.order_no}?`)) return;
    try { await api(`/shop/orders/${o.id}/cancel`, { method: 'POST' }); load(); } catch (e) { setError(e.message); }
  }

  return (
    <div>
      <h1>My orders</h1>
      {note && <div className="msg ok" role="status">{note}</div>}
      {error && <div className="msg err" role="alert">{error}</div>}
      {orders && !orders.length && <p className="empty">You have not placed any orders yet.</p>}
      {(orders || []).map((o) => (
        <div className="panel" key={o.id}>
          <div className="row" style={{ justifyContent: 'space-between' }}>
            <strong>{o.order_no}</strong>
            <span>{new Date(o.created_at).toLocaleString('en-IN')}</span>
          </div>
          {o.status === 'CANCELLED' ? (
            <p><span className="pill out">Cancelled</span> {o.cancel_reason}</p>
          ) : (
            <ol className="steps" aria-label="Delivery progress">
              {STEPS.map((s, i) => (
                <li key={s} className={i <= STEPS.indexOf(o.status) ? 'done' : ''}>{LABEL[s]}</li>
              ))}
            </ol>
          )}
          <ul className="plain">
            {o.items.map((i) => <li key={i.name}>{i.qty} × {i.name} <span>{money(i.line_total)}</span></li>)}
          </ul>
          <p>
            Delivery {o.delivery_fee ? money(o.delivery_fee) : 'free'} · <strong>Total {money(o.total)}</strong> · {o.payment_method === 'COD' ? 'Cash on delivery' : 'UPI on delivery'}
            <br /><small className="empty">To: {o.delivery_address}</small>
          </p>
          {o.status === 'PLACED' && <button className="danger" onClick={() => cancel(o)}>Cancel order</button>}
        </div>
      ))}
    </div>
  );
}
