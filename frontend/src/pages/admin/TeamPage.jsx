/*
 * Copyright (c) 2026 PropertyBricks. All Rights Reserved.
 * Proprietary software of Tanmay Nirgude and Sahil Somani. Copying, modification,
 * redistribution, sublicensing or commercial use without written permission is
 * prohibited. See the LICENSE file in the project root.
 */
import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Alert, Box, Button, Checkbox, Chip, CircularProgress, Dialog, DialogActions, DialogContent, DialogTitle, FormControlLabel, IconButton, InputAdornment, MenuItem,
  Stack, Switch, Table, TableBody, TableCell, TableContainer, TableHead, TableRow, TextField, Tooltip, Typography,
} from '@mui/material';
import PersonAddAlt1Outlined from '@mui/icons-material/PersonAddAlt1Outlined';
import ManageAccountsOutlined from '@mui/icons-material/ManageAccountsOutlined';
import HistoryRounded from '@mui/icons-material/HistoryRounded';
import LockResetRounded from '@mui/icons-material/LockResetRounded';
import PersonRemoveOutlined from '@mui/icons-material/PersonRemoveOutlined';
import SearchRounded from '@mui/icons-material/SearchRounded';
import { api, errMsg } from '../../lib/api';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { fmtDate, fmtDateTime } from '../../lib/crm';
import Confirm from '../../components/ConfirmDialog';

const ACTIONS = [['view', 'View'], ['create', 'Create'], ['edit', 'Edit'], ['delete', 'Delete']];
const wrap = { border: '1px solid', borderColor: 'divider', borderRadius: '10px', bgcolor: 'white' };
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const ACTIVITY = {
  'prospect.converted': 'Converted a prospect', 'customer.created': 'Created a customer', 'customer.updated': 'Updated a customer', 'customer.assigned': 'Reassigned a customer',
  'stage.changed': 'Moved a customer to the next stage', 'conversation.added': 'Logged a conversation', 'visit.created': 'Scheduled a site visit', 'visit.updated': 'Updated a site visit',
  'visit.rescheduled': 'Rescheduled a site visit', 'quotation.created': 'Created a quotation', 'quotation.updated': 'Updated a quotation',
};

