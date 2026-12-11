import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import adminClient from '../api/adminClient';

export default function ShopsPage({ defaultStatus = '' }) {
  const [shops, setShops] = useState([]);
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState(defaultStatus);
  const [error, setError] = useState('');

  const loadShops = useCallback(async () => {
    try {
      setError('');
      const res = await adminClient.get('/admin/shops', { params: { search, status, limit: 50 } });
      setShops(res.data.data.items || []);
    } catch (err) {
      setError(err?.response?.data?.error?.message || 'Failed to load shops');
    }
  }, [search, status]);

  useEffect(() => {
    loadShops();
  }, [loadShops]);

  const handleAction = async (shopId, action) => {
    const reason =
      action === 'reject' || action === 'suspend'
        ? window.prompt(`Enter reason to ${action} this shopkeeper:`) || ''
        : '';
    try {
      await adminClient.post(`/admin/shops/${shopId}/${action}`, { reason });
      await loadShops();
    } catch (err) {
      alert(err?.response?.data?.error?.message || 'Action failed');
    }
  };

  return (
    <div>
      <h1 style={{ marginTop: 0 }}>
        {defaultStatus === 'PENDING' ? 'Pending Verifications' : 'Shopkeeper Management'}
      </h1>

      <div className="card" style={{ display: 'flex', gap: 12, flexWrap: 'wrap', alignItems: 'center' }}>
        <input
          className="input"
          placeholder="Search shop, owner, mobile, village..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          style={{ minWidth: 260, flex: 1 }}
        />
        <select className="input" value={status} onChange={(e) => setStatus(e.target.value)}>
          <option value="">All Statuses</option>
          <option value="PENDING">Pending</option>
          <option value="VERIFIED">Verified</option>
          <option value="REJECTED">Rejected</option>
          <option value="SUSPENDED">Suspended</option>
          <option value="DEACTIVATED">Deactivated</option>
        </select>
      </div>

      {error ? <div className="card" style={{ color: 'var(--error)' }}>{error}</div> : null}

      <div className="card" style={{ overflowX: 'auto' }}>
        <table>
          <thead>
            <tr>
              <th>Shop Name</th>
              <th>Owner</th>
              <th>Mobile</th>
              <th>Location</th>
              <th>Status</th>
              <th>Actions</th>
            </tr>
          </thead>
          <tbody>
            {shops.length === 0 ? (
              <tr>
                <td colSpan={6} style={{ textAlign: 'center', color: 'var(--muted)' }}>
                  No shopkeepers found.
                </td>
              </tr>
            ) : (
              shops.map((s) => (
                <tr key={s.id}>
                  <td>
                    <Link to={`/shops/${s.id}`} style={{ fontWeight: 700, color: 'var(--primary)' }}>
                      {s.shop_name}
                    </Link>
                  </td>
                  <td>{s.owner_name}</td>
                  <td>{s.mobile_number}</td>
                  <td>{s.village}, {s.district}</td>
                  <td>
                    <span className={`badge badge-${s.account_status}`}>{s.account_status}</span>
                  </td>
                  <td style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                    {s.account_status === 'PENDING' && (
                      <>
                        <button className="btn btn-success" onClick={() => handleAction(s.id, 'approve')}>
                          Approve
                        </button>
                        <button className="btn btn-danger" onClick={() => handleAction(s.id, 'reject')}>
                          Reject
                        </button>
                      </>
                    )}
                    {s.account_status === 'VERIFIED' && (
                      <button className="btn btn-danger" onClick={() => handleAction(s.id, 'suspend')}>
                        Suspend
                      </button>
                    )}
                    {(s.account_status === 'SUSPENDED' || s.account_status === 'DEACTIVATED') && (
                      <button className="btn btn-primary" onClick={() => handleAction(s.id, 'activate')}>
                        Activate
                      </button>
                    )}
                    <Link to={`/shops/${s.id}`} className="btn btn-outline" style={{ textDecoration: 'none' }}>
                      View
                    </Link>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
