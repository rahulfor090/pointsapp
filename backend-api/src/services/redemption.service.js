const { getPool, withTransaction } = require('../config/db');
const { BadRequestError, NotFoundError } = require('../utils/errors');
const { toPaisa, paisaToDecimalString } = require('../utils/money');
const { generateReference } = require('../utils/crypto');
const { recordAuditLog } = require('./audit.service');
const { sendCustomerPointsNotification } = require('./whatsapp.service');

async function createRedemption({ shopId, userId, payload, ipAddress = null }) {
  const result = await withTransaction(async (conn) => {
    // 1. Idempotency check
    const [existing] = await conn.query(
      `SELECT id, redemption_ref, shop_customer_id, redemption_amount,
              redemption_type, product_name, description, notes, redeemed_at
       FROM redemptions
       WHERE shop_id = ? AND idempotency_key = ?
       LIMIT 1`,
      [shopId, payload.idempotencyKey]
    );

    if (existing.length > 0) {
      const [bal] = await conn.query(
        'SELECT available_balance FROM customer_loyalty_balances WHERE shop_id = ? AND shop_customer_id = ? LIMIT 1',
        [shopId, existing[0].shop_customer_id]
      );
      return {
        idempotentReplay: true,
        redemption: existing[0],
        updatedBalance: bal.length > 0 ? bal[0].available_balance : '0.00',
      };
    }

    // 2. Load shop settings & shop name
    const [settingsRows] = await conn.query(
      `SELECT st.min_redemption_amount, st.allow_product_redemption, st.allow_discount_redemption,
              st.whatsapp_notifications_enabled, s.shop_name
       FROM shop_settings st
       JOIN shops s ON s.id = st.shop_id
       WHERE st.shop_id = ? LIMIT 1`,
      [shopId]
    );
    if (settingsRows.length === 0) {
      throw new NotFoundError('Shop settings not configured');
    }
    const settings = settingsRows[0];

    if (payload.redemptionType === 'FREE_PRODUCT' && !settings.allow_product_redemption) {
      throw new BadRequestError('Product redemptions are disabled in shop settings', 'REDEMPTION_TYPE_DISABLED');
    }
    if (payload.redemptionType === 'CASH_DISCOUNT' && !settings.allow_discount_redemption) {
      throw new BadRequestError('Cash discount redemptions are disabled in shop settings', 'REDEMPTION_TYPE_DISABLED');
    }

    const redeemPaisa = toPaisa(payload.redemptionAmount);
    const minRedeemPaisa = toPaisa(settings.min_redemption_amount);
    if (redeemPaisa < minRedeemPaisa) {
      throw new BadRequestError(
        `Minimum redemption amount is ₹${settings.min_redemption_amount}`,
        'BELOW_MIN_REDEMPTION'
      );
    }

    // 3. Verify customer belongs to this shop
    const [custRows] = await conn.query(
      `SELECT id, mobile_number, customer_name
       FROM shop_customers
       WHERE id = ? AND shop_id = ? AND deleted_at IS NULL
       LIMIT 1`,
      [payload.customerId, shopId]
    );
    if (custRows.length === 0) {
      throw new NotFoundError('Customer not found in your shop', 'CUSTOMER_NOT_FOUND');
    }
    const shopCustomer = custRows[0];

    // 4. Lock balance row & verify sufficient balance
    const [balRows] = await conn.query(
      `SELECT available_balance, total_redeemed
       FROM customer_loyalty_balances
       WHERE shop_id = ? AND shop_customer_id = ?
       FOR UPDATE`,
      [shopId, shopCustomer.id]
    );

    const currentAvailPaisa = balRows.length > 0 ? toPaisa(balRows[0].available_balance) : 0;
    const currentRedeemedPaisa = balRows.length > 0 ? toPaisa(balRows[0].total_redeemed) : 0;

    if (redeemPaisa > currentAvailPaisa) {
      throw new BadRequestError(
        `Insufficient loyalty balance. Available: ₹${paisaToDecimalString(currentAvailPaisa)}, Requested: ₹${paisaToDecimalString(redeemPaisa)}`,
        'INSUFFICIENT_BALANCE'
      );
    }

    const redeemAmountStr = paisaToDecimalString(redeemPaisa);
    const newAvailStr = paisaToDecimalString(currentAvailPaisa - redeemPaisa);
    const newRedeemedStr = paisaToDecimalString(currentRedeemedPaisa + redeemPaisa);
    const redemptionRef = generateReference('RDM');
    const redeemedAt = new Date();

    // 5. Insert redemption record
    const [redRes] = await conn.query(
      `INSERT INTO redemptions
       (shop_id, shop_customer_id, redemption_ref, idempotency_key, redemption_amount,
        redemption_type, product_name, description, notes, redeemed_at, created_by_user_id)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        shopId,
        shopCustomer.id,
        redemptionRef,
        payload.idempotencyKey,
        redeemAmountStr,
        payload.redemptionType,
        payload.productName || null,
        payload.description || null,
        payload.notes || null,
        redeemedAt,
        userId,
      ]
    );
    const redemptionId = redRes.insertId;

    // 6. Append immutable REDEEM entry to loyalty_ledger
    const ledgerDesc = payload.productName
      ? `Redeemed ₹${redeemAmountStr} (${payload.redemptionType}: ${payload.productName}) (${redemptionRef})`
      : `Redeemed ₹${redeemAmountStr} (${payload.redemptionType}) (${redemptionRef})`;

    await conn.query(
      `INSERT INTO loyalty_ledger
       (shop_id, shop_customer_id, redemption_id, entry_type, credit_amount, debit_amount,
        balance_after, description, created_by_user_id)
       VALUES (?, ?, ?, 'REDEEM', 0.00, ?, ?, ?, ?)`,
      [shopId, shopCustomer.id, redemptionId, redeemAmountStr, newAvailStr, ledgerDesc, userId]
    );

    // 7. Update balance atomically
    await conn.query(
      `UPDATE customer_loyalty_balances
       SET total_redeemed = ?,
           available_balance = ?
       WHERE shop_id = ? AND shop_customer_id = ?`,
      [newRedeemedStr, newAvailStr, shopId, shopCustomer.id]
    );

    await recordAuditLog({
      conn,
      actorType: 'SHOPKEEPER',
      actorId: userId,
      shopId,
      action: 'POINTS_REDEEMED',
      entityType: 'REDEMPTION',
      entityId: redemptionId,
      metadata: {
        redemptionRef,
        redemptionAmount: redeemAmountStr,
        redemptionType: payload.redemptionType,
      },
      ipAddress,
    });

    return {
      idempotentReplay: false,
      redemption: {
        id: redemptionId,
        redemption_ref: redemptionRef,
        shop_customer_id: shopCustomer.id,
        customer_name: shopCustomer.customer_name,
        mobile_number: shopCustomer.mobile_number,
        redemption_amount: redeemAmountStr,
        redemption_type: payload.redemptionType,
        product_name: payload.productName || null,
        description: payload.description || null,
        notes: payload.notes || null,
        redeemed_at: redeemedAt,
      },
      updatedBalance: newAvailStr,
      _notify: settings.whatsapp_notifications_enabled
        ? {
            shopName: settings.shop_name,
            mobileNumber: shopCustomer.mobile_number,
            points: redeemAmountStr,
            updatedBalance: newAvailStr,
            reference: redemptionRef,
          }
        : null,
    };
  });

  if (result._notify && !result.idempotentReplay) {
    sendCustomerPointsNotification({
      shopId,
      ...result._notify,
      type: 'REDEEM',
    }).catch(() => {});
  }

  const { _notify, ...publicResult } = result;
  return publicResult;
}

async function listRedemptions(shopId, { page = 1, limit = 20, search = '', fromDate = '', toDate = '' } = {}) {
  const pool = getPool();
  const safeLimit = Math.min(Math.max(parseInt(limit, 10) || 20, 1), 100);
  const safePage = Math.max(parseInt(page, 10) || 1, 1);
  const offset = (safePage - 1) * safeLimit;

  const params = [shopId];
  let where = '';

  if (search && search.trim()) {
    const term = `%${search.trim()}%`;
    where += ' AND (sc.mobile_number LIKE ? OR sc.customer_name LIKE ? OR r.redemption_ref LIKE ?)';
    params.push(term, term, term);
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
    `SELECT r.id, r.redemption_ref, r.shop_customer_id, sc.mobile_number, sc.customer_name,
            r.redemption_amount, r.redemption_type, r.product_name, r.description,
            r.notes, r.redeemed_at
     FROM redemptions r
     JOIN shop_customers sc ON sc.id = r.shop_customer_id AND sc.shop_id = r.shop_id
     WHERE r.shop_id = ? ${where}
     ORDER BY r.redeemed_at DESC, r.id DESC
     LIMIT ? OFFSET ?`,
    [...params, safeLimit, offset]
  );

  const [countRows] = await pool.query(
    `SELECT COUNT(*) AS total
     FROM redemptions r
     JOIN shop_customers sc ON sc.id = r.shop_customer_id AND sc.shop_id = r.shop_id
     WHERE r.shop_id = ? ${where}`,
    params
  );

  return {
    items: rows,
    pagination: { page: safePage, limit: safeLimit, total: Number(countRows[0].total) },
  };
}

async function getRedemptionById(shopId, redemptionId) {
  const pool = getPool();
  const [rows] = await pool.query(
    `SELECT r.*, sc.mobile_number, sc.customer_name
     FROM redemptions r
     JOIN shop_customers sc ON sc.id = r.shop_customer_id AND sc.shop_id = r.shop_id
     WHERE r.id = ? AND r.shop_id = ?
     LIMIT 1`,
    [redemptionId, shopId]
  );
  if (rows.length === 0) {
    throw new NotFoundError('Redemption not found', 'REDEMPTION_NOT_FOUND');
  }
  return rows[0];
}

module.exports = {
  createRedemption,
  listRedemptions,
  getRedemptionById,
};
