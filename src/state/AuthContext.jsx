import { createContext, useContext, useEffect, useMemo, useState } from 'react';
import { api, getToken, setToken } from '../lib/api.js';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(Boolean(getToken()));

  useEffect(() => {
    if (!getToken()) return;
    api('/me').then(({ user: profile }) => setUser(profile)).catch(() => setToken(null)).finally(() => setLoading(false));
  }, []);

  async function authenticate(mode, payload) {
    const data = await api(`/auth/${mode}`, { method: 'POST', body: JSON.stringify(payload) });
    setToken(data.token);
    setUser(data.user);
    return data.user;
  }

  const value = useMemo(() => ({
    user,
    loading,
    login: (payload) => authenticate('login', payload),
    register: (payload) => authenticate('register', payload),
    logout: () => { setToken(null); setUser(null); },
  }), [user, loading]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() { return useContext(AuthContext); }
