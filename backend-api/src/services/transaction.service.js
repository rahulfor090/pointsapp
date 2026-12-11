const { getPool, withTransaction } = require('../config/db');
const { BadRequestError, NotFoundError } = require('../utils/errors');
const { calculateRewardPoints, toPaisa, paisaToDecimalString } = require('../utils/money');
const { generateReference } = require('../utils/crypto');
const { ensureShopCustomer } = require('./customer.service');
const { recordAuditLog } = require('./audit.service');
const { sendCustomerPointsNotification } = require('./whatsapp.service');

async function createTransaction({ shopId, userId, payload, ipAddress = null }) {
  const result = await withTransaction(async (conn) => {
    // 1. Idempotency check
    const [existingTx] = await conn.query(
      `SELECT id, transaction_ref, shop_customer_id, purchase_amount,
              applied_loyalty_percentage, points_earned, rounding_policy_applied,
              notes, transaction_at, created_at
       FROM transactions
       WHERE shop_id = ? AND idempotency_key = ?
       LIMIT 1`,
      [shopId, payload.idempotencyKey]
    );

    if (existingTx.length > 0) {
      const [bal] = await conn.query(
        'SELECT available_balance FROM customer_loyalty_balances WHERE shop_id = ? AND shop_customer_id = ? LIMIT 1',
        [shopId, existingTx[0].shop_customer_id]
      );
      return {
        idempotentReplay: true,
        transaction: existingTx[0],
        updatedBalance: bal.length > 0 ? bal[0].available_balance : '0.00',
      };
    }

    // 2. Load shop loyalty settings & shop name
    const [settingsRows] = await conn.query(
      `SELECT st.default_loyalty_percentage, st.rounding_policy, st.min_transaction_amount,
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

    const minTxPaisa = toPaisa(settings.min_transaction_amount);
    const purchasePaisa = toPaisa(payload.purchaseAmount);
    if (purchasePaisa < minTxPaisa) {
      throw new BadRequestError(
        `Purchase amount must be at least ₹${settings.min_transaction_amount}`,
        'BELOW_MIN_TRANSACTION'
      );
    }

    // 3. Resolve or create shop-scoped customer
    let shopCustomer;
    if (payload.customerId) {
      const [custRows] = await conn.query(
        `SELECT id, shop_id, mobile_number, customer_name
         FROM shop_customers
         WHERE id = ? AND shop_id = ? AND deleted_at IS NULL
         LIMIT 1`,
        [payload.customerId, shopId]
      );
      if (custRows.length === 0) {
        throw new NotFoundError('Customer not found in your shop', 'CUSTOMER_NOT_FOUND');
      }
      shopCustomer = custRows[0];
    } else {
      shopCustomer = await ensureShopCustomer(conn, {
        shopId,
        mobileNumber: payload.mobileNumber,
        customerName: payload.customerName,
      });
    }

    // 4. Calculate reward points strictly on the backend
    const appliedPercentage =
      payload.loyaltyPercentage !== undefined
        ? Number(payload.loyaltyPercentage).toFixed(2)
        : Number(settings.default_loyalty_percentage).toFixed(2);

    const pointsEarnedStr = calculateRewardPoints(
      payload.purchaseAmount,
      appliedPercentage,
      settings.rounding_policy
    );
    const pointsEarnedPaisa = toPaisa(pointsEarnedStr);
    const purchaseAmountStr = paisaToDecimalString(purchasePaisa);

    // 5. Lock customer balance row
    const [balRows] = await conn.query(
      `SELECT id, total_purchases, total_earned, available_balance
       FROM customer_loyalty_balances
       WHERE shop_id = ? AND shop_customer_id = ?
       FOR UPDATE`,
      [shopId, shopCustomer.id]
    );

    if (balRows.length === 0) {
      await conn.query(
        `INSERT INTO customer_loyalty_balances
         (shop_id, shop_customer_id, total_purchases, total_earned, total_redeemed, available_balance)
         VALUES (?, ?, 0.00, 0.00, 0.00, 0.00)`,
        [shopId, shopCustomer.id]
      );
    }

    const currentAvailPaisa = balRows.length > 0 ? toPaisa(balRows[0].available_balance) : 0;
    const currentTotalPurchPaisa = balRows.length > 0 ? toPaisa(balRows[0].total_purchases) : 0;
    const currentTotalEarnedPaisa = balRows.length > 0 ? toPaisa(balRows[0].total_earned) : 0;

    const newAvailStr = paisaToDecimalString(currentAvailPaisa + pointsEarnedPaisa);
    const newTotalPurchStr = paisaToDecimalString(currentTotalPurchPaisa + purchasePaisa);
    const newTotalEarnedStr = paisaToDecimalString(currentTotalEarnedPaisa + pointsEarnedPaisa);

    const transactionRef = generateReference('TXN');
    const txAt = payload.transactionAt ? new Date(payload.transactionAt) : new Date();

    // 6. Insert transaction record
    const [txRes] = await conn.query(
      `INSERT INTO transactions
       (shop_id, shop_customer_id, transaction_ref, idempotency_key, purchase_amount,
        applied_loyalty_percentage, points_earned, rounding_policy_applied, notes,
        transaction_at, created_by_user_id)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        shopId,
        shopCustomer.id,
        transactionRef,
        payload.idempotencyKey,
        purchaseAmountStr,
        appliedPercentage,
        pointsEarnedStr,
        settings.rounding_policy,
        payload.notes || null,
        txAt,
        userId,
      ]
    );
    const transactionId = txRes.insertId;

    // 7. Append immutable EARN entry to loyalty_ledger
    await conn.query(
      `INSERT INTO loyalty_ledger
       (shop_id, shop_customer_id, transaction_id, entry_type, credit_amount, debit_amount,
        balance_after, description, created_by_user_id)
       VALUES (?, ?, ?, 'EARN', ?, 0.00, ?, ?, ?)`,
      [
        shopId,
        shopCustomer.id,
        transactionId,
        pointsEarnedStr,
        newAvailStr,
        `Earned ${appliedPercentage}% on ₹${purchaseAmountStr} (${transactionRef})`,
        userId,
      ]
    );

    // 8. Update materialized customer balance atomically
    await conn.query(
      `UPDATE customer_loyalty_balances
       SET total_purchases = ?,
           total_earned = ?,
           available_balance = ?,
           last_transaction_at = ?
       WHERE shop_id = ? AND shop_customer_id = ?`,
      [newTotalPurchStr, newTotalEarnedStr, newAvailStr, txAt, shopId, shopCustomer.id]
    );

    await recordAuditLog({
      conn,
      actorType: 'SHOPKEEPER',
      actorId: userId,
      shopId,
      action: 'TRANSACTION_CREATED',
      entityType: 'TRANSACTION',
      entityId: transactionId,
      metadata: {
        transactionRef,
        purchaseAmount: purchaseAmountStr,
        pointsEarned: pointsEarnedStr,
      },
      ipAddress,
    });

    return {
      idempotentReplay: false,
      transaction: {
        id: transactionId,
        transaction_ref: transactionRef,
        shop_customer_id: shopCustomer.id,
        customer_name: shopCustomer.customer_name,
        mobile_number: shopCustomer.mobile_number,
        purchase_amount: purchaseAmountStr,
        applied_loyalty_percentage: appliedPercentage,
        points_earned: pointsEarnedStr,
        rounding_policy_applied: settings.rounding_policy,
        notes: payload.notes || null,
        transaction_at: txAt,
      },
      updatedBalance: newAvailStr,
      _notify: settings.whatsapp_notifications_enabled
        ? {
            shopName: settings.shop_name,
            mobileNumber: shopCustomer.mobile_number,
            purchaseAmount: purchaseAmountStr,
            points: pointsEarnedStr,
            updatedBalance: newAvailStr,
            reference: transactionRef,
          }
        : null,
    };
  });

  if (result._notify && !result.idempotentReplay) {
    // Non-blocking customer notification after transaction commits
    sendCustomerPointsNotification({
      shopId,
      ...result._notify,
      type: 'EARN',
    }).catch(() => {});
  }

  const { _notify, ...publicResult } = result;
  return publicResult;
}

