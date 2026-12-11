const jwt = require('jsonwebtoken');
const env = require('../config/env');
const { getPool } = require('../config/db');
const { UnauthorizedError, ForbiddenError } = require('../utils/errors');

/**
 * Authenticate a Shopkeeper JWT access token.
 * Populates req.auth = { userId, shopId, userType }.
 */
async function authenticateShopkeeper(req, res, next) {
  try {
    const header = req.headers.authorization || '';
    if (!header.startsWith('Bearer ')) {
      throw new UnauthorizedError('Missing or invalid Authorization header');
    }
    const token = header.slice(7).trim();
    const payload = jwt.verify(token, env.jwt.accessSecret);

    if (payload.tokenType !== 'ACCESS' || payload.userType !== 'SHOPKEEPER') {
      throw new UnauthorizedError('Invalid token type');
    }

    req.auth = {
      userId: payload.sub,
      shopId: payload.shopId || null,
      userType: payload.userType,
    };
    return next();
  } catch (err) {
    if (err instanceof UnauthorizedError) return next(err);
    return next(new UnauthorizedError('Invalid or expired access token', 'TOKEN_EXPIRED'));
  }
}

/**
 * Authenticate a temporary registration JWT issued after OTP verification
 * for a new shopkeeper who has not yet completed shop registration.
 */
function authenticateRegistrationToken(req, res, next) {
  try {
    const header = req.headers.authorization || '';
    if (!header.startsWith('Bearer ')) {
      throw new UnauthorizedError('Missing registration token');
    }
    const token = header.slice(7).trim();
    const payload = jwt.verify(token, env.jwt.accessSecret);
    if (payload.tokenType !== 'REGISTRATION') {
      throw new UnauthorizedError('Invalid registration token');
    }
    req.registrationAuth = {
      userId: payload.sub,
      mobileNumber: payload.mobileNumber,
      countryCode: payload.countryCode,
    };
    return next();
  } catch (err) {
    if (err instanceof UnauthorizedError) return next(err);
    return next(new UnauthorizedError('Invalid or expired registration token'));
  }
}

/**
 * Enforce that the authenticated shopkeeper has a VERIFIED and active shop.
 * Blocks PENDING, REJECTED, SUSPENDED, and DEACTIVATED shops from accessing
 * customers, transactions, redemptions, and settings.
 */
async function requireVerifiedShop(req, res, next) {
  try {
    if (!req.auth || !req.auth.shopId) {
      throw new ForbiddenError('Shop registration is not completed', 'SHOP_NOT_REGISTERED');
    }

    const pool = getPool();
    const [rows] = await pool.query(
      `SELECT id, account_status, verification_status, deleted_at
       FROM shops
       WHERE id = ? AND owner_user_id = ? LIMIT 1`,
      [req.auth.shopId, req.auth.userId]
    );

    if (rows.length === 0 || rows[0].deleted_at !== null) {
      throw new ForbiddenError('Shop account not found or deleted', 'SHOP_NOT_FOUND');
    }

    const shop = rows[0];
    if (shop.account_status !== 'VERIFIED') {
      throw new ForbiddenError(
        `Shop account status is ${shop.account_status}. Only VERIFIED shops can access this feature.`,
        `SHOP_STATUS_${shop.account_status}`
      );
    }

    req.shop = shop;
    return next();
  } catch (err) {
    return next(err);
  }
}

/**
 * Authenticate an Admin JWT token and load permissions.
 */
async function authenticateAdmin(req, res, next) {
  try {
    const header = req.headers.authorization || '';
    if (!header.startsWith('Bearer ')) {
      throw new UnauthorizedError('Missing admin Authorization header');
    }
    const token = header.slice(7).trim();
    const payload = jwt.verify(token, env.jwt.adminSecret);

    if (payload.tokenType !== 'ADMIN_ACCESS') {
      throw new UnauthorizedError('Invalid admin token');
    }

    const pool = getPool();
    const [admins] = await pool.query(
      `SELECT a.id, a.full_name, a.email, a.is_active, a.deleted_at, r.name AS role_name
       FROM admin_users a
       JOIN roles r ON r.id = a.role_id
       WHERE a.id = ? LIMIT 1`,
      [payload.sub]
    );

    if (admins.length === 0 || !admins[0].is_active || admins[0].deleted_at !== null) {
      throw new UnauthorizedError('Admin account is inactive or not found');
    }

    const [permRows] = await pool.query(
      `SELECT p.code
       FROM permissions p
       JOIN role_permissions rp ON rp.permission_id = p.id
       JOIN admin_users a ON a.role_id = rp.role_id
       WHERE a.id = ?`,
      [payload.sub]
    );

    req.admin = {
      id: admins[0].id,
      fullName: admins[0].full_name,
      email: admins[0].email,
      role: admins[0].role_name,
      permissions: permRows.map((p) => p.code),
    };
    return next();
  } catch (err) {
    if (err instanceof UnauthorizedError) return next(err);
    return next(new UnauthorizedError('Invalid or expired admin token', 'ADMIN_TOKEN_EXPIRED'));
  }
}

function requirePermission(permissionCode) {
  return (req, res, next) => {
    if (!req.admin || !req.admin.permissions.includes(permissionCode)) {
      return next(new ForbiddenError(`Missing required permission: ${permissionCode}`, 'INSUFFICIENT_PERMISSION'));
    }
    return next();
  };
}

module.exports = {
  authenticateShopkeeper,
  authenticateRegistrationToken,
  requireVerifiedShop,
  authenticateAdmin,
  requirePermission,
};
