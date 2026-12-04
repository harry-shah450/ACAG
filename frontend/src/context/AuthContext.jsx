import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { authApi } from '../api/endpoints';
import { ALL_PAGE_KEYS, DEFAULT_SUB_ADMIN_PAGES } from '../utils/permissions';

const AuthContext = createContext(null);

export const TEST_USERS = [
  { role: 'ADMIN', label: 'Admin (Super Administrator)', email: 'admin@gmail.com', password: 'admin', badge: 'bg-[#DCFCE7] text-[#166534] border-[#A7F3D0]' },
];

const resolveAllowedPages = (userData) => {
  if (!userData) return [];
  if (userData.role === 'ADMIN' || userData.is_superuser) {
    return ALL_PAGE_KEYS;
  }
  if (Array.isArray(userData.allowed_pages)) {
    return userData.allowed_pages;
  }
  if (userData.role === 'SUB_ADMIN') {
    return DEFAULT_SUB_ADMIN_PAGES;
  }
  return [];
};

export const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(null);
  const [token, setToken] = useState(null);
  const [loading, setLoading] = useState(true);

  const syncUserFromServer = useCallback(async () => {
    try {
      const res = await authApi.getMe();
      const userData = res?.data;
      if (userData) {
        localStorage.setItem('user_info', JSON.stringify(userData));
        setUser(userData);
      }
    } catch (e) {
      console.warn('Could not refresh user profile:', e?.message || e);
    }
  }, []);

  const updateProfile = useCallback(async (profilePayload) => {
    const res = await authApi.updateMe(profilePayload);
    const updatedUser = res?.data;
    if (updatedUser) {
      localStorage.setItem('user_info', JSON.stringify(updatedUser));
      setUser(updatedUser);
    }
    return updatedUser;
  }, []);

  useEffect(() => {
    const savedToken = localStorage.getItem('access_token');
    const savedUser = localStorage.getItem('user_info');
    if (savedToken && savedUser) {
      try {
        setToken(savedToken);
        setUser(JSON.parse(savedUser));
        syncUserFromServer();
      } catch (e) {
        console.error('Failed to parse saved user', e);
      }
    }
    setLoading(false);
  }, [syncUserFromServer]);

  const login = async (email, password) => {
    const res = await authApi.login({ email, password });
    if (res && res.data) {
      const { access_token, refresh_token, user: userData } = res.data;
      localStorage.setItem('access_token', access_token);
      localStorage.setItem('refresh_token', refresh_token);
      localStorage.setItem('user_info', JSON.stringify(userData));
      setToken(access_token);
      setUser(userData);
      return userData;
    }
    throw new Error(res?.message || 'Login failed');
  };

  const logout = async () => {
    try {
      const refreshToken = localStorage.getItem('refresh_token');
      if (refreshToken) {
        await authApi.logout(refreshToken);
      }
    } catch (e) {
      console.error('Logout error', e);
    } finally {
      localStorage.removeItem('access_token');
      localStorage.removeItem('refresh_token');
      localStorage.removeItem('user_info');
      setToken(null);
      setUser(null);
    }
  };

  const quickLogin = async (roleName) => {
    const target = TEST_USERS.find((u) => u.role === roleName);
    if (target) {
      return await login(target.email, target.password);
    }
  };

  const isAdmin = user?.role === 'ADMIN' || !!user?.is_superuser;
  const isSubAdmin = user?.role === 'SUB_ADMIN' && !isAdmin;
  const allowedPages = resolveAllowedPages(user);

  const hasPageAccess = useCallback(
    (pageKey) => {
      if (!pageKey) return true;
      if (isAdmin) return true;
      return allowedPages.includes(pageKey);
    },
    [isAdmin, allowedPages]
  );

  const value = {
    user,
    token,
    loading,
    login,
    logout,
    quickLogin,
    syncUserFromServer,
    updateProfile,
    isAuthenticated: !!token && !!user,
    role: user?.role,
    isAdmin,
    isSubAdmin,
    allowedPages,
    hasPageAccess,
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};
