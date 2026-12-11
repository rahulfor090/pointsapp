const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const env = require('../config/env');
const { getPool, withTransaction } = require('../config/db');
const { UnauthorizedError, NotFoundError, BadRequestError } = require('../utils/errors');
const { recordAuditLog } = require('./audit.service');

async function adminLogin({ email, password, ipAddress = null }) {
  const pool = getPool();
  const [rows] = await pool.query(
    `SELECT a.id, a.full_name, a.email, a.password_hash, a.is_active, a.deleted_at,
            r.name AS role_name
     FROM admin_users a
     JOIN roles r ON r.id = a.role_id
     WHERE a.email = ? LIMIT 1`,
    [email]
  );

  if (rows.length === 0 || rows[0].deleted_at !== null || !rows[0].is_active) {
    throw new UnauthorizedError('Invalid email or password', 'INVALID_ADMIN_CREDENTIALS');
  }

  const admin = rows[0];
  const valid = await bcrypt.compare(password, admin.password_hash);
  if (!valid) {
    throw new UnauthorizedError('Invalid email or password', 'INVALID_ADMIN_CREDENTIALS');
  }

  await pool.query('UPDATE admin_users SET last_login_at = NOW() WHERE id = ?', [admin.id]);

  const [permRows] = await pool.query(
    `SELECT p.code
     FROM permissions p
     JOIN role_permissions rp ON rp.permission_id = p.id
     JOIN admin_users a ON a.role_id = rp.role_id
     WHERE a.id = ?`,
    [admin.id]
  );

  const accessToken = jwt.sign(
    {
      sub: admin.id,
      role: admin.role_name,
      tokenType: 'ADMIN_ACCESS',
    },
    env.jwt.adminSecret,
    { expiresIn: '8h' }
  );

  await recordAuditLog({
    actorType: 'ADMIN',
    actorId: admin.id,
    action: 'ADMIN_LOGIN',
    entityType: 'ADMIN_USER',
    entityId: admin.id,
    ipAddress,
  });

  return {
    accessToken,
    admin: {
      id: admin.id,
      fullName: admin.full_name,
      email: admin.email,
      role: admin.role_name,
      permissions: permRows.map((p) => p.code),
    },
  };
}

async function getPlatformDashboard() {
  const pool = getPool();

  const [[shopCounts]] = await pool.query(
    `SELECT COUNT(*) AS total_shopkeepers,
            SUM(CASE WHEN account_status = 'VERIFIED' THEN 1 ELSE 0 END) AS verified_shopkeepers,
            SUM(CASE WHEN account_status = 'PENDING' THEN 1 ELSE 0 END) AS pending_shopkeepers,
            SUM(CASE WHEN account_status = 'SUSPENDED' THEN 1 ELSE 0 END) AS suspended_shopkeepers,
            SUM(CASE WHEN account_status = 'REJECTED' THEN 1 ELSE 0 END) AS rejected_shopkeepers,
            SUM(CASE WHEN account_status = 'DEACTIVATED' THEN 1 ELSE 0 END) AS deactivated_shopkeepers
     FROM shops
     WHERE deleted_at IS NULL`
  );

  const [[custCount]] = await pool.query(
    'SELECT COUNT(*) AS total_customers FROM shop_customers WHERE deleted_at IS NULL'
  );

  const [[txStats]] = await pool.query(
    `SELECT COUNT(*) AS total_transactions,
            COALESCE(SUM(purchase_amount), 0.00) AS total_sales,
            COALESCE(SUM(points_earned), 0.00) AS total_rewards_issued
     FROM transactions`
  );

  const [[rdmStats]] = await pool.query(
    `SELECT COALESCE(SUM(redemption_amount), 0.00) AS total_rewards_redeemed
     FROM redemptions`
  );

  return {
    totalShopkeepers: Number(shopCounts.total_shopkeepers || 0),
    verifiedShopkeepers: Number(shopCounts.verified_shopkeepers || 0),
    pendingShopkeepers: Number(shopCounts.pending_shopkeepers || 0),
    suspendedShopkeepers: Number(shopCounts.suspended_shopkeepers || 0),
    rejectedShopkeepers: Number(shopCounts.rejected_shopkeepers || 0),
    deactivatedShopkeepers: Number(shopCounts.deactivated_shopkeepers || 0),
    totalCustomers: Number(custCount.total_customers || 0),
    totalTransactions: Number(txStats.total_transactions || 0),
    totalSales: txStats.total_sales,
    totalRewardsIssued: txStats.total_rewards_issued,
    totalRewardsRedeemed: rdmStats.total_rewards_redeemed,
  };
}

