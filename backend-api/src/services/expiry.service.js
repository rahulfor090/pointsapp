const { withTransaction } = require('../config/db');
const { toPaisa, paisaToDecimalString } = require('../utils/money');
const { recordAuditLog } = require('./audit.service');

/**
 * Expire loyalty balances for customers whose last activity exceeds shop_settings.points_expiry_days.
 * Records an immutable ADJUSTMENT entry in loyalty_ledger for each expired balance.
 */
async function expireInactiveShopPoints({ shopId, userId, ipAddress = null }) {
  return withTransaction(async (conn) => {
    const [settingsRows] = await conn.query(
      'SELECT points_expiry_days FROM shop_settings WHERE shop_id = ? LIMIT 1',
      [shopId]
    );
    const expiryDays = settingsRows.length > 0 ? Number(settingsRows[0].points_expiry_days || 0) : 0;
    if (expiryDays <= 0) {
      return { expiryDays: 0, expiredCount: 0, totalExpiredPoints: '0.00' };
    }

    const [rows] = await conn.query(
      `SELECT id, shop_customer_id, available_balance
       FROM customer_loyalty_balances
       WHERE shop_id = ?
         AND available_balance > 0
         AND COALESCE(last_transaction_at, updated_at) <= DATE_SUB(NOW(), INTERVAL ? DAY)
       FOR UPDATE`,
      [shopId, expiryDays]
    );

    if (rows.length === 0) {
      return { expiryDays, expiredCount: 0, totalExpiredPoints: '0.00' };
    }

    let totalExpiredPaisa = 0;

    for (const row of rows) {
      const amtStr = String(row.available_balance);
      totalExpiredPaisa += toPaisa(amtStr);

      await conn.query(
        `INSERT INTO loyalty_ledger
         (shop_id, shop_customer_id, entry_type, credit_amount, debit_amount,
          balance_after, description, created_by_user_id)
         VALUES (?, ?, 'ADJUSTMENT', 0.00, ?, 0.00, ?, ?)`,
        [
          shopId,
          row.shop_customer_id,
          amtStr,
          `Points expired after ${expiryDays} days of inactivity`,
          userId,
        ]
      );

      await conn.query(
        `UPDATE customer_loyalty_balances
         SET available_balance = 0.00
         WHERE id = ? AND shop_id = ?`,
        [row.id, shopId]
      );
    }

    const totalExpiredStr = paisaToDecimalString(totalExpiredPaisa);

    await recordAuditLog({
      conn,
      actorType: 'SHOPKEEPER',
      actorId: userId,
      shopId,
      action: 'POINTS_EXPIRED_BATCH',
      entityType: 'SHOP',
      entityId: shopId,
      metadata: {
        expiryDays,
        expiredCount: rows.length,
        totalExpiredPoints: totalExpiredStr,
      },
      ipAddress,
    });

    return {
      expiryDays,
      expiredCount: rows.length,
      totalExpiredPoints: totalExpiredStr,
    };
  });
}

module.exports = { expireInactiveShopPoints };
