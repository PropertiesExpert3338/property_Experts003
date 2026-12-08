/*
 * Copyright (c) 2026 PropertyBricks. All Rights Reserved.
 * Proprietary software of Tanmay Nirgude and Sahil Somani. Copying, modification,
 * redistribution, sublicensing or commercial use without written permission is
 * prohibited. See the LICENSE file in the project root.
 */
// The 360° viewer, shared by the tour editor (live preview) and, later, the public listing page. Always load it with
// React.lazy: Pannellum and its CSS only download when a viewer is actually shown, never with the main bundle.
//   scenes     [{ id, name, url, thumb_url, is_start, initial_yaw, hotspots: [{ id, target_scene_id, label, yaw, pitch }] }]
//   sceneId    room to show (optional; defaults to the start room); onSceneChange(id) fires when the person moves to another room
//   picking    true = the next plain click (not a drag) is reported to onPick({ yaw, pitch }); used to place arrows
//   chips      show the room list under the picture
import { useEffect, useMemo, useRef, useState } from 'react';
import { Alert, Box, CircularProgress, Stack, Typography } from '@mui/material';
import SwipeRounded from '@mui/icons-material/SwipeRounded';
import ThreeSixtyRounded from '@mui/icons-material/ThreeSixtyRounded';
import 'pannellum/build/pannellum.css';
import { warmImage, whenIdle } from '../../lib/prefetch';
import { apiAssetUrl } from '../../lib/api';
import { panoramaView } from '../../lib/panoramaFov';

const sid = (id) => String(id);
// A wide phone panorama covers only part of the sphere: tell Pannellum, so it does not stretch the picture round 360°.
const partial = (s) => { const v = panoramaView(s.width, s.height); return v.full ? {} : { haov: v.haov, vaov: v.vaov, vOffset: 0, maxHfov: Math.min(120, v.haov), minHfov: Math.min(50, v.haov) }; };
// Phone panoramas are only ~70° tall. If the frame is taller than the picture can fill at the current zoom, black bands show above and
// below it. So the widest zoom-out allowed is the one where the view's height still fits inside the picture's height.
const RAD = Math.PI / 180;
function hfovLimits(s, w, h) {
  const base = partial(s), max0 = base.maxHfov || 120, min0 = base.minHfov || 50;
  const v = panoramaView(s.width, s.height);
  if (v.full || !w || !h) return { min: min0, max: max0 };
  const cap = Math.max(30, Math.floor((2 * Math.atan(Math.tan((v.vaov * RAD) / 2) * (w / h))) / RAD));
  const max = Math.min(max0, cap);
  return { min: Math.min(min0, Math.max(20, max - 10)), max };
}
const reducedMotion = () => typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
// Pannellum's own buttons and arrows are 26 px: fine for a mouse, too small for a thumb. On touch screens they grow, and move to the top-right
// so the room name can sit top-left.
const pannellumTouchStyles = {
  '& .pnlm-container': { background: '#0d1f1a' },
  '& .pnlm-panorama-info, & .pnlm-about-msg': { display: 'none !important' },
  '& .pnlm-controls-container': { left: 'auto', right: 10, top: 10, '@media (pointer: coarse)': { transform: 'scale(1.4)', transformOrigin: 'top right' } },
  '& .pnlm-controls': { borderRadius: '8px', border: '0', boxShadow: '0 2px 10px rgba(0,0,0,.28)' },
  '& .pnlm-zoom-in': { borderRadius: '8px 8px 0 0' }, '& .pnlm-zoom-out': { borderRadius: '0 0 8px 8px' },
  '@media (pointer: coarse)': { '& .pnlm-hotspot.pnlm-scene': { width: 44, height: 44, margin: '-9px 0 0 -9px', borderRadius: 22, backgroundSize: '44px 352px', backgroundPosition: '0 -220px' } },
};

