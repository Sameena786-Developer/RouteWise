import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import {
  fetchCurrentUser,
  loginUser,
  logoutUser,
  registerUser,
} from '../services/auth/authService';

const AuthContext = createContext(null);

/**
 * Manages authenticated session state backed by HttpOnly JWT cookies and /api/v1/users/me.
 */
export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [initializing, setInitializing] = useState(true);

  const refreshUser = useCallback(async (signal) => {
    try {
      const profile = await fetchCurrentUser({ signal });
      setUser(profile ?? null);
      return profile ?? null;
    } catch {
      if (!signal?.aborted) {
        setUser(null);
      }
      return null;
    } finally {
      if (!signal?.aborted) {
        setInitializing(false);
      }
    }
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    refreshUser(controller.signal);
    return () => controller.abort();
  }, [refreshUser]);

  const login = useCallback(async (credentials) => {
    const loginData = await loginUser(credentials);
    setUser(loginData?.user ?? null);
    return loginData;
  }, []);

  const register = useCallback(async (payload) => {
    return registerUser(payload);
  }, []);

  const logout = useCallback(async () => {
    try {
      await logoutUser();
    } finally {
      setUser(null);
    }
  }, []);

  const value = useMemo(
    () => ({
      user,
      isAuthenticated: Boolean(user),
      isLoading: initializing,
      login,
      register,
      logout,
      refreshUser,
    }),
    [user, initializing, login, register, logout, refreshUser]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
}