/* ------------------------- permissions table (checkboxes per module) ------------------------- */
function PermissionsTable({ modules, value, onChange }) {
  const [group, setGroup] = useState('All');
  const [q, setQ] = useState('');
  const groups = useMemo(() => ['All', ...new Set(modules.map((m) => m.group))], [modules]);
  const shown = modules.filter((m) => (group === 'All' || m.group === group) && m.label.toLowerCase().includes(q.trim().toLowerCase()));
  const has = (key, a) => !!value[key]?.includes(a);

  const apply = (cur, a, on) => { if (on) { cur.add(a); if (a !== 'view') cur.add('view'); } else if (a === 'view') cur.clear(); else cur.delete(a); }; // changing something needs View; removing View removes everything
  const commit = (next) => onChange(Object.fromEntries(Object.entries(next).filter(([, v]) => v.length)));
  const toggle = (m, a, on) => { const cur = new Set(value[m.key] || []); apply(cur, a, on); commit({ ...value, [m.key]: [...cur] }); };
  const toggleColumn = (a, on) => {
    const next = { ...value };
    shown.filter((m) => m.actions.includes(a)).forEach((m) => { const cur = new Set(next[m.key] || []); apply(cur, a, on); next[m.key] = [...cur]; });
    commit(next);
  };
  const colState = (a) => {
    const rows = shown.filter((m) => m.actions.includes(a));
    const n = rows.filter((m) => has(m.key, a)).length;
    return { all: rows.length > 0 && n === rows.length, some: n > 0 && n < rows.length, none: !rows.length };
  };

  return (
    <Box>
      <Stack direction={{ xs: 'column', sm: 'row' }} gap={1.5} sx={{ mb: 1.5 }}>
        <TextField select size="small" label="Module group" value={group} onChange={(e) => setGroup(e.target.value)} sx={{ minWidth: 180 }}>
          {groups.map((g) => <MenuItem key={g} value={g}>{g}</MenuItem>)}
        </TextField>
        <TextField size="small" label="Search screen" value={q} onChange={(e) => setQ(e.target.value)} sx={{ flex: 1 }}
          InputProps={{ startAdornment: <InputAdornment position="start"><SearchRounded fontSize="small" /></InputAdornment> }} />
      </Stack>
      <TableContainer sx={{ ...wrap, maxHeight: 340 }}>
        <Table size="small" stickyHeader aria-label="Module permissions">
          <TableHead>
            <TableRow>
              <TableCell sx={{ fontWeight: 700 }}>Module</TableCell><TableCell sx={{ fontWeight: 700 }}>Screen</TableCell>
              {ACTIONS.map(([a, label]) => <TableCell key={a} align="center" sx={{ fontWeight: 700 }}>{label}</TableCell>)}
            </TableRow>
            <TableRow>
              <TableCell colSpan={2} sx={{ py: 0, color: 'text.secondary', fontSize: 12 }}>Tick a column to give it to every screen shown</TableCell>
              {ACTIONS.map(([a, label]) => {
                const st = colState(a);
                return (
                  <TableCell key={a} align="center" sx={{ py: 0 }}>
                    {!st.none && <Checkbox size="small" checked={st.all} indeterminate={st.some} onChange={(e) => toggleColumn(a, e.target.checked)} inputProps={{ 'aria-label': `${label} for all shown screens` }} />}
                  </TableCell>
                );
              })}
            </TableRow>
          </TableHead>
          <TableBody>
            {shown.map((m) => (
              <TableRow key={m.key} hover>
                <TableCell sx={{ color: 'text.secondary' }}>{m.group}</TableCell>
                <TableCell sx={{ fontWeight: 600 }}>{m.label}{m.note && <Typography variant="caption" color="text.secondary" sx={{ display: 'block', fontWeight: 400 }}>{m.note}</Typography>}</TableCell>
                {ACTIONS.map(([a, label]) => (
                  <TableCell key={a} align="center" sx={{ py: 0 }}>
                    {m.actions.includes(a) && <Checkbox size="small" checked={has(m.key, a)} onChange={(e) => toggle(m, a, e.target.checked)} inputProps={{ 'aria-label': `${label} ${m.label}` }} />}
                  </TableCell>
                ))}
              </TableRow>
            ))}
            {!shown.length && <TableRow><TableCell colSpan={6} align="center" sx={{ py: 3, color: 'text.secondary' }}>No screens match.</TableCell></TableRow>}
          </TableBody>
        </Table>
      </TableContainer>
    </Box>
  );
}