async function listTransactions(shopId, { page = 1, limit = 20, search = '', fromDate = '', toDate = '' } = {}) {
  const pool = getPool();
  const safeLimit = Math.min(Math.max(parseInt(limit, 10) || 20, 1), 100);
  const safePage = Math.max(parseInt(page, 10) || 1, 1);
  const offset = (safePage - 1) * safeLimit;

  const params = [shopId];
  let where = '';

  if (search && search.trim()) {
    const term = `%${search.trim()}%`;
    where += ' AND (sc.mobile_number LIKE ? OR sc.customer_name LIKE ? OR t.transaction_ref LIKE ?)';
    params.push(term, term, term);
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
    `SELECT t.id, t.transaction_ref, t.shop_customer_id, sc.mobile_number, sc.customer_name,
            t.purchase_amount, t.applied_loyalty_percentage, t.points_earned,
            t.rounding_policy_applied, t.notes, t.transaction_at, t.created_at
     FROM transactions t
     JOIN shop_customers sc ON sc.id = t.shop_customer_id AND sc.shop_id = t.shop_id
     WHERE t.shop_id = ? ${where}
     ORDER BY t.transaction_at DESC, t.id DESC
     LIMIT ? OFFSET ?`,
    [...params, safeLimit, offset]
  );

  const [countRows] = await pool.query(
    `SELECT COUNT(*) AS total
     FROM transactions t
     JOIN shop_customers sc ON sc.id = t.shop_customer_id AND sc.shop_id = t.shop_id
     WHERE t.shop_id = ? ${where}`,
    params
  );

  return {
    items: rows,
    pagination: { page: safePage, limit: safeLimit, total: Number(countRows[0].total) },
  };
}

async function getTransactionById(shopId, transactionId) {
  const pool = getPool();
  const [rows] = await pool.query(
    `SELECT t.*, sc.mobile_number, sc.customer_name
     FROM transactions t
     JOIN shop_customers sc ON sc.id = t.shop_customer_id AND sc.shop_id = t.shop_id
     WHERE t.id = ? AND t.shop_id = ?
     LIMIT 1`,
    [transactionId, shopId]
  );
  if (rows.length === 0) {
    throw new NotFoundError('Transaction not found', 'TRANSACTION_NOT_FOUND');
  }
  return rows[0];
}

module.exports = {
  createTransaction,
  listTransactions,
  getTransactionById,
};
