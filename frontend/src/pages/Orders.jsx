import { useEffect, useState } from 'react';
import { api, money } from '../api.js';

const NEXT = { PLACED: ['PACKED', 'Mark packed'], PACKED: ['OUT_FOR_DELIVERY', 'Send for delivery'], OUT_FOR_DELIVERY: ['DELIVERED', 'Mark delivered'] };
const NAME = { PLACED: 'New', PACKED: 'Packed', OUT_FOR_DELIVERY: 'Out for delivery', DELIVERED: 'Delivered', CANCELLED: 'Cancelled' };

export default function Orders({ user }) {
  const role = user.role;
  const full = role === 'Admin' || role === 'Inventory'; // everyone else gets a limited view
  const [orders, setOrders] = useState([]);
  const [status, setStatus] = useState('');
  const [error, setError] = useState('');

  const load = () => api('/orders' + (full && status ? `?status=${status}` : '')).then(setOrders).catch((e) => setError(e.message));
  // New orders appear on their own (checked every 15 seconds)
  useEffect(() => { load(); const t = setInterval(load, 15000); return () => clearInterval(t); }, [status]);

  async function move(o, target, reason) {
    setError('');
    try { await api(`/orders/${o.id}/status`, { method: 'POST', body: { status: target, reason } }); load(); }
    catch (e) { setError(e.message); }
  }

  function cancel(o) {
    const reason = window.prompt(`Why are you cancelling ${o.order_no}? Its stock goes back on the shelf.`);
    if (reason) move(o, 'CANCELLED', reason);
  }

  // ---- Staff: packing list only (no customer details, prices or payment)
  if (role === 'Staff') {
    return (
      <>
        <h1>Items to pack</h1>
        {error && <div className="msg err" role="alert">{error}</div>}
        {!orders.length && <p className="empty">No orders waiting to be packed.</p>}
        {orders.map((o) => (
          <div className="panel" key={o.id}>
            <div className="row" style={{ justifyContent: 'space-between' }}>
              <strong>{o.order_no}</strong>
              <span>{new Date(o.created_at).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })}</span>
            </div>
            <ul className="plain">
              {o.items.map((i) => (
                <li key={i.name}>
                  <span><strong>{i.qty} ×</strong> {i.name}</span>
                  <span className={'pill' + (i.left_in_stock === 0 ? ' out' : i.left_in_stock <= i.reorder_level ? ' low' : '')}>
                    {i.left_in_stock} left in stock
                  </span>
                </li>
              ))}
            </ul>
            <button className="primary" onClick={() => move(o, 'PACKED')}>Mark packed</button>
          </div>
        ))}
      </>
    );
  }

  // ---- Admin, Inventory (everything) and Delivery (packed orders with address)
  const isDelivery = role === 'Delivery';
  return (
    <>
      <h1>{isDelivery ? 'Deliveries' : 'Online orders'}</h1>
      {error && <div className="msg err" role="alert">{error}</div>}
      {full && (
        <div className="row" style={{ marginBottom: 14 }}>
          <label>Show
            <select value={status} onChange={(e) => setStatus(e.target.value)}>
              <option value="">All orders</option>
              {Object.entries(NAME).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
            </select>
          </label>
        </div>
      )}
      {!orders.length && <p className="empty">No orders to show.</p>}
      {orders.map((o) => (
        <div className="panel" key={o.id}>
          <div className="row" style={{ justifyContent: 'space-between' }}>
            <strong>{o.order_no}</strong>
            <span className={'pill' + (o.status === 'CANCELLED' ? ' out' : o.status === 'PLACED' ? ' low' : '')}>{NAME[o.status]}</span>
          </div>
          <p>
            {o.delivery_name} · <a href={`tel:${o.delivery_phone}`}>{o.delivery_phone}</a><br />
            <small className="empty">{o.delivery_address}</small>
          </p>
          <ul className="plain">{o.items.map((i) => <li key={i.name}>{i.qty} × {i.name}</li>)}</ul>
          <p>
            <strong>{money(o.total)}</strong> · {o.payment_method === 'COD' ? 'Collect cash' : 'Collect UPI'} · {new Date(o.created_at).toLocaleString('en-IN')}
            {o.cancel_reason && <><br /><small className="empty">Cancelled: {o.cancel_reason}</small></>}
          </p>
          <div className="row">
            {NEXT[o.status] && (full || o.status !== 'PLACED') && (
              <button className="primary" onClick={() => move(o, NEXT[o.status][0])}>{NEXT[o.status][1]}</button>
            )}
            {NEXT[o.status] && full && <button className="danger" onClick={() => cancel(o)}>Cancel order</button>}
          </div>
        </div>
      ))}
    </>
  );
}
