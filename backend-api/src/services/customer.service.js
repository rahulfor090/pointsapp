const { getPool, withTransaction } = require('../config/db');
const { ConflictError, NotFoundError } = require('../utils/errors');

/**
 * Ensure a customer exists in `customers` and `shop_customers` for the given shop.
 * Used internally by both createCustomer and createTransaction.
 */
async function ensureShopCustomer(conn, { shopId, mobileNumber, customerName = null, notes = null, failIfExists = false }) {
  // Check shop-scoped customer first
  const [existing] = await conn.query(
    `SELECT sc.id, sc.shop_id, sc.customer_id, sc.mobile_number, sc.customer_name, sc.notes, sc.created_at
     FROM shop_customers sc
     WHERE sc.shop_id = ? AND sc.mobile_number = ? AND sc.deleted_at IS NULL
     LIMIT 1`,
    [shopId, mobileNumber]
  );

  if (existing.length > 0) {
    if (failIfExists) {
      throw new ConflictError(
        `Customer with mobile ${mobileNumber} already exists in your shop`,
        'CUSTOMER_ALREADY_EXISTS'
      );
    }
    return existing[0];
  }

  // Upsert global customer identity
  let globalCustomerId;
  const [globalRows] = await conn.query(
    `SELECT id FROM customers WHERE country_code = '+91' AND mobile_number = ? LIMIT 1`,
    [mobileNumber]
  );

  if (globalRows.length > 0) {
    globalCustomerId = globalRows[0].id;
  } else {
    const [insGlobal] = await conn.query(
      `INSERT INTO customers (mobile_number, country_code) VALUES (?, '+91')`,
      [mobileNumber]
    );
    globalCustomerId = insGlobal.insertId;
  }

  const [insShopCust] = await conn.query(
    `INSERT INTO shop_customers (shop_id, customer_id, mobile_number, customer_name, notes)
     VALUES (?, ?, ?, ?, ?)`,
    [shopId, globalCustomerId, mobileNumber, customerName || null, notes || null]
  );
  const shopCustomerId = insShopCust.insertId;

  await conn.query(
    `INSERT INTO customer_loyalty_balances
     (shop_id, shop_customer_id, total_purchases, total_earned, total_redeemed, available_balance)
     VALUES (?, ?, 0.00, 0.00, 0.00, 0.00)`,
    [shopId, shopCustomerId]
  );

  const [created] = await conn.query(
    `SELECT id, shop_id, customer_id, mobile_number, customer_name, notes, created_at
     FROM shop_customers WHERE id = ? LIMIT 1`,
    [shopCustomerId]
  );
  return created[0];
}

async function createCustomer(shopId, payload) {
  return withTransaction((conn) =>
    ensureShopCustomer(conn, {
      shopId,
      mobileNumber: payload.mobileNumber,
      customerName: payload.customerName,
      notes: payload.notes,
      failIfExists: true,
    })
  );
}

async function listCustomers(shopId, { page = 1, limit = 20, search = '' } = {}) {
  const pool = getPool();
  const safeLimit = Math.min(Math.max(parseInt(limit, 10) || 20, 1), 100);
  const safePage = Math.max(parseInt(page, 10) || 1, 1);
  const offset = (safePage - 1) * safeLimit;

  const params = [shopId];
  let whereSearch = '';
  if (search && search.trim()) {
    const term = `%${search.trim()}%`;
    whereSearch = ' AND (sc.mobile_number LIKE ? OR sc.customer_name LIKE ?)';
    params.push(term, term);
  }

  const [rows] = await pool.query(
    `SELECT sc.id, sc.mobile_number, sc.customer_name, sc.notes, sc.created_at,
            COALESCE(b.total_purchases, 0.00) AS total_purchases,
            COALESCE(b.total_earned, 0.00) AS total_earned,
            COALESCE(b.total_redeemed, 0.00) AS total_redeemed,
            COALESCE(b.available_balance, 0.00) AS available_balance,
            b.last_transaction_at
     FROM shop_customers sc
     LEFT JOIN customer_loyalty_balances b ON b.shop_customer_id = sc.id AND b.shop_id = sc.shop_id
     WHERE sc.shop_id = ? AND sc.deleted_at IS NULL ${whereSearch}
     ORDER BY sc.created_at DESC
     LIMIT ? OFFSET ?`,
    [...params, safeLimit, offset]
  );

  const [countRows] = await pool.query(
    `SELECT COUNT(*) AS total
     FROM shop_customers sc
     WHERE sc.shop_id = ? AND sc.deleted_at IS NULL ${whereSearch}`,
    params
  );

  return {
    items: rows,
    pagination: {
      page: safePage,
      limit: safeLimit,
      total: Number(countRows[0].total),
    },
  };
}

