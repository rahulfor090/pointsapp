import React, { useEffect, useState } from 'react';
import adminClient, { formatINR } from '../api/adminClient';

export default function ReportsPage() {
  const [shops, setShops] = useState([]);
  const [transactions, setTransactions] = useState([]);

  useEffect(() => {
    Promise.all([
      adminClient.get('/admin/reports'),
      adminClient.get('/admin/transactions', { params: { limit: 30 } }),
    ])
      .then(([repRes, txRes]) => {
        setShops(repRes.data.data.shops || []);
        setTransactions(txRes.data.data.items || []);
      })
      .catch(() => {});
  }, []);

  return (
    <div>
      <h1 style={{ marginTop: 0 }}>Platform Reports</h1>

      <div className="card">
        <h3 style={{ marginTop: 0 }}>Shop-Wise Sales & Rewards</h3>
        <table>
          <thead>
            <tr>
              <th>Shop</th>
              <th>Status</th>
              <th>Transactions</th>
              <th>Total Sales</th>
              <th>Points Issued</th>
            </tr>
          </thead>
          <tbody>
            {shops.map((s) => (
              <tr key={s.shop_id}>
                <td>{s.shop_name}</td>
                <td><span className={`badge badge-${s.account_status}`}>{s.account_status}</span></td>
                <td>{s.transaction_count}</td>
                <td>{formatINR(s.total_sales)}</td>
                <td>{formatINR(s.total_points_issued)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="card">
        <h3 style={{ marginTop: 0 }}>Recent Platform Transactions</h3>
        <table>
          <thead>
            <tr>
              <th>Ref</th>
              <th>Shop</th>
              <th>Customer</th>
              <th>Purchase</th>
              <th>Points</th>
              <th>Date</th>
            </tr>
          </thead>
          <tbody>
            {transactions.map((t) => (
              <tr key={t.id}>
                <td>{t.transaction_ref}</td>
                <td>{t.shop_name}</td>
                <td>{t.customer_name || t.mobile_number}</td>
                <td>{formatINR(t.purchase_amount)}</td>
                <td>{formatINR(t.points_earned)}</td>
                <td>{new Date(t.transaction_at).toLocaleString('en-IN')}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