/* ------------------------------ add / edit staff dialog ------------------------------ */
function StaffDialog({ modules, staff, onClose, onSaved }) {
  const toast = useToast();
  const editing = !!staff;
  const [f, setF] = useState({ name: staff?.name || '', email: staff?.email || '', phone: staff?.phone || '', password: '' });
  const [perms, setPerms] = useState(staff?.permissions || {});
  const [seeAll, setSeeAll] = useState(!!staff?.see_all);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });

  const save = async () => {
    setError('');
    if (!f.name.trim()) return setError('Enter the staff member’s name.');
    if (!editing) {
      if (!EMAIL.test(f.email.trim())) return setError('Enter a valid email address.');
      if (f.password.length < 8) return setError('Set a password of at least 8 characters. Share it with the staff member so they can sign in.');
    }
    setBusy(true);
    try {
      const body = { name: f.name.trim(), phone: f.phone.trim(), permissions: perms, see_all: seeAll };
      const r = editing ? await api.patch(`/users/${staff.id}`, body) : await api.post('/users', { ...body, email: f.email.trim(), password: f.password });
      toast.success(editing ? 'Staff details saved.' : r.data.promoted ? `${f.name.trim()} already had an account and is now staff.` : `${f.name.trim()} was added as staff.`);
      onSaved(r.data);
    } catch (e) { setError(errMsg(e)); } finally { setBusy(false); }
  };

  return (
    <Dialog open onClose={busy ? undefined : onClose} maxWidth="md" fullWidth scroll="paper">
      <DialogTitle>{editing ? `Permissions · ${staff.name}` : 'Add staff'}</DialogTitle>
      <DialogContent dividers>
        {error && <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>}
        <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr' }, gap: 2, mb: 3 }}>
          <TextField label="Full name" value={f.name} onChange={set('name')} required inputProps={{ maxLength: 100 }} autoFocus={!editing} />
          <TextField label="Phone number" value={f.phone} onChange={set('phone')} inputProps={{ maxLength: 20, inputMode: 'tel' }} />
          <TextField label="Email" type="email" value={f.email} onChange={set('email')} required disabled={editing} helperText={editing ? 'The email cannot be changed.' : 'Used to sign in.'} />
          {!editing && <TextField label="Password" value={f.password} onChange={set('password')} required helperText="At least 8 characters. Share it with the staff member." autoComplete="new-password" />}
        </Box>

        <Typography sx={{ fontWeight: 700, mb: 0.5 }}>Module permissions</Typography>
        <Typography variant="body2" color="text.secondary" sx={{ mb: 1.5 }}>A staff member only sees the modules they have <b>View</b> on, and can only change what you tick. Ticking Create, Edit or Delete also gives View.</Typography>
        <PermissionsTable modules={modules} value={perms} onChange={setPerms} />

        <Box sx={{ mt: 2.5, p: 1.5, border: '1px solid', borderColor: 'divider', borderRadius: '10px', bgcolor: '#f8fafc' }}>
          <FormControlLabel control={<Checkbox checked={seeAll} onChange={(e) => setSeeAll(e.target.checked)} />}
            label={<Box><Typography sx={{ fontWeight: 600 }}>Can see everyone’s records</Typography>
              <Typography variant="body2" color="text.secondary">Off (recommended): this person only sees prospects, customers and results they handled themselves. On: they see all records in the modules above.</Typography></Box>} />
        </Box>
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose} disabled={busy}>Cancel</Button>
        <Button variant="contained" onClick={save} disabled={busy}>{busy ? 'Saving…' : editing ? 'Save changes' : 'Add staff'}</Button>
      </DialogActions>
    </Dialog>
  );
}

/* ------------------------------------ small dialogs ------------------------------------ */
function ResetPassword({ staff, onClose }) {
  const toast = useToast();
  const [pw, setPw] = useState(''); const [busy, setBusy] = useState(false); const [error, setError] = useState('');
  const go = async () => {
    if (pw.length < 8) return setError('Password must be at least 8 characters.');
    setBusy(true); setError('');
    try { await api.post(`/users/${staff.id}/reset-password`, { password: pw }); toast.success(`New password set for ${staff.name}.`); onClose(); }
    catch (e) { setError(errMsg(e)); setBusy(false); }
  };
  return (
    <Dialog open onClose={busy ? undefined : onClose} maxWidth="xs" fullWidth>
      <DialogTitle>Reset password · {staff.name}</DialogTitle>
      <DialogContent>
        {error && <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>}
        <TextField autoFocus fullWidth margin="dense" label="New password" value={pw} onChange={(e) => setPw(e.target.value)} helperText="At least 8 characters. Share it with the staff member." autoComplete="new-password" />
      </DialogContent>
      <DialogActions><Button onClick={onClose} disabled={busy}>Cancel</Button><Button variant="contained" onClick={go} disabled={busy}>{busy ? 'Saving…' : 'Set password'}</Button></DialogActions>
    </Dialog>
  );
}

