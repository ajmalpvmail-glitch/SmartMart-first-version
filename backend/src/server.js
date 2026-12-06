const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const morgan = require('morgan');
const bcrypt = require('bcryptjs');
const { getPool } = require('./db');
const { requireAuth, requireRole } = require('./auth');
const { wrap } = require('./util');
const { getAlerts } = require('./alerts');

const app = express();
app.set('trust proxy', 1); // behind nginx
app.use(helmet());
app.use(cors({ origin: process.env.CORS_ORIGIN || false }));
app.use(express.json({ limit: '100kb' }));
app.use(morgan('combined'));

// Used by Docker/CI health checks (and the pipeline's rollback decision)
app.get('/api/health', async (req, res) => {
  try {
    const pool = await getPool();
    await pool.query('SELECT 1');
    res.json({ status: 'ok' });
  } catch {
    res.status(503).json({ status: 'database unavailable' });
  }
});

// Called by the EventBridge-scheduled Lambda (no user login, shared token instead)
app.get('/api/internal/check-alerts', (req, res, next) => {
  const t = process.env.INTERNAL_TOKEN;
  if (!t || req.headers['x-internal-token'] !== t) return res.status(401).json({ error: 'Unauthorized' });
  next();
}, wrap(async (req, res) => res.json(await getAlerts())));

app.use('/api/auth', require('./routes/auth'));
const STAFF = ['Admin', 'Manager', 'Cashier', 'Inventory'];
app.use('/api/products', requireAuth, requireRole(...STAFF), require('./routes/products'));
app.use('/api/stock', requireAuth, require('./routes/stock'));
app.use('/api/sales', requireAuth, require('./routes/sales'));
app.use('/api/reports', requireAuth, require('./routes/reports'));
app.use('/api/orders', requireAuth, require('./routes/orders')); // staff: manage online orders
app.use('/api/shop', require('./routes/shop'));                   // customers: browse, register, order

app.use((req, res) => res.status(404).json({ error: 'Not found' }));
app.use((err, req, res, next) => {
  if (err.code === 'ER_DUP_ENTRY') return res.status(409).json({ error: 'That value already exists (SKU or email)' });
  if (err.status) return res.status(err.status).json({ error: err.message });
  console.error(err);
  res.status(500).json({ error: 'Something went wrong on the server' });
});

// First start: create the Admin (and optional demo users for each role) when the users table is empty.
async function seedUsers() {
  const pass = process.env.ADMIN_PASSWORD;
  if (!pass) return;
  const pool = await getPool();
  const [[{ n }]] = await pool.query('SELECT COUNT(*) AS n FROM users');
  if (n > 0) return;
  const hash = await bcrypt.hash(pass, 12);
  const users = [['Store Admin', 'admin@smartmart.local', 'Admin']];
  if (process.env.SEED_DEMO_USERS === 'true') {
    users.push(['Store Manager', 'manager@smartmart.local', 'Manager'],
               ['Cashier One', 'cashier@smartmart.local', 'Cashier'],
               ['Stock Keeper', 'inventory@smartmart.local', 'Inventory']);
  }
  for (const [name, email, role] of users) {
    await pool.query('INSERT INTO users (name, email, password_hash, role) VALUES (?,?,?,?)', [name, email, hash, role]);
  }
  console.log(`Seeded ${users.length} user(s)`);
}

async function start(retries = 15) {
  try {
    await seedUsers();
  } catch (e) {
    if (retries <= 0) throw e;
    console.log('Waiting for database...', e.code || e.message);
    await new Promise((r) => setTimeout(r, 3000));
    return start(retries - 1);
  }
  const port = process.env.PORT || 4000;
  app.listen(port, () => console.log(`SmartMart API listening on ${port}`));
}
start().catch((e) => { console.error(e); process.exit(1); });
