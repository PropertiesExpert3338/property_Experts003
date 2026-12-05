/*
 * Copyright (c) 2026 PropertyBricks. All Rights Reserved.
 * Proprietary software of Tanmay Nirgude and Sahil Somani. Copying, modification,
 * redistribution, sublicensing or commercial use without written permission is
 * prohibited. See the LICENSE file in the project root.
 */
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Alert, Box, Button, Dialog, DialogContent, Divider, IconButton, Stack, Typography } from '@mui/material';
import CloseRounded from '@mui/icons-material/CloseRounded';
import LockOutlined from '@mui/icons-material/LockOutlined';
import { errMsg } from '../lib/api';
import { useAuth } from '../context/AuthContext';
import GoogleButton from './GoogleButton';

// The pop-up shown before someone lists a property. Google sign-in is the main way in; email and password stay available.
// This file is loaded only when the pop-up is opened, so Google's script is never downloaded for visitors who just browse.
export default function SignInDialog() {
  const { prompt, closeSignIn, loginWithGoogle } = useAuth();
  const nav = useNavigate();
  const [fail, setFail] = useState('');
  const [busy, setBusy] = useState(false);
  const target = prompt.returnTo || '/';

  const onGoogle = async (credential) => {
    setFail(''); setBusy(true);
    try { await loginWithGoogle(credential); closeSignIn(); nav(target); }
    catch (e) { setFail(errMsg(e)); setBusy(false); }
  };
  const useEmail = () => { closeSignIn(); nav('/login', { state: { from: target } }); };

  return (
    <Dialog open={prompt.open} onClose={busy ? undefined : closeSignIn} fullWidth maxWidth="xs" aria-labelledby="signin-title" PaperProps={{ sx: { borderRadius: '14px' } }}>
      <IconButton aria-label="Close" onClick={closeSignIn} disabled={busy} sx={{ position: 'absolute', top: 8, right: 8 }}><CloseRounded /></IconButton>
      <DialogContent sx={{ px: { xs: 2.5, sm: 4 }, pt: 5, pb: 3.5 }}>
        <Box sx={{ width: 48, height: 48, borderRadius: '12px', display: 'grid', placeItems: 'center', bgcolor: 'rgba(31,74,61,.1)', color: 'primary.main', mb: 2 }}><LockOutlined /></Box>
        <Typography id="signin-title" variant="h5" component="h2" sx={{ fontWeight: 700 }}>Sign in to list your property</Typography>
        <Typography color="text.secondary" sx={{ mt: 1, mb: 3 }}>It takes one click with Google. Your phone number and personal address stay private: they are never shown on your listing.</Typography>
        <Stack spacing={2}>
          <GoogleButton onCredential={onGoogle} text="continue_with" label="Continue with Google" />
          {busy && <Typography variant="body2" color="text.secondary" align="center">Signing you in…</Typography>}
          {fail && <Alert severity="error">{fail}</Alert>}
          <Divider sx={{ color: 'text.secondary', fontSize: 14 }}>or</Divider>
          <Button onClick={useEmail} disabled={busy} sx={{ textTransform: 'none' }}>Use email and password instead</Button>
        </Stack>
      </DialogContent>
    </Dialog>
  );
}
