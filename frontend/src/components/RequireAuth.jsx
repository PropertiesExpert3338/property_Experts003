/*
 * Copyright (c) 2026 PropertyBricks. All Rights Reserved.
 * Proprietary software of Tanmay Nirgude and Sahil Somani. Copying, modification,
 * redistribution, sublicensing or commercial use without written permission is
 * prohibited. See the LICENSE file in the project root.
 */
import { useEffect, useRef } from 'react';
import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { Box, CircularProgress } from '@mui/material';
import { useAuth } from '../context/AuthContext';

// Route guard for pages any signed-in person may use (for example listing a property). The server checks every request too.
// Someone who opens the page while signed out is sent home with the sign-in pop-up open. Someone who signs OUT while on the
// page is just sent home, without a pop-up.
export default function RequireAuth() {
  const { user, ready, openSignIn } = useAuth();
  const { pathname } = useLocation();
  const wasSignedIn = useRef(false);
  if (user) wasSignedIn.current = true;
  const prompt = ready && !user && !wasSignedIn.current;
  useEffect(() => { if (prompt) openSignIn(pathname); }, [prompt, pathname, openSignIn]);
  if (!ready) return <Box sx={{ py: 12, textAlign: 'center' }}><CircularProgress aria-label="Checking your session" /></Box>;
  if (!user) return <Navigate to="/" replace />;
  return <Outlet />;
}
