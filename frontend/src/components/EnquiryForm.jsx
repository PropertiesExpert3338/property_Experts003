/*
 * Copyright (c) 2026 PropertyBricks. All Rights Reserved.
 * Proprietary software of Tanmay Nirgude and Sahil Somani. Copying, modification,
 * redistribution, sublicensing or commercial use without written permission is
 * prohibited. See the LICENSE file in the project root.
 */
import { useState } from 'react';
import { Link as RouterLink, useLocation } from 'react-router-dom';
import { Alert, Box, Button, Stack, TextField, Typography, useMediaQuery } from '@mui/material';
import { api, errMsg } from '../lib/api';
import { useAuth } from '../context/AuthContext';

export default function EnquiryForm({ property }) {
  const { user } = useAuth();
  const size = useMediaQuery((t) => t.breakpoints.down('md')) ? 'medium' : 'small'; // taller fields are easier to tap on a phone
  const here = useLocation().pathname;
  const [v, setV] = useState({ name: user?.name || '', phone: '', location: '' });
  const [err, setErr] = useState({});
  const [sent, setSent] = useState(false);
  const [hp, setHp] = useState(''); // hidden field: people never see it, bots fill it
  const [busy, setBusy] = useState(false);
  const [fail, setFail] = useState('');

  // Enquiries are only accepted from signed-in users, so we always have a verified email to reply to.
  if (!user) return (
    <Stack spacing={2} role="region" aria-label="Sign in to enquire">
      <Typography variant="body2" color="text.secondary">Please sign in to send an enquiry about {property.title}. It only takes a moment.</Typography>
      <Button component={RouterLink} to="/login" state={{ from: here }} variant="contained" size="large" fullWidth sx={{ minHeight: 48, borderRadius: '12px' }}>Sign in to enquire</Button>
      <Typography variant="body2" color="text.secondary" sx={{ textAlign: 'center' }}>
        New here? <Typography component={RouterLink} to="/register" state={{ from: here }} variant="body2" color="primary" sx={{ fontWeight: 600 }}>Create an account</Typography>
      </Typography>
    </Stack>
  );

  const submit = async (e) => {
    e.preventDefault();
    const er = {};
    if (!v.name.trim()) er.name = 'Enter your name';
    if (!/^[6-9]\d{9}$/.test(v.phone)) er.phone = 'Enter a 10-digit mobile number';
    if (v.location.trim().length > 100) er.location = 'Keep this under 100 characters';
    setErr(er); setFail('');
    if (Object.keys(er).length) return;
    setBusy(true);
    try { await api.post('/enquiries', { name: v.name.trim(), phone: v.phone, location: v.location.trim(), propertyId: property.id, source: 'enquiry', website: hp }); setSent(true); }
    catch (x) { setFail(errMsg(x)); }
    finally { setBusy(false); }
  };
  if (sent) return (
    <Box role="status">
      <Typography variant="h6" component="p">Callback requested</Typography>
      <Typography color="text.secondary" variant="body2" sx={{ mt: 1 }}>Thanks, {v.name.trim()}. We’ve received your details and will call you back about {property.title}.</Typography>
    </Box>
  );
  return (
    <Box component="form" noValidate onSubmit={submit}>
      <Stack spacing={2}>
        <input type="text" name="website" value={hp} onChange={(e) => setHp(e.target.value)} tabIndex={-1} autoComplete="off" aria-hidden="true" style={{ position: 'absolute', left: '-10000px', width: 1, height: 1, opacity: 0 }} />
        <TextField label="Your name" size={size} value={v.name} onChange={(e) => setV({ ...v, name: e.target.value })} error={!!err.name} helperText={err.name} autoComplete="name" required />
        <TextField label="Email" size={size} value={user.email} disabled helperText="From your account" />
        <TextField label="Mobile number" size={size} value={v.phone} onChange={(e) => setV({ ...v, phone: e.target.value.replace(/\D/g, '').slice(0, 10) })} error={!!err.phone} helperText={err.phone} autoComplete="tel-national" inputProps={{ inputMode: 'numeric', enterKeyHint: 'next' }} required />
        <TextField label="Your location (optional)" size={size} value={v.location} onChange={(e) => setV({ ...v, location: e.target.value })} error={!!err.location} helperText={err.location || 'City or area, e.g. Pune'} autoComplete="address-level2" inputProps={{ maxLength: 100 }} />
        {fail && <Alert severity="error">{fail}</Alert>}
        <Button type="submit" variant="contained" size="large" fullWidth disabled={busy} sx={{ minHeight: 48, borderRadius: { xs: '12px', md: 1 }, fontSize: 15.5 }}>{busy ? 'Sending…' : 'Request a callback'}</Button>
      </Stack>
    </Box>
  );
}
