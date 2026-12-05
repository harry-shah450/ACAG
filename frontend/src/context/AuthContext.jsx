import React, { createContext, useContext, useState, useEffect, useCallback, useRef } from 'react';
import { authApi, settingsApi } from '../api/endpoints';
import { ALL_PAGE_KEYS } from '../utils/permissions';

const AuthContext = createContext(null);
const LAST_ACTIVITY_KEY = 'last_activity_at';
const TIMEOUT_MINS_KEY = 'session_timeout_minutes';
export const SESSION_EXPIRED_MSG_KEY = 'session_expired_message';

export const TEST_USERS = [
  { role: 'ADMIN', label: 'Admin (Super Administrator)', email: 'admin@gmail.com', password: 'admin', badge: 'bg-[#A1F5BB] text-[#00512C] border-[#95E9B0]' },
];

const resolveAllowedPages = (userData) => {
  if (!userData) return [];
  return ALL_PAGE_KEYS;
};

const isAdminAccount = (u) => Boolean(u && (u.role === 'ADMIN' || u.is_superuser));

export const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(null);
  const [token, setToken] = useState(null);
  const [loading, setLoading] = useState(true);
  const [sessionTimeoutMinutes, setSessionTimeoutMinutesState] = useState(() => {
    const saved = Number(localStorage.getItem(TIMEOUT_MINS_KEY) || 60);
    return Number.isFinite(saved) && saved >= 1 ? saved : 60;
  });
  const lastActivityWriteRef = useRef(0);

  const setSessionTimeoutMinutes = useCallback((mins) => {
    const clean = Number(mins);
    const valid = Number.isFinite(clean) && clean >= 1 ? Math.min(1440, Math.round(clean)) : 60;
    localStorage.setItem(TIMEOUT_MINS_KEY, String(valid));
    setSessionTimeoutMinutesState(valid);
  }, []);

  const touchActivity = useCallback((force = false) => {
    const now = Date.now();
    if (!force && now - lastActivityWriteRef.current < 5000) return;
    lastActivityWriteRef.current = now;
    localStorage.setItem(LAST_ACTIVITY_KEY, String(now));
  }, []);

  const syncUserFromServer = useCallback(async () => {
    try {
      const res = await authApi.getMe();
      const userData = res?.data;
      if (userData) {
        if (!isAdminAccount(userData)) {
          localStorage.removeItem('access_token');
          localStorage.removeItem('refresh_token');
          localStorage.removeItem('user_info');
          localStorage.removeItem(LAST_ACTIVITY_KEY);
          setToken(null);
          setUser(null);
          return;
        }
        localStorage.setItem('user_info', JSON.stringify(userData));
        setUser(userData);
      }
      const cfgRes = await settingsApi.get();
      const cfg = cfgRes?.data;
      if (cfg && cfg.session_timeout_minutes) {
        setSessionTimeoutMinutes(cfg.session_timeout_minutes);
      }
    } catch (e) {
      console.warn('Could not refresh user profile:', e?.message || e);
    }
  }, [setSessionTimeoutMinutes]);

  const updateProfile = useCallback(async (profilePayload) => {
    const res = await authApi.updateMe(profilePayload);
    const updatedUser = res?.data;
    if (updatedUser) {
      localStorage.setItem('user_info', JSON.stringify(updatedUser));
      setUser(updatedUser);
    }
    return updatedUser;
  }, []);

  const logout = useCallback(async (reason) => {
    try {
      const refreshToken = localStorage.getItem('refresh_token');
      if (refreshToken) {
        await authApi.logout(refreshToken, reason);
      }
    } catch (e) {
      console.error('Logout error', e);
    } finally {
      localStorage.removeItem('access_token');
      localStorage.removeItem('refresh_token');
      localStorage.removeItem('user_info');
      localStorage.removeItem(LAST_ACTIVITY_KEY);
      setToken(null);
      setUser(null);
    }
  }, []);

  useEffect(() => {
    const savedToken = localStorage.getItem('access_token');
    const savedUser = localStorage.getItem('user_info');
    if (savedToken && savedUser) {
      const savedTimeout = Number(localStorage.getItem(TIMEOUT_MINS_KEY) || 60);
      const effectiveTimeout = Number.isFinite(savedTimeout) && savedTimeout >= 1 ? savedTimeout : 60;
      const lastAct = Number(localStorage.getItem(LAST_ACTIVITY_KEY) || 0);
      if (lastAct > 0 && Date.now() - lastAct >= effectiveTimeout * 60 * 1000) {
        localStorage.removeItem('access_token');
        localStorage.removeItem('refresh_token');
        localStorage.removeItem('user_info');
        localStorage.removeItem(LAST_ACTIVITY_KEY);
        sessionStorage.setItem(
          SESSION_EXPIRED_MSG_KEY,
          `Your session expired after ${effectiveTimeout} minute(s) of inactivity. Please sign in again.`
        );
        setLoading(false);
        return;
      }
      try {
        const parsedUser = JSON.parse(savedUser);
        if (!isAdminAccount(parsedUser)) {
          localStorage.removeItem('access_token');
          localStorage.removeItem('refresh_token');
          localStorage.removeItem('user_info');
          localStorage.removeItem(LAST_ACTIVITY_KEY);
          setLoading(false);
          return;
        }
        setToken(savedToken);
        setUser(parsedUser);
        touchActivity(true);
        syncUserFromServer();
      } catch (e) {
        console.error('Failed to parse saved user', e);
      }
    }
    setLoading(false);
  }, [syncUserFromServer, touchActivity]);

  useEffect(() => {
    if (!token || !user) return undefined;

    touchActivity(true);
    const activityEvents = ['mousemove', 'mousedown', 'keydown', 'scroll', 'touchstart', 'click'];
    const handleActivity = () => touchActivity(false);
    activityEvents.forEach((evt) => window.addEventListener(evt, handleActivity, { passive: true }));

    const checkInterval = window.setInterval(() => {
      const lastAct = Number(localStorage.getItem(LAST_ACTIVITY_KEY) || Date.now());
      const limitMs = Math.max(1, sessionTimeoutMinutes) * 60 * 1000;
      if (Date.now() - lastAct >= limitMs) {
        sessionStorage.setItem(
          SESSION_EXPIRED_MSG_KEY,
          `Your session timed out after ${sessionTimeoutMinutes} minute(s) of inactivity. Please sign in again.`
        );
        logout('inactivity_timeout');
      }
    }, 10000);

    return () => {
      activityEvents.forEach((evt) => window.removeEventListener(evt, handleActivity));
      window.clearInterval(checkInterval);
    };
  }, [token, user, sessionTimeoutMinutes, touchActivity, logout]);

  const login = async (email, password) => {
    const res = await authApi.login({ email, password, portal: 'admin' });
    if (res && res.data) {
      const { access_token, refresh_token, user: userData } = res.data;
      if (!isAdminAccount(userData)) {
        throw new Error(
          'Only Administrator accounts can sign in to the ACAG Web Portal. Field Engineers and House Owners must use the ACAG Mobile App.'
        );
      }
      localStorage.setItem('access_token', access_token);
      localStorage.setItem('refresh_token', refresh_token);
      localStorage.setItem('user_info', JSON.stringify(userData));
      sessionStorage.removeItem(SESSION_EXPIRED_MSG_KEY);
      touchActivity(true);
      setToken(access_token);
      setUser(userData);
      try {
        const cfgRes = await settingsApi.get();
        if (cfgRes?.data?.session_timeout_minutes) {
          setSessionTimeoutMinutes(cfgRes.data.session_timeout_minutes);
        }
      } catch (e) {
        // Non-blocking fallback to cached/default timeout
      }
      return userData;
    }
    throw new Error(res?.message || 'Login failed');
  };

  const quickLogin = async (roleName) => {
    const target = TEST_USERS.find((u) => u.role === roleName);
    if (target) {
      return await login(target.email, target.password);
    }
  };

  const isAdmin = isAdminAccount(user);
  const allowedPages = resolveAllowedPages(user);

  const hasPageAccess = useCallback(() => isAdminAccount(user), [user]);

  const value = {
    user,
    token,
    loading,
    login,
    logout,
    quickLogin,
    syncUserFromServer,
    updateProfile,
    sessionTimeoutMinutes,
    setSessionTimeoutMinutes,
    isAuthenticated: !!token && !!user,
    role: user?.role || 'ADMIN',
    isAdmin,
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
