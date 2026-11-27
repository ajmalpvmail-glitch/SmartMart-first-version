const router = require('express').Router();
const { getPool } = require('../db');
const { requireRole } = require('../auth');
const { BRANCH_ID, wrap, HttpError, tx, audit } = require('../util');

const PAYMENTS = ['CASH', 'CARD', 'UPI'];

// POS checkout. Everything happens in ONE transaction: if any line fails
// (not enough stock, bad product) nothing is saved and stock is untouched.
router.post('/checkout', requireRole('Admin', 'Manager', 'Cashier'), wrap(async (req, res) => {
  const { items, payment_method = 'CASH' } = req.body || {};
  if (!Array.isArray(items) || !items.length) throw new HttpError(400, 'The cart is empty');
  if (!PAYMENTS.includes(payment_method)) throw new HttpError(400, 'Choose cash, card or UPI');

  const wanted = new Map();
  for (const it of items) {
    const id = Number(it.product_id), qty = Number(it.qty);
    if (!Number.isInteger(id) || !Number.isInteger(qty) || qty <= 0) throw new HttpError(400, 'Invalid cart item');
    wanted.set(id, (wanted.get(id) || 0) + qty);
  }
  const ids = [...wanted.keys()].sort((a, b) => a - b); // fixed lock order avoids deadlocks

  const sale = await tx(async (conn) => {
    const lines = [];
    let total = 0;
    for (const id of ids) {
      const [rows] = await conn.query(
        `SELECT p.id, p.name, p.price, i.quantity
           FROM products p JOIN inventory i ON i.product_id = p.id AND i.branch_id = ?
          WHERE p.id = ? AND p.active = 1 FOR UPDATE OF i`, [BRANCH_ID, id]);
      if (!rows.length) throw new HttpError(404, `Product ${id} was not found`);
      const r = rows[0], qty = wanted.get(id);
      if (r.quantity < qty) throw new HttpError(409, `Not enough stock for ${r.name}: ${r.quantity} left`);
      const line_total = Math.round(r.price * qty * 100) / 100; // price always comes from the DB
      total += line_total;
      lines.push({ product_id: id, name: r.name, qty, unit_price: r.price, line_total });
    }
    total = Math.round(total * 100) / 100;
    const invoice_no = `INV-${Date.now().toString(36).toUpperCase()}${Math.floor(Math.random() * 90 + 10)}`;
    const [s] = await conn.query(
      'INSERT INTO sales (invoice_no, branch_id, cashier_id, total, payment_method) VALUES (?,?,?,?,?)',
      [invoice_no, BRANCH_ID, req.user.id, total, payment_method]);
    for (const l of lines) {
      await conn.query('INSERT INTO sale_items (sale_id, product_id, qty, unit_price, line_total) VALUES (?,?,?,?,?)',
        [s.insertId, l.product_id, l.qty, l.unit_price, l.line_total]);
      await conn.query('UPDATE inventory SET quantity = quantity - ? WHERE product_id = ? AND branch_id = ?',
        [l.qty, l.product_id, BRANCH_ID]);
      await conn.query(
        'INSERT INTO stock_movements (product_id, branch_id, change_qty, type, reference, user_id) VALUES (?,?,?,?,?,?)',
        [l.product_id, BRANCH_ID, -l.qty, 'SALE', invoice_no, req.user.id]);
    }
    await audit(conn, req.user.id, 'CHECKOUT', 'sale', s.insertId, { invoice_no, total });
    return { id: s.insertId, invoice_no, total, payment_method, items: lines };
  });
  res.status(201).json(sale);
}));

router.get('/', requireRole('Admin', 'Manager'), wrap(async (req, res) => {
  const pool = await getPool();
  const from = req.query.from || '1970-01-01';
  const to = req.query.to || '2999-12-31';
  const [rows] = await pool.query(
    `SELECT s.id, s.invoice_no, s.total, s.payment_method, s.status, s.void_reason, s.created_at, u.name AS cashier
       FROM sales s JOIN users u ON u.id = s.cashier_id
      WHERE s.branch_id = ? AND DATE(s.created_at) BETWEEN ? AND ? ORDER BY s.id DESC LIMIT 200`, [BRANCH_ID, from, to]);
  res.json(rows);
}));

// Void: marks the sale voided and puts the stock back. Reason is required and audited.
router.post('/:id/void', requireRole('Admin', 'Manager'), wrap(async (req, res) => {
  const reason = String(req.body.reason || '').trim();
  if (!reason) throw new HttpError(400, 'Give a reason for the void');
  await tx(async (conn) => {
    const [rows] = await conn.query('SELECT id, invoice_no, status FROM sales WHERE id = ? FOR UPDATE', [req.params.id]);
    if (!rows.length) throw new HttpError(404, 'Sale not found');
    if (rows[0].status !== 'COMPLETED') throw new HttpError(409, 'This sale is already voided');
    const [items] = await conn.query('SELECT product_id, qty FROM sale_items WHERE sale_id = ? ORDER BY product_id', [rows[0].id]);
    for (const it of items) {
      await conn.query('UPDATE inventory SET quantity = quantity + ? WHERE product_id = ? AND branch_id = ?',
        [it.qty, it.product_id, BRANCH_ID]);
      await conn.query(
        'INSERT INTO stock_movements (product_id, branch_id, change_qty, type, reference, reason, user_id) VALUES (?,?,?,?,?,?,?)',
        [it.product_id, BRANCH_ID, it.qty, 'VOID', rows[0].invoice_no, reason, req.user.id]);
    }
    await conn.query('UPDATE sales SET status = ?, void_reason = ? WHERE id = ?', ['VOIDED', reason, rows[0].id]);
    await audit(conn, req.user.id, 'VOID', 'sale', rows[0].id, { invoice_no: rows[0].invoice_no, reason });
  });
  res.json({ ok: true });
}));

module.exports = router;
