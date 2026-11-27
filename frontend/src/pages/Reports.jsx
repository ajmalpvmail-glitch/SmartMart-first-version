import { useEffect, useState } from 'react';
import { api, money } from '../api.js';

export default function Reports() {
  const today = new Date().toISOString().slice(0, 10);
  const [from, setFrom] = useState(today);
  const [to, setTo] = useState(today);
  const [sales, setSales] = useState([]);
  const [top, setTop] = useState([]);
  const [error, setError] = useState('');
  const [note, setNote] = useState('');

  const load = () => Promise.all([api(`/sales?from=${from}&to=${to}`), api('/reports/top-products')])
    .then(([s, t]) => { setSales(s); setTop(t); })
    .catch((e) => setError(e.message));
  useEffect(() => { load(); }, [from, to]);

  const revenue = sales.filter((s) => s.status === 'COMPLETED').reduce((t, s) => t + s.total, 0);

  async function voidSale(s) {
    const reason = window.prompt(`Why are you voiding ${s.invoice_no}? Its stock goes back on the shelf.`);
    if (!reason) return;
    setError(''); setNote('');
    try {
      await api(`/sales/${s.id}/void`, { method: 'POST', body: { reason } });
      setNote(`${s.invoice_no} voided and stock restored`);
      load();
    } catch (e) { setError(e.message); }
  }

  return (
    <>
      <h1>Sales</h1>
      {error && <div className="msg err" role="alert">{error}</div>}
      {note && <div className="msg ok" role="status">{note}</div>}

      <div className="panel">
        <div className="row">
          <label>From<input type="date" value={from} max={to} onChange={(e) => setFrom(e.target.value)} /></label>
          <label>To<input type="date" value={to} min={from} onChange={(e) => setTo(e.target.value)} /></label>
          <div><strong>{money(revenue)}</strong><br /><span className="empty">completed sales in this period</span></div>
        </div>
      </div>

      <div className="panel table-wrap">
        {!sales.length ? <p className="empty">No sales in this period.</p> : (
          <table>
            <thead><tr><th>Bill</th><th>Time</th><th>Cashier</th><th>Payment</th><th className="num">Total</th><th>Status</th><th /></tr></thead>
            <tbody>{sales.map((s) => (
              <tr key={s.id}>
                <td>{s.invoice_no}</td><td>{new Date(s.created_at).toLocaleString('en-IN')}</td>
                <td>{s.cashier}</td><td>{s.payment_method}</td><td className="num">{money(s.total)}</td>
                <td><span className={'pill' + (s.status === 'VOIDED' ? ' out' : '')} title={s.void_reason || ''}>{s.status === 'VOIDED' ? 'Voided' : 'Completed'}</span></td>
                <td>{s.status === 'COMPLETED' && <button className="link danger" onClick={() => voidSale(s)}>Void</button>}</td>
              </tr>
            ))}</tbody>
          </table>
        )}
      </div>

      <div className="panel table-wrap">
        <h2>Best sellers</h2>
        {!top.length ? <p className="empty">Sell something to see the best sellers here.</p> : (
          <table>
            <thead><tr><th>Product</th><th className="num">Units sold</th><th className="num">Revenue</th></tr></thead>
            <tbody>{top.map((t) => <tr key={t.name}><td>{t.name}</td><td className="num">{t.units}</td><td className="num">{money(t.revenue)}</td></tr>)}</tbody>
          </table>
        )}
      </div>
    </>
  );
}
