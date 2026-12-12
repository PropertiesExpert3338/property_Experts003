/*
 * Copyright (c) 2026 PropertyBricks. All Rights Reserved.
 * Proprietary software of Tanmay Nirgude and Sahil Somani. Copying, modification,
 * redistribution, sublicensing or commercial use without written permission is
 * prohibited. See the LICENSE file in the project root.
 */
import { useEffect, useState } from 'react';
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom';
import { Alert, Box, Button, Container, Divider, Stack, TextField, Typography } from '@mui/material';
import { errMsg } from '../lib/api';
import { useAuth } from '../context/AuthContext';
import { suggestEmail } from '../lib/emailCheck';
import GoogleButton from '../components/GoogleButton';
import AuthProgress from '../components/AuthProgress';

const home = (u) => u.access.home; // where each kind of account lands after signing in

function AuthPage({ mode }) {
  const signup = mode === 'register';
  const { user, login, register, loginWithGoogle } = useAuth();
  const nav = useNavigate();
  const from = useLocation().state?.from;
  const [v, setV] = useState({ name: '', email: '', password: '' });
  const [err, setErr] = useState({});
  const [fail, setFail] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => { document.title = `${signup ? 'Create account' : 'Sign in'} · propertiesExperts`; }, [signup]);
  if (user) return <Navigate to={from || user.access.home} replace />;

  const submit = async (e) => {
    e.preventDefault();
    const er = {};
    if (signup && !v.name.trim()) er.name = 'Enter your name';
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v.email.trim())) er.email = 'Enter a valid email';
    else if (signup && suggestEmail(v.email)) er.email = `Did you mean ${suggestEmail(v.email)}?`;
    if (!v.password) er.password = 'Enter your password';
    else if (signup && v.password.length < 8) er.password = 'Use at least 8 characters';
    setErr(er); setFail('');
    if (Object.keys(er).length) return;
    setBusy(true);
    try {
      const u = signup ? await register(v.name.trim(), v.email.trim(), v.password) : await login(v.email.trim(), v.password);
      nav(from || home(u), { replace: true });
    } catch (x) {
      const fix = !signup && suggestEmail(v.email);
      setFail(errMsg(x) + (fix ? ` Did you mean ${fix}?` : ''));
      setBusy(false);
    }
  };
  const google = async (credential) => {
    setFail(''); setBusy(true);
    try { const u = await loginWithGoogle(credential); nav(from || home(u), { replace: true }); }
    catch (x) { setFail(errMsg(x)); setBusy(false); }
  };
  const set = (k) => (e) => setV({ ...v, [k]: e.target.value });

  return (
    <Container maxWidth="xs" sx={{ py: { xs: 5, md: 9 } }}>
      <Typography variant="h3" component="h1">{signup ? 'Create your account' : 'Welcome back'}</Typography>
      <Typography color="text.secondary" sx={{ mt: 1, mb: 3 }}>{signup ? 'Browse every listing and send enquiries under your name.' : 'Sign in to continue.'}</Typography>
      <Box component="form" noValidate onSubmit={submit} sx={{ bgcolor: 'white', border: '1px solid', borderColor: 'divider', borderRadius: '10px', p: 3 }}>
        <Stack spacing={2.5}>
          {signup && <TextField label="Your name" value={v.name} onChange={set('name')} error={!!err.name} helperText={err.name} autoComplete="name" />}
          <TextField label="Email" type="email" value={v.email} onChange={set('email')} error={!!err.email} helperText={err.email} autoComplete="email" />
          <TextField label="Password" type="password" value={v.password} onChange={set('password')} error={!!err.password} helperText={err.password} autoComplete={signup ? 'new-password' : 'current-password'} />
          {fail && <Alert severity="error">{fail}</Alert>}
          <Button type="submit" variant="contained" size="large" disabled={busy}>{busy ? 'Please wait…' : signup ? 'Create account' : 'Sign in'}</Button>
        </Stack>
        <Divider sx={{ my: 2.5, color: 'text.secondary', fontSize: 14 }}>or</Divider>
        <GoogleButton onCredential={google} text={signup ? 'signup_with' : 'signin_with'} label={signup ? 'Sign up with Google' : 'Continue with Google'} />
        <AuthProgress busy={busy} />
      </Box>
      <Typography variant="body2" color="text.secondary" sx={{ mt: 3, textAlign: 'center' }}>
        {signup ? 'Already have an account? ' : 'New here? '}
        <Link to={signup ? '/login' : '/register'} state={from ? { from } : undefined}>{signup ? 'Sign in' : 'Create an account'}</Link>
      </Typography>
    </Container>
  );
}
export const Login = () => <AuthPage mode="login" />;
export const Register = () => <AuthPage mode="register" />;