/**
 * Fast autocomplete search by mobile number prefix/substring or name.
 */
async function searchCustomers(shopId, query) {
  const pool = getPool();
  const q = (query || '').trim();
  if (!q) return [];

  const [rows] = await pool.query(
    `SELECT sc.id, sc.mobile_number, sc.customer_name,
            COALESCE(b.available_balance, 0.00) AS available_balance
     FROM shop_customers sc
     LEFT JOIN customer_loyalty_balances b ON b.shop_customer_id = sc.id AND b.shop_id = sc.shop_id
     WHERE sc.shop_id = ? AND sc.deleted_at IS NULL
       AND (sc.mobile_number LIKE ? OR sc.customer_name LIKE ?)
     ORDER BY (sc.mobile_number LIKE ?) DESC, sc.customer_name ASC
     LIMIT 15`,
    [shopId, `%${q}%`, `%${q}%`, `${q}%`]
  );
  return rows;
}

async function getCustomerDetails(shopId, shopCustomerId) {
  const pool = getPool();
  const [rows] = await pool.query(
    `SELECT sc.id, sc.shop_id, sc.mobile_number, sc.customer_name, sc.notes, sc.created_at,
            COALESCE(b.total_purchases, 0.00) AS total_purchases,
            COALESCE(b.total_earned, 0.00) AS total_earned,
            COALESCE(b.total_redeemed, 0.00) AS total_redeemed,
            COALESCE(b.available_balance, 0.00) AS available_balance,
            b.last_transaction_at
     FROM shop_customers sc
     LEFT JOIN customer_loyalty_balances b ON b.shop_customer_id = sc.id AND b.shop_id = sc.shop_id
     WHERE sc.id = ? AND sc.shop_id = ? AND sc.deleted_at IS NULL
     LIMIT 1`,
    [shopCustomerId, shopId]
  );

  if (rows.length === 0) {
    throw new NotFoundError('Customer not found in this shop', 'CUSTOMER_NOT_FOUND');
  }
  return rows[0];
}

async function getCustomerTransactions(shopId, shopCustomerId, { page = 1, limit = 25 } = {}) {
  // Verify customer belongs to shop
  await getCustomerDetails(shopId, shopCustomerId);

  const pool = getPool();
  const safeLimit = Math.min(Math.max(parseInt(limit, 10) || 25, 1), 100);
  const safePage = Math.max(parseInt(page, 10) || 1, 1);
  const offset = (safePage - 1) * safeLimit;

  const [ledger] = await pool.query(
    `SELECT l.id, l.entry_type, l.credit_amount, l.debit_amount, l.balance_after,
            l.description, l.transaction_id, l.redemption_id, l.created_at,
            t.transaction_ref, t.purchase_amount, t.applied_loyalty_percentage,
            r.redemption_ref, r.redemption_type, r.product_name
     FROM loyalty_ledger l
     LEFT JOIN transactions t ON t.id = l.transaction_id
     LEFT JOIN redemptions r ON r.id = l.redemption_id
     WHERE l.shop_id = ? AND l.shop_customer_id = ?
     ORDER BY l.id DESC
     LIMIT ? OFFSET ?`,
    [shopId, shopCustomerId, safeLimit, offset]
  );

  return { items: ledger, pagination: { page: safePage, limit: safeLimit } };
}

async function getCustomerBalanceWithReconciliation(shopId, shopCustomerId) {
  const customer = await getCustomerDetails(shopId, shopCustomerId);
  const pool = getPool();

  const [agg] = await pool.query(
    `SELECT COALESCE(SUM(credit_amount), 0.00) AS ledger_credits,
            COALESCE(SUM(debit_amount), 0.00) AS ledger_debits,
            COALESCE(SUM(credit_amount) - SUM(debit_amount), 0.00) AS ledger_net_balance
     FROM loyalty_ledger
     WHERE shop_id = ? AND shop_customer_id = ?`,
    [shopId, shopCustomerId]
  );

  return {
    customerId: customer.id,
    mobileNumber: customer.mobile_number,
    customerName: customer.customer_name,
    availableBalance: customer.available_balance,
    totalEarned: customer.total_earned,
    totalRedeemed: customer.total_redeemed,
    totalPurchases: customer.total_purchases,
    ledgerReconciliation: {
      ledgerCredits: agg[0].ledger_credits,
      ledgerDebits: agg[0].ledger_debits,
      ledgerNetBalance: agg[0].ledger_net_balance,
      isReconciled: Number(customer.available_balance) === Number(agg[0].ledger_net_balance),
    },
  };
}

module.exports = {
  ensureShopCustomer,
  createCustomer,
  listCustomers,
  searchCustomers,
  getCustomerDetails,
  getCustomerTransactions,
  getCustomerBalanceWithReconciliation,
};
