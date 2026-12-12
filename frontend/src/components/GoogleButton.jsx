/*
 * Copyright (c) 2026 PropertyBricks. All Rights Reserved.
 * Proprietary software of Tanmay Nirgude and Sahil Somani. Copying, modification,
 * redistribution, sublicensing or commercial use without written permission is
 * prohibited. See the LICENSE file in the project root.
 */
import { useEffect, useRef, useState } from 'react';
import { Alert, Box, Button } from '@mui/material';

const CLIENT_ID = import.meta.env.VITE_GOOGLE_CLIENT_ID;
let loader;
// Loads Google's sign-in script once, only on pages that show the button.
const loadGoogle = () => (loader ||= new Promise((resolve, reject) => {
  if (window.google?.accounts?.id) return resolve(window.google);
  const s = document.createElement('script');
  s.src = 'https://accounts.google.com/gsi/client'; s.async = true; s.defer = true;
  s.onload = () => resolve(window.google);
  s.onerror = () => { loader = null; reject(new Error('Google script blocked')); };
  document.head.appendChild(s);
}));

export const googleEnabled = !!CLIENT_ID;

const GoogleLogo = () => (
  <svg width="18" height="18" viewBox="0 0 48 48" aria-hidden="true">
    <path fill="#EA4335" d="M24 9.5c3.5 0 6.6 1.2 9.1 3.6l6.8-6.8C35.8 2.4 30.3 0 24 0 14.6 0 6.5 5.4 2.6 13.2l7.9 6.1C12.4 13.6 17.7 9.5 24 9.5z" />
    <path fill="#4285F4" d="M46.5 24.5c0-1.6-.1-3.1-.4-4.5H24v9h12.7c-.6 3-2.3 5.4-4.8 7.1l7.6 5.9c4.4-4.1 7-10.1 7-17.5z" />
    <path fill="#FBBC05" d="M10.5 28.7c-.5-1.4-.8-3-.8-4.7s.3-3.2.8-4.7l-7.9-6.1C.9 16.4 0 20.1 0 24s.9 7.6 2.6 10.8l7.9-6.1z" />
    <path fill="#34A853" d="M24 48c6.5 0 11.9-2.1 15.9-5.8l-7.6-5.9c-2.1 1.4-4.9 2.3-8.3 2.3-6.3 0-11.6-4.1-13.5-9.8l-7.9 6.1C6.5 42.6 14.6 48 24 48z" />
  </svg>
);

// onCredential(idToken) is called after the person picks a Google account.
// The button is always shown. If Google isn't set up (or its script is blocked) it explains why when clicked.
export default function GoogleButton({ onCredential, text = 'continue_with', label = 'Continue with Google' }) {
  const box = useRef(null);
  const cb = useRef(onCredential);
  const [ready, setReady] = useState(false);
  const [slow, setSlow] = useState(false);
  const [problem, setProblem] = useState('');
  cb.current = onCredential;

  useEffect(() => {
    if (!CLIENT_ID) return undefined;
    let dead = false;
    const timer = window.setTimeout(() => setSlow(true), 5000);
    loadGoogle().then((google) => {
      if (dead || !box.current) return;
      google.accounts.id.initialize({ client_id: CLIENT_ID, ux_mode: 'popup', auto_select: false, callback: (r) => (r?.credential ? cb.current(r.credential) : setProblem('Google did not return a sign-in token. Please try again.')) });
      box.current.replaceChildren(); // clear any earlier button (no HTML is ever written)
      google.accounts.id.renderButton(box.current, { type: 'standard', theme: 'outline', size: 'large', shape: 'rectangular', text, logo_alignment: 'center', width: Math.max(200, Math.min(400, box.current.clientWidth || 340)) });
      window.clearTimeout(timer);
      setSlow(false);
      setReady(true);
    }).catch((e) => {
      if (dead) return;
      window.clearTimeout(timer);
      console.error('Google sign-in setup failed:', e);
      setProblem('Could not load Google sign-in. Check your connection or ad blocker, or sign in with email.');
    });
    return () => { dead = true; window.clearTimeout(timer); };
  }, [text]);

  if (CLIENT_ID && !problem) return (
    <>
      <Box ref={box} sx={{ display: 'flex', justifyContent: 'center', minHeight: 44, opacity: ready ? 1 : 0.6 }} />
      {slow && !ready && <Alert severity="info" role="status" sx={{ mt: 1 }}>Google sign-in is taking longer than usual to load. Check your connection, or use email sign-in instead.</Alert>}
    </>
  );

  const msg = problem || 'Google sign-in is not set up yet. Add VITE_GOOGLE_CLIENT_ID to frontend/.env and restart the dev server.';
  return (
    <Box>
      <Button fullWidth variant="outlined" size="large" startIcon={<GoogleLogo />} onClick={() => setProblem(msg)}
        sx={{ color: 'text.primary', borderColor: 'divider', bgcolor: 'white', textTransform: 'none', fontWeight: 600 }}>{label}</Button>
      {problem && <Alert severity="info" sx={{ mt: 1.5 }}>{problem}</Alert>}
    </Box>
  );
}
