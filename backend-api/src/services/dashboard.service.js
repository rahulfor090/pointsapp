const { getPool } = require('../config/db');

async function getDashboardSummary(shopId) {
  const pool = getPool();

  const [[custStats]] = await pool.query(
    `SELECT COUNT(*) AS total_customers
     FROM shop_customers
     WHERE shop_id = ? AND deleted_at IS NULL`,
    [shopId]
  );

  const [[todayTx]] = await pool.query(
    `SELECT COUNT(*) AS today_transactions,
            COUNT(DISTINCT shop_customer_id) AS today_customers,
            COALESCE(SUM(purchase_amount), 0.00) AS today_sales
     FROM transactions
     WHERE shop_id = ? AND DATE(transaction_at) = CURDATE()`,
    [shopId]
  );

  const [[balanceTotals]] = await pool.query(
    `SELECT COALESCE(SUM(total_earned), 0.00) AS total_points_issued,
            COALESCE(SUM(total_redeemed), 0.00) AS total_points_redeemed,
            COALESCE(SUM(available_balance), 0.00) AS total_outstanding_balance,
            COALESCE(SUM(total_purchases), 0.00) AS total_sales
     FROM customer_loyalty_balances
     WHERE shop_id = ?`,
    [shopId]
  );

  return {
    totalCustomers: Number(custStats.total_customers),
    todayCustomers: Number(todayTx.today_customers),
    todayTransactionCount: Number(todayTx.today_transactions),
    todaySales: todayTx.today_sales,
    totalSales: balanceTotals.total_sales,
    totalPointsIssued: balanceTotals.total_points_issued,
    totalPointsRedeemed: balanceTotals.total_points_redeemed,
    totalOutstandingBalance: balanceTotals.total_outstanding_balance,
  };
}

async function getSalesReport(shopId, { period = 'daily', fromDate = '', toDate = '' } = {}) {
  const pool = getPool();
  const params = [shopId];
  let dateFilter = '';
  if (fromDate) {
    dateFilter += ' AND transaction_at >= ?';
    params.push(new Date(fromDate));
  }
  if (toDate) {
    dateFilter += ' AND transaction_at <= ?';
    params.push(new Date(toDate));
  }

  let groupExpr = 'DATE(transaction_at)';
  if (period === 'weekly') {
    groupExpr = "DATE_FORMAT(transaction_at, '%x-W%v')";
  } else if (period === 'monthly') {
    groupExpr = "DATE_FORMAT(transaction_at, '%Y-%m')";
  }

  const [rows] = await pool.query(
    `SELECT ${groupExpr} AS period_key,
            COUNT(*) AS transaction_count,
            COUNT(DISTINCT shop_customer_id) AS unique_customers,
            COALESCE(SUM(purchase_amount), 0.00) AS total_sales,
            COALESCE(SUM(points_earned), 0.00) AS total_points_issued
     FROM transactions
     WHERE shop_id = ? ${dateFilter}
     GROUP BY period_key
     ORDER BY period_key DESC
     LIMIT 90`,
    params
  );

  return { period, rows };
}

async function getCustomerReport(shopId, { page = 1, limit = 50 } = {}) {
  const pool = getPool();
  const safeLimit = Math.min(Math.max(parseInt(limit, 10) || 50, 1), 200);
  const safePage = Math.max(parseInt(page, 10) || 1, 1);
  const offset = (safePage - 1) * safeLimit;

  const [rows] = await pool.query(
    `SELECT sc.id, sc.mobile_number, sc.customer_name,
            COALESCE(b.total_purchases, 0.00) AS total_purchases,
            COALESCE(b.total_earned, 0.00) AS total_points_earned,
            COALESCE(b.total_redeemed, 0.00) AS total_points_redeemed,
            COALESCE(b.available_balance, 0.00) AS available_balance,
            b.last_transaction_at
     FROM shop_customers sc
     LEFT JOIN customer_loyalty_balances b ON b.shop_customer_id = sc.id AND b.shop_id = sc.shop_id
     WHERE sc.shop_id = ? AND sc.deleted_at IS NULL
     ORDER BY total_purchases DESC
     LIMIT ? OFFSET ?`,
    [shopId, safeLimit, offset]
  );

  return { items: rows, pagination: { page: safePage, limit: safeLimit } };
}

