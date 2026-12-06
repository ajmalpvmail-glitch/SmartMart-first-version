// Customer side of SmartMart: public product list, customer accounts, online orders with delivery.
const router = require('express').Router();
const bcrypt = require('bcryptjs');
const rateLimit = require('express-rate-limit');
const { getPool } = require('../db');
const { sign, requireAuth, requireRole } = require('../auth');
const { BRANCH_ID, wrap, HttpError, tx, audit } = require('../util');
const { cancelOrder, attachItems } = require('../orders');

const FEE = Number(process.env.DELIVERY_FEE || 40);
const FREE_ABOVE = Number(process.env.FREE_DELIVERY_ABOVE || 500);
const limiter = rateLimit({ windowMs: 15 * 60 * 1000, limit: 30, standardHeaders: true, legacyHeaders: false });
const customerOnly = [requireAuth, requireRole('Customer')];
const money = (n) => Math.round(n * 100) / 100;

router.get('/config', (req, res) => res.json({ delivery_fee: FEE, free_delivery_above: FREE_ABOVE }));

// Public: what the shop sells, with live stock and the picture
router.get('/products', wrap(async (req, res) => {
  const pool = await getPool();
  const [rows] = await pool.query(
    `SELECT p.id, p.name, p.category, p.price, p.image_url, COALESCE(i.quantity, 0) AS quantity
       FROM products p LEFT JOIN inventory i ON i.product_id = p.id AND i.branch_id = ?
      WHERE p.active = 1 AND (p.expiry_date IS NULL OR p.expiry_date >= CURDATE())
      ORDER BY p.category, p.name`, [BRANCH_ID]);
  res.json(rows);
}));

router.post('/register', limiter, wrap(async (req, res) => {
  const { name, email, password, phone } = req.body || {};
  if (!name || !email) throw new HttpError(400, 'Name and email are required');
  if (!password || String(password).length < 8) throw new HttpError(400, 'Password must be at least 8 characters');
  const pool = await getPool();
  let id;
  try {
    const [r] = await pool.query('INSERT INTO customers (name, email, password_hash, phone) VALUES (?,?,?,?)',
      [String(name).trim(), String(email).toLowerCase(), await bcrypt.hash(String(password), 12), phone || null]);
    id = r.insertId;
  } catch (e) {
    if (e.code === 'ER_DUP_ENTRY') throw new HttpError(409, 'An account with this email already exists');
    throw e;
  }
  const user = { id, name: String(name).trim(), role: 'Customer' };
  res.status(201).json({ token: sign(user), user });
}));

router.post('/login', limiter, wrap(async (req, res) => {
  const { email, password } = req.body || {};
  if (!email || !password) throw new HttpError(400, 'Enter your email and password');
  const pool = await getPool();
  const [rows] = await pool.query('SELECT * FROM customers WHERE email = ?', [String(email).toLowerCase()]);
  const c = rows[0];
  if (!c || !(await bcrypt.compare(String(password), c.password_hash))) throw new HttpError(401, 'Email or password is wrong');
  const user = { id: c.id, name: c.name, role: 'Customer' };
  res.json({ token: sign(user), user });
}));

