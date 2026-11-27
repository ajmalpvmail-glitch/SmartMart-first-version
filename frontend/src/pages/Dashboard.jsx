import { useEffect, useState } from 'react';
import { api, money } from '../api.js';

export default function Dashboard({ user }) {
  const [sum, setSum] = useState(null);
  const [alerts, setAlerts] = useState(null);
  const [error, setError] = useState('');
  const sees = ['Admin', 'Manager'].includes(user.role);

  useEffect(() => {
    Promise.all([api('/reports/summary'), api('/reports/alerts')])
      .then(([s, a]) => { setSum(s); setAlerts(a); })
      .catch((e) => setError(e.message));
  }, []);

  if (error) return <div className="msg err">{error}</div>;
  if (!sum) return <p className="empty">Loading dashboard...</p>;

  return (
    <>
      <h1>Dashboard</h1>
      <div className="stats">
        {sees && <div className="stat"><b>{money(sum.revenue_today)}</b><span>Sales today ({sum.sales_today} bills)</span></div>}
        {sees && <div className="stat"><b>{money(sum.stock_value)}</b><span>Stock value at selling price</span></div>}
        <div className="stat"><b>{sum.products}</b><span>Products</span></div>
        <div className={'stat' + (sum.low_stock ? ' warn' : '')}><b>{sum.low_stock}</b><span>Low on stock</span></div>
        <div className={'stat' + (sum.expiring ? ' warn' : '')}><b>{sum.expiring}</b><span>Expiring in {alerts.expiry_window_days} days</span></div>
      </div>

      <div className="panel">
        <h2>Reorder soon</h2>
        {!alerts.low_stock.length ? <p className="empty">Nothing is below its reorder level.</p> : (
          <div className="table-wrap"><table>
            <thead><tr><th>Product</th><th className="num">In stock</th><th className="num">Reorder at</th></tr></thead>
            <tbody>{alerts.low_stock.map((p) => (
              <tr key={p.id}><td>{p.name}</td><td className="num">{p.quantity}</td><td className="num">{p.reorder_level}</td></tr>
            ))}</tbody>
          </table></div>
        )}
      </div>

      <div className="panel">
        <h2>Expiring soon</h2>
        {!alerts.expiring.length ? <p className="empty">No products expire in the next {alerts.expiry_window_days} days.</p> : (
          <div className="table-wrap"><table>
            <thead><tr><th>Product</th><th className="num">Units</th><th>Expires</th></tr></thead>
            <tbody>{alerts.expiring.map((p) => (
              <tr key={p.id}><td>{p.name}</td><td className="num">{p.quantity}</td><td>{p.expiry_date}</td></tr>
            ))}</tbody>
          </table></div>
        )}
      </div>
    </>
  );
}
