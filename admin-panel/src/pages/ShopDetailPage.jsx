import React, { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import adminClient, { formatINR } from '../api/adminClient';

export default function ShopDetailPage() {
  const { id } = useParams();
  const [detail, setDetail] = useState(null);
  const [customers, setCustomers] = useState([]);
  const [newPin, setNewPin] = useState('');
  const [pinMsg, setPinMsg] = useState('');

  useEffect(() => {
    Promise.all([
      adminClient.get(`/admin/shops/${id}`),
      adminClient.get(`/admin/shops/${id}/customers`),
    ])
      .then(([shopRes, custRes]) => {
        setDetail(shopRes.data.data);
        setCustomers(custRes.data.data.items || []);
      })
      .catch(() => {});
  }, [id]);

  if (!detail) return <div className="card">Loading shop details...</div>;

  const { shop, verificationHistory } = detail;

  const handleResetPin = async (e) => {
    e.preventDefault();
    setPinMsg('');
    if (!/^\d{4,6}$/.test(newPin.trim())) {
      setPinMsg('PIN must be 4 to 6 digits.');
      return;
    }
    try {
      await adminClient.post(`/admin/shops/${id}/reset-pin`, {
        newPin: newPin.trim(),
        reason: 'Admin assisted PIN reset',
      });
      setPinMsg(`PIN reset to ${newPin.trim()} successfully.`);
      setNewPin('');
    } catch (err) {
      setPinMsg(err?.response?.data?.error?.message || 'Failed to reset PIN');
    }
  };

  return (
    <div>
      <h1 style={{ marginTop: 0 }}>{shop.shop_name}</h1>
      <div className="card">
        <p><strong>Owner:</strong> {shop.owner_name}</p>
        <p><strong>Mobile:</strong> {shop.mobile_number} | <strong>WhatsApp:</strong> {shop.whatsapp_number}</p>
        <p><strong>Category:</strong> {shop.category}</p>
        <p><strong>Address:</strong> {shop.address_line}, {shop.village}, {shop.district}, {shop.state} - {shop.pin_code}</p>
        <p><strong>Status:</strong> <span className={`badge badge-${shop.account_status}`}>{shop.account_status}</span></p>
      </div>

      <div className="card">
        <h3 style={{ marginTop: 0 }}>Reset Shopkeeper Security PIN</h3>
        <form onSubmit={handleResetPin} style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
          <input
            className="input"
            type="text"
            placeholder="New 4-6 digit PIN"
            value={newPin}
            onChange={(e) => setNewPin(e.target.value)}
            maxLength={6}
          />
          <button type="submit" className="btn btn-primary">Reset PIN</button>
          {pinMsg ? <span style={{ fontSize: 13, fontWeight: 600, color: 'var(--primary)' }}>{pinMsg}</span> : null}
        </form>
      </div>

      <div className="card">
        <h3 style={{ marginTop: 0 }}>Verification & Status History</h3>
        {verificationHistory.length === 0 ? (
          <p style={{ color: 'var(--muted)' }}>No verification actions recorded yet.</p>
        ) : (
          <table>
            <thead>
              <tr>
                <th>Date</th>
                <th>Admin</th>
                <th>Action</th>
                <th>Transition</th>
                <th>Reason</th>
              </tr>
            </thead>
            <tbody>
              {verificationHistory.map((v) => (
                <tr key={v.id}>
                  <td>{new Date(v.created_at).toLocaleString('en-IN')}</td>
                  <td>{v.admin_name}</td>
                  <td>{v.action}</td>
                  <td>{v.previous_status} → {v.new_status}</td>
                  <td>{v.reason || '-'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      <div className="card">
        <h3 style={{ marginTop: 0 }}>Shop Customers ({customers.length})</h3>
        <table>
          <thead>
            <tr>
              <th>Name</th>
              <th>Mobile</th>
              <th>Total Purchases</th>
              <th>Available Points</th>
            </tr>
          </thead>
          <tbody>
            {customers.map((c) => (
              <tr key={c.id}>
                <td>{c.customer_name || 'Unnamed'}</td>
                <td>{c.mobile_number}</td>
                <td>{formatINR(c.total_purchases)}</td>
                <td>{formatINR(c.available_balance)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
