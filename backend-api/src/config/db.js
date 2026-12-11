const mysql = require('mysql2/promise');
const env = require('./env');

let pool = null;

function getPool() {
  if (!pool) {
    pool = mysql.createPool({
      host: env.db.host,
      port: env.db.port,
      user: env.db.user,
      password: env.db.password,
      database: env.db.database,
      waitForConnections: true,
      connectionLimit: env.db.connectionLimit,
      queueLimit: 0,
      decimalNumbers: false, // Keep DECIMAL as strings or parse explicitly to avoid float drift
      timezone: 'Z',
    });
  }
  return pool;
}

/**
 * Execute a callback inside an ACID MySQL transaction.
 * Automatically commits on success and rolls back on any error.
 * @param {(conn: import('mysql2/promise').PoolConnection) => Promise<T>} fn
 * @template T
 * @returns {Promise<T>}
 */
async function withTransaction(fn) {
  const conn = await getPool().getConnection();
  try {
    await conn.beginTransaction();
    const result = await fn(conn);
    await conn.commit();
    return result;
  } catch (err) {
    await conn.rollback();
    throw err;
  } finally {
    conn.release();
  }
}

async function closePool() {
  if (pool) {
    await pool.end();
    pool = null;
  }
}

module.exports = {
  getPool,
  withTransaction,
  closePool,
};
