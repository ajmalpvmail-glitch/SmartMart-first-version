// Online orders, one view per role:
//   Admin, Inventory : everything (all orders, customer details, cancel)
//   Staff            : packing list only (items + how many are left in stock), can mark "packed"
//   Delivery         : packed orders with customer address, can send out / mark delivered
const router = require('express').Router();
const { getPool } = require('../db');
const { requireRole } = require('../auth');
const { BRANCH_ID, wrap, HttpError, tx, audit } = require('../util');
const { cancelOrder, attachItems } = require('../orders');

router.use(requireRole('Admin', 'Inventory', 'Staff', 'Delivery'));

const NEXT = { PLACED: 'PACKED', PACKED: 'OUT_FOR_DELIVERY', OUT_FOR_DELIVERY: 'DELIVERED' };
// Admin and Inventory may do every step; Staff and Delivery only their own step
const ALLOWED_TARGETS = { Staff: ['PACKED'], Delivery: ['OUT_FOR_DELIVERY', 'DELIVERED'] };

router.get('/', wrap(async (req, res) => {
  const pool = await getPool();
  const role = req.user.role;

  if (role === 'Staff') {
    // Only what to pick and how many are left. No customer, address, price or payment.
    const [orders] = await pool.query(
      `SELECT id, order_no, status, created_at FROM orders
        WHERE branch_id = ? AND status = 'PLACED' ORDER BY id ASC LIMIT 100`, [BRANCH_ID]);
    if (!orders.length) return res.json([]);
    const [items] = await pool.query(
      `SELECT oi.order_id, p.name, oi.qty, COALESCE(i.quantity, 0) AS left_in_stock, p.reorder_level
         FROM order_items oi JOIN products p ON p.id = oi.product_id
         LEFT JOIN inventory i ON i.product_id = p.id AND i.branch_id = ?
        WHERE oi.order_id IN (?)`, [BRANCH_ID, orders.map((o) => o.id)]);
    return res.json(orders.map((o) => ({ ...o, items: items.filter((i) => i.order_id === o.id) })));
  }

  const where = ['o.branch_id = ?'];
  const params = [BRANCH_ID];
  if (role === 'Delivery') where.push("o.status IN ('PACKED','OUT_FOR_DELIVERY')");
  else if (req.query.status) { where.push('o.status = ?'); params.push(req.query.status); }
  const [orders] = await pool.query(
    `SELECT o.id, o.order_no, o.total, o.payment_method, o.status, o.cancel_reason, o.created_at,
            o.delivery_name, o.delivery_phone, o.delivery_address
       FROM orders o WHERE ${where.join(' AND ')} ORDER BY o.id DESC LIMIT 100`, params);
  res.json(await attachItems(orders));
}));

router.post('/:id/status', wrap(async (req, res) => {
  const target = String(req.body.status || '');
  const reason = String(req.body.reason || '').trim();
  const allowed = ALLOWED_TARGETS[req.user.role];
  if (allowed && !allowed.includes(target)) throw new HttpError(403, 'You cannot do this step for an order');

  await tx(async (conn) => {
    const [rows] = await conn.query('SELECT id, order_no, status FROM orders WHERE id = ? FOR UPDATE', [req.params.id]);
    if (!rows.length) throw new HttpError(404, 'Order not found');
    const o = rows[0];
    if (target === 'CANCELLED') {
      if (!NEXT[o.status]) throw new HttpError(409, `A ${o.status.toLowerCase()} order cannot be cancelled`);
      if (!reason) throw new HttpError(400, 'Give a reason for cancelling');
      await cancelOrder(conn, o, req.user.id, reason);
    } else {
      if (NEXT[o.status] !== target) throw new HttpError(409, `Cannot move an order from ${o.status} to ${target}`);
      await conn.query('UPDATE orders SET status = ? WHERE id = ?', [target, o.id]);
    }
    await audit(conn, req.user.id, 'ORDER_STATUS', 'order', o.id, { from: o.status, to: target, reason });
  });
  res.json({ ok: true });
}));

module.exports = router;
