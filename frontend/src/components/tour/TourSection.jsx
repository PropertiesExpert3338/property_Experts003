/*
 * Copyright (c) 2026 PropertyBricks. All Rights Reserved.
 * Proprietary software of Tanmay Nirgude and Sahil Somani. Copying, modification,
 * redistribution, sublicensing or commercial use without written permission is
 * prohibited. See the LICENSE file in the project root.
 */
// The "View 360° tour" block on the public listing page. Nothing 360-related is downloaded until the visitor presses the button:
// no tour data, no viewer code, no Pannellum, no pictures. This file itself is tiny and imports none of them statically.
import { lazy, Suspense, useState } from 'react';
import { Alert, Box, Button, Skeleton, Stack, Typography } from '@mui/material';
import ThreeSixtyRounded from '@mui/icons-material/ThreeSixtyRounded';
import { cachedGet, errMsg } from '../../lib/api';

const TourViewer = lazy(() => import('./TourViewer')); // its own chunk (viewer + Pannellum + CSS)

export default function TourSection({ propertyId }) {
  const [state, setState] = useState({ phase: 'idle', scenes: [], error: '' }); // idle | loading | ready | error

  const open = () => {
    setState({ phase: 'loading', scenes: [], error: '' });
    cachedGet(`/properties/${propertyId}/tour`, { ttl: 60000 })
      .then((d) => setState({ phase: d.scenes?.length ? 'ready' : 'error', scenes: d.scenes || [], error: d.scenes?.length ? '' : 'This tour is not available right now.' }))
      .catch((e) => setState({ phase: 'error', scenes: [], error: errMsg(e, 'Could not load the 360° tour. Please try again.') }));
  };

  return (
    <Box sx={{ mt: { xs: 3, md: 5 } }}>
      <Typography variant="h3" component="h2" sx={{ fontSize: { xs: 24, md: 28 }, mb: 1.5 }}>360° tour</Typography>
      {state.phase === 'idle' && (
        <Stack direction={{ xs: 'column', sm: 'row' }} alignItems={{ sm: 'center' }} spacing={2} sx={{ p: 2.5, border: '1px solid', borderColor: 'divider', borderRadius: '10px', bgcolor: 'white', maxWidth: 680 }}>
          <Box sx={{ flex: 1 }}>
            <Typography sx={{ fontWeight: 600 }}>Walk through this property from your phone or computer</Typography>
            <Typography variant="body2" color="text.secondary">Look around each room and tap the arrows to move to the next one.</Typography>
          </Box>
          <Button variant="contained" startIcon={<ThreeSixtyRounded />} onClick={open} sx={{ flexShrink: 0 }}>View 360° tour</Button>
        </Stack>
      )}
      {state.phase === 'loading' && <Skeleton variant="rounded" height={420} />}
      {state.phase === 'error' && (
        <Alert severity="error" action={<Button color="inherit" size="small" onClick={open}>Try again</Button>} sx={{ maxWidth: 680 }}>{state.error}</Alert>
      )}
      {state.phase === 'ready' && (
        <Suspense fallback={<Skeleton variant="rounded" height={420} />}>
          <TourViewer scenes={state.scenes} chips height={{ xs: 320, md: 460 }} />
        </Suspense>
      )}
    </Box>
  );
}
