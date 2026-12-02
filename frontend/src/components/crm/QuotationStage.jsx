/*
 * Copyright (c) 2026 PropertyBricks. All Rights Reserved.
 * Proprietary software of Tanmay Nirgude and Sahil Somani. Copying, modification,
 * redistribution, sublicensing or commercial use without written permission is
 * prohibited. See the LICENSE file in the project root.
 */
import { lazy, Suspense, useState } from 'react';
import { Alert, Box, Button, Chip, Dialog, DialogActions, DialogContent, DialogTitle, Stack, Table, TableBody, TableCell, TableContainer, TableHead, TableRow, TextField, Typography } from '@mui/material';
import { api, errMsg } from '../../lib/api';
import { useToast } from '../../context/ToastContext';
import { fmtDate, fmtDateTime, inr } from '../../lib/crm';
import { Card, Locked, StageFooter } from './ui';
import { useAuth } from '../../context/AuthContext';
import QuotationForm from './QuotationForm';
const QuotationDialog = lazy(() => import('./QuotationDialog'));

const COLOR = { Pending: 'default', Negotiating: 'warning', Accepted: 'success', Rejected: 'error' };

// Emails the quotation as a PDF attachment to the customer (or another address).
function EmailQuote({ quote, customer, onClose }) {
  const toast = useToast();
  const [to, setTo] = useState(customer.email || '');
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const send = async () => {
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(to.trim())) return setError('Enter a valid email address.');
    setBusy(true); setError('');
    try { await api.post(`/crm/quotations/${quote.id}/send`, { to: to.trim(), note: note.trim() }); toast.success(`Quotation sent to ${to.trim()}.`); onClose(true); }
    catch (e) { setError(errMsg(e)); setBusy(false); }
  };
  return (
    <Dialog open onClose={busy ? undefined : () => onClose(false)} maxWidth="sm" fullWidth>
      <DialogTitle>Email quotation #{quote.version}</DialogTitle>
      <DialogContent>
        {error && <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>}
        <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>The quotation is attached as a PDF.</Typography>
        <TextField fullWidth autoFocus margin="dense" type="email" label="Send to" value={to} onChange={(e) => setTo(e.target.value)} />
        <TextField fullWidth margin="dense" multiline minRows={3} label="Message (optional)" value={note} onChange={(e) => setNote(e.target.value)} inputProps={{ maxLength: 1000 }} helperText={`${note.length}/1000`} />
      </DialogContent>
      <DialogActions><Button onClick={() => onClose(false)} disabled={busy}>Cancel</Button><Button variant="contained" onClick={send} disabled={busy}>{busy ? 'Sending…' : 'Send quotation'}</Button></DialogActions>
    </Dialog>
  );
}

