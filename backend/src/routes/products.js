const router = require('express').Router();
const { getPool } = require('../db');
const { requireRole } = require('../auth');
const { BRANCH_ID, wrap, HttpError, tx, audit } = require('../util');

const STAFF = ['Admin', 'Manager', 'Inventory'];

function clean(b, { partial = false } = {}) {
  const price = Number(b.price);
  if (!partial && !b.sku) throw new HttpError(400, 'SKU is required');
  if (!b.name) throw new HttpError(400, 'Product name is required');
  if (!(price >= 0)) throw new HttpError(400, 'Price must be 0 or more');
  const reorder = b.reorder_level === '' || b.reorder_level == null ? 10 : Number(b.reorder_level);
  if (!Number.isInteger(reorder) || reorder < 0) throw new HttpError(400, 'Reorder level must be a whole number');
  const img = b.image_url ? String(b.image_url).trim().slice(0, 500) : null;
  if (img && !/^https?:\/\//i.test(img)) throw new HttpError(400, 'Picture link must start with http:// or https://');
  return {
    sku: b.sku && String(b.sku).trim().toUpperCase(),
    name: String(b.name).trim(),
    category: b.category ? String(b.category).trim() : null,
    price,
    expiry_date: b.expiry_date || null,
    reorder_level: reorder,
    image_url: img,
  };
}

router.get('/', wrap(async (req, res) => {
  const pool = await getPool();
  const [rows] = await pool.query(
    `SELECT p.id, p.sku, p.name, p.category, p.price, p.reorder_level, p.image_key, p.image_url,
            DATE_FORMAT(p.expiry_date, '%Y-%m-%d') AS expiry_date, COALESCE(i.quantity, 0) AS quantity
       FROM products p LEFT JOIN inventory i ON i.product_id = p.id AND i.branch_id = ?
      WHERE p.active = 1 ORDER BY p.name`, [BRANCH_ID]);
  res.json(rows);
}));

router.post('/', requireRole(...STAFF), wrap(async (req, res) => {
  const p = clean(req.body);
  const qty = Number(req.body.quantity || 0);
  if (!Number.isInteger(qty) || qty < 0) throw new HttpError(400, 'Opening quantity must be a whole number');
  const id = await tx(async (conn) => {
    const [r] = await conn.query(
      'INSERT INTO products (sku, name, category, price, expiry_date, reorder_level, image_url) VALUES (?,?,?,?,?,?,?)',
      [p.sku, p.name, p.category, p.price, p.expiry_date, p.reorder_level, p.image_url]);
    await conn.query('INSERT INTO inventory (product_id, branch_id, quantity) VALUES (?,?,?)', [r.insertId, BRANCH_ID, qty]);
    if (qty > 0) {
      await conn.query(
        'INSERT INTO stock_movements (product_id, branch_id, change_qty, type, reason, user_id) VALUES (?,?,?,?,?,?)',
        [r.insertId, BRANCH_ID, qty, 'OPENING', 'Opening quantity', req.user.id]);
    }
    await audit(conn, req.user.id, 'CREATE', 'product', r.insertId, { sku: p.sku, qty });
    return r.insertId;
  });
  res.status(201).json({ id });
}));

router.put('/:id', requireRole(...STAFF), wrap(async (req, res) => {
  const p = clean(req.body, { partial: true });
  await tx(async (conn) => {
    const [old] = await conn.query('SELECT name, price FROM products WHERE id = ? AND active = 1', [req.params.id]);
    if (!old.length) throw new HttpError(404, 'Product not found');
    await conn.query(
      'UPDATE products SET name=?, category=?, price=?, expiry_date=?, reorder_level=?, image_url=? WHERE id=?',
      [p.name, p.category, p.price, p.expiry_date, p.reorder_level, p.image_url, req.params.id]);
    await audit(conn, req.user.id, 'UPDATE', 'product', req.params.id, { from: old[0], to: { name: p.name, price: p.price } });
  });
  res.json({ ok: true });
}));

router.delete('/:id', requireRole('Admin', 'Manager'), wrap(async (req, res) => {
  await tx(async (conn) => {
    const [r] = await conn.query('UPDATE products SET active = 0 WHERE id = ? AND active = 1', [req.params.id]);
    if (!r.affectedRows) throw new HttpError(404, 'Product not found');
    await audit(conn, req.user.id, 'DELETE', 'product', req.params.id);
  });
  res.json({ ok: true });
}));

module.exports = router;
