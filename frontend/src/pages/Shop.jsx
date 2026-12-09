import { useEffect, useState } from 'react';
import { api, money, clearSession } from '../api.js';
import CustomerAuth from './CustomerAuth.jsx';

const stages = ['PLACED', 'PACKED', 'OUT_FOR_DELIVERY', 'DELIVERED'];
const labels = ['Order placed', 'Packed', 'Out for delivery', 'Delivered'];

const theme = `
.sm-shop {min-height:100vh;background:#f8faf9;color:#17201c;font:16px/1.45 "Segoe UI",system-ui,sans-serif;--navy:#254c41;--line:#d8dfdb;--muted:#53635b;--tag:#ffd474}
.sm-shop * {box-sizing:border-box}
.sm-bar {background:#213e36;color:white;display:flex;align-items:center;gap:20px;padding:14px max(16px,calc((100% - 1710px)/2))}
.sm-brand {font-size:26px;font-weight:800;letter-spacing:-1.5px;background:none;border:0;color:white;padding:0}
.sm-brand span {color:#ffd474}
.sm-search {flex:1;min-width:120px;width:100%;padding:11px 16px;border:0;border-radius:12px;font-size:16px}
.sm-nav {display:flex;align-items:center;flex-wrap:wrap;gap:6px}
.sm-nav button {background:transparent;color:white;border:0;min-height:40px;padding:6px 10px}
.sm-nav .sm-bag {background:#ffdb8d;color:#27372d;border-radius:20px;font-weight:700}
.sm-main {max-width:1740px;margin:auto;padding:22px 15px 50px}
.sm-title {display:flex;align-items:baseline;gap:14px;margin:0 0 14px;flex-wrap:wrap}
.sm-title h1 {font-size:clamp(22px,2.2vw,32px);line-height:1.15;letter-spacing:-.04em;margin:0}
.sm-departments {display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:22px 12px}
.sm-dept {min-width:0;background:white;border:1px solid #d5dbd7;border-radius:18px;padding:15px;display:flex;flex-direction:column}
.sm-dept h2 {margin:0 0 12px}
.sm-dept-title {display:flex;align-items:start;justify-content:space-between;gap:12px;width:100%;padding:0;background:none;border:0;text-align:left;font:700 clamp(18px,1.45vw,24px)/1.18 "Segoe UI",system-ui;color:#171c19}
.sm-chevron {width:12px;height:12px;flex:none;margin:5px 5px 0;border-right:2px solid;border-top:2px solid;transform:rotate(45deg)}
.sm-tiles {display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:22px 10px}
.sm-tile {border:0;padding:0;background:none;text-align:left;font-size:15px;min-width:0;color:#17201c;align-self:start}
.sm-photo {position:relative;display:grid;place-items:center;overflow:hidden;aspect-ratio:1;border-radius:12px;background:#f1e5d6;color:#79634c;font:bold 36px Georgia,serif}
.sm-tile:nth-child(2) .sm-photo {background:#e2eae4}
.sm-tile:nth-child(3) .sm-photo {background:#e7e5ee}
.sm-photo img {position:absolute;inset:0;width:100%;height:100%;object-fit:cover}
.sm-caption {display:block;margin-top:6px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.sm-tile:hover .sm-caption,.sm-dept-title:hover {text-decoration:underline;text-underline-offset:3px}
.sm-back {margin-bottom:14px;background:white;border-radius:20px}
.sm-shop .cards {grid-template-columns:repeat(auto-fill,minmax(min(100%,180px),1fr))}
.sm-shop .card {border-radius:14px;min-width:0}
.sm-shop .cart {position:static;max-width:620px;margin:auto;border-radius:16px;padding:24px}
.sm-shop .cart .tag {width:100%;margin-top:12px}
.market-step {width:100%;display:flex;align-items:center;justify-content:space-between;gap:8px;margin-top:auto}
.market-step button {width:40px;min-height:40px;margin:0}
.sm-shop .stack {margin-top:15px}
.sm-shop :focus-visible {outline:3px solid #aa6100;outline-offset:2px}
@media(max-width:1150px){.sm-departments{grid-template-columns:repeat(3,minmax(0,1fr))}}
@media(max-width:850px){.sm-departments{grid-template-columns:repeat(2,minmax(0,1fr))}.sm-bar{flex-wrap:wrap;gap:8px 12px}.sm-search{order:3;flex-basis:100%}.sm-nav{margin-left:auto}}
@media(max-width:540px){.sm-departments{grid-template-columns:1fr;gap:14px}.sm-dept{padding:14px}.sm-tiles{gap:16px 10px}.sm-main{padding:16px 10px 36px}.sm-nav button{font-size:14px;padding:6px}.sm-shop .cards{grid-template-columns:repeat(2,minmax(0,1fr))}}
.sm-item {display:flex;flex-direction:column;gap:6px;min-width:0;overflow-wrap:anywhere}
.sm-item > button {margin-top:auto;min-height:40px}
.sm-cart-summary {margin-left:auto;display:inline-flex;align-items:center;gap:12px;background:#23493e;color:white;border:0;border-radius:24px;min-height:42px;padding:8px 16px}
.sm-cart-summary strong {border-left:1px solid #ffffff59;padding-left:12px;font-variant-numeric:tabular-nums}
`;