async function listShops({ page = 1, limit = 20, search = '', status = '' } = {}) {
  const pool = getPool();
  const safeLimit = Math.min(Math.max(parseInt(limit, 10) || 20, 1), 100);
  const safePage = Math.max(parseInt(page, 10) || 1, 1);
  const offset = (safePage - 1) * safeLimit;

  const params = [];
  let where = 'WHERE s.deleted_at IS NULL';

  if (status) {
    where += ' AND s.account_status = ?';
    params.push(status.toUpperCase());
  }
  if (search && search.trim()) {
    const term = `%${search.trim()}%`;
    where += ' AND (s.shop_name LIKE ? OR p.owner_name LIKE ? OR p.mobile_number LIKE ? OR p.village LIKE ? OR p.district LIKE ?)';
    params.push(term, term, term, term, term);
  }

  const [rows] = await pool.query(
    `SELECT s.id, s.shop_code, s.shop_name, s.category, s.account_status, s.verification_status,
            s.verified_at, s.created_at,
            p.owner_name, p.mobile_number, p.village, p.district, p.state, p.pin_code
     FROM shops s
     JOIN shopkeeper_profiles p ON p.shop_id = s.id
     ${where}
     ORDER BY s.created_at DESC
     LIMIT ? OFFSET ?`,
    [...params, safeLimit, offset]
  );

  const [countRows] = await pool.query(
    `SELECT COUNT(*) AS total
     FROM shops s
     JOIN shopkeeper_profiles p ON p.shop_id = s.id
     ${where}`,
    params
  );

  return {
    items: rows,
    pagination: { page: safePage, limit: safeLimit, total: Number(countRows[0].total) },
  };
}

async function getShopDetailsForAdmin(shopId) {
  const pool = getPool();
  const [rows] = await pool.query(
    `SELECT s.*, p.owner_name, p.mobile_number, p.whatsapp_number, p.email,
            p.address_line, p.village, p.district, p.state, p.pin_code, p.shop_description,
            st.default_loyalty_percentage, st.rounding_policy
     FROM shops s
     JOIN shopkeeper_profiles p ON p.shop_id = s.id
     LEFT JOIN shop_settings st ON st.shop_id = s.id
     WHERE s.id = ? AND s.deleted_at IS NULL
     LIMIT 1`,
    [shopId]
  );

  if (rows.length === 0) {
    throw new NotFoundError('Shop not found');
  }

  const [verifications] = await pool.query(
    `SELECT sv.*, a.full_name AS admin_name
     FROM shop_verifications sv
     JOIN admin_users a ON a.id = sv.admin_id
     WHERE sv.shop_id = ?
     ORDER BY sv.created_at DESC`,
    [shopId]
  );

  return { shop: rows[0], verificationHistory: verifications };
}

