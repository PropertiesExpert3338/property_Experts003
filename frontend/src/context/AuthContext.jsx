/*
 * Copyright (c) 2026 PropertyBricks. All Rights Reserved.
 * Proprietary software of Tanmay Nirgude and Sahil Somani. Copying, modification,
 * redistribution, sublicensing or commercial use without written permission is
 * prohibited. See the LICENSE file in the project root.
 */
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { api, clearApiCache, getToken, setToken } from '../lib/api';

const Ctx = createContext(null);
export const useAuth = () => useContext(Ctx);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [ready, setReady] = useState(!getToken()); // nothing to check when there is no saved token
  // The "sign in to list your property" pop-up. `returnTo` is where the person was heading, so they land there after signing in.
  const [prompt, setPrompt] = useState({ open: false, returnTo: '/' });
  const openSignIn = useCallback((returnTo = '/') => setPrompt({ open: true, returnTo }), []);
  const closeSignIn = useCallback(() => setPrompt((p) => ({ ...p, open: false })), []);

  useEffect(() => {
    if (!getToken()) return;
    api.get('/auth/me').then((r) => setUser(r.data.user)).catch(() => {}).finally(() => setReady(true));
  }, []);
  useEffect(() => {
    const out = () => setUser(null);
    window.addEventListener('haven:unauthorized', out);
    return () => window.removeEventListener('haven:unauthorized', out);
  }, []);

  const finish = ({ data }) => { clearApiCache(); setToken(data.token); setUser(data.user); return data.user; };
  const login = useCallback((email, password) => api.post('/auth/login', { email, password }).then(finish), []);
  const register = useCallback((name, email, password) => api.post('/auth/register', { name, email, password }).then(finish), []);
  const loginWithGoogle = useCallback((credential) => api.post('/auth/google', { credential }).then(finish), []);
  const logout = useCallback(() => { clearApiCache(); setToken(null); setUser(null); }, []);

  // The server decides who may do what and sends the answer in `user.access` (see /auth/me). Nothing here works out roles or
  // permissions; these helpers only read that answer to show or hide menus and buttons. The API checks every request itself.
  const can = useCallback((module, action = 'view') => !!user?.access?.modules?.[module]?.includes(action), [user]);
  const value = useMemo(() => ({ user, ready, can, isAdmin: !!user?.access?.admin, canCrm: !!user?.access?.crm, login, register, loginWithGoogle, logout, prompt, openSignIn, closeSignIn }), [user, ready, can, login, register, loginWithGoogle, logout, prompt, openSignIn, closeSignIn]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
