const { getPool } = require('./db');

const BRANCH_ID = Number(process.env.BRANCH_ID || 1);
const wrap = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);

class HttpError extends Error {
  constructor(status, message) { super(message); this.status = status; }
}

// Runs fn(conn) inside one DB transaction: commit on success, rollback on any error.
async function tx(fn) {
  const pool = await getPool();
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    const result = await fn(conn);
    await conn.commit();
    return result;
  } catch (e) {
    await conn.rollback();
    throw e;
  } finally {
    conn.release();
  }
}

// Business audit record: who, what, when (why goes in details).
async function audit(conn, userId, action, entity, entityId, details = {}) {
  await conn.query(
    'INSERT INTO audit_logs (user_id, action, entity, entity_id, details) VALUES (?,?,?,?,?)',
    [userId, action, entity, String(entityId ?? ''), JSON.stringify(details)]
  );
}

module.exports = { BRANCH_ID, wrap, HttpError, tx, audit };