function Activity({ staff, onClose }) {
  const [rows, setRows] = useState(null); const [error, setError] = useState('');
  useEffect(() => { api.get(`/users/${staff.id}/activity`).then((r) => setRows(r.data.data)).catch((e) => setError(errMsg(e))); }, [staff.id]);
  return (
    <Dialog open onClose={onClose} maxWidth="sm" fullWidth scroll="paper">
      <DialogTitle>Activity · {staff.name}</DialogTitle>
      <DialogContent dividers>
        {error && <Alert severity="error">{error}</Alert>}
        {!rows && !error && <Box sx={{ py: 4, textAlign: 'center' }}><CircularProgress size={28} aria-label="Loading" /></Box>}
        {rows && !rows.length && <Typography color="text.secondary" sx={{ py: 2 }}>Nothing recorded yet.</Typography>}
        {rows && rows.length > 0 && (
          <Stack divider={<Box sx={{ borderTop: '1px solid', borderColor: 'divider' }} />}>
            {rows.map((r) => (
              <Stack key={r.id} direction="row" justifyContent="space-between" gap={2} sx={{ py: 1 }}>
                <Typography variant="body2"><b>{ACTIVITY[r.action] || r.action}</b>{r.customer_name && <Box component="span" color="text.secondary"> · {r.customer_name}</Box>}</Typography>
                <Typography variant="caption" color="text.secondary" sx={{ whiteSpace: 'nowrap' }}>{fmtDateTime(r.created_at)}</Typography>
              </Stack>
            ))}
          </Stack>
        )}
      </DialogContent>
      <DialogActions><Button onClick={onClose}>Close</Button></DialogActions>
    </Dialog>
  );
}

