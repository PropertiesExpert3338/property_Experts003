/*
 * Copyright (c) 2026 PropertyBricks. All Rights Reserved.
 * Proprietary software of Tanmay Nirgude and Sahil Somani. Copying, modification,
 * redistribution, sublicensing or commercial use without written permission is
 * prohibited. See the LICENSE file in the project root.
 */
import { useEffect, useState } from 'react';
import { Alert, Stack, Typography } from '@mui/material';

export default function AuthProgress({ busy }) {
  const [slow, setSlow] = useState(false);

  useEffect(() => {
    if (!busy) {
      setSlow(false);
      return undefined;
    }
    const timer = window.setTimeout(() => setSlow(true), 5000);
    return () => window.clearTimeout(timer);
  }, [busy]);

  if (!busy) return null;
  return (
    <Stack spacing={1} role="status" aria-live="polite">
      <Typography variant="body2" color="text.secondary" align="center">Signing you in…</Typography>
      {slow && <Alert severity="info">The server is taking longer than usual to respond. It may be waking up; please keep waiting, or try again shortly if sign-in does not finish.</Alert>}
    </Stack>
  );
}
