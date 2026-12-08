/*
 * Copyright (c) 2026 PropertyBricks. All Rights Reserved.
 * Proprietary software of Tanmay Nirgude and Sahil Somani. Copying, modification,
 * redistribution, sublicensing or commercial use without written permission is
 * prohibited. See the LICENSE file in the project root.
 */
// The "View 360° tour" block on the public listing page. Nothing 360-related is downloaded until the visitor presses the button:
// no tour data, no viewer code, no Pannellum, no panoramas (the poster just reuses the listing's first photo). This file itself is tiny and imports none of them statically.
import { lazy, Suspense, useState } from 'react';
import { Alert, Box, Button, CircularProgress, Stack, Typography } from '@mui/material';
import { keyframes } from '@mui/material/styles';
import ThreeSixtyRounded from '@mui/icons-material/ThreeSixtyRounded';
import { cachedGet, errMsg } from '../../lib/api';
import { imgSrc } from '../../lib/img';
import { warmImage } from '../../lib/prefetch';

const loadViewer = () => import('./TourViewer'); // its own chunk (viewer + Pannellum + CSS)
const TourViewer = lazy(loadViewer);

// Everything the tour needs, started in parallel instead of one step after the other: the room list, the viewer code,
// Pannellum, and the first room's picture. Called on hover / touch (before the click) and again on the click itself.
function warm(propertyId) {
  loadViewer().catch(() => {});
  import('pannellum/build/pannellum.js').catch(() => {});
  return cachedGet(`/properties/${propertyId}/tour`, { ttl: 60000 }).then((d) => {
    const ordered = [...(d.scenes || [])].sort((a, b) => a.sort_order - b.sort_order || a.id - b.id);
    warmImage((ordered.find((s) => s.is_start) || ordered[0])?.url);
    return d;
  });
}

const pulse = keyframes`0%{transform:scale(.9);opacity:.7}70%{transform:scale(1.35);opacity:0}100%{transform:scale(1.35);opacity:0}`;
// Phones: a tall, tappable picture card. The viewer is as tall as the screen allows (never more than ~70% of it, so the page can still be scrolled past it).
const VIEW_HEIGHT = { xs: 'min(66vh, 460px)', sm: 420, md: 460 };
const RADIUS = { xs: '18px', md: '12px' };

