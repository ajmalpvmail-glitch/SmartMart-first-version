const router = require('express').Router();
const { getPool } = require('../db');
const { requireRole } = require('../auth');
const { BRANCH_ID, wrap, HttpError, tx, audit } = require('../util');

router.use(requireRole('Admin', 'Manager', 'Inventory'));

// Manual stock change: positive = restock, negative = damage/correction. Never goes below zero.
router.post('/adjust', wrap(async (req, res) => {
  const productId = Number(req.body.product_id);
  const change = Number(req.body.change);
  const reason = String(req.body.reason || '').trim();
  if (!Number.isInteger(productId)) throw new HttpError(400, 'Choose a product');
  if (!Number.isInteger(change) || change === 0) throw new HttpError(400, 'Change must be a whole number, not 0');
  if (!reason) throw new HttpError(400, 'Give a reason for the change');

  const result = await tx(async (conn) => {
    const [rows] = await conn.query(
      'SELECT quantity FROM inventory WHERE product_id = ? AND branch_id = ? FOR UPDATE', [productId, BRANCH_ID]);
    if (!rows.length) throw new HttpError(404, 'Product not found');
    const next = rows[0].quantity + change;
    if (next < 0) throw new HttpError(409, `Only ${rows[0].quantity} in stock, cannot remove ${-change}`);
    await conn.query('UPDATE inventory SET quantity = ? WHERE product_id = ? AND branch_id = ?', [next, productId, BRANCH_ID]);
    await conn.query(
      'INSERT INTO stock_movements (product_id, branch_id, change_qty, type, reason, user_id) VALUES (?,?,?,?,?,?)',
      [productId, BRANCH_ID, change, change > 0 ? 'RESTOCK' : 'ADJUSTMENT', reason, req.user.id]);
    await audit(conn, req.user.id, 'STOCK_ADJUST', 'product', productId, { change, reason, new_quantity: next });
    return { quantity: next };
  });
  res.json(result);
}));

router.get('/movements', wrap(async (req, res) => {
  const pool = await getPool();
  const [rows] = await pool.query(
    `SELECT m.id, p.name AS product, m.change_qty, m.type, m.reference, m.reason, COALESCE(u.name, 'Online customer') AS user, m.created_at
       FROM stock_movements m JOIN products p ON p.id = m.product_id LEFT JOIN users u ON u.id = m.user_id
      WHERE m.branch_id = ? ORDER BY m.id DESC LIMIT 100`, [BRANCH_ID]);
  res.json(rows);
}));

module.exports = router;