async function exportTransactionsCsv(shopId, { fromDate = '', toDate = '' } = {}) {
  const pool = getPool();
  const params = [shopId];
  let where = '';
  if (fromDate) {
    where += ' AND t.transaction_at >= ?';
    params.push(new Date(fromDate));
  }
  if (toDate) {
    where += ' AND t.transaction_at <= ?';
    params.push(new Date(toDate));
  }

  const [rows] = await pool.query(
    `SELECT t.transaction_ref, t.transaction_at, sc.mobile_number, sc.customer_name,
            t.purchase_amount, t.applied_loyalty_percentage, t.points_earned, t.notes
     FROM transactions t
     JOIN shop_customers sc ON sc.id = t.shop_customer_id AND sc.shop_id = t.shop_id
     WHERE t.shop_id = ? ${where}
     ORDER BY t.transaction_at DESC
     LIMIT 5000`,
    params
  );

  const escapeCsv = (val) => {
    const str = val === null || val === undefined ? '' : String(val);
    if (/[",\n]/.test(str)) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  };

  const header = [
    'Transaction Ref',
    'Date',
    'Mobile Number',
    'Customer Name',
    'Purchase Amount (INR)',
    'Loyalty %',
    'Points Earned (INR)',
    'Notes',
  ].join(',');

  const lines = rows.map((r) =>
    [
      r.transaction_ref,
      new Date(r.transaction_at).toISOString(),
      r.mobile_number,
      r.customer_name || '',
      r.purchase_amount,
      r.applied_loyalty_percentage,
      r.points_earned,
      r.notes || '',
    ]
      .map(escapeCsv)
      .join(',')
  );

  return [header, ...lines].join('\n');
}

async function getInactiveCustomers(shopId, { days = 30, limit = 50 } = {}) {
  const pool = getPool();
  const safeDays = Math.min(Math.max(parseInt(days, 10) || 30, 1), 365);
  const safeLimit = Math.min(Math.max(parseInt(limit, 10) || 50, 1), 200);

  const [rows] = await pool.query(
    `SELECT sc.id, sc.mobile_number, sc.customer_name,
            COALESCE(b.total_purchases, 0.00) AS total_purchases,
            COALESCE(b.available_balance, 0.00) AS available_balance,
            COALESCE(b.last_transaction_at, sc.created_at) AS last_visit_at,
            DATEDIFF(NOW(), COALESCE(b.last_transaction_at, sc.created_at)) AS days_inactive
     FROM shop_customers sc
     LEFT JOIN customer_loyalty_balances b ON b.shop_customer_id = sc.id AND b.shop_id = sc.shop_id
     WHERE sc.shop_id = ? AND sc.deleted_at IS NULL
       AND COALESCE(b.last_transaction_at, sc.created_at) <= DATE_SUB(NOW(), INTERVAL ? DAY)
     ORDER BY available_balance DESC, last_visit_at ASC
     LIMIT ?`,
    [shopId, safeDays, safeLimit]
  );

  return { days: safeDays, items: rows };
}

async function getAiInsights(shopId) {
  const pool = getPool();

  const [weekRows] = await pool.query(
    `SELECT DATE_FORMAT(transaction_at, '%Y-%m-%d') AS date_key,
            DATE_FORMAT(transaction_at, '%a') AS day_label,
            COUNT(*) AS tx_count,
            COALESCE(SUM(purchase_amount), 0.00) AS total_sales
     FROM transactions
     WHERE shop_id = ? AND transaction_at >= DATE_SUB(CURDATE(), INTERVAL 6 DAY)
     GROUP BY date_key, day_label
     ORDER BY date_key ASC`,
    [shopId]
  );

  const byDate = new Map();
  for (const r of weekRows) {
    byDate.set(r.date_key, {
      dateKey: r.date_key,
      dayLabel: r.day_label,
      txCount: Number(r.tx_count || 0),
      sales: Number(r.total_sales || 0),
    });
  }

  const dailySeries = [];
  const dayNames = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  for (let i = 6; i >= 0; i--) {
    const d = new Date();
    d.setHours(0, 0, 0, 0);
    d.setDate(d.getDate() - i);
    const yyyy = d.getFullYear();
    const mm = String(d.getMonth() + 1).padStart(2, '0');
    const dd = String(d.getDate()).padStart(2, '0');
    const key = `${yyyy}-${mm}-${dd}`;
    const existing = byDate.get(key);
    dailySeries.push(
      existing || {
        dateKey: key,
        dayLabel: dayNames[d.getDay()],
        txCount: 0,
        sales: 0,
      }
    );
  }

  const prev6 = dailySeries.slice(0, 6);
  const avgPrev6 = prev6.reduce((s, d) => s + d.sales, 0) / 6;
  const todaySales = dailySeries[6].sales;
  const trendPct = avgPrev6 > 0 ? Math.round(((todaySales - avgPrev6) / avgPrev6) * 100) : null;

  const [[peakRow]] = await pool.query(
    `SELECT HOUR(transaction_at) AS peak_hour, COUNT(*) AS cnt
     FROM transactions
     WHERE shop_id = ? AND transaction_at >= DATE_SUB(NOW(), INTERVAL 30 DAY)
     GROUP BY peak_hour
     ORDER BY cnt DESC
     LIMIT 1`,
    [shopId]
  );

  const [atRiskRows] = await pool.query(
    `SELECT sc.id, sc.mobile_number, sc.customer_name,
            COALESCE(b.total_purchases, 0.00) AS total_purchases,
            COALESCE(b.available_balance, 0.00) AS available_balance,
            DATEDIFF(NOW(), COALESCE(b.last_transaction_at, sc.created_at)) AS days_inactive
     FROM shop_customers sc
     LEFT JOIN customer_loyalty_balances b ON b.shop_customer_id = sc.id AND b.shop_id = sc.shop_id
     WHERE sc.shop_id = ? AND sc.deleted_at IS NULL
       AND COALESCE(b.total_purchases, 0) >= 500
       AND COALESCE(b.last_transaction_at, sc.created_at) <= DATE_SUB(NOW(), INTERVAL 21 DAY)
     ORDER BY b.available_balance DESC, b.total_purchases DESC
     LIMIT 5`,
    [shopId]
  );

  const formatHour = (h) => {
    const hr = Number(h);
    const fmt = (x) => {
      const mod = x % 24;
      const suffix = mod >= 12 ? 'PM' : 'AM';
      const h12 = mod % 12 === 0 ? 12 : mod % 12;
      return `${h12} ${suffix}`;
    };
    return `${fmt(hr)} – ${fmt(hr + 1)}`;
  };

  const tips = [];
  if (trendPct !== null) {
    tips.push({
      id: 'trend',
      icon: trendPct >= 0 ? 'trending-up' : 'pulse',
      tone: trendPct >= 0 ? 'success' : 'warning',
      title:
        trendPct >= 0
          ? `Sales today are +${trendPct}% above your 6-day avg`
          : `Sales today are ${Math.abs(trendPct)}% below your 6-day avg`,
      detail: `6-day daily average: ₹${avgPrev6.toFixed(0)}`,
    });
  }

  if (peakRow && peakRow.cnt >= 2) {
    tips.push({
      id: 'peak',
      icon: 'time-outline',
      tone: 'primary',
      title: `Peak rush hour: ${formatHour(peakRow.peak_hour)}`,
      detail: `${peakRow.cnt} bills in this hour over the last 30 days`,
    });
  }

  if (atRiskRows.length > 0) {
    const top = atRiskRows[0];
    tips.push({
      id: 'winback',
      icon: 'sparkles',
      tone: 'secondary',
      title: `${atRiskRows.length} VIP customer${atRiskRows.length > 1 ? 's' : ''} haven't visited in 21+ days`,
      detail: `Top: ${top.customer_name || top.mobile_number} (${top.days_inactive}d ago, ₹${Number(top.available_balance).toFixed(0)} pts)`,
      actionScreen: 'InactiveCustomers',
      actionLabel: 'Win Back',
    });
  }

  return {
    dailySeries,
    avgDailySales: Number(avgPrev6.toFixed(2)),
    todaySales: Number(todaySales.toFixed(2)),
    trendPct,
    peakHourLabel: peakRow ? formatHour(peakRow.peak_hour) : null,
    atRiskVipCount: atRiskRows.length,
    topAtRiskCustomer: atRiskRows[0] || null,
    tips,
  };
}

module.exports = {
  getDashboardSummary,
  getSalesReport,
  getCustomerReport,
  exportTransactionsCsv,
  getInactiveCustomers,
  getAiInsights,
};
