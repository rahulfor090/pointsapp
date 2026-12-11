const fs = require('fs');
const path = require('path');
const mysql = require('mysql2/promise');
const env = require('../config/env');

async function migrate() {
  const schemaPath = path.resolve(__dirname, '../../../database/schema.sql');
  const sql = fs.readFileSync(schemaPath, 'utf8');

  const conn = await mysql.createConnection({
    host: env.db.host,
    port: env.db.port,
    user: env.db.user,
    password: env.db.password,
    multipleStatements: true,
  });

  try {
    console.log('[migrate] Running schema.sql...');
    await conn.query(sql);

    // Ensure pin_hash column exists on existing installations
    const [cols] = await conn.query(
      `SELECT COLUMN_NAME FROM INFORMATION_SCHEMA.COLUMNS
       WHERE TABLE_SCHEMA = ? AND TABLE_NAME = 'users' AND COLUMN_NAME = 'pin_hash'`,
      [env.db.database]
    );
    if (cols.length === 0) {
      await conn.query('ALTER TABLE users ADD COLUMN pin_hash VARCHAR(255) NULL AFTER user_type');
      console.log('[migrate] Added pin_hash column to users table.');
    }

    console.log('[migrate] Database schema applied successfully.');
  } finally {
    await conn.end();
  }
}

migrate().catch((err) => {
  console.error('[migrate] Failed:', err.message);
  process.exit(1);
});
