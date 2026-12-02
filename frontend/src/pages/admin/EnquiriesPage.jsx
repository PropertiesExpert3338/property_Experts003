/*
 * Copyright (c) 2026 PropertyBricks. All Rights Reserved.
 * Proprietary software of Tanmay Nirgude and Sahil Somani. Copying, modification,
 * redistribution, sublicensing or commercial use without written permission is
 * prohibited. See the LICENSE file in the project root.
 */
import { useState } from 'react';
import { Alert, Box, Button, Chip, CircularProgress, IconButton, MenuItem, Select, Stack, Table, TableBody, TableCell, TableContainer, TableHead, TableRow, Typography } from '@mui/material';
import DeleteOutline from '@mui/icons-material/DeleteOutline';
import { api, errMsg } from '../../lib/api';
import { usePaged } from '../../lib/usePaged';
import Confirm from '../../components/ConfirmDialog';
import { useAuth } from '../../context/AuthContext';

const when = (d) => new Date(d).toLocaleString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit' });
const wrap = { border: '1px solid', borderColor: 'divider', borderRadius: '10px', bgcolor: 'white' };

export default function EnquiriesPage() {
  const { can } = useAuth();
  // 25 enquiries at a time; older ones load on request.
  const { items: rows, total, loading, loadingMore, error: loadError, hasMore, loadMore, reload: load, setItems } = usePaged('/enquiries', {}, { pageSize: 25 });
  const [actionError, setError] = useState('');
  const error = actionError || loadError;
  const [target, setTarget] = useState(null);
  const [busy, setBusy] = useState(false);
  const setStatus = async (id, status) => {
    const before = rows;
    setItems(rows.map((r) => (r.id === id ? { ...r, status } : r)));
    try { await api.patch(`/enquiries/${id}`, { status }); } catch (e) { setItems(before); setError(errMsg(e)); }
  };
  const remove = async () => {
    setBusy(true);
    try { await api.delete(`/enquiries/${target.id}`); setItems(rows.filter((r) => r.id !== target.id)); setTarget(null); } catch (e) { setError(errMsg(e)); setTarget(null); } finally { setBusy(false); }
  };
  if (loading && !rows.length) return <Box sx={{ py: 8, textAlign: 'center' }}><CircularProgress aria-label="Loading" /></Box>;
  return (
    <>
      <Box sx={{ mb: 3 }}><Typography variant="h4" component="h1">Enquiries</Typography><Typography color="text.secondary">Every form submission as it arrived. The CRM groups repeat enquiries from the same person into one prospect.</Typography></Box>
      {error && <Alert severity="error" sx={{ mb: 2 }} action={<Button color="inherit" size="small" onClick={load}>Reload</Button>}>{error}</Alert>}
      {rows && (
        <>
        <TableContainer sx={wrap}>
          <Table size="small">
            <TableHead><TableRow><TableCell>Received</TableCell><TableCell>From</TableCell><TableCell>Contact</TableCell><TableCell>About</TableCell><TableCell>Message</TableCell><TableCell>Status</TableCell><TableCell /></TableRow></TableHead>
            <TableBody>
              {rows.map((r) => (
                <TableRow key={r.id} hover>
                  <TableCell sx={{ whiteSpace: 'nowrap' }}>{when(r.created_at)}</TableCell>
                  <TableCell sx={{ fontWeight: 600 }}>{r.name}{r.user_id && <Chip size="small" variant="outlined" label="Account" sx={{ ml: 1 }} />}{r.email_status === 'failed' && <Chip size="small" color="warning" label="Email not sent" sx={{ ml: 1 }} />}</TableCell>
                  <TableCell>{r.phone && <div>{r.phone}</div>}{r.email && <div>{r.email}</div>}{r.location && <div style={{ opacity: 0.7 }}>{r.location}</div>}</TableCell>
                  <TableCell>{r.property_title || <Typography component="span" variant="body2" color="text.secondary">{r.source === 'contact' ? 'Contact form' : 'Removed property'}</Typography>}</TableCell>
                  <TableCell sx={{ maxWidth: 260, whiteSpace: 'pre-wrap', wordBreak: 'break-word' }}>{r.message || '–'}</TableCell>
                  <TableCell><Select size="small" disabled={!can('enquiries', 'edit')} value={r.status} onChange={(e) => setStatus(r.id, e.target.value)} inputProps={{ 'aria-label': `Status for ${r.name}` }}><MenuItem value="new">New</MenuItem><MenuItem value="contacted">Contacted</MenuItem><MenuItem value="closed">Closed</MenuItem></Select></TableCell>
                  <TableCell>{can('enquiries', 'delete') && <IconButton color="error" onClick={() => setTarget(r)} aria-label={`Delete enquiry from ${r.name}`}><DeleteOutline fontSize="small" /></IconButton>}</TableCell>
                </TableRow>
              ))}
              {!rows.length && <TableRow><TableCell colSpan={7} align="center" sx={{ py: 5, color: 'text.secondary' }}>No enquiries yet.</TableCell></TableRow>}
            </TableBody>
          </Table>
        </TableContainer>
          <Stack direction="row" alignItems="center" justifyContent="space-between" sx={{ mt: 2 }}>
            <Typography variant="body2" color="text.secondary">Showing {rows.length} of {total}</Typography>
            {hasMore && <Button onClick={loadMore} disabled={loadingMore}>{loadingMore ? 'Loading…' : 'Load older enquiries'}</Button>}
          </Stack>
        </>
      )}
      <Confirm open={!!target} busy={busy} title="Delete this enquiry?" text={`The enquiry from ${target?.name} will be permanently removed.`} onCancel={() => setTarget(null)} onConfirm={remove} />
    </>
  );
}
