const router = require('express').Router();
const bcrypt = require('bcryptjs');
const rateLimit = require('express-rate-limit');
const { getPool } = require('../db');
const { sign, requireAuth, requireRole } = require('../auth');
const { wrap, HttpError, tx, audit } = require('../util');

const ROLES = ['Admin', 'Manager', 'Cashier', 'Inventory', 'Staff', 'Delivery'];
// A Manager can add these roles only (never Admin or another Manager)
const MANAGER_CAN_ADD = ['Staff', 'Delivery', 'Cashier', 'Inventory'];
const loginLimiter = rateLimit({ windowMs: 15 * 60 * 1000, limit: 30, standardHeaders: true, legacyHeaders: false });

router.post('/login', loginLimiter, wrap(async (req, res) => {
  const { email, password } = req.body || {};
  if (!email || !password) throw new HttpError(400, 'Enter your email and password');
  const pool = await getPool();
  const [rows] = await pool.query('SELECT * FROM users WHERE email = ? AND active = 1', [String(email).toLowerCase()]);
  const user = rows[0];
  const ok = user && (await bcrypt.compare(String(password), user.password_hash));
  if (!ok) throw new HttpError(401, 'Email or password is wrong');
  res.json({ token: sign(user), user: { id: user.id, name: user.name, role: user.role } });
}));

router.get('/users', requireAuth, requireRole('Admin', 'Manager'), wrap(async (req, res) => {
  const pool = await getPool();
  const onlyShopStaff = req.user.role === 'Manager';
  const [rows] = await pool.query(
    `SELECT id, name, email, role, active FROM users ${onlyShopStaff ? 'WHERE role IN (?)' : ''} ORDER BY name`,
    onlyShopStaff ? [MANAGER_CAN_ADD] : []);
  res.json(rows);
}));

router.post('/users', requireAuth, requireRole('Admin', 'Manager'), wrap(async (req, res) => {
  const { name, email, password, role } = req.body || {};
  if (!name || !email || !ROLES.includes(role)) throw new HttpError(400, 'Name, email and a valid role are required');
  if (req.user.role === 'Manager' && !MANAGER_CAN_ADD.includes(role)) {
    throw new HttpError(403, 'Managers can add Staff, Delivery, Cashier and Inventory accounts only');
  }
  if (!password || String(password).length < 8) throw new HttpError(400, 'Password must be at least 8 characters');
  const hash = await bcrypt.hash(String(password), 12);
  const id = await tx(async (conn) => {
    const [r] = await conn.query('INSERT INTO users (name, email, password_hash, role) VALUES (?,?,?,?)',
      [name, String(email).toLowerCase(), hash, role]);
    await audit(conn, req.user.id, 'CREATE', 'user', r.insertId, { email, role });
    return r.insertId;
  });
  res.status(201).json({ id, name, email, role });
}));

module.exports = router;
