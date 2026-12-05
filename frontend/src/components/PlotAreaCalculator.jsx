/*
 * Copyright (c) 2026 PropertyBricks. All Rights Reserved.
 * Proprietary software of Tanmay Nirgude and Sahil Somani. Copying, modification,
 * redistribution, sublicensing or commercial use without written permission is
 * prohibited. See the LICENSE file in the project root.
 */
import { useMemo, useRef, useState } from 'react';
import { Alert, Box, Button, Chip, InputAdornment, MenuItem, Snackbar, Stack, TextField, Typography } from '@mui/material';
import GestureOutlined from '@mui/icons-material/GestureOutlined';
import UndoRounded from '@mui/icons-material/UndoRounded';
import RestartAltRounded from '@mui/icons-material/RestartAltRounded';
import CheckRounded from '@mui/icons-material/CheckRounded';
import EditOutlined from '@mui/icons-material/EditOutlined';
import SaveOutlined from '@mui/icons-material/SaveOutlined';
import DeleteOutline from '@mui/icons-material/DeleteOutline';
import ContentCopyRounded from '@mui/icons-material/ContentCopyRounded';
import PrintOutlined from '@mui/icons-material/PrintOutlined';
import { errMsg } from '../lib/api';
import { LINEAR_UNITS, areaUnits, centroid, computePlot, dist, fmt, selfIntersects, sideLabel } from '../lib/plotMath';

const W = 600, H = 400, GRID = 25, CLOSE_R = 16, MAX_POINTS = 20;
const GREEN = '#1f4a3d';

const sig = (pts, lens, unit) => `${pts.map((q) => `${q.x},${q.y}`).join(';')}|${lens.map((n) => parseFloat(n)).join(',')}|${unit}`;

/**
 * canEdit=false (everyone except admins): shows the saved plot layout and its results only.
 * canEdit=true (admins): the full drawing tool plus Save / Remove. The API enforces the same rule.
 */
