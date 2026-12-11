import React from 'react';
import { BrowserRouter, NavLink, Navigate, Route, Routes } from 'react-router-dom';
import { AdminAuthProvider, useAdminAuth } from './context/AdminAuthContext';
import LoginPage from './pages/LoginPage';
import DashboardPage from './pages/DashboardPage';
import ShopsPage from './pages/ShopsPage';
import ShopDetailPage from './pages/ShopDetailPage';
import ReportsPage from './pages/ReportsPage';
import AuditLogsPage from './pages/AuditLogsPage';

function ProtectedLayout() {
  const { admin, logout } = useAdminAuth();
  if (!admin) return <Navigate to="/login" replace />;

  return (
    <div className="layout">
      <aside className="sidebar">
        <h2>Prince Points</h2>
        <NavLink to="/" end className="nav-link">Dashboard</NavLink>
        <NavLink to="/verifications" className="nav-link">Pending Verifications</NavLink>
        <NavLink to="/shops" className="nav-link">All Shopkeepers</NavLink>
        <NavLink to="/reports" className="nav-link">Platform Reports</NavLink>
        <NavLink to="/audit-logs" className="nav-link">Audit Logs</NavLink>
        <div style={{ marginTop: 'auto', paddingTop: 20 }}>
          <div style={{ fontSize: 12, color: '#DBEAFE', marginBottom: 8 }}>
            {admin.fullName} ({admin.role})
          </div>
          <button className="btn btn-outline" style={{ width: '100%' }} onClick={logout}>
            Logout
          </button>
        </div>
      </aside>
      <main className="main">
        <Routes>
          <Route path="/" element={<DashboardPage />} />
          <Route path="/verifications" element={<ShopsPage defaultStatus="PENDING" />} />
          <Route path="/shops" element={<ShopsPage />} />
          <Route path="/shops/:id" element={<ShopDetailPage />} />
          <Route path="/reports" element={<ReportsPage />} />
          <Route path="/audit-logs" element={<AuditLogsPage />} />
        </Routes>
      </main>
    </div>
  );
}

export default function App() {
  const basename = (import.meta.env.BASE_URL || '/').replace(/\/$/, '') || '/';
  return (
    <AdminAuthProvider>
      <BrowserRouter basename={basename}>
        <Routes>
          <Route path="/login" element={<LoginPage />} />
          <Route path="/*" element={<ProtectedLayout />} />
        </Routes>
      </BrowserRouter>
    </AdminAuthProvider>
  );
}