export default function Shop({ session, onSession }) {
  const customer = session?.user;
  const [view, setView] = useState('shop');
  const [products, setProducts] = useState(null);
  const [cfg, setCfg] = useState({ delivery_fee:40, free_delivery_above:500 });
  const [q, setQ] = useState('');
  const [cat, setCat] = useState('');
  const [cart, setCart] = useState({});
  const [form, setForm] = useState({ name:'', phone:'', address:'', payment_method:'COD' });
  const [error, setError] = useState('');
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const refresh = () => api('/shop/products').then(setProducts).catch(e => setError(e.message));
  useEffect(() => { refresh(); api('/shop/config').then(setCfg).catch(() => {}); }, []);
  useEffect(() => { if (customer) setForm(f => ({ ...f, name:f.name || customer.name })); }, [customer]);

  const catalog = products || [];
  const departments = new Map();
  for (const product of catalog) {
    const department = product.category || 'Other groceries';
    if (!departments.has(department)) departments.set(department, []);
    departments.get(department).push(product);
  }
  const [picked, setPicked] = useState(null);
  function browse(category = '', product = null) {
    setCat(category);
    setPicked(product);
    setQ('');
    setView('shop');
  }
  const overview = !cat && !q.trim() && picked === null;
  const shown = catalog.filter(p => (picked === null || p.id === picked) && (!cat || (p.category || 'Other groceries') === cat) && p.name.toLowerCase().includes(q.trim().toLowerCase()));
  const lines = catalog.filter(p => cart[p.id] > 0);
  const count = lines.reduce((n,p) => n + cart[p.id], 0);
  const subtotal = lines.reduce((n,p) => n + p.price * cart[p.id], 0);
  const fee = count && subtotal < cfg.free_delivery_above ? Number(cfg.delivery_fee) : 0;

  function change(p, step) {
    setError('');
    setCart(previous => {
      const next = (previous[p.id] || 0) + step;
      if (next < 0 || (step > 0 && next > p.quantity)) return previous;
      return { ...previous, [p.id]:next };
    });
  }

  function quantity(p, className) {
    return <span className={className} role="group" aria-label={p.name + ' quantity'}>
      <button aria-label={'Remove one ' + p.name} onClick={() => change(p,-1)}>−</button>
      <span>{cart[p.id]}</span>
      <button aria-label={'Add one ' + p.name} disabled={cart[p.id] >= p.quantity} onClick={() => change(p,1)}>+</button>
    </span>;
  }

  async function placeOrder(e) {
    e.preventDefault();
    if (busy || !count) return;
    setBusy(true);
    setError('');
    try {
      const order = await api('/shop/orders', { method:'POST', body:{ ...form, items:lines.map(p => ({ product_id:p.id, qty:cart[p.id] })) } });
      setCart({});
      setNote('Order ' + order.order_no + ' placed. Total ' + money(order.total) + '.');
      refresh();
      setView('orders');
    } catch (err) { setError(err.message); refresh(); }
    finally { setBusy(false); }
  }

  const field = key => ({ value:form[key], onChange:e => setForm({ ...form, [key]:e.target.value }) });

  return <div className="sm-shop">
    <style>{theme}</style>
    <header className="sm-bar">
      <button className="sm-brand" aria-label="SmartMart home" onClick={() => browse()}>Smart<span>Mart</span></button>
      <input type="search" className="sm-search" aria-label="Search products" placeholder="Search SmartMart" value={q}
        onChange={e => { setQ(e.target.value); setPicked(null); setCat(''); setView('shop'); }} />
      <nav className="sm-nav" aria-label="Customer navigation">
        {customer && <button onClick={() => { setNote(''); setView('orders'); }}>My orders</button>}
        {customer ? <button onClick={() => { clearSession(); onSession(null); browse(); }}>Sign out</button>
          : <button onClick={() => setView('auth')}>Sign in / Register</button>}
        <button className="sm-bag" onClick={() => setView('cart')}>Cart ({count})</button>
      </nav>
    </header>
    <main className="sm-main">
      {view === 'auth' && <CustomerAuth onDone={s => { onSession(s); setView(count ? 'cart' : 'shop'); }} onCancel={() => setView('shop')} />}
      {view === 'orders' && <MyOrders note={note} />}
      {view === 'shop' && <>
        {!overview && <button className="sm-back" onClick={() => browse()}>Back to departments</button>}
        <div className="sm-title"><h1>{overview ? 'Shop by department' : picked !== null ? shown[0]?.name || 'Product' : cat || 'Search results'}</h1>{overview && <button className="sm-cart-summary" onClick={() => setView('cart')}>
          <span>Cart ({count})</span><strong aria-live="polite">{money(subtotal)}</strong>
        </button>}</div>
            {error && <div className="msg err" role="alert">{error}</div>}
            {!products && !error && <p role="status">Loading groceries…</p>}
            {products && !shown.length && <p className="empty">No products found. Try another search or category.</p>}
            {overview ? <div className="sm-departments">
              {Array.from(departments, ([name, items]) => (
                <section className="sm-dept" key={name}>
                  <h2><button className="sm-dept-title" onClick={() => browse(name)} aria-label={'Shop all ' + name}>
                    {name}<span className="sm-chevron" aria-hidden="true" />
                  </button></h2>
                  <div className="sm-tiles">{items.slice(0, 4).map(product => (
                    <article className="sm-item" key={product.id}>
                      <span className="sm-photo" aria-hidden="true">
                        {product.name.charAt(0)}
                        {product.image_url && <img src={product.image_url} alt="" loading="lazy" onError={e => { e.currentTarget.hidden = true; }} />}
                      </span>
                      <strong>{product.name}</strong>
                      <span>{money(product.price)}</span>
                      {cart[product.id] ? quantity(product, 'market-step') : (
                        <button className="primary" disabled={product.quantity <= 0} onClick={() => change(product, 1)}>
                          {product.quantity > 0 ? 'Add to cart' : 'Out of stock'}
                        </button>
                      )}
                    </article>
                  ))}</div>
                </section>
              ))}
            </div> : <div className="cards">{shown.map(p => <article className="card" key={p.id}>
              <div className="pic"><span aria-hidden="true">{p.name.charAt(0)}</span>
                {p.image_url && <img key={p.image_url} src={p.image_url} alt={p.name} loading="lazy" onError={e => { e.currentTarget.style.display = 'none'; }} />}
              </div>
              <strong>{p.name}</strong><span>{money(p.price)}</span>
              <span className={'pill ' + (p.quantity <= 0 ? 'out' : p.quantity <= 5 ? 'low' : '')}>
                {p.quantity <= 0 ? 'Out of stock' : p.quantity <= 5 ? 'Only ' + p.quantity + ' left' : p.quantity + ' in stock'}
              </span>
              {cart[p.id] ? quantity(p,'market-step') : <button className="primary" disabled={p.quantity <= 0} onClick={() => change(p,1)}>Add to cart</button>}
            </article>)}</div>}
      </>}
      {view === 'cart' && <>
          <button className="sm-back" onClick={() => browse()}>Continue shopping</button>
          {error && <div className="msg err" role="alert">{error}</div>}
          <aside className="cart" id="market-cart" aria-label="Your cart" tabIndex={-1}>
            <h2>Your cart ({count})</h2>
            {!count && <p className="empty">Add items to start your order.</p>}
            {lines.map(p => <div className="cart-line" key={p.id}>
              <span>{p.name}<br/><small>{money(p.price)} each</small></span>{quantity(p,'qty')}
            </div>)}
            {count > 0 && <>
              <div className="sum"><span>Items</span>{money(subtotal)}</div>
              <div className="sum"><span>Delivery</span>{fee ? money(fee) : 'Free'}</div>
              <div className="sum big"><span>Total</span>{money(subtotal + fee)}</div>
              {fee > 0 && <small>Add {money(cfg.free_delivery_above - subtotal)} for free delivery.</small>}
              {!customer ? <button className="tag" onClick={() => setView('auth')}>Sign in to order</button> :
                <form className="stack" onSubmit={placeOrder}>
                  <label>Name<input required autoComplete="name" {...field('name')}/></label>
                  <label>Phone<input required type="tel" autoComplete="tel" {...field('phone')}/></label>
                  <label>Delivery address<textarea required rows="3" autoComplete="street-address" {...field('address')}/></label>
                  <label>Payment<select {...field('payment_method')}><option value="COD">Cash on delivery</option><option value="UPI">UPI on delivery</option></select></label>
                  <button className="tag" disabled={busy}>{busy ? 'Placing order…' : 'Place order'}</button>
                </form>}
            </>}
          </aside>
      </>}
    </main>
  </div>;
}

