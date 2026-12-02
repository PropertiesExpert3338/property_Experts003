/*
 * Copyright (c) 2026 PropertyBricks. All Rights Reserved.
 * Proprietary software of Tanmay Nirgude and Sahil Somani. Copying, modification,
 * redistribution, sublicensing or commercial use without written permission is
 * prohibited. See the LICENSE file in the project root.
 */
import { useMemo, useState } from 'react';
import { Alert, Autocomplete, Box, Button, Dialog, DialogActions, DialogContent, DialogTitle, MenuItem, Stack, TextField, useMediaQuery } from '@mui/material';
import { api, errMsg } from '../../lib/api';
import { useCatalog } from '../../context/CatalogContext';
import { useToast } from '../../context/ToastContext';

/** mode: 'move' (Conversation -> Visited), 'new' (another visit), 'edit' (update / reschedule). */
export default function VisitDialog({ mode, customer, visit, onClose, onSaved }) {
  const toast = useToast();
  const { properties } = useCatalog();
  const full = useMediaQuery((t) => t.breakpoints.down('sm'));
  const initialProp = useMemo(() => properties.find((p) => String(p.id) === String(visit?.property_id ?? customer.property_id)) || null, [properties, visit, customer]);
  const [prop, setProp] = useState(initialProp);
  const [f, setF] = useState({
    site_location: visit?.site_location ?? (initialProp?.location || customer.property_title || ''),
    visit_date: visit?.visit_date ?? '', visit_time: visit?.visit_time ?? '', status: visit?.status ?? 'Scheduled',
    actual_visit_date: visit?.actual_visit_date ?? '', feedback: visit?.feedback ?? '', notes: visit?.notes ?? '',
  });
  const [err, setErr] = useState({}); const [fail, setFail] = useState(''); const [busy, setBusy] = useState(false);
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  const showAfter = mode === 'edit' || f.status === 'Completed';
  const title = mode === 'move' ? 'Move to Visited: site visit details' : mode === 'new' ? 'Schedule another visit' : 'Update or reschedule visit';

  const pickProperty = (_, p) => { setProp(p); if (p && (!f.site_location || f.site_location === initialProp?.location)) setF((s) => ({ ...s, site_location: p.location })); };

  const submit = async (e) => {
    e.preventDefault();
    const er = {};
    if (!f.site_location.trim()) er.site_location = 'Enter the site location';
    if (!f.visit_date) er.visit_date = 'Choose a date';
    if (!f.visit_time) er.visit_time = 'Choose a time';
    setErr(er); setFail('');
    if (Object.keys(er).length) return;
    setBusy(true);
    const body = { property_id: prop?.id ?? null, site_location: f.site_location.trim(), visit_date: f.visit_date, visit_time: f.visit_time, status: f.status, actual_visit_date: f.actual_visit_date || null, feedback: f.feedback, notes: f.notes };
    try {
      if (mode === 'move') await api.post(`/crm/customers/${customer.id}/move-to-visited`, body);
      else if (mode === 'new') await api.post(`/crm/customers/${customer.id}/visits`, body);
      else await api.patch(`/crm/visits/${visit.id}`, body);
      toast.success(mode === 'move' ? `${customer.name} moved to Visited.` : 'Site visit saved.');
      await onSaved(mode);
    } catch (x) { setFail(errMsg(x)); setBusy(false); }
  };

  return (
    <Dialog open onClose={busy ? undefined : onClose} fullWidth maxWidth="sm" fullScreen={full}>
      <Box component="form" noValidate onSubmit={submit} sx={{ display: 'contents' }}>
        <DialogTitle>{title}</DialogTitle>
        <DialogContent dividers>
          <Stack spacing={2.5} sx={{ pt: 0.5 }}>
            <Autocomplete options={properties} value={prop} onChange={pickProperty} getOptionLabel={(p) => p.title} isOptionEqualToValue={(a, b) => a.id === b.id} renderInput={(p) => <TextField {...p} label="Property" size="small" helperText="Optional if the visit is to a site that isn’t listed" />} />
            <TextField size="small" label="Site location" value={f.site_location} onChange={set('site_location')} error={!!err.site_location} helperText={err.site_location} required inputProps={{ maxLength: 200 }} />
            <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr' } }}>
              <TextField size="small" type="date" label="Visit date" value={f.visit_date} onChange={set('visit_date')} error={!!err.visit_date} helperText={err.visit_date} required InputLabelProps={{ shrink: true }} />
              <TextField size="small" type="time" label="Visit time" value={f.visit_time} onChange={set('visit_time')} error={!!err.visit_time} helperText={err.visit_time} required InputLabelProps={{ shrink: true }} />
              <TextField select size="small" label="Visit status" value={f.status} onChange={set('status')}>{['Scheduled', 'Completed', 'Cancelled'].map((s) => <MenuItem key={s} value={s}>{s}</MenuItem>)}</TextField>
              {showAfter && <TextField size="small" type="date" label="Actual visit date" value={f.actual_visit_date} onChange={set('actual_visit_date')} InputLabelProps={{ shrink: true }} helperText="Leave blank if it matches the visit date" />}
            </Box>
            {showAfter && <TextField size="small" label="Customer feedback" multiline minRows={2} value={f.feedback} onChange={set('feedback')} inputProps={{ maxLength: 3000 }} />}
            <TextField size="small" label="Additional notes" multiline minRows={2} value={f.notes} onChange={set('notes')} inputProps={{ maxLength: 3000 }} />
            {fail && <Alert severity="error">{fail}</Alert>}
          </Stack>
        </DialogContent>
        <DialogActions sx={{ p: 2 }}><Button onClick={onClose} disabled={busy}>Cancel</Button><Button type="submit" variant="contained" disabled={busy}>{busy ? 'Saving…' : mode === 'move' ? 'Save and move to Visited' : 'Save visit'}</Button></DialogActions>
      </Box>
    </Dialog>
  );
}
