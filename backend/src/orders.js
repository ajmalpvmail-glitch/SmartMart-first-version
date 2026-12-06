const { getPool } = require('./db');
const { BRANCH_ID } = require('./util');

// Cancelling an online order puts every item back into stock.
async function cancelOrder(conn, order, userId, reason) {
  const [items] = await conn.query('SELECT product_id, qty FROM order_items WHERE order_id = ? ORDER BY product_id', [order.id]);
  for (const it of items) {
    await conn.query('UPDATE inventory SET quantity = quantity + ? WHERE product_id = ? AND branch_id = ?',
      [it.qty, it.product_id, BRANCH_ID]);
    await conn.query(
      'INSERT INTO stock_movements (product_id, branch_id, change_qty, type, reference, reason, user_id) VALUES (?,?,?,?,?,?,?)',
      [it.product_id, BRANCH_ID, it.qty, 'VOID', order.order_no, reason, userId]);
  }
  await conn.query('UPDATE orders SET status = ?, cancel_reason = ? WHERE id = ?', ['CANCELLED', reason, order.id]);
}

// Adds an "items" array (name, qty, price) to each order row.
async function attachItems(orders) {
  if (!orders.length) return orders;
  const pool = await getPool();
  const [items] = await pool.query(
    `SELECT oi.order_id, p.name, p.image_url, oi.qty, oi.unit_price, oi.line_total
       FROM order_items oi JOIN products p ON p.id = oi.product_id WHERE oi.order_id IN (?)`, [orders.map((o) => o.id)]);
  return orders.map((o) => ({ ...o, items: items.filter((i) => i.order_id === o.id) }));
}

module.exports = { cancelOrder, attachItems };
