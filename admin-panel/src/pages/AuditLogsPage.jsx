import React, { useEffect, useState } from 'react';
import adminClient from '../api/adminClient';

export default function AuditLogsPage() {
  const [logs, setLogs] = useState([]);
  const [error, setError] = useState('');

  useEffect(() => {
    adminClient
      .get('/admin/audit-logs', { params: { limit: 100 } })
      .then((res) => setLogs(res.data.data.items || []))
      .catch((err) => setError(err?.response?.data?.error?.message || 'Unable to load audit logs'));
  }, []);

  return (
    <div>
      <h1 style={{ marginTop: 0 }}>Audit Logs</h1>
      {error ? <div className="card" style={{ color: 'var(--error)' }}>{error}</div> : null}
      <div className="card" style={{ overflowX: 'auto' }}>
        <table>
          <thead>
            <tr>
              <th>Time</th>
              <th>Actor</th>
              <th>Action</th>
              <th>Entity</th>
              <th>Shop ID</th>
              <th>IP</th>
            </tr>
          </thead>
          <tbody>
            {logs.map((l) => (
              <tr key={l.id}>
                <td>{new Date(l.created_at).toLocaleString('en-IN')}</td>
                <td>{l.actor_type} #{l.actor_id || '-'}</td>
                <td><strong>{l.action}</strong></td>
                <td>{l.entity_type} #{l.entity_id || '-'}</td>
                <td>{l.shop_id || '-'}</td>
                <td>{l.ip_address || '-'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
