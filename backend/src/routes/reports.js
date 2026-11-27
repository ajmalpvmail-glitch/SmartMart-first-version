const router = require('express').Router();
const { getPool } = require('../db');
const { requireRole } = require('../auth');
const { BRANCH_ID, wrap } = require('../util');
const { getAlerts } = require('../alerts');

router.get('/summary', requireRole('Admin', 'Manager', 'Inventory'), wrap(async (req, res) => {
  const pool = await getPool();
  const alerts = await getAlerts();
  const [[stock]] = await pool.query(
    `SELECT COUNT(*) AS products, COALESCE(SUM(i.quantity * p.price), 0) AS stock_value
       FROM products p JOIN inventory i ON i.product_id = p.id AND i.branch_id = ? WHERE p.active = 1`, [BRANCH_ID]);
  const out = { products: stock.products, low_stock: alerts.low_stock.length, expiring: alerts.expiring.length };
  if (['Admin', 'Manager'].includes(req.user.role)) {
    const [[today]] = await pool.query(
      `SELECT COUNT(*) AS sales_today, COALESCE(SUM(total), 0) AS revenue_today
         FROM sales WHERE branch_id = ? AND status = 'COMPLETED' AND DATE(created_at) = CURDATE()`, [BRANCH_ID]);
    Object.assign(out, today, { stock_value: stock.stock_value });
  }
  res.json(out);
}));

router.get('/alerts', requireRole('Admin', 'Manager', 'Inventory'), wrap(async (req, res) => {
  res.json(await getAlerts());
}));

router.get('/top-products', requireRole('Admin', 'Manager'), wrap(async (req, res) => {
  const pool = await getPool();
  const [rows] = await pool.query(
    `SELECT p.name, SUM(si.qty) AS units, SUM(si.line_total) AS revenue
       FROM sale_items si JOIN sales s ON s.id = si.sale_id JOIN products p ON p.id = si.product_id
      WHERE s.status = 'COMPLETED' AND s.branch_id = ?
      GROUP BY p.id, p.name ORDER BY units DESC LIMIT 10`, [BRANCH_ID]);
  res.json(rows);
}));

module.exports = router;
