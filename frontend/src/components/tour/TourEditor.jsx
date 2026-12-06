/*
 * Copyright (c) 2026 PropertyBricks. All Rights Reserved.
 * Proprietary software of Tanmay Nirgude and Sahil Somani. Copying, modification,
 * redistribution, sublicensing or commercial use without written permission is
 * prohibited. See the LICENSE file in the project root.
 */
// Build a 360° tour: add rooms (each a panorama picture), choose the start room, drag the order, and place clickable arrows
// ("Kitchen →") on the doors. Everything saves as you go, so it needs a listing that already exists (propertyId).
// Load with React.lazy. The viewer inside is lazy too, so Pannellum only downloads once there is a room to show.
import { lazy, Suspense, useCallback, useEffect, useRef, useState } from 'react';
import { Alert, Box, Button, Chip, CircularProgress, IconButton, LinearProgress, MenuItem, Stack, TextField, Tooltip, Typography } from '@mui/material';
import ArrowUpwardRounded from '@mui/icons-material/ArrowUpwardRounded';
import ArrowDownwardRounded from '@mui/icons-material/ArrowDownwardRounded';
import CameraAltRounded from '@mui/icons-material/CameraAltRounded';
import DeleteOutline from '@mui/icons-material/DeleteOutline';
import UploadFileOutlined from '@mui/icons-material/UploadFileOutlined';
import AddLocationAltOutlined from '@mui/icons-material/AddLocationAltOutlined';
import StarRounded from '@mui/icons-material/StarRounded';
import StarBorderRounded from '@mui/icons-material/StarBorderRounded';
import { api, errMsg, clearApiCache } from '../../lib/api';
import { preparePanorama } from '../../lib/panoramaPrep';
import { useToast } from '../../context/ToastContext';
import ConfirmDialog from '../ConfirmDialog';

const TourViewer = lazy(() => import('./TourViewer'));
const SUGGESTIONS = ['Living room', 'Kitchen', 'Bedroom 1', 'Bedroom 2', 'Bathroom', 'Dining room', 'Balcony'];
// Problems with the chosen photo itself: trying again with the same file cannot help.
const BAD_PHOTO = /wide panorama|Choose a JPEG|Could not read|only \d+ pixels|MB\. Please choose/;
const noEnter = (fn) => (e) => { if (e.key === 'Enter') { e.preventDefault(); fn?.(); } }; // this editor can sit inside a form: Enter must not submit it

// PUT with real upload progress (fetch cannot report it). Resolves on 2xx. Rejects with { sent } = whether any bytes left the phone.
function putOnce(url, headers, blob, onProgress) {
  return new Promise((resolve, reject) => {
    let sent = false;
    const x = new XMLHttpRequest();
    x.open('PUT', url);
    x.timeout = 120000;
    Object.entries(headers).forEach(([k, v]) => x.setRequestHeader(k, v));
    x.upload.onprogress = (e) => { if (e.loaded > 0) sent = true; if (e.lengthComputable) onProgress(e.loaded / e.total); };
    x.onload = () => (x.status >= 200 && x.status < 300 ? resolve() : reject(Object.assign(new Error(`The upload was refused by the storage service (${x.status}).`), { status: x.status, sent })));
    x.onerror = x.ontimeout = () => reject(Object.assign(new Error('network'), { network: true, sent }));
    x.send(blob);
  });
}

// Mobile connections drop now and then: a failed network attempt is repeated on its own (set tries > 1 to retry here; the caller below already retries with a fresh link).
async function putFile(url, headers, blob, onProgress, tries = 1) {
  for (let i = 1; ; i += 1) {
    try { return await putOnce(url, headers, blob, onProgress); }
    catch (e) {
      const retryable = e.network || e.status >= 500 || e.status === 408 || e.status === 429;
      if (!retryable || i >= tries) {
        if (e.network) {
          console.warn('Panorama upload failed', { sent: e.sent, size: blob.size });
          throw new Error(e.sent
            ? 'Your internet connection dropped while the picture was uploading. Tap “Try again” (it continues from the ready picture).'
            : 'The upload was blocked before it started. Tap “Try again”; if it keeps happening, ask the site administrator to check the storage (CORS) setting.');
        }
        if (e.status === 403) throw new Error('The upload link expired. Tap “Try again”.');
        throw e;
      }
      onProgress(0);
      await new Promise((r) => setTimeout(r, 1000 * i * i));
    }
  }
}

