import { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { fetchCurrentUser, loginUser, registerUser, logoutUser } from '../services/auth.js';

const AuthContext = createContext(null);

const DEFAULT_SETTINGS = {
  default_currency: 'IDR',
  date_format: 'DD MMM YYYY',
  theme: 'light',
  dashboard_period: 'monthly',
};

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [settings, setSettings] = useState(DEFAULT_SETTINGS);
  const [loading, setLoading] = useState(true);

  const refreshSession = useCallback(async () => {
    try {
      const data = await fetchCurrentUser();
      setUser(data.user);
      setSettings(data.settings || DEFAULT_SETTINGS);
    } catch {
      setUser(null);
      setSettings(DEFAULT_SETTINGS);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    refreshSession();
  }, [refreshSession]);

  const login = useCallback(async (credentials) => {
    const data = await loginUser(credentials);
    setUser(data.user);
    setSettings(data.settings || DEFAULT_SETTINGS);
    return data;
  }, []);

  const register = useCallback(async (payload) => {
    const data = await registerUser(payload);
    setUser(data.user);
    setSettings(data.settings || DEFAULT_SETTINGS);
    return data;
  }, []);

  const logout = useCallback(async () => {
    await logoutUser();
    setUser(null);
    setSettings(DEFAULT_SETTINGS);
  }, []);

  const applySettingsUpdate = useCallback((nextUser, nextSettings) => {
    if (nextUser) setUser(nextUser);
    if (nextSettings) setSettings(nextSettings);
  }, []);

  return (
    <AuthContext.Provider
      value={{
        user,
        settings,
        loading,
        isAuthenticated: Boolean(user),
        login,
        register,
        logout,
        refreshSession,
        applySettingsUpdate,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