async function transitionShopStatus({ shopId, adminId, action, reason = '', ipAddress = null }) {
  const transitions = {
    APPROVE: { accountStatus: 'VERIFIED', verificationStatus: 'APPROVED', setVerifiedAt: true },
    REJECT: { accountStatus: 'REJECTED', verificationStatus: 'REJECTED', setVerifiedAt: false },
    ACTIVATE: { accountStatus: 'VERIFIED', verificationStatus: null, setVerifiedAt: false },
    DEACTIVATE: { accountStatus: 'DEACTIVATED', verificationStatus: null, setVerifiedAt: false },
    SUSPEND: { accountStatus: 'SUSPENDED', verificationStatus: null, setVerifiedAt: false },
  };

  const target = transitions[action];
  if (!target) {
    throw new BadRequestError(`Unsupported action: ${action}`);
  }

  return withTransaction(async (conn) => {
    const [rows] = await conn.query(
      'SELECT id, account_status, verification_status FROM shops WHERE id = ? AND deleted_at IS NULL FOR UPDATE',
      [shopId]
    );
    if (rows.length === 0) {
      throw new NotFoundError('Shop not found');
    }

    const prevStatus = rows[0].account_status;
    await conn.query(
      `UPDATE shops
       SET account_status = ?,
           verification_status = COALESCE(?, verification_status),
           verified_at = ${target.setVerifiedAt ? 'NOW()' : 'verified_at'}
       WHERE id = ?`,
      [target.accountStatus, target.verificationStatus, shopId]
    );

    await conn.query(
      `INSERT INTO shop_verifications (shop_id, admin_id, action, previous_status, new_status, reason)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [shopId, adminId, action, prevStatus, target.accountStatus, reason || null]
    );

    await recordAuditLog({
      conn,
      actorType: 'ADMIN',
      actorId: adminId,
      shopId,
      action: `SHOP_${action}`,
      entityType: 'SHOP',
      entityId: shopId,
      metadata: { previousStatus: prevStatus, newStatus: target.accountStatus, reason },
      ipAddress,
    });

    return {
      shopId,
      previousStatus: prevStatus,
      newStatus: target.accountStatus,
    };
  });
}

async function resetShopkeeperPin({ shopId, adminId, newPin, reason = 'Admin assisted PIN reset', ipAddress = null }) {
  const newPinHash = await bcrypt.hash(newPin, 10);

  return withTransaction(async (conn) => {
    const [shops] = await conn.query(
      'SELECT id, owner_user_id FROM shops WHERE id = ? AND deleted_at IS NULL LIMIT 1',
      [shopId]
    );
    if (shops.length === 0) {
      throw new NotFoundError('Shop not found');
    }

    const ownerUserId = shops[0].owner_user_id;
    await conn.query('UPDATE users SET pin_hash = ? WHERE id = ?', [newPinHash, ownerUserId]);
    await conn.query(
      `UPDATE refresh_tokens SET revoked_at = NOW()
       WHERE subject_type = 'USER' AND subject_id = ? AND revoked_at IS NULL`,
      [ownerUserId]
    );

    await recordAuditLog({
      conn,
      actorType: 'ADMIN',
      actorId: adminId,
      shopId,
      action: 'SHOPKEEPER_PIN_RESET',
      entityType: 'USER',
      entityId: ownerUserId,
      metadata: { reason },
      ipAddress,
    });

    return { shopId, ownerUserId, reset: true };
  });
}

async function listAdminTransactions({ page = 1, limit = 25, shopId = null, fromDate = '', toDate = '' } = {}) {
  const pool = getPool();
  const safeLimit = Math.min(Math.max(parseInt(limit, 10) || 25, 1), 100);
  const safePage = Math.max(parseInt(page, 10) || 1, 1);
  const offset = (safePage - 1) * safeLimit;

  const params = [];
  let where = 'WHERE 1=1';
  if (shopId) {
    where += ' AND t.shop_id = ?';
    params.push(shopId);
  }
  if (fromDate) {
    where += ' AND t.transaction_at >= ?';
    params.push(new Date(fromDate));
  }
  if (toDate) {
    where += ' AND t.transaction_at <= ?';
    params.push(new Date(toDate));
  }

  const [rows] = await pool.query(
    `SELECT t.id, t.transaction_ref, t.shop_id, s.shop_name, sc.mobile_number, sc.customer_name,
            t.purchase_amount, t.applied_loyalty_percentage, t.points_earned, t.transaction_at
     FROM transactions t
     JOIN shops s ON s.id = t.shop_id
     JOIN shop_customers sc ON sc.id = t.shop_customer_id
     ${where}
     ORDER BY t.transaction_at DESC
     LIMIT ? OFFSET ?`,
    [...params, safeLimit, offset]
  );

  return { items: rows, pagination: { page: safePage, limit: safeLimit } };
}

async function listAdminRedemptions({ page = 1, limit = 25, shopId = null, fromDate = '', toDate = '' } = {}) {
  const pool = getPool();
  const safeLimit = Math.min(Math.max(parseInt(limit, 10) || 25, 1), 100);
  const safePage = Math.max(parseInt(page, 10) || 1, 1);
  const offset = (safePage - 1) * safeLimit;

  const params = [];
  let where = 'WHERE 1=1';
  if (shopId) {
    where += ' AND r.shop_id = ?';
    params.push(shopId);
  }
  if (fromDate) {
    where += ' AND r.redeemed_at >= ?';
    params.push(new Date(fromDate));
  }
  if (toDate) {
    where += ' AND r.redeemed_at <= ?';
    params.push(new Date(toDate));
  }

  const [rows] = await pool.query(
    `SELECT r.id, r.redemption_ref, r.shop_id, s.shop_name, sc.mobile_number, sc.customer_name,
            r.redemption_amount, r.redemption_type, r.product_name, r.redeemed_at
     FROM redemptions r
     JOIN shops s ON s.id = r.shop_id
     JOIN shop_customers sc ON sc.id = r.shop_customer_id
     ${where}
     ORDER BY r.redeemed_at DESC
     LIMIT ? OFFSET ?`,
    [...params, safeLimit, offset]
  );

  return { items: rows, pagination: { page: safePage, limit: safeLimit } };
}

async function getPlatformReports({ shopId = null, fromDate = '', toDate = '' } = {}) {
  const pool = getPool();
  const params = [];
  let where = 'WHERE 1=1';
  if (shopId) {
    where += ' AND t.shop_id = ?';
    params.push(shopId);
  }
  if (fromDate) {
    where += ' AND t.transaction_at >= ?';
    params.push(new Date(fromDate));
  }
  if (toDate) {
    where += ' AND t.transaction_at <= ?';
    params.push(new Date(toDate));
  }

  const [byShop] = await pool.query(
    `SELECT s.id AS shop_id, s.shop_name, s.account_status,
            COUNT(t.id) AS transaction_count,
            COALESCE(SUM(t.purchase_amount), 0.00) AS total_sales,
            COALESCE(SUM(t.points_earned), 0.00) AS total_points_issued
     FROM shops s
     LEFT JOIN transactions t ON t.shop_id = s.id ${where.replace('WHERE 1=1', '')}
     WHERE s.deleted_at IS NULL ${shopId ? 'AND s.id = ?' : ''}
     GROUP BY s.id, s.shop_name, s.account_status
     ORDER BY total_sales DESC
     LIMIT 100`,
    shopId ? [...params, shopId] : params
  );

  return { shops: byShop };
}

async function listAuditLogs({ page = 1, limit = 50, shopId = null } = {}) {
  const pool = getPool();
  const safeLimit = Math.min(Math.max(parseInt(limit, 10) || 50, 1), 200);
  const safePage = Math.max(parseInt(page, 10) || 1, 1);
  const offset = (safePage - 1) * safeLimit;

  const params = [];
  let where = '';
  if (shopId) {
    where = 'WHERE shop_id = ?';
    params.push(shopId);
  }

  const [rows] = await pool.query(
    `SELECT id, actor_type, actor_id, shop_id, action, entity_type, entity_id, metadata, ip_address, created_at
     FROM audit_logs
     ${where}
     ORDER BY id DESC
     LIMIT ? OFFSET ?`,
    [...params, safeLimit, offset]
  );

  return { items: rows, pagination: { page: safePage, limit: safeLimit } };
}

module.exports = {
  adminLogin,
  getPlatformDashboard,
  listShops,
  getShopDetailsForAdmin,
  transitionShopStatus,
  resetShopkeeperPin,
  listAdminTransactions,
  listAdminRedemptions,
  getPlatformReports,
  listAuditLogs,
};