export default function TourEditor({ propertyId }) {
  const toast = useToast();
  const [scenes, setScenes] = useState([]);
  const [limit, setLimit] = useState(8);
  const [state, setState] = useState('loading'); // loading | ready | error
  const [loadErr, setLoadErr] = useState('');
  const [selected, setSelected] = useState(null);
  const [name, setName] = useState('');
  const [job, setJob] = useState(null);           // { name, file, prepared?, pct, label, error? } while a room is being added
  const [adding, setAdding] = useState(null);     // { target, label, armed } while an arrow is being placed
  const [removing, setRemoving] = useState(null); // room waiting for delete confirmation
  const [busy, setBusy] = useState(false);
  const [fail, setFail] = useState('');
  const abort = useRef(null);

  const load = useCallback(async () => {
    try {
      const { data } = await api.get(`/panoramas/property/${propertyId}`);
      setScenes(data.data); setLimit(data.limit); setState('ready');
      setSelected((cur) => (data.data.some((s) => s.id === cur) ? cur : (data.data.find((s) => s.is_start) || data.data[0])?.id ?? null));
    } catch (e) { setLoadErr(errMsg(e, 'Could not load the tour.')); setState('error'); }
  }, [propertyId]);
  useEffect(() => { load(); return () => abort.current?.abort(); }, [load]);
  useEffect(() => { setAdding(null); }, [selected]);

  const changed = () => clearApiCache(); // the public site may now show a different tour
  const patchScene = (id, fn) => setScenes((cur) => cur.map((s) => (s.id === id ? fn(s) : s)));
  const ordered = [...scenes].sort((a, b) => a.sort_order - b.sort_order || a.id - b.id);
  const current = scenes.find((s) => s.id === selected);
  const nameOk = name.trim().length >= 1 && name.trim().length <= 60;

  /* ---- add a room: prepare (shrink) -> presign -> upload straight to storage -> save ---- */
  const run = async (j) => {
    const ctl = new AbortController(); abort.current = ctl;
    const set = (pct, label) => setJob((cur) => (cur ? { ...cur, pct, label, error: undefined } : cur));
    try {
      const prepared = j.prepared || await preparePanorama(j.file, { signal: ctl.signal, onProgress: (p, l) => set(Math.round(p * 0.5), l) });
      setJob((cur) => cur && { ...cur, prepared });
<<<<<<< HEAD
      // Mobile connections drop now and then. Wait it out and try again by itself (up to 5 times, fresh upload link each time)
      // so the person only sees an error if the connection stays broken.
      let upload, lastErr;
      for (let attempt = 1; attempt <= 5 && !upload; attempt++) {
        if (ctl.signal.aborted) throw new DOMException('Cancelled', 'AbortError');
        try {
          set(52, attempt === 1 ? 'Getting an upload link' : `Connection is slow, trying again (${attempt} of 5)`);
          const { data } = await api.post('/panoramas/presign', {
            property_id: propertyId, content_type: prepared.full.type, size_bytes: prepared.full.size,
            thumb_content_type: prepared.thumb.type, thumb_size_bytes: prepared.thumb.size,
          });
          const up = data.upload;
          // The small preview is tiny, so it goes first; then the big picture with real progress.
          await putFile(up.thumb.url, up.thumb.headers, prepared.thumb, () => {});
          await putFile(up.full.url, up.full.headers, prepared.full, (f) => set(52 + Math.round(f * 40), attempt === 1 ? 'Uploading the picture' : `Uploading the picture (try ${attempt})`));
          upload = up;
        } catch (e) {
          lastErr = e;
          if (e?.response?.status && e.response.status < 500 && e.response.status !== 429) throw e; // the server said no: retrying will not change that
          await new Promise((r) => setTimeout(r, Math.min(1000 * 2 ** (attempt - 1), 8000)));
        }
      }
      if (!upload) throw lastErr || new Error('The upload could not be completed.');
=======
      set(52, 'Getting an upload link');
      const { data: { upload } } = await api.post('/panoramas/presign', {
        property_id: propertyId, content_type: prepared.full.type, size_bytes: prepared.full.size,
        thumb_content_type: prepared.thumb.type, thumb_size_bytes: prepared.thumb.size,
      });
      // The small preview goes up at the same time as the big picture instead of after it.
      await Promise.all([
        putFile(upload.full.url, upload.full.headers, prepared.full, (f) => set(52 + Math.round(f * 40), 'Uploading the picture')),
        putFile(upload.thumb.url, upload.thumb.headers, prepared.thumb, () => {}),
      ]);
>>>>>>> 39a8e994608b66329abbacafeb5aeb5320be2426
      set(95, 'Saving the room');
      const { data } = await api.post('/panoramas/commit', { property_id: propertyId, name: j.name, key: upload.full.key, thumb_key: upload.thumb.key });
      setScenes((cur) => [...cur, data.scene]);
      setSelected(data.scene.id);
      setJob(null); setName(''); changed();
      toast?.success(`${j.name} added`);
    } catch (e) {
      if (e?.name === 'AbortError') { setJob(null); return; }
      setJob((cur) => cur && { ...cur, error: e instanceof Error && !e.response ? e.message : errMsg(e, 'Could not add this room.') });
    }
  };
  const startFile = (file) => {
    if (!file || !nameOk || job) return;
    setFail('');
    const j = { name: name.trim().replace(/\s+/g, ' '), file, pct: 0, label: 'Starting' };
    setJob(j); run(j);
  };
  const chooseFile = (e) => { const file = e.target.files?.[0]; e.target.value = ''; startFile(file); };
  const retry = () => { const j = { ...job, error: undefined, label: 'Trying again' }; setJob(j); run(j); };
  const cancel = () => { abort.current?.abort(); setJob(null); };

  /* ---- rooms ---- */
  const act = async (fn, msg) => { setFail(''); setBusy(true); try { await fn(); changed(); } catch (e) { setFail(errMsg(e, msg)); await load(); } finally { setBusy(false); } };
  const makeStart = (s) => act(async () => { await api.patch(`/panoramas/scenes/${s.id}`, { is_start: true }); setScenes((cur) => cur.map((x) => ({ ...x, is_start: x.id === s.id }))); }, 'Could not set the start room.');
  const rename = (s, value) => { const v = value.trim().replace(/\s+/g, ' '); if (!v || v === s.name) return; return act(async () => { const { data } = await api.patch(`/panoramas/scenes/${s.id}`, { name: v }); patchScene(s.id, (x) => ({ ...x, name: data.scene.name })); }, 'Could not rename the room.'); };
  const move = (s, dir) => {
    const ids = ordered.map((x) => x.id), i = ids.indexOf(s.id), j = i + dir;
    if (j < 0 || j >= ids.length) return;
    [ids[i], ids[j]] = [ids[j], ids[i]];
    return act(async () => { await api.put(`/panoramas/property/${propertyId}/order`, { ids }); setScenes((cur) => cur.map((x) => ({ ...x, sort_order: ids.indexOf(x.id) }))); }, 'Could not change the order.');
  };
  const remove = () => act(async () => {
    const id = removing.id;
    await api.delete(`/panoramas/scenes/${id}`);
    setRemoving(null);
    await load(); // the start room and the arrows that pointed at this room may have changed
  }, 'Could not delete the room.');

  /* ---- arrows ---- */
  const startArrow = () => { const t = ordered.find((s) => s.id !== selected); setAdding({ target: t?.id ?? '', label: t?.name ?? '', armed: false }); };
  const placeArrow = async ({ yaw, pitch }) => {
    const a = adding; if (!a?.armed) return;
    setAdding((cur) => cur && { ...cur, armed: false });
    await act(async () => {
      const { data } = await api.post(`/panoramas/scenes/${selected}/hotspots`, { target_scene_id: a.target, label: a.label.trim(), yaw, pitch });
      patchScene(selected, (s) => ({ ...s, hotspots: [...s.hotspots, data.hotspot] }));
      setAdding(null); toast?.success('Arrow added');
    }, 'Could not add the arrow.');
  };
  const relabel = (h, value) => { const v = value.trim(); if (!v || v === h.label) return; return act(async () => { await api.patch(`/panoramas/hotspots/${h.id}`, { label: v }); patchScene(selected, (s) => ({ ...s, hotspots: s.hotspots.map((x) => (x.id === h.id ? { ...x, label: v } : x)) })); }, 'Could not rename the arrow.'); };
  const dropArrow = (h) => act(async () => { await api.delete(`/panoramas/hotspots/${h.id}`); patchScene(selected, (s) => ({ ...s, hotspots: s.hotspots.filter((x) => x.id !== h.id) })); }, 'Could not remove the arrow.');

  if (state === 'loading') return <Box sx={{ py: 4, textAlign: 'center' }}><CircularProgress size={28} aria-label="Loading the tour" /></Box>;
  if (state === 'error') return <Alert severity="error" action={<Button color="inherit" size="small" onClick={() => { setState('loading'); load(); }}>Try again</Button>}>{loadErr}</Alert>;

  const full = scenes.length >= limit;
  const roomName = (id) => scenes.find((s) => s.id === id)?.name || 'room';
  return (
    <Stack spacing={3}>
      {/* add a room */}
      <Box>
        <Typography variant="subtitle2" sx={{ mb: 1 }}>{scenes.length === 0 ? 'Add your first room' : 'Add another room'} <Typography component="span" variant="caption" color="text.secondary">({scenes.length} of {limit})</Typography></Typography>
        {full ? <Alert severity="info">You have added the most rooms a listing can have ({limit}).</Alert> : (
          <Stack spacing={1.5}>
            <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1.5} alignItems={{ sm: 'flex-start' }}>
              <TextField size="small" label="Room name" value={name} onChange={(e) => setName(e.target.value.slice(0, 60))} onKeyDown={noEnter()} disabled={!!job} sx={{ minWidth: { sm: 260 } }} helperText="For example: Living room" />
              <Stack direction="row" spacing={1} flexWrap="wrap" useFlexGap>
                <Button component="label" variant="contained" startIcon={<UploadFileOutlined />} disabled={!nameOk || !!job} sx={{ height: 40 }}>
                  Choose file
                  <input hidden type="file" accept="image/jpeg,image/png,image/webp" onChange={chooseFile} />
                </Button>
                {/* Opens the phone's own camera app; the moment the photo is taken it is shrunk and uploaded by itself. */}
                <Button component="label" variant="outlined" startIcon={<CameraAltRounded />} disabled={!nameOk || !!job} sx={{ height: 40 }}>
                  Open camera
                  <input hidden type="file" accept="image/jpeg,image/png,image/webp" capture="environment" onChange={chooseFile} />
                </Button>
              </Stack>
            </Stack>
            <Stack direction="row" spacing={0.75} sx={{ flexWrap: 'wrap', rowGap: 0.75 }}>
              {SUGGESTIONS.filter((x) => !scenes.some((s) => s.name === x)).map((x) => <Chip key={x} size="small" variant="outlined" label={x} disabled={!!job} onClick={() => setName(x)} />)}
            </Stack>
            <Typography variant="caption" color="text.secondary">“Open camera” opens your phone’s camera app: take the picture and it uploads by itself. For a wide view, switch the camera to Panorama mode first, or use “Choose file” to pick a panorama you already took. Full 360° pictures and normal phone panoramas both work, and big files are shrunk on your device before upload.</Typography>
          </Stack>
        )}
        {job && (
          <Box sx={{ mt: 2, p: 2, border: '1px solid', borderColor: job.error ? 'error.light' : 'divider', borderRadius: '10px' }}>
            <Typography variant="body2" sx={{ fontWeight: 600 }}>{job.name}: {job.error ? 'could not be added' : job.label}</Typography>
            {job.error ? (
              <>
                <Alert severity="error" sx={{ mt: 1 }}>{job.error}</Alert>
                <Stack direction="row" spacing={1} sx={{ mt: 1.5 }}>
                  {!BAD_PHOTO.test(job.error) && <Button size="small" variant="contained" onClick={retry}>Try again</Button>}
                  <Button size="small" onClick={cancel}>{BAD_PHOTO.test(job.error) ? 'Choose another photo' : 'Cancel'}</Button>
                </Stack>
              </>
            ) : (
              <Stack direction="row" spacing={1.5} alignItems="center" sx={{ mt: 1 }}>
                <LinearProgress variant="determinate" value={job.pct} sx={{ flex: 1, height: 8, borderRadius: 4 }} aria-label="Upload progress" />
                <Typography variant="caption" sx={{ width: 36, textAlign: 'right' }}>{job.pct}%</Typography>
                <Button size="small" onClick={cancel}>Cancel</Button>
              </Stack>
            )}
          </Box>
        )}
      </Box>

      {fail && <Alert severity="error" onClose={() => setFail('')}>{fail}</Alert>}

      {scenes.length > 0 && (
        <>
          {/* rooms */}
          <Box>
            <Typography variant="subtitle2" sx={{ mb: 1 }}>Rooms</Typography>
            <Stack spacing={1}>
              {ordered.map((s, i) => (
                <Stack key={s.id} direction="row" spacing={1.5} alignItems="center" onClick={() => setSelected(s.id)}
                  sx={{ p: 1, border: '1px solid', borderColor: s.id === selected ? 'primary.main' : 'divider', borderRadius: '10px', cursor: 'pointer', bgcolor: s.id === selected ? 'action.hover' : 'transparent' }}>
                  <Box component="img" src={s.thumb_url || s.url} alt="" loading="lazy" sx={{ width: 84, height: 42, objectFit: 'cover', borderRadius: 1, flexShrink: 0, bgcolor: '#e2e8f0' }} />
                  <TextField key={`${s.id}-${s.name}`} size="small" defaultValue={s.name} variant="standard" onClick={(e) => e.stopPropagation()} onBlur={(e) => rename(s, e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); e.target.blur(); } }} inputProps={{ maxLength: 60, 'aria-label': `Name of room ${i + 1}` }} sx={{ flex: 1, minWidth: 0 }} disabled={busy} />
                  <Typography variant="caption" color="text.secondary" sx={{ display: { xs: 'none', sm: 'block' } }}>{s.hotspots.length} {s.hotspots.length === 1 ? 'arrow' : 'arrows'}</Typography>
                  <Tooltip title={s.is_start ? 'This is where the tour begins' : 'Make this the start room'}>
                    <span><IconButton size="small" color={s.is_start ? 'warning' : 'default'} disabled={busy || s.is_start} aria-label={s.is_start ? 'Start room' : `Make ${s.name} the start room`} onClick={(e) => { e.stopPropagation(); makeStart(s); }}>{s.is_start ? <StarRounded /> : <StarBorderRounded />}</IconButton></span>
                  </Tooltip>
                  <IconButton size="small" disabled={busy || i === 0} aria-label={`Move ${s.name} up`} onClick={(e) => { e.stopPropagation(); move(s, -1); }}><ArrowUpwardRounded fontSize="small" /></IconButton>
                  <IconButton size="small" disabled={busy || i === ordered.length - 1} aria-label={`Move ${s.name} down`} onClick={(e) => { e.stopPropagation(); move(s, 1); }}><ArrowDownwardRounded fontSize="small" /></IconButton>
                  <IconButton size="small" color="error" disabled={busy} aria-label={`Delete ${s.name}`} onClick={(e) => { e.stopPropagation(); setRemoving(s); }}><DeleteOutline fontSize="small" /></IconButton>
                </Stack>
              ))}
            </Stack>
          </Box>

          {/* live preview + arrows */}
          <Box>
            <Typography variant="subtitle2" sx={{ mb: 1 }}>Preview{current ? `: ${current.name}` : ''}</Typography>
            <Suspense fallback={<Box sx={{ height: 360, display: 'grid', placeItems: 'center', bgcolor: '#0f172a', borderRadius: '10px' }}><CircularProgress sx={{ color: 'white' }} aria-label="Loading the viewer" /></Box>}>
              <TourViewer scenes={scenes} sceneId={selected} onSceneChange={setSelected} picking={!!adding?.armed} onPick={placeArrow} chips height={380} />
            </Suspense>

            <Box sx={{ mt: 2 }}>
              {scenes.length < 2 ? (
                <Alert severity="info">Add a second room to link rooms together with arrows.</Alert>
              ) : !adding ? (
                <Button variant="outlined" startIcon={<AddLocationAltOutlined />} onClick={startArrow} disabled={busy}>Add an arrow in {current?.name || 'this room'}</Button>
              ) : !adding.armed ? (
                <Stack spacing={1.5} sx={{ p: 2, border: '1px solid', borderColor: 'divider', borderRadius: '10px' }}>
                  <Typography variant="body2" sx={{ fontWeight: 600 }}>Where does the arrow lead?</Typography>
                  <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1.5}>
                    <TextField select size="small" label="Opens room" value={adding.target} onChange={(e) => setAdding((a) => ({ ...a, target: e.target.value, label: roomName(e.target.value) }))} sx={{ minWidth: 200 }}>
                      {ordered.filter((s) => s.id !== selected).map((s) => <MenuItem key={s.id} value={s.id}>{s.name}</MenuItem>)}
                    </TextField>
                    <TextField size="small" label="Label shown on the arrow" value={adding.label} onChange={(e) => setAdding((a) => ({ ...a, label: e.target.value.slice(0, 60) }))} onKeyDown={noEnter()} sx={{ flex: 1 }} />
                  </Stack>
                  <Stack direction="row" spacing={1}>
                    <Button variant="contained" disabled={!adding.target || !adding.label.trim()} onClick={() => setAdding((a) => ({ ...a, armed: true }))}>Place it on the picture</Button>
                    <Button onClick={() => setAdding(null)}>Cancel</Button>
                  </Stack>
                </Stack>
              ) : (
                <Alert severity="info" action={<Button color="inherit" size="small" onClick={() => setAdding(null)}>Cancel</Button>}>
                  Drag the picture until the door or opening to <b>{adding.label.trim()}</b> is in view, then click on it once.
                </Alert>
              )}
            </Box>

            {current && current.hotspots.length > 0 && (
              <Stack spacing={1} sx={{ mt: 2 }}>
                <Typography variant="caption" color="text.secondary">Arrows in {current.name}</Typography>
                {current.hotspots.map((h) => (
                  <Stack key={h.id} direction="row" spacing={1.5} alignItems="center">
                    <TextField key={`${h.id}-${h.label}`} size="small" variant="standard" defaultValue={h.label} onBlur={(e) => relabel(h, e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); e.target.blur(); } }} inputProps={{ maxLength: 60, 'aria-label': `Label of the arrow to ${roomName(h.target_scene_id)}` }} sx={{ flex: 1 }} disabled={busy} />
                    <Typography variant="body2" color="text.secondary">opens {roomName(h.target_scene_id)}</Typography>
                    <IconButton size="small" color="error" disabled={busy} aria-label={`Remove the arrow to ${roomName(h.target_scene_id)}`} onClick={() => dropArrow(h)}><DeleteOutline fontSize="small" /></IconButton>
                  </Stack>
                ))}
              </Stack>
            )}
          </Box>
        </>
      )}

      <ConfirmDialog open={!!removing} title={`Delete ${removing?.name || 'this room'}?`} text="The picture is removed, and so are the arrows in other rooms that open it. This cannot be undone." onCancel={() => setRemoving(null)} onConfirm={remove} busy={busy} />
    </Stack>
  );
}