function MyOrders({note}) {
  const [orders,setOrders] = useState(null);
  const [error,setError] = useState('');
  const load = () => api('/shop/orders').then(setOrders).catch(e => setError(e.message));
  useEffect(() => { load(); }, []);
  async function cancel(order) {
    if (!window.confirm('Cancel order ' + order.order_no + '?')) return;
    try { await api('/shop/orders/' + order.id + '/cancel', { method:'POST' }); load(); }
    catch (e) { setError(e.message); }
  }
  return <section><h1>My orders</h1>
    {note && <p className="msg ok" role="status">{note}</p>}
    {error && <p className="msg err" role="alert">{error}</p>}
    {!orders && !error && <p>Loading orders…</p>}
    {orders?.length === 0 && <p>You have not placed any orders yet.</p>}
    {orders?.map(o => <article className="panel" key={o.id}>
      <div className="row"><strong>{o.order_no}</strong><span>{new Date(o.created_at).toLocaleString('en-IN')}</span></div>
      {o.status === 'CANCELLED' ? <p><span className="pill out">Cancelled</span> {o.cancel_reason}</p> :
        <ol className="steps" aria-label="Delivery progress">{stages.map((s,i) => <li key={s} className={i <= stages.indexOf(o.status) ? 'done' : ''}>{labels[i]}</li>)}</ol>}
      <ul className="plain">{o.items.map((item,i) => <li key={i}>{item.qty} × {item.name}<span>{money(item.line_total)}</span></li>)}</ul>
      <p>Delivery {o.delivery_fee ? money(o.delivery_fee) : 'free'} · <strong>Total {money(o.total)}</strong> · {o.payment_method === 'COD' ? 'Cash on delivery' : 'UPI on delivery'}<br/><small>To: {o.delivery_address}</small></p>
      {o.status === 'PLACED' && <button className="danger" onClick={() => cancel(o)}>Cancel order</button>}
    </article>)}
  </section>;
}