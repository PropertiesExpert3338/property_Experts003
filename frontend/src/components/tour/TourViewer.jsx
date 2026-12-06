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
import { Alert, Box, Chip, CircularProgress, Stack } from '@mui/material';
import 'pannellum/build/pannellum.css';
import { warmImage, whenIdle } from '../../lib/prefetch';
import { apiAssetUrl } from '../../lib/api';
import { panoramaView } from '../../lib/panoramaFov';

const sid = (id) => String(id);
// A wide phone panorama covers only part of the sphere: tell Pannellum, so it does not stretch the picture round 360°.
const partial = (s) => { const v = panoramaView(s.width, s.height); return v.full ? {} : { haov: v.haov, vaov: v.vaov, vOffset: 0, maxHfov: Math.min(120, v.haov), minHfov: Math.min(50, v.haov) }; };

export default function TourViewer({ scenes, sceneId, onSceneChange, picking = false, onPick, chips = false, height = 420 }) {
  const box = useRef(null), viewer = useRef(null);
  const live = useRef({ onSceneChange, onPick, picking, current: null }); // always the latest callbacks, without rebuilding the viewer
  live.current.onSceneChange = onSceneChange; live.current.onPick = onPick; live.current.picking = picking;
  const [status, setStatus] = useState('loading'); // loading | ready | error
  const [shown, setShown] = useState(null);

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
      const config = {
        default: { firstScene: sid(wantRef.current), sceneFadeDuration: 800, autoLoad: true, showControls: true, showFullscreenCtrl: true, hfov: view ? view.hfov : 100, minHfov: 50, maxHfov: 120, compass: false, orientationOnByDefault: false },
        scenes: Object.fromEntries(ordered.map((s) => [sid(s.id), {
          type: 'equirectangular', ...partial(s), panorama: apiAssetUrl(s.url), preview: apiAssetUrl(s.thumb_url) || undefined, title: s.name, yaw: view && sid(s.id) === view.scene ? view.yaw : s.initial_yaw || 0, pitch: view && sid(s.id) === view.scene ? view.pitch : 0,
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
      v.on('scenechange', (id) => { live.current.current = id; setShown(Number(id)); live.current.onSceneChange?.(Number(id)); });
      // A click that is not a drag: report where it landed (pitch/yaw), as Pannellum's own coordinates.
      let down = null;
      const el = box.current;
      const onDown = (e) => { down = { x: e.clientX, y: e.clientY }; };
      const onUp = (e) => {
        if (!down || !live.current.picking || e.target?.closest?.('.pnlm-hotspot-base')) return; // a click on an existing arrow opens that room instead
        const moved = Math.hypot(e.clientX - down.x, e.clientY - down.y); down = null;
        if (moved > 6) return;
        const [pitch, yaw] = v.mouseEventToCoords(e);
        live.current.onPick?.({ pitch: Math.round(pitch * 10) / 10, yaw: Math.round(yaw * 10) / 10 });
      };
      el.addEventListener('pointerdown', onDown); el.addEventListener('pointerup', onUp);
      cleanup = () => { el.removeEventListener('pointerdown', onDown); el.removeEventListener('pointerup', onUp); };
    }).catch(() => { if (!dead) setStatus('error'); });
    return () => {
      dead = true; cleanup();
      try { if (v) lastView.current = { scene: sid(v.getScene()), yaw: v.getYaw(), pitch: v.getPitch(), hfov: v.getHfov() }; } catch { /* viewer not ready */ }
      try { v?.destroy(); } catch { /* already gone */ } viewer.current = null; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [signature]);

  // Controlled room: move the viewer when the page asks for another room.
  useEffect(() => {
    const v = viewer.current;
    if (v && status === 'ready' && want != null && sid(v.getScene()) !== sid(want)) v.loadScene(sid(want));
  }, [want, status]);

  if (!ordered.length) return null;
  const current = shown ?? want;
  return (
    <Box>
      <Box sx={{ position: 'relative', height, borderRadius: '10px', overflow: 'hidden', bgcolor: '#0f172a', cursor: picking ? 'crosshair' : 'grab', outline: picking ? '3px solid' : 'none', outlineColor: 'primary.main' }}>
        <Box ref={box} sx={{ width: '100%', height: '100%' }} role="img" aria-label="360 degree tour. Drag to look around." />
        {status === 'loading' && <Box sx={{ position: 'absolute', inset: 0, display: 'grid', placeItems: 'center', pointerEvents: 'none' }}><CircularProgress size={32} sx={{ color: 'white' }} aria-label="Loading the 360° picture" /></Box>}
      </Box>
      {status === 'error' && <Alert severity="error" sx={{ mt: 1 }}>The 360° picture could not be loaded. Check your connection and try again.</Alert>}
      {chips && ordered.length > 1 && (
        <Stack direction="row" spacing={1} sx={{ mt: 1.5, overflowX: 'auto', pb: 0.5 }}>
          {ordered.map((s) => <Chip key={s.id} label={s.name} color={s.id === current ? 'primary' : 'default'} variant={s.id === current ? 'filled' : 'outlined'} onClick={() => { onSceneChange?.(s.id); if (viewer.current && status === 'ready') viewer.current.loadScene(sid(s.id)); }} />)}
        </Stack>
      )}
    </Box>
  );
}
