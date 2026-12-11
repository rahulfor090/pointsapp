import React, { createContext, useContext, useState } from 'react';
import adminClient from '../api/adminClient';

const AdminAuthContext = createContext(null);

export function AdminAuthProvider({ children }) {
  const [admin, setAdmin] = useState(() => {
    const raw = localStorage.getItem('pp_admin_user');
    return raw ? JSON.parse(raw) : null;
  });

  const login = async (email, password) => {
    const res = await adminClient.post('/admin/auth/login', { email, password });
    const { accessToken, admin: adminData } = res.data.data;
    localStorage.setItem('pp_admin_token', accessToken);
    localStorage.setItem('pp_admin_user', JSON.stringify(adminData));
    setAdmin(adminData);
    return adminData;
  };

  const logout = () => {
    localStorage.removeItem('pp_admin_token');
    localStorage.removeItem('pp_admin_user');
    setAdmin(null);
  };

  return (
    <AdminAuthContext.Provider value={{ admin, login, logout }}>
      {children}
    </AdminAuthContext.Provider>
  );
}

export function useAdminAuth() {
  return useContext(AdminAuthContext);
}