// Place an online order. Same safety rule as the POS: one transaction, stock is checked and
// reduced together with the order, so two customers can never buy the last item.
router.post('/orders', ...customerOnly, wrap(async (req, res) => {
  const { items, payment_method = 'COD', name, phone, address } = req.body || {};
  if (!Array.isArray(items) || !items.length) throw new HttpError(400, 'Your cart is empty');
  if (!['COD', 'UPI'].includes(payment_method)) throw new HttpError(400, 'Choose cash on delivery or UPI');
  if (!name || !String(address || '').trim() || !/^[0-9+\- ]{8,15}$/.test(String(phone || ''))) {
    throw new HttpError(400, 'Enter your name, a valid phone number and the delivery address');
  }
  const wanted = new Map();
  for (const it of items) {
    const id = Number(it.product_id), qty = Number(it.qty);
    if (!Number.isInteger(id) || !Number.isInteger(qty) || qty <= 0 || qty > 50) throw new HttpError(400, 'Invalid cart item');
    wanted.set(id, (wanted.get(id) || 0) + qty);
  }
  const ids = [...wanted.keys()].sort((a, b) => a - b);

  const order = await tx(async (conn) => {
    const lines = [];
    let subtotal = 0;
    for (const id of ids) {
      const [rows] = await conn.query(
        `SELECT p.id, p.name, p.price, i.quantity
           FROM products p JOIN inventory i ON i.product_id = p.id AND i.branch_id = ?
          WHERE p.id = ? AND p.active = 1 FOR UPDATE OF i`, [BRANCH_ID, id]);
      if (!rows.length) throw new HttpError(404, 'One of the products is no longer sold');
      const r = rows[0], qty = wanted.get(id);
      if (r.quantity < qty) throw new HttpError(409, `Sorry, only ${r.quantity} of ${r.name} left`);
      const line_total = money(r.price * qty); // price always comes from the database
      subtotal += line_total;
      lines.push({ product_id: id, name: r.name, qty, unit_price: r.price, line_total });
    }
    subtotal = money(subtotal);
    const delivery_fee = subtotal >= FREE_ABOVE ? 0 : FEE;
    const total = money(subtotal + delivery_fee);
    const order_no = `ORD-${Date.now().toString(36).toUpperCase()}${Math.floor(Math.random() * 90 + 10)}`;
    const [o] = await conn.query(
      `INSERT INTO orders (order_no, customer_id, branch_id, subtotal, delivery_fee, total, payment_method,
                           delivery_name, delivery_phone, delivery_address) VALUES (?,?,?,?,?,?,?,?,?,?)`,
      [order_no, req.user.id, BRANCH_ID, subtotal, delivery_fee, total, payment_method,
       String(name).trim(), String(phone).trim(), String(address).trim().slice(0, 500)]);
    for (const l of lines) {
      await conn.query('INSERT INTO order_items (order_id, product_id, qty, unit_price, line_total) VALUES (?,?,?,?,?)',
        [o.insertId, l.product_id, l.qty, l.unit_price, l.line_total]);
      await conn.query('UPDATE inventory SET quantity = quantity - ? WHERE product_id = ? AND branch_id = ?',
        [l.qty, l.product_id, BRANCH_ID]);
      await conn.query(
        'INSERT INTO stock_movements (product_id, branch_id, change_qty, type, reference, reason, user_id) VALUES (?,?,?,?,?,?,NULL)',
        [l.product_id, BRANCH_ID, -l.qty, 'SALE', order_no, 'Online order']);
    }
    await audit(conn, null, 'ORDER', 'order', o.insertId, { order_no, customer_id: req.user.id, total });
    return { id: o.insertId, order_no, subtotal, delivery_fee, total, payment_method, status: 'PLACED' };
  });
  res.status(201).json(order);
}));

router.get('/orders', ...customerOnly, wrap(async (req, res) => {
  const pool = await getPool();
  const [orders] = await pool.query(
    `SELECT id, order_no, subtotal, delivery_fee, total, payment_method, status, cancel_reason, delivery_address, created_at
       FROM orders WHERE customer_id = ? ORDER BY id DESC LIMIT 50`, [req.user.id]);
  res.json(await attachItems(orders));
}));

// A customer can cancel only until the shop starts packing
router.post('/orders/:id/cancel', ...customerOnly, wrap(async (req, res) => {
  await tx(async (conn) => {
    const [rows] = await conn.query('SELECT id, order_no, status FROM orders WHERE id = ? AND customer_id = ? FOR UPDATE',
      [req.params.id, req.user.id]);
    if (!rows.length) throw new HttpError(404, 'Order not found');
    if (rows[0].status !== 'PLACED') throw new HttpError(409, 'The shop has already started packing this order. Please call the shop to cancel.');
    await cancelOrder(conn, rows[0], null, 'Cancelled by customer');
    await audit(conn, null, 'ORDER_CANCEL', 'order', rows[0].id, { by: 'customer', customer_id: req.user.id });
  });
  res.json({ ok: true });
}));

module.exports = router;
