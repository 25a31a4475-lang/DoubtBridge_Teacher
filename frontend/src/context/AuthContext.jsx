import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { apiFetch, getToken, setToken } from '../api/client.js';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  const loadMe = useCallback(async () => {
    const token = getToken();
    if (!token) {
      setUser(null);
      setLoading(false);
      return;
    }
    try {
      const me = await apiFetch('/api/auth/me');
      setUser(me);
    } catch {
      setToken(null);
      setUser(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadMe();
  }, [loadMe]);

  const login = async (email, password, expectedRole) => {
    const res = await apiFetch('/api/auth/login', {
      method: 'POST',
      body: { email, password, expected_role: expectedRole || null },
    });
    setToken(res.access_token);
    setUser(res.user);
    return res.user;
  };

  const registerStudent = async (payload) => {
    const res = await apiFetch('/api/auth/register/student', {
      method: 'POST',
      body: payload,
    });
    setToken(res.access_token);
    setUser(res.user);
    return res.user;
  };

  const registerTeacher = async (payload) => {
    const res = await apiFetch('/api/auth/register/teacher', {
      method: 'POST',
      body: payload,
    });
    setToken(res.access_token);
    setUser(res.user);
    return res.user;
  };

  const logout = () => {
    setToken(null);
    setUser(null);
  };

  const refreshUser = async () => {
    const me = await apiFetch('/api/auth/me');
    setUser(me);
    return me;
  };

  return (
    <AuthContext.Provider
      value={{ user, loading, login, registerStudent, registerTeacher, logout, refreshUser, setUser }}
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