export default function QuotationStage({ data, refresh, goTo, currentIndex }) {
  const toast = useToast();
  const { customer, quotations, negotiation } = data;
  const [activeId, setActiveId] = useState(null);
  const [revision, setRevision] = useState(false);
  const [emailing, setEmailing] = useState(false);
  const { can } = useAuth();
  if (currentIndex < 2 || !quotations.length) return <Locked title="Not started yet">Complete a site visit, then use “Move to Quotation” in the Visited stage to record pricing and negotiation.</Locked>;

  const latest = quotations[0];
  const active = quotations.find((q) => q.id === activeId) || latest;
  const versionOf = Object.fromEntries(quotations.map((q) => [q.id, q.version]));
  const download = async () => {
    try {
      const r = await api.get(`/crm/quotations/${active.id}/pdf`, { responseType: 'blob' });
      const url = URL.createObjectURL(r.data);
      const a = Object.assign(document.createElement('a'), { href: url, download: `Quotation-Q-${customer.id}-${active.version}.pdf` });
      document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 5000);
    } catch (e) { toast.error('Could not create the PDF. Please try again.'); }
  };
  const save = async (body) => { await api.patch(`/crm/quotations/${active.id}`, body); toast.success(`Quotation #${active.version} updated.`); await refresh(); };

  return (
    <Stack spacing={2.5}>
      {emailing && <EmailQuote quote={active} customer={customer} onClose={(sent) => { setEmailing(false); if (sent) refresh(); }} />}
      {active.negotiation_status === 'Accepted' && <Alert severity="success">Accepted at <strong>{inr(active.final_agreed_amount)}</strong> (quoted {inr(active.final_quoted)}).</Alert>}
      {active.negotiation_status === 'Rejected' && <Alert severity="error">The customer rejected this quotation. Save a new version to continue negotiating.</Alert>}

      <Card title={<>Quotation #{active.version} <Chip size="small" sx={{ ml: 1 }} label={active.id === latest.id ? 'Latest' : 'Earlier version'} color={active.id === latest.id ? 'primary' : 'default'} /></>}
        action={<Stack direction="row" gap={1} flexWrap="wrap">
          <Button size="small" onClick={download}>Download PDF</Button>
          {can('quotations', 'edit') && <Button size="small" onClick={() => setEmailing(true)}>Email to customer</Button>}
          {can('quotations', 'create') && <Button size="small" variant="outlined" onClick={() => setRevision(true)}>New version</Button>}
        </Stack>}>
        {!can('quotations', 'edit') && <Alert severity="info" sx={{ mb: 2 }}>You can view this quotation but you don’t have permission to edit it.</Alert>}
        <Box component="fieldset" disabled={!can('quotations', 'edit')} sx={{ border: 0, p: 0, m: 0, minWidth: 0 }}>
          <QuotationForm key={`${active.id}:${active.updated_at}`} initial={active} submitLabel="Update quotation" onSubmit={save} />
        </Box>
      </Card>

      <Card title="Quotation history">
        <TableContainer><Table size="small">
          <TableHead><TableRow><TableCell>Version</TableCell><TableCell>Created</TableCell><TableCell align="right">Final quoted</TableCell><TableCell align="right">Customer offer</TableCell><TableCell align="right">Agreed</TableCell><TableCell>Status</TableCell></TableRow></TableHead>
          <TableBody>
            {quotations.map((q) => (
              <TableRow key={q.id} hover selected={q.id === active.id} onClick={() => setActiveId(q.id)} sx={{ cursor: 'pointer' }}>
                <TableCell sx={{ fontWeight: 600 }}>#{q.version}{q.id === latest.id ? ' (latest)' : ''}</TableCell><TableCell>{fmtDate(q.created_at)}</TableCell>
                <TableCell align="right">{inr(q.final_quoted)}</TableCell><TableCell align="right">{inr(q.customer_offer)}</TableCell><TableCell align="right">{inr(q.final_agreed_amount)}</TableCell>
                <TableCell><Chip size="small" color={COLOR[q.negotiation_status]} label={q.negotiation_status} /></TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table></TableContainer>
        {quotations.length > 1 && <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 1 }}>Click a row to view or edit that version.</Typography>}
      </Card>

      <Card title={`Negotiation history (${negotiation.length})`}>
        <Box component="ol" sx={{ listStyle: 'none', m: 0, p: 0, ml: 1.5, borderLeft: '2px solid', borderColor: 'divider' }}>
          {negotiation.map((n) => (
            <Box component="li" key={n.id} sx={{ position: 'relative', pl: 3, pb: 2, '&:last-child': { pb: 0 } }}>
              <Box aria-hidden sx={{ position: 'absolute', left: -7, top: 4, width: 12, height: 12, borderRadius: '50%', bgcolor: '#2563eb', border: '2px solid #fff' }} />
              <Stack direction="row" gap={1} alignItems="center" flexWrap="wrap"><Chip size="small" label={`Quotation #${versionOf[n.quotation_id] ?? '?'}`} /><Chip size="small" color={COLOR[n.negotiation_status]} label={n.negotiation_status} /><Typography variant="caption" color="text.secondary">{n.event === 'created' ? 'Created' : 'Updated'} · {fmtDateTime(n.created_at)} · {n.changed_by_name || 'unknown'}</Typography></Stack>
              <Typography variant="body2" sx={{ mt: 0.5 }}>Quoted {inr(n.final_quoted)} · Offered {inr(n.customer_offer)}{n.final_agreed_amount != null && <> · Agreed <strong>{inr(n.final_agreed_amount)}</strong></>}</Typography>
              {n.notes && <Typography variant="body2" color="text.secondary" sx={{ whiteSpace: 'pre-wrap', wordBreak: 'break-word' }}>{n.notes}</Typography>}
            </Box>
          ))}
        </Box>
      </Card>

      <StageFooter prev={{ label: 'Previous: Visited', onClick: () => goTo(1) }} next={null} />
      {revision && <Suspense fallback={null}><QuotationDialog mode="revision" customer={customer} latest={latest} onClose={() => setRevision(false)} onSaved={async () => { setRevision(false); setActiveId(null); await refresh(); }} /></Suspense>}
    </Stack>
  );
}