/* ------------------------------------------ page ------------------------------------------ */
export default function TeamPage() {
  const { user: me } = useAuth(); const toast = useToast();
  const [rows, setRows] = useState(null); const [modules, setModules] = useState([]); const [error, setError] = useState('');
  const [dialog, setDialog] = useState(null); // { type: 'add' | 'edit' | 'reset' | 'activity' | 'remove', staff }
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    setError('');
    try {
      const [u, c] = await Promise.all([api.get('/users'), api.get('/users/catalog')]);
      setRows(u.data.data); setModules(c.data.modules);
    } catch (e) { setError(errMsg(e)); }
  }, []);
  useEffect(() => { document.title = 'Staff · propertiesExperts'; load(); }, [load]);

  const setActive = async (u, active) => {
    const before = rows; setRows(rows.map((r) => (r.id === u.id ? { ...r, active } : r)));
    try { await api.patch(`/users/${u.id}`, { active }); toast.success(active ? `${u.name} can sign in again.` : `${u.name} was deactivated and signed out.`); }
    catch (e) { setRows(before); toast.error(errMsg(e)); }
  };
  const remove = async () => {
    setBusy(true);
    try { await api.delete(`/users/${dialog.staff.id}`); toast.success(`${dialog.staff.name} no longer has staff access.`); setDialog(null); load(); }
    catch (e) { toast.error(errMsg(e)); setDialog(null); } finally { setBusy(false); }
  };
  const label = (u) => {
    const n = Object.keys(u.permissions || {}).length;
    return n ? `${n} module${n > 1 ? 's' : ''}` : 'No modules';
  };

  return (
    <>
      <Stack direction="row" justifyContent="space-between" alignItems="flex-start" flexWrap="wrap" gap={2} sx={{ mb: 3 }}>
        <Box sx={{ maxWidth: 640 }}>
          <Typography variant="h4" component="h1">Staff & permissions</Typography>
          <Typography color="text.secondary">Add staff with their email and phone, then tick which modules each person may use. Staff only see their own work unless you allow more; administrators see everything.</Typography>
        </Box>
        <Button variant="contained" startIcon={<PersonAddAlt1Outlined />} onClick={() => setDialog({ type: 'add' })} disabled={!modules.length}>Add staff</Button>
      </Stack>

      {error && <Alert severity="error" sx={{ mb: 2 }} action={<Button color="inherit" size="small" onClick={load}>Try again</Button>}>{error}</Alert>}
      {!rows && !error && <Box sx={{ py: 8, textAlign: 'center' }}><CircularProgress aria-label="Loading" /></Box>}
      {rows && (
        <TableContainer sx={wrap}>
          <Table size="small">
            <TableHead><TableRow><TableCell>Name</TableCell><TableCell>Email</TableCell><TableCell>Phone</TableCell><TableCell>Access</TableCell><TableCell>Records</TableCell><TableCell>Active</TableCell><TableCell align="right">Actions</TableCell></TableRow></TableHead>
            <TableBody>
              {rows.map((u) => {
                const admin = u.role === 'admin'; const self = String(u.id) === String(me?.id);
                return (
                  <TableRow key={u.id} hover sx={{ opacity: u.active ? 1 : 0.55 }}>
                    <TableCell sx={{ fontWeight: 600 }}>{u.name}{self && <Chip size="small" variant="outlined" label="You" sx={{ ml: 1 }} />}<Typography variant="caption" color="text.secondary" sx={{ display: 'block', fontWeight: 400 }}>Added {fmtDate(u.created_at)}</Typography></TableCell>
                    <TableCell>{u.email}</TableCell>
                    <TableCell>{u.phone || '–'}</TableCell>
                    <TableCell>{admin ? <Chip size="small" color="primary" label="Administrator" /> : <Chip size="small" variant="outlined" label={label(u)} />}</TableCell>
                    <TableCell>{admin ? 'Everything' : u.see_all ? 'All records' : 'Own only'}</TableCell>
                    <TableCell>{admin ? '–' : <Switch size="small" checked={u.active} onChange={(e) => setActive(u, e.target.checked)} inputProps={{ 'aria-label': `${u.name} is active` }} />}</TableCell>
                    <TableCell align="right" sx={{ whiteSpace: 'nowrap' }}>
                      {!admin && (
                        <>
                          <Tooltip title="Permissions"><IconButton onClick={() => setDialog({ type: 'edit', staff: u })} aria-label={`Permissions for ${u.name}`}><ManageAccountsOutlined fontSize="small" /></IconButton></Tooltip>
                          <Tooltip title="Activity"><IconButton onClick={() => setDialog({ type: 'activity', staff: u })} aria-label={`Activity of ${u.name}`}><HistoryRounded fontSize="small" /></IconButton></Tooltip>
                          <Tooltip title="Reset password"><IconButton onClick={() => setDialog({ type: 'reset', staff: u })} aria-label={`Reset password for ${u.name}`}><LockResetRounded fontSize="small" /></IconButton></Tooltip>
                          <Tooltip title="Remove staff access"><IconButton color="error" onClick={() => setDialog({ type: 'remove', staff: u })} aria-label={`Remove ${u.name}`}><PersonRemoveOutlined fontSize="small" /></IconButton></Tooltip>
                        </>
                      )}
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </TableContainer>
      )}

      {dialog?.type === 'add' && <StaffDialog modules={modules} onClose={() => setDialog(null)} onSaved={() => { setDialog(null); load(); }} />}
      {dialog?.type === 'edit' && <StaffDialog modules={modules} staff={dialog.staff} onClose={() => setDialog(null)} onSaved={() => { setDialog(null); load(); }} />}
      {dialog?.type === 'reset' && <ResetPassword staff={dialog.staff} onClose={() => setDialog(null)} />}
      {dialog?.type === 'activity' && <Activity staff={dialog.staff} onClose={() => setDialog(null)} />}
      <Confirm open={dialog?.type === 'remove'} title="Remove staff access?" busy={busy} confirmLabel="Remove" busyLabel="Removing…"
        text={`${dialog?.staff?.name || 'This person'} will become an ordinary customer account and lose all admin access. Their customers stay assigned to them until you reassign them.`}
        onCancel={() => setDialog(null)} onConfirm={remove} />
    </>
  );
}
