const { getPool } = require('./db');
const { BRANCH_ID } = require('./util');

async function getAlerts() {
  const pool = await getPool();
  const days = Number(process.env.EXPIRY_ALERT_DAYS || 7);
  const [low_stock] = await pool.query(
    `SELECT p.id, p.sku, p.name, i.quantity, p.reorder_level
       FROM products p JOIN inventory i ON i.product_id = p.id AND i.branch_id = ?
      WHERE p.active = 1 AND i.quantity <= p.reorder_level
      ORDER BY i.quantity ASC`, [BRANCH_ID]);
  const [expiring] = await pool.query(
    `SELECT p.id, p.sku, p.name, i.quantity, DATE_FORMAT(p.expiry_date, '%Y-%m-%d') AS expiry_date
       FROM products p JOIN inventory i ON i.product_id = p.id AND i.branch_id = ?
      WHERE p.active = 1 AND i.quantity > 0 AND p.expiry_date IS NOT NULL
        AND p.expiry_date <= DATE_ADD(CURDATE(), INTERVAL ? DAY)
      ORDER BY p.expiry_date ASC`, [BRANCH_ID, days]);
  return { low_stock, expiring, expiry_window_days: days };
}

module.exports = { getAlerts };
