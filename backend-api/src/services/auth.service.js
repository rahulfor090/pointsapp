const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const env = require('../config/env');
const { getPool, withTransaction } = require('../config/db');
const {
  generateOtp,
  hashOtp,
  verifyOtpHash,
  hashToken,
  generateReference,
} = require('../utils/crypto');
const {
  BadRequestError,
  UnauthorizedError,
  ConflictError,
  TooManyRequestsError,
} = require('../utils/errors');
const { sendOtpNotification } = require('./whatsapp.service');
const { recordAuditLog } = require('./audit.service');

function signAccessToken({ userId, shopId }) {
  return jwt.sign(
    {
      sub: userId,
      shopId,
      userType: 'SHOPKEEPER',
      tokenType: 'ACCESS',
    },
    env.jwt.accessSecret,
    { expiresIn: env.jwt.accessExpiresIn }
  );
}

function signRegistrationToken({ userId, mobileNumber, countryCode }) {
  return jwt.sign(
    {
      sub: userId,
      mobileNumber,
      countryCode,
      tokenType: 'REGISTRATION',
    },
    env.jwt.accessSecret,
    { expiresIn: env.jwt.registrationExpiresIn }
  );
}

function signRefreshToken({ userId, shopId }) {
  return jwt.sign(
    {
      sub: userId,
      shopId,
      userType: 'SHOPKEEPER',
      tokenType: 'REFRESH',
    },
    env.jwt.refreshSecret,
    { expiresIn: env.jwt.refreshExpiresIn }
  );
}

async function issueSessionTokens(conn, { userId, shopId }) {
  const accessToken = signAccessToken({ userId, shopId });
  const refreshToken = signRefreshToken({ userId, shopId });
  const tokenHash = hashToken(refreshToken);
  const expiresAt = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000);

  await conn.query(
    `INSERT INTO refresh_tokens (subject_type, subject_id, token_hash, expires_at)
     VALUES ('USER', ?, ?, ?)`,
    [userId, tokenHash, expiresAt]
  );

  return { accessToken, refreshToken };
}

