import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { api, getToken, setToken, setUnauthorizedHandler } from './api.js';

const AuthContext = createContext(null);
const legacyAccess = ['manage_members', 'record_payments', 'manage_attendance', 'manage_leads', 'view_reports'];

export function AuthProvider({ children }) {
  const [state, setState] = useState({ loading: Boolean(getToken()), user: null, gym: null });

  const logout = useCallback(() => {
    setToken(null);
    setState({ loading: false, user: null, gym: null });
  }, []);

  useEffect(() => {
    setUnauthorizedHandler(logout);
    const token = getToken();
    if (!token) return;
    const controller = new AbortController();
    api
      .get('/auth/me', undefined, { signal: controller.signal })
      .then(({ user, gym }) => {
        if (!controller.signal.aborted && getToken() === token) setState({ loading: false, user, gym });
      })
      .catch(() => {
        if (!controller.signal.aborted && getToken() === token) logout();
      });
    return () => controller.abort();
  }, [logout]);

  const login = useCallback(async (email, password) => {
    const res = await api.post('/auth/login', { email, password });
    setToken(res.token);
    setState({ loading: false, user: res.user, gym: res.gym });
    return res;
  }, []);

  const changePassword = useCallback(async (form) => {
    const res = await api.post('/auth/change-password', form);
    setToken(res.token);
    setState((current) => ({ ...current, user: res.user }));
  }, []);

  const setGym = useCallback((gym) => setState((s) => ({ ...s, gym })), []);

  const value = useMemo(
    () => ({
      ...state,
      isOwner: state.user?.role === 'owner',
      can: (key) => Boolean(state.user && (state.user.role === 'owner' || (state.user.permissions ?? legacyAccess).includes(key))),
      login,
      changePassword,
      logout,
      setGym,
    }),
    [state, login, changePassword, logout, setGym],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside <AuthProvider>');
  return ctx;
}