// The poster card shown before the tour starts (and, with `busy`, while it loads, so nothing jumps when the viewer replaces it).
function TourPoster({ poster, title, busy, onOpen, onWarm }) {
  return (
    <Box component="button" type="button" onClick={onOpen} onPointerEnter={onWarm} onTouchStart={onWarm} onFocus={onWarm} disabled={busy} aria-label={`View the 360° tour of ${title}`}
      sx={{ position: 'relative', isolation: 'isolate', display: 'block', width: '100%', maxWidth: { md: 680 }, height: { xs: 'min(74vw, 320px)', sm: 300 }, minHeight: 240, p: 0, border: 0, borderRadius: RADIUS, overflow: 'hidden', cursor: busy ? 'progress' : 'pointer', color: 'white', bgcolor: '#12302a', textAlign: 'center', font: 'inherit', boxShadow: '0 10px 30px rgba(14,36,30,.2)', '&:active': { transform: 'scale(.99)' }, transition: 'transform .15s ease', '&:focus-visible': { outlineOffset: 3 } }}>
      {poster && <Box component="img" aria-hidden alt="" src={imgSrc(poster, 800)} loading="lazy" decoding="async" sx={{ position: 'absolute', inset: 0, zIndex: -2, width: '100%', height: '100%', objectFit: 'cover', transform: 'scale(1.04)' }} />}
      <Box aria-hidden sx={{ position: 'absolute', inset: 0, zIndex: -1, background: 'linear-gradient(180deg, rgba(14,36,30,.38) 0%, rgba(14,36,30,.5) 45%, rgba(14,36,30,.9) 100%)' }} />
      <Stack alignItems="center" justifyContent="center" sx={{ height: '100%', px: 2.5, pb: 1 }}>
        <Box sx={{ position: 'relative', width: 72, height: 72, display: 'grid', placeItems: 'center', borderRadius: '50%', bgcolor: 'rgba(255,255,255,.2)', border: '1.5px solid rgba(255,255,255,.7)', backdropFilter: 'blur(6px)', WebkitBackdropFilter: 'blur(6px)' }}>
          {!busy && <Box aria-hidden sx={{ position: 'absolute', inset: 0, borderRadius: '50%', border: '2px solid rgba(255,255,255,.65)', animation: `${pulse} 2.2s ease-out infinite`, '@media (prefers-reduced-motion: reduce)': { animation: 'none' } }} />}
          {busy ? <CircularProgress size={30} sx={{ color: 'white' }} aria-label="Loading the 360° tour" /> : <ThreeSixtyRounded sx={{ fontSize: 38 }} />}
        </Box>
        <Typography component="span" sx={{ display: 'block', mt: 1.75, fontFamily: 'Newsreader, Georgia, serif', fontSize: { xs: 24, md: 28 }, fontWeight: 500, lineHeight: 1.15 }}>{busy ? 'Opening the tour…' : 'Step inside'}</Typography>
        <Typography component="span" sx={{ display: 'block', mt: 0.5, fontSize: 14, lineHeight: 1.45, color: 'rgba(255,255,255,.88)', maxWidth: 300 }}>Look around every room, then tap the arrows to walk to the next one.</Typography>
        <Box component="span" sx={{ mt: 2, px: 2.5, py: 1.125, borderRadius: 6, bgcolor: 'white', color: '#12302a', fontSize: 15, fontWeight: 700, lineHeight: 1.2, boxShadow: '0 4px 14px rgba(0,0,0,.25)', opacity: busy ? 0.6 : 1 }}>Start 360° tour</Box>
      </Stack>
    </Box>
  );
}

export default function TourSection({ propertyId, poster, title = 'this property' }) {
  const [state, setState] = useState({ phase: 'idle', scenes: [], error: '' }); // idle | loading | ready | error

  const open = () => {
    if (state.phase === 'loading') return;
    setState({ phase: 'loading', scenes: [], error: '' });
    warm(propertyId)
      .then((d) => setState({ phase: d.scenes?.length ? 'ready' : 'error', scenes: d.scenes || [], error: d.scenes?.length ? '' : 'This tour is not available right now.' }))
      .catch((e) => setState({ phase: 'error', scenes: [], error: errMsg(e, 'Could not load the 360° tour. Please try again.') }));
  };

  return (
    <Box sx={{ mt: { xs: 3.5, md: 5 } }}>
      <Stack direction="row" alignItems="baseline" justifyContent="space-between" spacing={1} sx={{ mb: 1.5 }}>
        <Typography variant="h3" component="h2" sx={{ fontSize: { xs: 22, md: 28 } }}>360° tour</Typography>
        {state.phase === 'ready' && <Typography variant="caption" color="text.secondary" sx={{ textAlign: 'right' }}>Tap an arrow or a room below</Typography>}
      </Stack>
      {(state.phase === 'idle' || state.phase === 'loading') && <TourPoster poster={poster} title={title} busy={state.phase === 'loading'} onOpen={open} onWarm={() => warm(propertyId).catch(() => {})} />}
      {state.phase === 'error' && (
        <Alert severity="error" action={<Button color="inherit" size="small" onClick={open}>Try again</Button>} sx={{ maxWidth: 680, borderRadius: '12px' }}>{state.error}</Alert>
      )}
      {state.phase === 'ready' && (
        <Suspense fallback={<Box sx={{ height: VIEW_HEIGHT, borderRadius: RADIUS, bgcolor: '#0d1f1a', display: 'grid', placeItems: 'center' }}><CircularProgress size={34} sx={{ color: 'white' }} aria-label="Loading the 360° viewer" /></Box>}>
          <TourViewer scenes={state.scenes} chips hint autoRotate height={VIEW_HEIGHT} radius={RADIUS} />
        </Suspense>
      )}
    </Box>
  );
}
