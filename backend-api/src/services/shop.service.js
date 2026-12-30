const { getPool, withTransaction } = require('../config/db');
const { NotFoundError } = require('../utils/errors');
const { recordAuditLog } = require('./audit.service');

async function getShopProfile(shopId) {
  const pool = getPool();
  const [rows] = await pool.query(
    `SELECT s.id, s.shop_code, s.shop_name, s.category, s.account_status, s.verification_status,
            s.verified_at, s.created_at,
            p.owner_name, p.mobile_number, p.whatsapp_number, p.email,
            p.address_line, p.village, p.district, p.state, p.pin_code, p.shop_description,
            COALESCE(st.points_expiry_days, 0) AS points_expiry_days
     FROM shops s
     JOIN shopkeeper_profiles p ON p.shop_id = s.id
     LEFT JOIN shop_settings st ON st.shop_id = s.id
     WHERE s.id = ? AND s.deleted_at IS NULL
     LIMIT 1`,
    [shopId]
  );

  if (rows.length === 0) {
    throw new NotFoundError('Shop profile not found');
  }
  return rows[0];
}

async function updateShopProfile(shopId, userId, payload, ipAddress = null) {
  await withTransaction(async (conn) => {
    if (payload.shopName || payload.category) {
      await conn.query(
        `UPDATE shops
         SET shop_name = COALESCE(?, shop_name),
             category = COALESCE(?, category)
         WHERE id = ?`,
        [payload.shopName || null, payload.category || null, shopId]
      );
    }

    await conn.query(
      `UPDATE shopkeeper_profiles
       SET owner_name = COALESCE(?, owner_name),
           whatsapp_number = COALESCE(?, whatsapp_number),
           email = COALESCE(?, email),
           address_line = COALESCE(?, address_line),
           village = COALESCE(?, village),
           district = COALESCE(?, district),
           state = COALESCE(?, state),
           pin_code = COALESCE(?, pin_code),
           shop_description = COALESCE(?, shop_description)
       WHERE shop_id = ?`,
      [
        payload.ownerName || null,
        payload.whatsappNumber || null,
        payload.email !== undefined ? (payload.email || null) : null,
        payload.addressLine || null,
        payload.village || null,
        payload.district || null,
        payload.state || null,
        payload.pinCode || null,
        payload.shopDescription !== undefined ? (payload.shopDescription || null) : null,
        shopId,
      ]
    );

    await recordAuditLog({
      conn,
      actorType: 'SHOPKEEPER',
      actorId: userId,
      shopId,
      action: 'SHOP_PROFILE_UPDATED',
      entityType: 'SHOP',
      entityId: shopId,
      ipAddress,
    });
  });

  return getShopProfile(shopId);
}

async function getShopSettings(shopId) {
  const pool = getPool();
  const [rows] = await pool.query(
    `SELECT shop_id, default_loyalty_percentage, rounding_policy,
            min_transaction_amount, min_redemption_amount,
            allow_product_redemption, allow_discount_redemption,
            whatsapp_notifications_enabled, points_expiry_days, updated_at
     FROM shop_settings
     WHERE shop_id = ?
     LIMIT 1`,
    [shopId]
  );

  if (rows.length === 0) {
    throw new NotFoundError('Shop settings not found');
  }
  return rows[0];
}

async function updateShopSettings(shopId, userId, payload, ipAddress = null) {
  await withTransaction(async (conn) => {
    await conn.query(
      `UPDATE shop_settings
       SET default_loyalty_percentage = COALESCE(?, default_loyalty_percentage),
           rounding_policy = COALESCE(?, rounding_policy),
           min_transaction_amount = COALESCE(?, min_transaction_amount),
           min_redemption_amount = COALESCE(?, min_redemption_amount),
           allow_product_redemption = COALESCE(?, allow_product_redemption),
           allow_discount_redemption = COALESCE(?, allow_discount_redemption),
           whatsapp_notifications_enabled = COALESCE(?, whatsapp_notifications_enabled),
           points_expiry_days = COALESCE(?, points_expiry_days),
           updated_by_user_id = ?
       WHERE shop_id = ?`,
      [
        payload.defaultLoyaltyPercentage !== undefined ? payload.defaultLoyaltyPercentage : null,
        payload.roundingPolicy || null,
        payload.minTransactionAmount !== undefined ? payload.minTransactionAmount : null,
        payload.minRedemptionAmount !== undefined ? payload.minRedemptionAmount : null,
        payload.allowProductRedemption !== undefined ? (payload.allowProductRedemption ? 1 : 0) : null,
        payload.allowDiscountRedemption !== undefined ? (payload.allowDiscountRedemption ? 1 : 0) : null,
        payload.whatsappNotificationsEnabled !== undefined ? (payload.whatsappNotificationsEnabled ? 1 : 0) : null,
        payload.pointsExpiryDays !== undefined ? payload.pointsExpiryDays : null,
        userId,
        shopId,
      ]
    );

    await recordAuditLog({
      conn,
      actorType: 'SHOPKEEPER',
      actorId: userId,
      shopId,
      action: 'SHOP_SETTINGS_UPDATED',
      entityType: 'SHOP_SETTINGS',
      entityId: shopId,
      metadata: payload,
      ipAddress,
    });
  });

  return getShopSettings(shopId);
}

module.exports = {
  getShopProfile,
  updateShopProfile,
  getShopSettings,
  updateShopSettings,
};
