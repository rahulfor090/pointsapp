import React, { useEffect, useState } from 'react';
import adminClient, { formatINR } from '../api/adminClient';

export default function DashboardPage() {
  const [data, setData] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    adminClient
      .get('/admin/dashboard')
      .then((res) => setData(res.data.data))
      .catch((err) => setError(err?.response?.data?.error?.message || 'Failed to load dashboard'));
  }, []);

  if (error) return <div className="card" style={{ color: 'var(--error)' }}>{error}</div>;
  if (!data) return <div className="card">Loading platform metrics...</div>;

  const cards = [
    { label: 'Total Registered Shopkeepers', value: data.totalShopkeepers },
    { label: 'Verified Shopkeepers', value: data.verifiedShopkeepers },
    { label: 'Pending Verification', value: data.pendingShopkeepers },
    { label: 'Suspended Shopkeepers', value: data.suspendedShopkeepers },
    { label: 'Total Customers', value: data.totalCustomers },
    { label: 'Total Transactions', value: data.totalTransactions },
    { label: 'Total Platform Sales', value: formatINR(data.totalSales) },
    { label: 'Total Rewards Issued', value: formatINR(data.totalRewardsIssued) },
    { label: 'Total Rewards Redeemed', value: formatINR(data.totalRewardsRedeemed) },
  ];

  return (
    <div>
      <h1 style={{ marginTop: 0 }}>Platform Overview</h1>
      <div className="grid">
        {cards.map((c) => (
          <div key={c.label} className="stat-card">
            <div className="stat-label">{c.label}</div>
            <div className="stat-value">{c.value}</div>
          </div>
        ))}
      </div>
    </div>
  );
}