export default function TourViewer({ scenes, sceneId, onSceneChange, picking = false, onPick, chips = false, height = 420, hint = false, autoRotate = false, radius = '10px' }) {
  const box = useRef(null), viewer = useRef(null), strip = useRef(null);
  const live = useRef({ onSceneChange, onPick, picking, current: null }); // always the latest callbacks, without rebuilding the viewer
  live.current.onSceneChange = onSceneChange; live.current.onPick = onPick; live.current.picking = picking;
  const [status, setStatus] = useState('loading'); // loading | ready | error
  const [shown, setShown] = useState(null);
  const [hinted, setHinted] = useState(false); // the "drag to look around" tip fades once the person touches the picture

  const ordered = useMemo(() => [...(scenes || [])].sort((a, b) => a.sort_order - b.sort_order || a.id - b.id), [scenes]);
  const first = (ordered.find((s) => s.is_start) || ordered[0])?.id;
  const want = sceneId != null && ordered.some((s) => s.id === sceneId) ? sceneId : first;
  const wantRef = useRef(want); wantRef.current = want;
  const lastView = useRef(null); // where the person was looking, so adding an arrow does not throw the view back to the start
  // The viewer is rebuilt only when the pictures or arrows really change (not on every render).
  const signature = JSON.stringify(ordered.map((s) => [s.id, s.url, s.thumb_url, s.width, s.height, s.initial_yaw, s.name, (s.hotspots || []).map((h) => [h.id, h.target_scene_id, h.label, h.yaw, h.pitch])]));

  useEffect(() => {
    if (!ordered.length || !box.current) return undefined;
    let dead = false, v = null, cleanup = () => {};
    setStatus('loading');
    import('pannellum/build/pannellum.js').then(() => {
      if (dead || !box.current) return;
      const ids = new Set(ordered.map((s) => sid(s.id)));
      const view = lastView.current; lastView.current = null;
      const w = box.current.clientWidth, h = box.current.clientHeight;
      const spin = autoRotate && !picking && !reducedMotion() && !view; // a gentle turn that stops as soon as the person touches the picture
      const config = {
        default: { firstScene: sid(wantRef.current), sceneFadeDuration: 800, autoLoad: true, showControls: true, showFullscreenCtrl: true, hfov: view ? view.hfov : 100, minHfov: 50, maxHfov: 120, compass: false, orientationOnByDefault: false, ...(spin ? { autoRotate: -2, autoRotateStopDelay: 14000 } : {}) },
        scenes: Object.fromEntries(ordered.map((s) => [sid(s.id), {
          type: 'equirectangular', ...partial(s), ...(() => { const l = hfovLimits(s, w, h); return { minHfov: l.min, maxHfov: l.max, hfov: Math.min(view ? view.hfov : 100, l.max) }; })(), panorama: apiAssetUrl(s.url), preview: apiAssetUrl(s.thumb_url) || undefined, title: s.name, yaw: view && sid(s.id) === view.scene ? view.yaw : s.initial_yaw || 0, pitch: view && sid(s.id) === view.scene ? view.pitch : 0,
          hotSpots: (s.hotspots || []).filter((h) => ids.has(sid(h.target_scene_id))).map((h) => ({ id: sid(h.id), pitch: h.pitch, yaw: h.yaw, type: 'scene', text: h.label, sceneId: sid(h.target_scene_id) })),
        }])),
      };
      v = window.pannellum.viewer(box.current, config);
      viewer.current = v;
      // Once a room is showing, quietly download the rooms its arrows lead to, so tapping an arrow opens the next room at once.
      const warmNext = () => {
        try {
          const here = ordered.find((s) => sid(s.id) === sid(v.getScene()));
          (here?.hotspots || []).forEach((h) => warmImage(ordered.find((s) => sid(s.id) === sid(h.target_scene_id))?.url));
        } catch { /* viewer gone */ }
      };
      v.on('load', () => { if (!dead) { setStatus('ready'); whenIdle(warmNext); } });
      v.on('error', () => { if (!dead) setStatus('error'); });
      const fit = () => {
        try {
          const here = ordered.find((s) => sid(s.id) === sid(v.getScene()));
          if (!here || !box.current) return;
          const l = hfovLimits(here, box.current.clientWidth, box.current.clientHeight);
          v.setHfovBounds([l.min, l.max]);
          if (v.getHfov() > l.max) v.setHfov(l.max, false);
        } catch { /* viewer gone */ }
      };
      v.on('scenechange', (id) => { live.current.current = id; setShown(Number(id)); fit(); live.current.onSceneChange?.(Number(id)); });
      const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(fit) : null; // turning the phone, or opening full screen, changes the frame's shape
      ro?.observe(box.current);
      // A click that is not a drag: report where it landed (pitch/yaw), as Pannellum's own coordinates.
      let down = null;
      const el = box.current;
      const onDown = (e) => { down = { x: e.clientX, y: e.clientY }; setHinted(true); };
      const onUp = (e) => {
        if (!down || !live.current.picking || e.target?.closest?.('.pnlm-hotspot-base')) return; // a click on an existing arrow opens that room instead
        const moved = Math.hypot(e.clientX - down.x, e.clientY - down.y); down = null;
        if (moved > 6) return;
        const [pitch, yaw] = v.mouseEventToCoords(e);
        live.current.onPick?.({ pitch: Math.round(pitch * 10) / 10, yaw: Math.round(yaw * 10) / 10 });
      };
      el.addEventListener('pointerdown', onDown); el.addEventListener('pointerup', onUp);
      cleanup = () => { ro?.disconnect(); el.removeEventListener('pointerdown', onDown); el.removeEventListener('pointerup', onUp); };
    }).catch(() => { if (!dead) setStatus('error'); });
    return () => {
      dead = true; cleanup();
      try { if (v) lastView.current = { scene: sid(v.getScene()), yaw: v.getYaw(), pitch: v.getPitch(), hfov: v.getHfov() }; } catch { /* viewer not ready */ }
      try { v?.destroy(); } catch { /* already gone */ } viewer.current = null; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [signature]);

  useEffect(() => { if (!hint || status !== 'ready') return undefined; const t = setTimeout(() => setHinted(true), 5000); return () => clearTimeout(t); }, [hint, status]);

  // Controlled room: move the viewer when the page asks for another room.
  useEffect(() => {
    const v = viewer.current;
    if (v && status === 'ready' && want != null && sid(v.getScene()) !== sid(want)) v.loadScene(sid(want));
  }, [want, status]);

  const current = shown ?? want;
  // Keep the chosen room's thumbnail in view when it changes (by arrow or by thumbnail).
  useEffect(() => {
    const el = strip.current?.querySelector(`[data-room="${current}"]`);
    if (el && strip.current) strip.current.scrollTo({ left: el.offsetLeft - (strip.current.clientWidth - el.clientWidth) / 2, behavior: reducedMotion() ? 'auto' : 'smooth' });
  }, [current]);

  if (!ordered.length) return null;
  const here = ordered.find((x) => x.id === current) || ordered[0];
  const goTo = (id) => { onSceneChange?.(id); if (viewer.current && status === 'ready') viewer.current.loadScene(sid(id)); };
  return (
    <Box>
      <Box sx={{ position: 'relative', height, borderRadius: radius, overflow: 'hidden', bgcolor: '#0d1f1a', cursor: picking ? 'crosshair' : 'grab', outline: picking ? '3px solid' : 'none', outlineColor: 'primary.main', boxShadow: picking ? 'none' : '0 10px 30px rgba(14,36,30,.18)', ...pannellumTouchStyles }}>
        <Box ref={box} sx={{ width: '100%', height: '100%' }} role="img" aria-label="360 degree tour. Drag to look around." />
        {status === 'loading' && <Box sx={{ position: 'absolute', inset: 0, display: 'grid', placeItems: 'center', pointerEvents: 'none' }}><CircularProgress size={34} sx={{ color: 'white' }} aria-label="Loading the 360° picture" /></Box>}
        {status === 'ready' && (
          <Stack direction="row" alignItems="center" spacing={0.75} sx={{ position: 'absolute', top: 10, left: 10, maxWidth: 'calc(100% - 78px)', px: 1.25, py: 0.625, borderRadius: 5, color: 'white', bgcolor: 'rgba(14,30,25,.62)', backdropFilter: 'blur(8px)', WebkitBackdropFilter: 'blur(8px)', pointerEvents: 'none' }}>
            <ThreeSixtyRounded sx={{ fontSize: 16, flexShrink: 0, color: '#e3c394' }} />
            <Typography noWrap sx={{ fontSize: 13, fontWeight: 600, lineHeight: 1.3 }}>{here.name}</Typography>
            {ordered.length > 1 && <Typography sx={{ fontSize: 12, opacity: 0.75, flexShrink: 0 }}>{ordered.findIndex((x) => x.id === here.id) + 1}/{ordered.length}</Typography>}
          </Stack>
        )}
        {hint && status === 'ready' && !picking && (
          <Stack direction="row" alignItems="center" spacing={0.75} aria-hidden sx={{ position: 'absolute', left: '50%', bottom: 14, transform: 'translateX(-50%)', px: 1.5, py: 0.75, borderRadius: 5, color: 'white', bgcolor: 'rgba(14,30,25,.66)', backdropFilter: 'blur(8px)', WebkitBackdropFilter: 'blur(8px)', pointerEvents: 'none', whiteSpace: 'nowrap', opacity: hinted ? 0 : 1, transition: 'opacity .5s ease' }}>
            <SwipeRounded sx={{ fontSize: 18 }} /><Typography sx={{ fontSize: 12.5, fontWeight: 600 }}>Drag to look around</Typography>
          </Stack>
        )}
      </Box>
      {status === 'error' && <Alert severity="error" sx={{ mt: 1 }}>The 360° picture could not be loaded. Check your connection and try again.</Alert>}
      {chips && ordered.length > 1 && (
        <Stack ref={strip} direction="row" spacing={1.25} role="group" aria-label="Rooms" sx={{ mt: 1.5, overflowX: 'auto', pb: 0.75, pt: 0.5, px: 0.5, mx: -0.5, scrollSnapType: 'x proximity', scrollbarWidth: 'none', '&::-webkit-scrollbar': { display: 'none' }, overscrollBehaviorX: 'contain' }}>
          {ordered.map((s) => {
            const on = s.id === current, thumb = apiAssetUrl(s.thumb_url);
            return (
              <Box key={s.id} component="button" type="button" data-room={s.id} aria-pressed={on} aria-label={`Go to ${s.name}`} onClick={() => goTo(s.id)} sx={{ flex: '0 0 auto', width: { xs: 92, md: 112 }, p: 0, border: 0, bgcolor: 'transparent', textAlign: 'left', cursor: 'pointer', scrollSnapAlign: 'center', font: 'inherit', opacity: on ? 1 : 0.8 }}>
                <Box sx={{ position: 'relative', height: { xs: 58, md: 68 }, borderRadius: '10px', overflow: 'hidden', bgcolor: '#dfe7e2', display: 'grid', placeItems: 'center', boxShadow: on ? '0 0 0 2px #1f4a3d' : '0 0 0 1px rgba(23,37,31,.12)', transition: 'box-shadow .15s ease' }}>
                  {thumb ? <Box component="img" src={thumb} alt="" loading="lazy" decoding="async" sx={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover' }} /> : <ThreeSixtyRounded sx={{ color: '#7d8c85' }} />}
                  {on && <Box sx={{ position: 'absolute', inset: 0, bgcolor: 'rgba(31,74,61,.12)' }} />}
                </Box>
                <Typography noWrap sx={{ mt: 0.625, fontSize: 12.5, fontWeight: on ? 700 : 500, color: on ? 'primary.main' : 'text.secondary' }}>{s.name}</Typography>
              </Box>
            );
          })}
        </Stack>
      )}
    </Box>
  );
}
