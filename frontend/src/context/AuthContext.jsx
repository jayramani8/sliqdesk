import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { authApi } from '../api/services';

const AuthContext = createContext(null);

export const AuthProvider = ({ children }) => {
  const [token, setToken] = useState(() => localStorage.getItem('sliqdesk_token'));
  const [user, setUser] = useState(null);
  const [organization, setOrganization] = useState(null);
  const [loading, setLoading] = useState(Boolean(localStorage.getItem('sliqdesk_token')));

  const clearSession = useCallback(() => {
    localStorage.removeItem('sliqdesk_token');
    setToken(null);
    setUser(null);
    setOrganization(null);
  }, []);

  const refreshProfile = useCallback(async () => {
    const storedToken = localStorage.getItem('sliqdesk_token');
    if (!storedToken) {
      setLoading(false);
      return;
    }
    try {
      const data = await authApi.getProfile();
      setUser(data.user);
      setOrganization(data.organization);
    } catch {
      clearSession();
    } finally {
      setLoading(false);
    }
  }, [clearSession]);

  useEffect(() => {
    refreshProfile();
  }, [refreshProfile]);

  useEffect(() => {
    const handleUnauthorized = () => clearSession();
    window.addEventListener('sliqdesk:unauthorized', handleUnauthorized);
    return () => window.removeEventListener('sliqdesk:unauthorized', handleUnauthorized);
  }, [clearSession]);

  const signup = useCallback(async (payload) => {
    const data = await authApi.signup(payload);
    localStorage.setItem('sliqdesk_token', data.token);
    setToken(data.token);
    setUser(data.user);
    setOrganization(data.organization);
    return data;
  }, []);

  const login = useCallback(async (payload) => {
    const data = await authApi.login(payload);
    localStorage.setItem('sliqdesk_token', data.token);
    setToken(data.token);
    setUser(data.user);
    setOrganization(data.organization);
    return data;
  }, []);

  const logout = useCallback(async () => {
    try {
      await authApi.logout();
    } catch {
      // Ignore network errors during client-side token removal
    } finally {
      clearSession();
    }
  }, [clearSession]);

  const value = useMemo(
    () => ({
      token,
      user,
      organization,
      loading,
      isAuthenticated: Boolean(token && user),
      signup,
      login,
      logout,
      refreshProfile,
    }),
    [token, user, organization, loading, signup, login, logout, refreshProfile]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
};

export const useAuth = () => {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside AuthProvider');
  }
  return ctx;
};
