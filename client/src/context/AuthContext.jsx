import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { api } from '../api/client.js';
import { STATIC_SITE } from '../lib/site.js';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(undefined); // undefined = loading
  const [error, setError] = useState(null);

  useEffect(() => {
    if (STATIC_SITE) { setUser(null); return; }
    api('/auth/me').then((d) => setUser(d.user)).catch((e) => { setError(e.message); setUser(null); });
  }, []);

  const login = useCallback(async (email, password) => setUser((await api('/auth/login', { method: 'POST', body: { email, password } })).user), []);
  const register = useCallback(async (name, email, password) => setUser((await api('/auth/register', { method: 'POST', body: { name, email, password } })).user), []);
  const logout = useCallback(async () => { await api('/auth/logout', { method: 'POST' }).catch(() => {}); setUser(null); }, []);

  return <AuthContext.Provider value={{ user, setUser, login, register, logout, bootError: error }}>{children}</AuthContext.Provider>;
}

export const useAuth = () => useContext(AuthContext);