async function sendOtp({ mobileNumber, countryCode = '+91', purpose = 'LOGIN', ipAddress = null }) {
  const pool = getPool();

  // Check resend cooldown
  const [recentRows] = await pool.query(
    `SELECT created_at
     FROM otp_requests
     WHERE country_code = ? AND mobile_number = ? AND purpose = ?
     ORDER BY id DESC LIMIT 1`,
    [countryCode, mobileNumber, purpose]
  );

  if (recentRows.length > 0) {
    const elapsedSec = (Date.now() - new Date(recentRows[0].created_at).getTime()) / 1000;
    if (elapsedSec < env.otp.resendCooldownSeconds) {
      const waitSec = Math.ceil(env.otp.resendCooldownSeconds - elapsedSec);
      throw new TooManyRequestsError(
        `Please wait ${waitSec} seconds before requesting another OTP`,
        'OTP_COOLDOWN'
      );
    }
  }

  const otp = generateOtp();
  const otpHash = hashOtp(mobileNumber, purpose, otp);
  const expiresAt = new Date(Date.now() + env.otp.expiryMinutes * 60 * 1000);

  const delivery = await sendOtpNotification({ mobileNumber, countryCode, otp });

  await pool.query(
    `INSERT INTO otp_requests
     (mobile_number, country_code, purpose, otp_hash, channel, delivery_status, max_attempts, expires_at, ip_address)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      mobileNumber,
      countryCode,
      purpose,
      otpHash,
      delivery.channel,
      delivery.deliveryStatus,
      env.otp.maxAttempts,
      expiresAt,
      ipAddress,
    ]
  );

  return {
    mobileNumber,
    countryCode,
    purpose,
    channel: delivery.channel,
    expiresInSeconds: env.otp.expiryMinutes * 60,
    cooldownSeconds: env.otp.resendCooldownSeconds,
  };
}

async function verifyOtp({ mobileNumber, countryCode = '+91', purpose = 'LOGIN', otp, ipAddress = null }) {
  const pool = getPool();

  const [rows] = await pool.query(
    `SELECT id, otp_hash, attempts, max_attempts, expires_at, verified_at
     FROM otp_requests
     WHERE country_code = ? AND mobile_number = ? AND purpose = ?
     ORDER BY id DESC LIMIT 1`,
    [countryCode, mobileNumber, purpose]
  );

  if (rows.length === 0) {
    throw new BadRequestError('No OTP request found. Please request a new OTP.', 'OTP_NOT_FOUND');
  }

  const record = rows[0];
  if (record.verified_at !== null) {
    throw new BadRequestError('OTP has already been used. Please request a new OTP.', 'OTP_ALREADY_USED');
  }
  if (new Date(record.expires_at).getTime() < Date.now()) {
    throw new BadRequestError('OTP has expired. Please request a new OTP.', 'OTP_EXPIRED');
  }
  if (record.attempts >= record.max_attempts) {
    throw new TooManyRequestsError('Maximum OTP attempts exceeded. Please request a new OTP.', 'OTP_MAX_ATTEMPTS');
  }

  const isValid = verifyOtpHash(mobileNumber, purpose, otp, record.otp_hash);
  if (!isValid) {
    await pool.query('UPDATE otp_requests SET attempts = attempts + 1 WHERE id = ?', [record.id]);
    const remaining = record.max_attempts - (record.attempts + 1);
    throw new BadRequestError(
      `Invalid OTP. ${remaining} attempt(s) remaining.`,
      'OTP_INVALID'
    );
  }

  await pool.query('UPDATE otp_requests SET verified_at = NOW() WHERE id = ?', [record.id]);

  if (purpose === 'SENSITIVE_ACTION') {
    return { verified: true, purpose };
  }

  return withTransaction(async (conn) => {
    // Upsert user
    const [existingUsers] = await conn.query(
      `SELECT id, is_active, deleted_at
       FROM users
       WHERE country_code = ? AND mobile_number = ? AND user_type = 'SHOPKEEPER'
       LIMIT 1`,
      [countryCode, mobileNumber]
    );

    let userId;
    if (existingUsers.length === 0) {
      const [ins] = await conn.query(
        `INSERT INTO users (mobile_number, country_code, user_type, is_active, last_login_at)
         VALUES (?, ?, 'SHOPKEEPER', 1, NOW())`,
        [mobileNumber, countryCode]
      );
      userId = ins.insertId;
    } else {
      const u = existingUsers[0];
      if (u.deleted_at !== null || !u.is_active) {
        throw new UnauthorizedError('This account has been deactivated or deleted', 'ACCOUNT_DELETED');
      }
      userId = u.id;
      await conn.query('UPDATE users SET last_login_at = NOW() WHERE id = ?', [userId]);
    }

    // Check if shop exists
    const [shops] = await conn.query(
      `SELECT id, shop_code, shop_name, account_status, verification_status
       FROM shops
       WHERE owner_user_id = ? AND deleted_at IS NULL
       LIMIT 1`,
      [userId]
    );

    if (shops.length === 0) {
      const registrationToken = signRegistrationToken({ userId, mobileNumber, countryCode });
      return {
        registrationRequired: true,
        registrationToken,
        user: { id: userId, mobileNumber, countryCode },
      };
    }

    const shop = shops[0];
    const tokens = await issueSessionTokens(conn, { userId, shopId: shop.id });

    await recordAuditLog({
      conn,
      actorType: 'SHOPKEEPER',
      actorId: userId,
      shopId: shop.id,
      action: 'SHOPKEEPER_LOGIN',
      entityType: 'USER',
      entityId: userId,
      ipAddress,
    });

    return {
      registrationRequired: false,
      ...tokens,
      user: { id: userId, mobileNumber, countryCode },
      shop: {
        id: shop.id,
        shopCode: shop.shop_code,
        shopName: shop.shop_name,
        accountStatus: shop.account_status,
        verificationStatus: shop.verification_status,
      },
    };
  });
}

async function completeRegistration({ userId, mobileNumber, payload, ipAddress = null }) {
  return withTransaction(async (conn) => {
    const [existingShops] = await conn.query(
      'SELECT id FROM shops WHERE owner_user_id = ? AND deleted_at IS NULL LIMIT 1',
      [userId]
    );

    if (existingShops.length > 0) {
      throw new ConflictError('Shop registration already completed for this account', 'SHOP_ALREADY_EXISTS');
    }

    const shopCode = generateReference('SHOP');
    const [shopRes] = await conn.query(
      `INSERT INTO shops (owner_user_id, shop_code, shop_name, category, account_status, verification_status, verified_at)
       VALUES (?, ?, ?, ?, 'VERIFIED', 'APPROVED', NOW())`,
      [userId, shopCode, payload.shopName, payload.category]
    );
    const shopId = shopRes.insertId;

    await conn.query(
      `INSERT INTO shopkeeper_profiles
       (shop_id, owner_name, mobile_number, whatsapp_number, email, address_line, village, district, state, pin_code, shop_description)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        shopId,
        payload.ownerName,
        mobileNumber,
        payload.whatsappNumber || mobileNumber,
        payload.email || null,
        payload.addressLine,
        payload.village,
        payload.district,
        payload.state,
        payload.pinCode,
        payload.shopDescription || null,
      ]
    );

    await conn.query(
      `INSERT INTO shop_settings (shop_id, default_loyalty_percentage, rounding_policy, min_transaction_amount, min_redemption_amount, whatsapp_notifications_enabled)
       VALUES (?, 5.00, 'HALF_UP', 0.00, 1.00, 0)`,
      [shopId]
    );

    const tokens = await issueSessionTokens(conn, { userId, shopId });

    await recordAuditLog({
      conn,
      actorType: 'SHOPKEEPER',
      actorId: userId,
      shopId,
      action: 'SHOP_REGISTERED',
      entityType: 'SHOP',
      entityId: shopId,
      metadata: { shopName: payload.shopName, village: payload.village, district: payload.district },
      ipAddress,
    });

    return {
      ...tokens,
      shop: {
        id: shopId,
        shopCode,
        shopName: payload.shopName,
        accountStatus: 'VERIFIED',
        verificationStatus: 'APPROVED',
      },
    };
  });
}

