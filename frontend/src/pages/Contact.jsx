/*
 * Copyright (c) 2026 PropertyBricks. All Rights Reserved.
 * Proprietary software of Tanmay Nirgude and Sahil Somani. Copying, modification,
 * redistribution, sublicensing or commercial use without written permission is
 * prohibited. See the LICENSE file in the project root.
 */
import { useEffect, useState } from 'react';
import { Alert, Box, Button, Container, Stack, TextField, Typography } from '@mui/material';
import { api, errMsg } from '../lib/api';
import { useAuth } from '../context/AuthContext';
import { setSeoMetadata } from '../lib/seo';

export default function Contact() {
  const { user } = useAuth();
  const [v, setV] = useState({ name: user?.name || '', email: user?.email || '', phone: '', message: '' });
  const [err, setErr] = useState({});
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [hp, setHp] = useState(''); // hidden field: people never see it, bots fill it
  const [fail, setFail] = useState('');
  useEffect(() => {
    setSeoMetadata({
      title: 'Contact propertiesExperts | Property Enquiries in Maharashtra',
      description: 'Contact propertiesExperts with questions about a property, plot or listing. Send an enquiry and the team will get back to you.',
      canonicalPath: '/contact',
      schema: {
        '@context': 'https://schema.org',
        '@type': 'BreadcrumbList',
        itemListElement: [
          { '@type': 'ListItem', position: 1, name: 'Home', item: 'https://propertiesexperts.in/' },
          { '@type': 'ListItem', position: 2, name: 'Contact', item: 'https://propertiesexperts.in/contact' },
        ],
      },
    });
  }, []);
  const set = (k) => (e) => setV({ ...v, [k]: k === 'phone' ? e.target.value.replace(/\D/g, '').slice(0, 10) : e.target.value });

  const submit = async (e) => {
    e.preventDefault();
    const er = {};
    if (!v.name.trim()) er.name = 'Enter your name';
    if (!v.email.trim() && !v.phone) er.email = 'Enter an email or a mobile number';
    else if (v.email.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v.email.trim())) er.email = 'Enter a valid email';
    if (v.phone && !/^[6-9]\d{9}$/.test(v.phone)) er.phone = 'Enter a 10-digit mobile number';
    if (!v.message.trim()) er.message = 'Write a short message';
    setErr(er); setFail('');
    if (Object.keys(er).length) return;
    setBusy(true);
    try { await api.post('/enquiries', { ...v, name: v.name.trim(), email: v.email.trim(), message: v.message.trim(), source: 'contact', website: hp }); setSent(true); }
    catch (x) { setFail(errMsg(x)); }
    finally { setBusy(false); }
  };

  return (
    <Container maxWidth="sm" sx={{ py: { xs: 5, md: 8 } }}>
      <Typography variant="h1" sx={{ fontSize: { xs: 34, md: 44 } }}>Contact us</Typography>
      <Typography color="text.secondary" sx={{ mt: 1, mb: 4 }}>Questions about a property or a plot? Send us a message and we’ll get back to you.</Typography>
      {sent ? (
        <Alert severity="success" role="status">Thanks, {v.name.trim()}. Your message has been sent and we’ll be in touch soon.</Alert>
      ) : (
        <Box component="form" noValidate onSubmit={submit} sx={{ bgcolor: 'white', border: '1px solid', borderColor: 'divider', borderRadius: '10px', p: { xs: 2.5, sm: 4 } }}>
          <Stack spacing={2.5}>
            <input type="text" name="website" value={hp} onChange={(e) => setHp(e.target.value)} tabIndex={-1} autoComplete="off" aria-hidden="true" style={{ position: 'absolute', left: '-10000px', width: 1, height: 1, opacity: 0 }} />
        <TextField label="Your name" value={v.name} onChange={set('name')} error={!!err.name} helperText={err.name} autoComplete="name" />
            <TextField label="Email" type="email" value={v.email} onChange={set('email')} error={!!err.email} helperText={err.email} autoComplete="email" />
            <TextField label="Mobile number (optional)" value={v.phone} onChange={set('phone')} error={!!err.phone} helperText={err.phone} autoComplete="tel-national" inputProps={{ inputMode: 'numeric' }} />
            <TextField label="Message" value={v.message} onChange={set('message')} error={!!err.message} helperText={err.message || `${v.message.length}/1000`} multiline minRows={4} inputProps={{ maxLength: 1000 }} />
            {fail && <Alert severity="error">{fail}</Alert>}
            <Button type="submit" variant="contained" size="large" disabled={busy}>{busy ? 'Sending…' : 'Send message'}</Button>
          </Stack>
        </Box>
      )}
    </Container>
  );
}
