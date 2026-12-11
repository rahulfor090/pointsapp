import React, { createContext, useContext, useEffect, useState, useCallback } from 'react';
import apiClient, { tokenStorage } from '../api/client';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [loading, setLoading] = useState(true);
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [registrationToken, setRegistrationToken] = useState(null);
  const [shopProfile, setShopProfile] = useState(null);

  const loadProfile = useCallback(async () => {
    try {
      const token = await tokenStorage.getAccessToken();
      if (!token) {
        setIsAuthenticated(false);
        setShopProfile(null);
        return;
      }
      const res = await apiClient.get('/shop/profile');
      setShopProfile(res.data.data);
      setIsAuthenticated(true);
    } catch {
      await tokenStorage.clearTokens();
      setIsAuthenticated(false);
      setShopProfile(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadProfile();
  }, [loadProfile]);

  const completeOtpLogin = async (data) => {
    if (data.registrationRequired) {
      setRegistrationToken(data.registrationToken);
      return { registrationRequired: true };
    }
    await tokenStorage.setTokens(data.accessToken, data.refreshToken);
    setRegistrationToken(null);
    await loadProfile();
    return { registrationRequired: false };
  };

  const finishRegistration = async (data) => {
    await tokenStorage.setTokens(data.accessToken, data.refreshToken);
    setRegistrationToken(null);
    await loadProfile();
  };

  const completePinAuth = async (data) => {
    await tokenStorage.setTokens(data.accessToken, data.refreshToken);
    setRegistrationToken(null);
    await loadProfile();
  };

  const logout = async () => {
    try {
      const refreshToken = await tokenStorage.getRefreshToken();
      await apiClient.post('/auth/logout', { refreshToken });
    } catch {
      // ignore network error on logout
    }
    await tokenStorage.clearTokens();
    setIsAuthenticated(false);
    setShopProfile(null);
    setRegistrationToken(null);
  };

  return (
    <AuthContext.Provider
      value={{
        loading,
        isAuthenticated,
        registrationToken,
        shopProfile,
        refreshProfile: loadProfile,
        completeOtpLogin,
        finishRegistration,
        completePinAuth,
        logout,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  return useContext(AuthContext);
}