async function registerWithPin({ payload, ipAddress = null }) {
  const countryCode = payload.countryCode || '+91';
  const pinHash = await bcrypt.hash(payload.pin, 10);

  return withTransaction(async (conn) => {
    const [existingUsers] = await conn.query(
      `SELECT id FROM users
       WHERE country_code = ? AND mobile_number = ? AND user_type = 'SHOPKEEPER'
       LIMIT 1`,
      [countryCode, payload.mobileNumber]
    );

    if (existingUsers.length > 0) {
      throw new ConflictError(
        'This mobile number is already registered. Please login with your PIN.',
        'MOBILE_ALREADY_REGISTERED'
      );
    }

    const [userRes] = await conn.query(
      `INSERT INTO users (mobile_number, country_code, user_type, pin_hash, is_active, last_login_at)
       VALUES (?, ?, 'SHOPKEEPER', ?, 1, NOW())`,
      [payload.mobileNumber, countryCode, pinHash]
    );
    const userId = userRes.insertId;

    const shopCode = generateReference('SHOP');
    const [shopRes] = await conn.query(
      `INSERT INTO shops (owner_user_id, shop_code, shop_name, category, account_status, verification_status, verified_at)
       VALUES (?, ?, ?, ?, 'VERIFIED', 'APPROVED', NOW())`,
      [userId, shopCode, payload.shopName, payload.category]
    );
    const shopId = shopRes.insertId;

    await conn.query(
      `INSERT INTO shopkeeper_profiles
       (shop_id, owner_name, mobile_number, whatsapp_number, email, address_line, village, district, state, pin_code, shop_description)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        shopId,
        payload.ownerName,
        payload.mobileNumber,
        payload.whatsappNumber || payload.mobileNumber,
        payload.email || null,
        payload.addressLine,
        payload.village,
        payload.district,
        payload.state,
        payload.pinCode,
        payload.shopDescription || null,
      ]
    );

    await conn.query(
      `INSERT INTO shop_settings (shop_id, default_loyalty_percentage, rounding_policy, min_transaction_amount, min_redemption_amount, whatsapp_notifications_enabled)
       VALUES (?, 5.00, 'HALF_UP', 0.00, 1.00, 0)`,
      [shopId]
    );

    const tokens = await issueSessionTokens(conn, { userId, shopId });

    await recordAuditLog({
      conn,
      actorType: 'SHOPKEEPER',
      actorId: userId,
      shopId,
      action: 'SHOP_REGISTERED_PIN',
      entityType: 'SHOP',
      entityId: shopId,
      metadata: { shopName: payload.shopName, village: payload.village, district: payload.district },
      ipAddress,
    });

    return {
      ...tokens,
      user: { id: userId, mobileNumber: payload.mobileNumber, countryCode },
      shop: {
        id: shopId,
        shopCode,
        shopName: payload.shopName,
        accountStatus: 'VERIFIED',
        verificationStatus: 'APPROVED',
      },
    };
  });
}

async function loginWithPin({ mobileNumber, countryCode = '+91', pin, ipAddress = null }) {
  const pool = getPool();

  const [users] = await pool.query(
    `SELECT id, pin_hash, is_active, deleted_at
     FROM users
     WHERE country_code = ? AND mobile_number = ? AND user_type = 'SHOPKEEPER'
     LIMIT 1`,
    [countryCode, mobileNumber]
  );

  if (users.length === 0 || users[0].deleted_at !== null || !users[0].is_active) {
    throw new UnauthorizedError('Invalid mobile number or PIN', 'INVALID_CREDENTIALS');
  }

  const user = users[0];
  if (!user.pin_hash) {
    throw new UnauthorizedError('PIN login is not set for this account', 'PIN_NOT_SET');
  }

  const isMatch = await bcrypt.compare(pin, user.pin_hash);
  if (!isMatch) {
    throw new UnauthorizedError('Invalid mobile number or PIN', 'INVALID_CREDENTIALS');
  }

  return withTransaction(async (conn) => {
    await conn.query('UPDATE users SET last_login_at = NOW() WHERE id = ?', [user.id]);

    const [shops] = await conn.query(
      `SELECT id, shop_code, shop_name, account_status, verification_status
       FROM shops
       WHERE owner_user_id = ? AND deleted_at IS NULL
       LIMIT 1`,
      [user.id]
    );

    if (shops.length === 0) {
      throw new UnauthorizedError('Shop registration not found', 'SHOP_NOT_FOUND');
    }

    const shop = shops[0];
    const tokens = await issueSessionTokens(conn, { userId: user.id, shopId: shop.id });

    await recordAuditLog({
      conn,
      actorType: 'SHOPKEEPER',
      actorId: user.id,
      shopId: shop.id,
      action: 'SHOPKEEPER_LOGIN_PIN',
      entityType: 'USER',
      entityId: user.id,
      ipAddress,
    });

    return {
      ...tokens,
      user: { id: user.id, mobileNumber, countryCode },
      shop: {
        id: shop.id,
        shopCode: shop.shop_code,
        shopName: shop.shop_name,
        accountStatus: shop.account_status,
        verificationStatus: shop.verification_status,
      },
    };
  });
}

async function changePin({ userId, currentPin, newPin, ipAddress = null }) {
  const pool = getPool();
  const [users] = await pool.query(
    'SELECT id, pin_hash FROM users WHERE id = ? AND deleted_at IS NULL LIMIT 1',
    [userId]
  );
  if (users.length === 0) {
    throw new UnauthorizedError('User not found');
  }

  if (users[0].pin_hash) {
    const valid = await bcrypt.compare(currentPin, users[0].pin_hash);
    if (!valid) {
      throw new BadRequestError('Current Security PIN is incorrect', 'INVALID_CURRENT_PIN');
    }
  }

  const newPinHash = await bcrypt.hash(newPin, 10);
  await pool.query('UPDATE users SET pin_hash = ? WHERE id = ?', [newPinHash, userId]);

  await recordAuditLog({
    actorType: 'SHOPKEEPER',
    actorId: userId,
    action: 'SHOPKEEPER_PIN_CHANGED',
    entityType: 'USER',
    entityId: userId,
    ipAddress,
  });

  return { updated: true };
}

async function refreshAccessToken(refreshToken) {
  let payload;
  try {
    payload = jwt.verify(refreshToken, env.jwt.refreshSecret);
  } catch {
    throw new UnauthorizedError('Invalid or expired refresh token', 'INVALID_REFRESH_TOKEN');
  }

  const tokenHash = hashToken(refreshToken);

  return withTransaction(async (conn) => {
    const [rows] = await conn.query(
      `SELECT id, subject_id, expires_at, revoked_at
       FROM refresh_tokens
       WHERE token_hash = ? AND subject_type = 'USER'
       LIMIT 1`,
      [tokenHash]
    );

    if (rows.length === 0 || rows[0].revoked_at !== null || new Date(rows[0].expires_at).getTime() < Date.now()) {
      throw new UnauthorizedError('Refresh token revoked or expired', 'INVALID_REFRESH_TOKEN');
    }

    // Rotate refresh token
    await conn.query('UPDATE refresh_tokens SET revoked_at = NOW() WHERE id = ?', [rows[0].id]);

    const [shops] = await conn.query(
      'SELECT id FROM shops WHERE owner_user_id = ? AND deleted_at IS NULL LIMIT 1',
      [payload.sub]
    );
    const shopId = shops.length > 0 ? shops[0].id : null;

    return issueSessionTokens(conn, { userId: payload.sub, shopId });
  });
}

async function logout(userId, refreshToken) {
  const pool = getPool();
  if (refreshToken) {
    const tokenHash = hashToken(refreshToken);
    await pool.query(
      `UPDATE refresh_tokens SET revoked_at = NOW()
       WHERE token_hash = ? AND subject_type = 'USER' AND subject_id = ?`,
      [tokenHash, userId]
    );
  }
}

async function softDeleteAccount({ userId, shopId, otp, pin, reason = '', ipAddress = null }) {
  const pool = getPool();
  const [users] = await pool.query(
    'SELECT mobile_number, country_code, pin_hash FROM users WHERE id = ? AND deleted_at IS NULL LIMIT 1',
    [userId]
  );
  if (users.length === 0) {
    throw new UnauthorizedError('User not found');
  }

  if (pin) {
    const validPin = users[0].pin_hash && (await bcrypt.compare(pin, users[0].pin_hash));
    if (!validPin) {
      throw new UnauthorizedError('Invalid Security PIN', 'INVALID_CREDENTIALS');
    }
  } else {
    // Verify sensitive-action OTP
    await verifyOtp({
      mobileNumber: users[0].mobile_number,
      countryCode: users[0].country_code,
      purpose: 'SENSITIVE_ACTION',
      otp,
      ipAddress,
    });
  }

  await withTransaction(async (conn) => {
    await conn.query(
      'UPDATE users SET is_active = 0, deleted_at = NOW() WHERE id = ?',
      [userId]
    );
    if (shopId) {
      await conn.query(
        `UPDATE shops SET account_status = 'DEACTIVATED', deleted_at = NOW() WHERE id = ? AND owner_user_id = ?`,
        [shopId, userId]
      );
    }
    await conn.query(
      `UPDATE refresh_tokens SET revoked_at = NOW() WHERE subject_type = 'USER' AND subject_id = ? AND revoked_at IS NULL`,
      [userId]
    );

    await recordAuditLog({
      conn,
      actorType: 'SHOPKEEPER',
      actorId: userId,
      shopId,
      action: 'ACCOUNT_SOFT_DELETED',
      entityType: 'USER',
      entityId: userId,
      metadata: { reason },
      ipAddress,
    });
  });

  return { deleted: true };
}

module.exports = {
  sendOtp,
  verifyOtp,
  completeRegistration,
  registerWithPin,
  loginWithPin,
  changePin,
  refreshAccessToken,
  logout,
  softDeleteAccount,
};
