import { createContext, useContext, useEffect, useMemo, useState } from 'react';
import { get, post } from '../services/api';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(Boolean(localStorage.getItem('roomkey_token')));

  useEffect(() => {
    const token = localStorage.getItem('roomkey_token');
    if (!token) return;
    get('/auth/me')
      .then((result) => setUser(result.user))
      .catch(() => {
        localStorage.removeItem('roomkey_token');
        setUser(null);
      })
      .finally(() => setLoading(false));
  }, []);

  const value = useMemo(() => ({
    user,
    loading,
    async login(credentials) {
      const result = await post('/auth/login', credentials);
      localStorage.setItem('roomkey_token', result.token);
      setUser(result.user);
      return result.user;
    },
    async register(details) {
      const result = await post('/auth/register', details);
      localStorage.setItem('roomkey_token', result.token);
      setUser(result.user);
      return result.user;
    },
    logout() {
      localStorage.removeItem('roomkey_token');
      setUser(null);
    }
  }), [user, loading]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) throw new Error('useAuth must be used inside AuthProvider');
  return context;
}
