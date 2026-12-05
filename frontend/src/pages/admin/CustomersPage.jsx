/*
 * Copyright (c) 2026 PropertyBricks. All Rights Reserved.
 * Proprietary software of Tanmay Nirgude and Sahil Somani. Copying, modification,
 * redistribution, sublicensing or commercial use without written permission is
 * prohibited. See the LICENSE file in the project root.
 */
import { lazy, Suspense, useCallback, useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Alert, Box, Button, Chip, CircularProgress, InputAdornment, Link as MuiLink, Pagination, Stack, Table, TableBody, TableCell, TableContainer, TableHead, TableRow, TextField, Typography } from '@mui/material';
import SearchRounded from '@mui/icons-material/SearchRounded';
import { useAuth } from '../../context/AuthContext';
import { api, errMsg } from '../../lib/api';
import { STAGES, fmtDate, stageLabel } from '../../lib/crm';
const CustomerProfile = lazy(() => import('../../components/crm/CustomerProfile')); // the whole customer workspace downloads only when a customer is opened

const wrap = { border: '1px solid', borderColor: 'divider', borderRadius: '10px', bgcolor: 'white' };
export const STAGE_COLOR = { conversation: 'default', visited: 'info', quotation: 'success' };

export default function CustomersPage() {
  const { isAdmin } = useAuth();
  const [sp, setSp] = useSearchParams();
  const openId = sp.get('open');
  const [q, setQ] = useState(''); const [dq, setDq] = useState(''); const [stage, setStage] = useState(''); const [page, setPage] = useState(1);
  const [res, setRes] = useState(null); const [error, setError] = useState(''); const [loading, setLoading] = useState(true);
  const seq = useRef(0);
  useEffect(() => { document.title = 'Customers · propertiesExperts CRM'; }, []);
  useEffect(() => { const t = setTimeout(() => { setDq(q.trim()); setPage(1); }, 300); return () => clearTimeout(t); }, [q]);

  const load = useCallback(async () => {
    const mine = ++seq.current; setLoading(true);
    try { const { data } = await api.get('/crm/customers', { params: { q: dq, stage, page, limit: 15 } }); if (mine === seq.current) { setRes(data); setError(''); } }
    catch (e) { if (mine === seq.current) setError(errMsg(e)); }
    finally { if (mine === seq.current) setLoading(false); }
  }, [dq, stage, page]);
  useEffect(() => { load(); }, [load]);

  const open = (id) => setSp({ open: String(id) });
  const close = () => setSp({}, { replace: true });

  return (
    <>
      <Box sx={{ mb: 3 }}><Typography variant="h4" component="h1">Customers</Typography><Typography color="text.secondary">Converted prospects. Open a customer to manage their conversations, site visits and quotations.</Typography></Box>
      <Stack direction={{ xs: 'column', md: 'row' }} gap={2} sx={{ mb: 2 }} alignItems={{ md: 'center' }}>
        <TextField size="small" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search name, phone, email or property" sx={{ flex: 1, maxWidth: { md: 380 }, bgcolor: 'white' }} inputProps={{ 'aria-label': 'Search customers' }}
          InputProps={{ startAdornment: <InputAdornment position="start"><SearchRounded fontSize="small" /></InputAdornment> }} />
        <Stack direction="row" gap={1} flexWrap="wrap">
          {[['', 'All stages'], ...STAGES.map((s) => [s.id, s.label])].map(([v, l]) => <Chip key={v || 'all'} label={l} clickable color={stage === v ? 'primary' : 'default'} variant={stage === v ? 'filled' : 'outlined'} onClick={() => { setStage(v); setPage(1); }} />)}
        </Stack>
      </Stack>
      {error && <Alert severity="error" sx={{ mb: 2 }} action={<Button color="inherit" size="small" onClick={load}>Try again</Button>}>{error}</Alert>}
      <TableContainer sx={{ ...wrap, opacity: loading && res ? 0.6 : 1, transition: 'opacity .2s' }}>
        <Table size="small" aria-busy={loading}>
          <TableHead><TableRow><TableCell>Customer Name</TableCell><TableCell>Phone Number</TableCell><TableCell>Email</TableCell><TableCell>Property Interested In</TableCell><TableCell>Current Stage</TableCell>{isAdmin && <TableCell>Assigned To</TableCell>}<TableCell>Converted</TableCell><TableCell align="right">Action</TableCell></TableRow></TableHead>
          <TableBody>
            {res?.data.map((c) => (
              <TableRow key={c.id} hover onClick={() => open(c.id)} sx={{ cursor: 'pointer' }}>
                <TableCell><MuiLink component="button" type="button" underline="hover" color="inherit" onClick={(e) => { e.stopPropagation(); open(c.id); }} sx={{ fontWeight: 600, textAlign: 'left' }}>{c.name}</MuiLink></TableCell>
                <TableCell sx={{ whiteSpace: 'nowrap' }}>{c.phone || '–'}</TableCell><TableCell>{c.email || '–'}</TableCell><TableCell>{c.property_title || '–'}</TableCell>
                <TableCell><Chip size="small" color={STAGE_COLOR[c.stage]} label={stageLabel(c.stage)} /></TableCell>
                {isAdmin && <TableCell>{c.assigned_name || '–'}</TableCell>}
                <TableCell sx={{ whiteSpace: 'nowrap' }}>{fmtDate(c.converted_at)}</TableCell>
                <TableCell align="right"><Button size="small" variant="outlined" onClick={(e) => { e.stopPropagation(); open(c.id); }}>View profile</Button></TableCell>
              </TableRow>
            ))}
            {res && !res.data.length && <TableRow><TableCell colSpan={isAdmin ? 8 : 7} align="center" sx={{ py: 6, color: 'text.secondary' }}>{dq || stage ? 'No customers match your filters.' : 'No customers yet. Convert a prospect to start.'}</TableCell></TableRow>}
            {!res && loading && <TableRow><TableCell colSpan={isAdmin ? 8 : 7} align="center" sx={{ py: 6 }}><CircularProgress size={28} aria-label="Loading customers" /></TableCell></TableRow>}
          </TableBody>
        </Table>
      </TableContainer>
      {res && res.pages > 1 && <Stack direction="row" justifyContent="space-between" alignItems="center" sx={{ mt: 2 }}><Typography variant="body2" color="text.secondary">{res.total} customers</Typography><Pagination count={res.pages} page={page} onChange={(_, v) => setPage(v)} color="primary" /></Stack>}
      {openId && /^\d+$/.test(openId) && <Suspense fallback={null}><CustomerProfile customerId={openId} onClose={close} onChanged={load} /></Suspense>}
    </>
  );
}