export default function PlotAreaCalculator({ property, savedPlot = null, canEdit = false, onSave, onRemove, savedMessage = 'Plot saved. Visitors can now see this layout.', title, intro }) {
  const readOnly = !canEdit;
  const svgRef = useRef(null);
  const [pts, setPts] = useState(savedPlot?.points || []);
  const [closed, setClosed] = useState(!!savedPlot);
  const [lengths, setLengths] = useState(savedPlot ? savedPlot.lengths.map(String) : []);
  const [unitId, setUnitId] = useState(savedPlot?.unit || 'ft');
  const [toast, setToast] = useState('');
  const [saving, setSaving] = useState(false);
  const unit = LINEAR_UNITS.find((u) => u.id === unitId);

  const crossing = closed && selfIntersects(pts);
  const result = useMemo(() => (closed && !crossing ? computePlot(pts, lengths, unit) : null), [pts, closed, crossing, lengths, unit]);
  const c = pts.length ? centroid(pts) : { x: W / 2, y: H / 2 };

  const toSvg = (e) => {
    const r = svgRef.current.getBoundingClientRect();
    return { x: ((e.clientX - r.left) / r.width) * W, y: ((e.clientY - r.top) / r.height) * H };
  };
  const onCanvasClick = (e) => {
    if (readOnly || closed || pts.length >= MAX_POINTS) return;
    const p = toSvg(e);
    if (pts.length >= 3 && dist(p, pts[0]) < CLOSE_R) return finish();
    setPts([...pts, { x: Math.round(p.x), y: Math.round(p.y) }]);
  };
  const finish = () => { if (!readOnly && pts.length >= 3) { setClosed(true); setLengths((l) => pts.map((_, i) => l[i] ?? '')); } };
  const undo = () => {
    if (closed) { setClosed(false); setPts(pts.slice(0, -1)); } else setPts(pts.slice(0, -1));
  };
  const reset = () => { setPts([]); setClosed(false); setLengths([]); };
  const dirty = !readOnly && !!result && sig(pts, lengths, unitId) !== (savedPlot ? sig(savedPlot.points, savedPlot.lengths, savedPlot.unit) : '');
  const save = async () => {
    setSaving(true);
    try { await onSave({ points: pts, lengths: lengths.map((n) => parseFloat(n)), unit: unitId }); setToast(savedMessage); }
    catch (e) { setToast(errMsg(e, 'Could not save the plot.')); }
    finally { setSaving(false); }
  };
  const removeSaved = async () => {
    setSaving(true);
    try { await onRemove(); reset(); setToast('Saved plot removed.'); }
    catch (e) { setToast(errMsg(e, 'Could not remove the plot.')); }
    finally { setSaving(false); }
  };
  const setLen = (i, v) => setLengths((l) => { const n = [...l]; n[i] = v; return n; });

  const summary = () => {
    if (!result) return '';
    const rows = areaUnits(result.areaSqFt).map((u) => `${u.label}: ${fmt(u.value)}`).join('\n');
    const sides = pts.map((_, i) => `Side ${sideLabel(i)}: ${lengths[i]} ${unit.short}`).join(', ');
    return `Plot area estimate for ${property.title} (HV-${String(property.id).padStart(4, '0')})\nSides: ${sides}\nArea: ${fmt(result.areaSqFt)} sq.ft.\nPerimeter: ${fmt(result.perimeterFt, 0)} ft\n${rows}\nEstimate only; consult a licensed surveyor for legal use.`;
  };
  const copy = async () => {
    try { await navigator.clipboard.writeText(summary()); setToast('Summary copied to clipboard'); }
    catch { setToast('Could not copy. Select the results and copy manually.'); }
  };

  // Label placement: push labels outward from the centre so they don't sit on the lines
  const out = (p, d) => { const dx = p.x - c.x, dy = p.y - c.y, m = Math.hypot(dx, dy) || 1; return { x: p.x + (dx / m) * d, y: p.y + (dy / m) * d }; };
  if (readOnly && !savedPlot) return null; // nothing has been published for this property

  const hint = closed
    ? crossing ? 'Sides cross each other. Undo or reset and draw the outline without crossing lines.' : 'Shape drawn. Enter each side’s length below.'
    : pts.length < 3 ? `Click on the grid to mark each corner of the plot (${pts.length} placed, need at least 3).` : 'Keep clicking corners, then press “Finish shape” or click point 1 to close it.';

  return (
    <Box id="plot-calculator" sx={{ mt: { xs: 6, md: 8 } }}>
      <Typography variant="h3" component="h2" sx={{ fontSize: 28 }}>{title || (readOnly ? 'Plot layout & area' : 'Plot area calculator')}</Typography>
      <Typography color="text.secondary" sx={{ mt: 1, mb: 3, maxWidth: 720, lineHeight: 1.7 }}>
        {intro || (readOnly
          ? 'The measured outline of this plot, with its area in sq.ft., acres, cents, guntha and more.'
          : 'Sketch the plot’s outline, enter the measured length of each side, and save it. Visitors see the saved layout but can’t change it.')}
      </Typography>

      <Box sx={{ display: 'grid', gap: 3, gridTemplateColumns: { xs: '1fr', md: 'minmax(0, 1.25fr) minmax(0, 1fr)' }, alignItems: 'start' }}>
        {/* LEFT: draw + measure */}
        <Stack spacing={3}>
          <Box sx={{ bgcolor: 'white', border: '1px solid', borderColor: 'divider', borderRadius: '10px', p: { xs: 2, sm: 3 } }}>
            <Stack direction="row" alignItems="center" justifyContent="space-between" flexWrap="wrap" gap={1.5} sx={{ mb: 1.5 }}>
              <Stack direction="row" alignItems="center" spacing={1.25}><GestureOutlined sx={{ color: 'primary.main' }} /><Typography variant="h6" component="h3" sx={{ fontWeight: 600 }}>{readOnly ? 'Plot outline' : 'Draw plot outline'}</Typography></Stack>
              {!readOnly && <Stack direction="row" spacing={1}>
                {pts.length >= 3 && !closed && <Button size="small" variant="contained" startIcon={<CheckRounded />} onClick={finish}>Finish shape</Button>}
                <Button size="small" variant="outlined" startIcon={<UndoRounded />} onClick={undo} disabled={!pts.length}>Undo</Button>
                <Button size="small" variant="outlined" color="error" startIcon={<RestartAltRounded />} onClick={reset} disabled={!pts.length}>Reset</Button>
              </Stack>}
            </Stack>
            {!readOnly && <Stack direction="row" justifyContent="space-between" alignItems="center" gap={2} sx={{ mb: 2 }}>
              <Typography variant="body2" color={crossing ? 'error' : 'text.secondary'} role="status">{hint}</Typography>
              <TextField select size="small" label="Unit" value={unitId} onChange={(e) => setUnitId(e.target.value)} sx={{ minWidth: 120 }}>
                {LINEAR_UNITS.map((u) => <MenuItem key={u.id} value={u.id}>{u.label}</MenuItem>)}
              </TextField>
            </Stack>}

            <Box sx={{ border: '1px dashed', borderColor: 'divider', borderRadius: '8px', p: 1, bgcolor: '#fafbf9' }}>
              <svg ref={svgRef} viewBox={`0 0 ${W} ${H}`} width="100%" role="img" aria-label={readOnly ? 'Plot layout drawing' : 'Plot drawing area. Click to place corner points.'} onClick={readOnly ? undefined : onCanvasClick} style={{ display: 'block', cursor: closed || readOnly ? 'default' : 'crosshair', background: 'white', borderRadius: 6, touchAction: 'manipulation', userSelect: 'none' }}>
                <defs><pattern id="pc-grid" width={GRID} height={GRID} patternUnits="userSpaceOnUse"><path d={`M ${GRID} 0 L 0 0 0 ${GRID}`} fill="none" stroke="#e8ece9" strokeWidth="1" /></pattern></defs>
                <rect width={W} height={H} fill="url(#pc-grid)" />
                {pts.length >= 3 && closed && <polygon points={pts.map((p) => `${p.x},${p.y}`).join(' ')} fill={crossing ? 'rgba(200,50,50,.1)' : 'rgba(31,74,61,.10)'} />}
                {pts.map((p, i) => {
                  const nx = pts[i + 1] || (closed ? pts[0] : null);
                  return nx ? <line key={i} x1={p.x} y1={p.y} x2={nx.x} y2={nx.y} stroke={crossing ? '#c83232' : GREEN} strokeWidth="2.5" strokeLinecap="round" /> : null;
                })}
                {closed && pts.map((p, i) => {
                  const m = out({ x: (p.x + pts[(i + 1) % pts.length].x) / 2, y: (p.y + pts[(i + 1) % pts.length].y) / 2 }, 16);
                  const t = lengths[i] ? `${sideLabel(i)} · ${lengths[i]} ${unit.short}` : `Side ${sideLabel(i)}`;
                  return <text key={i} x={m.x} y={m.y} textAnchor="middle" dominantBaseline="middle" fontSize="13" fontWeight="600" fill={GREEN} stroke="white" strokeWidth="4" paintOrder="stroke">{t}</text>;
                })}
                {pts.map((p, i) => {
                  const l = out(p, 15);
                  const closable = !closed && i === 0 && pts.length >= 3;
                  return (
                    <g key={i}>
                      {closable && <circle cx={p.x} cy={p.y} r={CLOSE_R} fill="rgba(31,74,61,.12)" stroke={GREEN} strokeDasharray="3 3" />}
                      <circle cx={p.x} cy={p.y} r="6" fill={GREEN} stroke="white" strokeWidth="2" />
                      <text x={l.x} y={l.y} textAnchor="middle" dominantBaseline="middle" fontSize="12" fill="#5d6a63">{i + 1}</text>
                    </g>
                  );
                })}
                {!readOnly && !pts.length && <text x={W / 2} y={H / 2} textAnchor="middle" fontSize="15" fill="#9aa6a0">Click here to start drawing</text>}
              </svg>
            </Box>
            <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 1 }}>{readOnly ? 'The outline is a schematic and not drawn to scale. Real size comes from the side lengths shown.' : 'The drawing only needs to resemble the plot’s shape. Real size comes from the side lengths you enter.'}</Typography>
          </Box>

          {!readOnly && closed && !crossing && (
            <Box sx={{ bgcolor: '#f1f5f2', border: '1px solid', borderColor: 'divider', borderRadius: '10px', p: { xs: 2, sm: 3 } }}>
              <Typography variant="h6" component="h3" sx={{ fontWeight: 600 }}>Enter side lengths</Typography>
              <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>Length of each side in {unit.label.toLowerCase()}, numbered along the outline from point 1.</Typography>
              <Box sx={{ display: 'grid', gap: 1.5, gridTemplateColumns: { xs: '1fr 1fr', sm: 'repeat(3, 1fr)' } }}>
                {pts.map((_, i) => (
                  <TextField key={i} size="small" label={`Side ${sideLabel(i)}`} value={lengths[i] ?? ''} onChange={(e) => setLen(i, e.target.value.replace(/[^\d.]/g, '').replace(/(\..*)\./g, '$1'))}
                    inputProps={{ inputMode: 'decimal', 'aria-label': `Side ${sideLabel(i)} length in ${unit.label}` }} InputProps={{ endAdornment: <InputAdornment position="end">{unit.short}</InputAdornment> }} sx={{ bgcolor: 'white' }} />
                ))}
              </Box>
              {result?.mismatches.length > 0 && (
                <Alert severity="warning" sx={{ mt: 2 }}>
                  Side {result.mismatches.map(sideLabel).join(', ')} {result.mismatches.length > 1 ? 'look' : 'looks'} out of proportion with your drawing. For a more accurate area, reset and redraw the outline closer to the real shape.
                </Alert>
              )}
            </Box>
          )}
          {!readOnly && crossing && <Alert severity="error">The outline crosses itself, so its area can’t be calculated. Use Undo or Reset and redraw it without crossing lines.</Alert>}
        </Stack>

        {/* RIGHT: results */}
        <Box id="plot-results" sx={{ bgcolor: 'white', border: '1px solid', borderColor: 'divider', borderRadius: '10px', p: { xs: 2, sm: 3 }, position: { md: 'sticky' }, top: 92 }}>
          <Typography className="print-only" sx={{ display: 'none', mb: 2, fontWeight: 600 }}>{property.title} · HV-{String(property.id).padStart(4, '0')}</Typography>
          <Typography variant="h6" component="h3" sx={{ fontWeight: 600 }}>Calculation results</Typography>
          {!result ? (
            <Typography color="text.secondary" variant="body2" sx={{ mt: 1.5, lineHeight: 1.7 }}>
              {!closed ? 'Draw the plot outline, then enter the length of every side.' : crossing ? 'Fix the outline to see results.' : 'Enter all side lengths to see the area.'}
            </Typography>
          ) : (
            <>
              <Box sx={{ display: 'grid', gap: 1.5, gridTemplateColumns: '1fr 1fr', mt: 2 }}>
                <Box sx={{ p: 2, borderRadius: '8px', bgcolor: '#eef3ef' }}>
                  <Typography variant="overline" color="text.secondary">Area</Typography>
                  <Typography sx={{ fontSize: 22, fontWeight: 700, color: 'primary.main', fontVariantNumeric: 'tabular-nums', lineHeight: 1.2 }}>{fmt(result.areaSqFt)}</Typography>
                  <Typography variant="caption" color="text.secondary">sq.ft.</Typography>
                </Box>
                <Box sx={{ p: 2, borderRadius: '8px', bgcolor: '#f4f1ea' }}>
                  <Typography variant="overline" color="text.secondary">Perimeter</Typography>
                  <Typography sx={{ fontSize: 22, fontWeight: 700, color: 'secondary.main', fontVariantNumeric: 'tabular-nums', lineHeight: 1.2 }}>{fmt(result.perimeterFt, 0)}</Typography>
                  <Typography variant="caption" color="text.secondary">feet</Typography>
                </Box>
              </Box>
              <Typography variant="overline" color="text.secondary" sx={{ display: 'block', mt: 3, mb: 1 }}>Area in different units</Typography>
              <Box sx={{ display: 'grid', gap: 1, gridTemplateColumns: '1fr 1fr' }}>
                {areaUnits(result.areaSqFt).map((u) => (
                  <Box key={u.id} sx={{ border: '1px solid', borderColor: 'divider', borderRadius: '8px', px: 1.5, py: 1 }}>
                    <Typography variant="caption" color="text.secondary">{u.label}</Typography>
                    <Typography sx={{ fontWeight: 700, fontVariantNumeric: 'tabular-nums' }}>{fmt(u.value)}</Typography>
                  </Box>
                ))}
              </Box>
              <Stack direction="row" spacing={1.5} sx={{ mt: 3 }} className="no-print">
                <Button fullWidth variant="contained" startIcon={<ContentCopyRounded />} onClick={copy}>Copy summary</Button>
                <Button fullWidth variant="outlined" startIcon={<PrintOutlined />} onClick={() => window.print()}>Print</Button>
              </Stack>
              <Stack direction="row" spacing={1} alignItems="center" flexWrap="wrap" sx={{ mt: 2, gap: 1 }} className="no-print">
                <Chip size="small" variant="outlined" label={`Listing built-up area: ${property.area} sq.ft.`} />
                {!readOnly && <Chip size="small" color={dirty ? 'warning' : 'success'} variant="outlined" label={dirty ? (savedPlot ? 'Unsaved changes' : 'Not saved yet') : 'Saved'} />}
              </Stack>
              {!readOnly && (
                <Stack direction="row" spacing={1.5} sx={{ mt: 2 }} className="no-print">
                  <Button fullWidth variant="contained" color="secondary" startIcon={<SaveOutlined />} onClick={save} disabled={!dirty || saving}>{saving ? 'Saving…' : 'Save plot'}</Button>
                  {savedPlot && <Button variant="outlined" color="error" startIcon={<DeleteOutline />} onClick={removeSaved} disabled={saving}>Remove</Button>}
                </Stack>
              )}
              <Alert severity="info" icon={false} sx={{ mt: 2, fontSize: 13, bgcolor: '#faf6ec', color: 'text.secondary' }}>
                <strong>Note:</strong> This is an estimate based on the dimensions you entered. For legal or official purposes, consult a licensed surveyor.
              </Alert>
            </>
          )}
        </Box>
      </Box>
      <Snackbar open={!!toast} autoHideDuration={2500} onClose={() => setToast('')} message={toast} />
    </Box>
  );
}
