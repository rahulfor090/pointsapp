const fs = require('fs');
const path = require('path');
const bcrypt = require('bcryptjs');
const mysql = require('mysql2/promise');
const env = require('../config/env');

async function seed() {
  const seedSqlPath = path.resolve(__dirname, '../../../database/seeds/001_roles_and_admin.sql');
  const rolesSql = fs.readFileSync(seedSqlPath, 'utf8');

  const conn = await mysql.createConnection({
    host: env.db.host,
    port: env.db.port,
    user: env.db.user,
    password: env.db.password,
    database: env.db.database,
    multipleStatements: true,
  });

  try {
    console.log('[seed] Seeding roles & permissions...');
    await conn.query(rolesSql);

    // Seed local dev Super Admin if not present
    const [existing] = await conn.query(
      'SELECT id FROM admin_users WHERE email = ? LIMIT 1',
      [env.seedAdmin.email]
    );

    if (existing.length === 0) {
      const passwordHash = await bcrypt.hash(env.seedAdmin.password, 12);
      await conn.query(
        `INSERT INTO admin_users (role_id, full_name, email, password_hash, is_active)
         VALUES (1, ?, ?, ?, 1)`,
        [env.seedAdmin.name, env.seedAdmin.email, passwordHash]
      );
      console.log(`[seed] Created local dev Super Admin: ${env.seedAdmin.email}`);
    } else {
      console.log(`[seed] Super Admin already exists: ${env.seedAdmin.email}`);
    }

    console.log('[seed] Seed completed successfully.');
  } finally {
    await conn.end();
  }
}

seed().catch((err) => {
  console.error('[seed] Failed:', err.message);
  process.exit(1);
});
