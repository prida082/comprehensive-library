import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { api, setToken, setStoredUser, getStoredUser, getToken } from '../api.js';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(getStoredUser());
  const [ready, setReady] = useState(false);

  useEffect(() => {
    // validate the stored token against /auth/me on startup
    (async () => {
      if (getToken()) {
        try {
          const { user: me } = await api('/auth/me');
          setUser(me);
          setStoredUser(me);
        } catch (e) {
          if (e.status === 401 || e.status === 403) logout();
        }
      }
      setReady(true);
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const login = useCallback(async (username, password) => {
    const { token, user: u } = await api('/auth/login', { method: 'POST', json: { username, password } });
    setToken(token);
    setStoredUser(u);
    setUser(u);
    return u;
  }, []);

  const register = useCallback(async (payload) => {
    const { token, user: u } = await api('/auth/register', { method: 'POST', json: payload });
    setToken(token);
    setStoredUser(u);
    setUser(u);
    return u;
  }, []);

  const logout = useCallback(() => {
    setToken(null);
    setStoredUser(null);
    setUser(null);
  }, []);

  const isStaff = user && (user.role === 'librarian' || user.role === 'admin');

  return (
    <AuthContext.Provider value={{ user, setUser, ready, login, register, logout, isStaff }}>
      {children}
    </AuthContext.Provider>
  );
}

export const useAuth = () => useContext(AuthContext);
