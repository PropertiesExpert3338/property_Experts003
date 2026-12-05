/*
 * Copyright (c) 2026 PropertyBricks. All Rights Reserved.
 * Proprietary software of Tanmay Nirgude and Sahil Somani. Copying, modification,
 * redistribution, sublicensing or commercial use without written permission is
 * prohibited. See the LICENSE file in the project root.
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Alert, Box, Button, Chip, CircularProgress, Dialog, DialogActions, DialogContent, DialogTitle, InputAdornment, Link as MuiLink, Pagination, Stack, Table, TableBody, TableCell, TableContainer, TableHead, TableRow, TextField, Typography, useMediaQuery } from '@mui/material';
import SearchRounded from '@mui/icons-material/SearchRounded';
import PersonAddAlt1Outlined from '@mui/icons-material/PersonAddAlt1Outlined';
import { useAuth } from '../../context/AuthContext';
import { api, errMsg } from '../../lib/api';
import { useToast } from '../../context/ToastContext';
import Confirm from '../../components/ConfirmDialog';
import { fmtDateTime, pad } from '../../lib/crm';

const wrap = { border: '1px solid', borderColor: 'divider', borderRadius: '10px', bgcolor: 'white' };
const FILTERS = [['new', 'New'], ['converted', 'Converted'], ['all', 'All']];

function Detail({ k, v }) {
  return <Box><Typography variant="caption" color="text.secondary">{k}</Typography><Typography sx={{ wordBreak: 'break-word' }}>{v || '–'}</Typography></Box>;
}

function ProspectDialog({ id, onClose, onConvert, onOpenCustomer }) {
  const { can } = useAuth();
  const [d, setD] = useState(null);
  const [err, setErr] = useState('');
  const full = useMediaQuery((t) => t.breakpoints.down('sm'));
  useEffect(() => { api.get(`/crm/prospects/${id}`).then((r) => setD(r.data)).catch((e) => setErr(errMsg(e))); }, [id]);
  const p = d?.prospect;
  return (
    <Dialog open onClose={onClose} fullWidth maxWidth="sm" fullScreen={full}>
      <DialogTitle>{p ? p.name : 'Prospect'}{p && <Chip size="small" sx={{ ml: 1.5 }} color={p.status === 'converted' ? 'success' : 'default'} label={p.status === 'converted' ? 'Converted' : 'New'} />}</DialogTitle>
      <DialogContent dividers>
        {err && <Alert severity="error">{err}</Alert>}
        {!d && !err && <Box sx={{ py: 6, textAlign: 'center' }}><CircularProgress aria-label="Loading" /></Box>}
        {p && (
          <>
            <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: { xs: '1fr 1fr', sm: '1fr 1fr 1fr' } }}>
              <Detail k="Prospect ID" v={`P-${pad(p.id)}`} /><Detail k="Phone" v={p.phone} /><Detail k="Email" v={p.email} />
              <Detail k="Enquired property" v={p.property_title} /><Detail k="Source" v={p.source === 'contact' ? 'Contact form' : 'Property enquiry'} /><Detail k="Created" v={fmtDateTime(p.created_at)} />
            </Box>
            <Typography sx={{ fontWeight: 600, mt: 3, mb: 1 }}>Enquiry history ({d.enquiries.length})</Typography>
            <Stack spacing={1.25}>
              {d.enquiries.map((e) => (
                <Box key={e.id} sx={{ border: '1px solid', borderColor: 'divider', borderRadius: '8px', p: 1.5 }}>
                  <Stack direction="row" justifyContent="space-between" gap={1} flexWrap="wrap"><Typography variant="body2" sx={{ fontWeight: 600 }}>{e.property_title || (e.source === 'contact' ? 'Contact form' : 'Removed property')}</Typography><Typography variant="caption" color="text.secondary">{fmtDateTime(e.created_at)}</Typography></Stack>
                  {e.message && <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5, whiteSpace: 'pre-wrap' }}>{e.message}</Typography>}
                </Box>
              ))}
            </Stack>
          </>
        )}
      </DialogContent>
      <DialogActions sx={{ p: 2 }}>
        <Button onClick={onClose}>Close</Button>
        {p?.status === 'new' && can('prospects', 'edit') && <Button variant="contained" startIcon={<PersonAddAlt1Outlined />} onClick={() => onConvert(p)}>Convert to Customer</Button>}
        {p?.status === 'converted' && p.customer_id && <Button variant="contained" onClick={() => onOpenCustomer(p.customer_id)}>Open customer</Button>}
      </DialogActions>
    </Dialog>
  );
}

export default function ProspectsPage() {
  const { can } = useAuth();
  const toast = useToast(); const nav = useNavigate();
  const [q, setQ] = useState(''); const [dq, setDq] = useState('');
  const [status, setStatus] = useState('new'); const [page, setPage] = useState(1);
  const [res, setRes] = useState(null); const [error, setError] = useState(''); const [loading, setLoading] = useState(true);
  const [openId, setOpenId] = useState(null); const [confirm, setConfirm] = useState(null); const [busy, setBusy] = useState(false);
  const seq = useRef(0);
  useEffect(() => { document.title = 'Prospects · propertiesExperts CRM'; }, []);
  useEffect(() => { const t = setTimeout(() => { setDq(q.trim()); setPage(1); }, 300); return () => clearTimeout(t); }, [q]);

  const load = useCallback(async () => {
    const mine = ++seq.current; setLoading(true);
    try { const { data } = await api.get('/crm/prospects', { params: { q: dq, status, page, limit: 15 } }); if (mine === seq.current) { setRes(data); setError(''); } }
    catch (e) { if (mine === seq.current) setError(errMsg(e)); }
    finally { if (mine === seq.current) setLoading(false); }
  }, [dq, status, page]);
  useEffect(() => { load(); }, [load]);

  const convert = async () => {
    setBusy(true);
    try {
      const { data } = await api.post(`/crm/prospects/${confirm.id}/convert`);
      toast.success(`${confirm.name} is now a customer.`, { label: 'Open customer', onClick: () => nav(`/admin/crm/customers?open=${data.customer_id}`) });
      setConfirm(null); setOpenId(null); load();
    } catch (e) { toast.error(errMsg(e)); setConfirm(null); load(); } finally { setBusy(false); }
  };

  return (
    <>
      <Box sx={{ mb: 3 }}><Typography variant="h4" component="h1">Prospects</Typography><Typography color="text.secondary">Everyone who sent an enquiry through the website. New enquiries appear here automatically.</Typography></Box>
      <Stack direction={{ xs: 'column', sm: 'row' }} gap={2} sx={{ mb: 2 }} alignItems={{ sm: 'center' }}>
        <TextField size="small" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search name, phone or email" sx={{ flex: 1, maxWidth: { sm: 380 }, bgcolor: 'white' }} inputProps={{ 'aria-label': 'Search prospects' }}
          InputProps={{ startAdornment: <InputAdornment position="start"><SearchRounded fontSize="small" /></InputAdornment> }} />
        <Stack direction="row" gap={1}>{FILTERS.map(([v, l]) => <Chip key={v} label={l} clickable color={status === v ? 'primary' : 'default'} variant={status === v ? 'filled' : 'outlined'} onClick={() => { setStatus(v); setPage(1); }} />)}</Stack>
      </Stack>
      {error && <Alert severity="error" sx={{ mb: 2 }} action={<Button color="inherit" size="small" onClick={load}>Try again</Button>}>{error}</Alert>}
      <TableContainer sx={{ ...wrap, opacity: loading && res ? 0.6 : 1, transition: 'opacity .2s' }}>
        <Table size="small" aria-busy={loading}>
          <TableHead><TableRow><TableCell>Prospect Name</TableCell><TableCell>Phone Number</TableCell><TableCell>Email</TableCell><TableCell>Enquired Property</TableCell><TableCell>Enquiry Date</TableCell><TableCell align="right">Action</TableCell></TableRow></TableHead>
          <TableBody>
            {res?.data.map((p) => (
              <TableRow key={p.id} hover onClick={() => setOpenId(p.id)} sx={{ cursor: 'pointer' }}>
                <TableCell sx={{ fontWeight: 600 }}>
                  <MuiLink component="button" type="button" underline="hover" color="inherit" onClick={(e) => { e.stopPropagation(); setOpenId(p.id); }} sx={{ fontWeight: 600, textAlign: 'left' }}>{p.name}</MuiLink>
                  {p.enquiry_count > 1 && <Chip size="small" variant="outlined" label={`${p.enquiry_count} enquiries`} sx={{ ml: 1 }} />}
                </TableCell>
                <TableCell sx={{ whiteSpace: 'nowrap' }}>{p.phone || '–'}</TableCell><TableCell>{p.email || '–'}</TableCell>
                <TableCell>{p.property_title || <Typography component="span" variant="body2" color="text.secondary">{p.source === 'contact' ? 'Contact form' : '–'}</Typography>}</TableCell>
                <TableCell sx={{ whiteSpace: 'nowrap' }}>{fmtDateTime(p.last_enquiry_at)}</TableCell>
                <TableCell align="right" sx={{ whiteSpace: 'nowrap' }}>
                  {p.status === 'new' ? (can('prospects', 'edit') ? <Button size="small" variant="contained" onClick={(e) => { e.stopPropagation(); setConfirm(p); }}>Convert to Customer</Button> : <Chip size="small" label="New" />) : <Chip size="small" color="success" label="Converted" />}
                </TableCell>
              </TableRow>
            ))}
            {res && !res.data.length && <TableRow><TableCell colSpan={6} align="center" sx={{ py: 6, color: 'text.secondary' }}>{dq ? 'No prospects match your search.' : status === 'new' ? 'No new prospects. Enquiries from the website will show up here.' : 'Nothing to show.'}</TableCell></TableRow>}
            {!res && loading && <TableRow><TableCell colSpan={6} align="center" sx={{ py: 6 }}><CircularProgress size={28} aria-label="Loading prospects" /></TableCell></TableRow>}
          </TableBody>
        </Table>
      </TableContainer>
      {res && res.pages > 1 && <Stack direction="row" justifyContent="space-between" alignItems="center" sx={{ mt: 2 }}><Typography variant="body2" color="text.secondary">{res.total} prospects</Typography><Pagination count={res.pages} page={page} onChange={(_, v) => setPage(v)} color="primary" /></Stack>}
      {openId && <ProspectDialog id={openId} onClose={() => setOpenId(null)} onConvert={setConfirm} onOpenCustomer={(cid) => nav(`/admin/crm/customers?open=${cid}`)} />}
      <Confirm open={!!confirm} busy={busy} color="primary" confirmLabel="Convert to Customer" busyLabel="Converting…" title="Convert to customer?"
        text={`${confirm?.name} will move to CRM → Customers and start at the Conversation stage. Their details and enquiry history are kept.`} onCancel={() => setConfirm(null)} onConfirm={convert} />
    </>
  );
}
