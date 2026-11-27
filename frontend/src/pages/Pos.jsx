import { useEffect, useMemo, useState } from 'react';
import { api, money } from '../api.js';

export default function Pos() {
  const [products, setProducts] = useState([]);
  const [q, setQ] = useState('');
  const [cart, setCart] = useState({}); // product_id -> qty
  const [payment, setPayment] = useState('CASH');
  const [error, setError] = useState('');
  const [receipt, setReceipt] = useState(null);
  const [busy, setBusy] = useState(false);

  const load = () => api('/products').then(setProducts).catch((e) => setError(e.message));
  useEffect(() => { load(); }, []);

  const byId = useMemo(() => Object.fromEntries(products.map((p) => [p.id, p])), [products]);
  const shown = products.filter((p) => (p.name + p.sku).toLowerCase().includes(q.toLowerCase()));
  const lines = Object.entries(cart).map(([id, qty]) => ({ p: byId[id], qty })).filter((l) => l.p);
  const total = lines.reduce((t, l) => t + l.p.price * l.qty, 0);

  function change(p, delta) {
    setReceipt(null); setError('');
    setCart((c) => {
      const next = (c[p.id] || 0) + delta;
      const copy = { ...c };
      if (next <= 0) delete copy[p.id];
      else if (next > p.quantity) setError(`Only ${p.quantity} of ${p.name} in stock`);
      else copy[p.id] = next;
      return copy;
    });
  }

  async function checkout() {
    setBusy(true); setError('');
    try {
      const sale = await api('/sales/checkout', {
        method: 'POST',
        body: { payment_method: payment, items: lines.map((l) => ({ product_id: l.p.id, qty: l.qty })) },
      });
      setReceipt(sale); setCart({});
      await load(); // stock shown is the stock after the sale
    } catch (e) {
      setError(e.message);
      load();
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <h1>Checkout</h1>
      <div className="pos">
        <div>
          <input style={{ width: '100%' }} placeholder="Search by name or SKU" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search products" />
          <div className="items">
            {shown.map((p) => (
              <button key={p.id} className="item" disabled={p.quantity === 0} onClick={() => change(p, 1)}>
                <strong>{p.name}</strong>
                <small>{p.sku} · {money(p.price)}</small><br />
                <small>{p.quantity === 0 ? 'Out of stock' : `${p.quantity} in stock`}</small>
              </button>
            ))}
          </div>
          {!shown.length && <p className="empty">No products match "{q}".</p>}
        </div>

        <aside className="tape" aria-label="Current bill">
          {error && <div className="msg err" role="alert">{error}</div>}
          {receipt && (
            <div className="msg ok" role="status">
              Bill {receipt.invoice_no} saved<br />{money(receipt.total)} by {receipt.payment_method}
            </div>
          )}
          {!lines.length ? <p className="empty">Tap a product to add it to the bill.</p> : lines.map(({ p, qty }) => (
            <div className="line" key={p.id}>
              <span>{p.name}</span><span>{money(p.price * qty)}</span>
              <span className="qty">
                <button aria-label={`Remove one ${p.name}`} onClick={() => change(p, -1)}>−</button>
                {qty}
                <button aria-label={`Add one ${p.name}`} onClick={() => change(p, 1)}>+</button>
              </span>
              <span />
            </div>
          ))}
          <div className="total"><span>Total</span><span>{money(total)}</span></div>
          <select value={payment} onChange={(e) => setPayment(e.target.value)} aria-label="Payment method">
            <option value="CASH">Cash</option><option value="CARD">Card</option><option value="UPI">UPI</option>
          </select>
          <button className="tag" disabled={!lines.length || busy} onClick={checkout}>
            {busy ? 'Saving...' : 'Complete sale'}
          </button>
        </aside>
      </div>
    </>
  );
}
