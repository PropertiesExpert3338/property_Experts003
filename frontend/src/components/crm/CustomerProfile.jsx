/*
 * Copyright (c) 2026 PropertyBricks. All Rights Reserved.
 * Proprietary software of Tanmay Nirgude and Sahil Somani. Copying, modification,
 * redistribution, sublicensing or commercial use without written permission is
 * prohibited. See the LICENSE file in the project root.
 */
import { lazy, Suspense, useCallback, useEffect, useState } from 'react';
import { Accordion, AccordionDetails, AccordionSummary, Alert, Box, Button, Chip, CircularProgress, Dialog, DialogContent, IconButton, MenuItem, Select, Stack, Typography, useMediaQuery } from '@mui/material';
import CloseRounded from '@mui/icons-material/CloseRounded';
import ExpandMoreRounded from '@mui/icons-material/ExpandMoreRounded';
import { api, errMsg } from '../../lib/api';
import { useToast } from '../../context/ToastContext';
import { useAuth } from '../../context/AuthContext';
import { STAGES, fmtDate, fmtDateTime, pad, stageIndex, stageLabel } from '../../lib/crm';
import CrmStepper from './CrmStepper';
import ConversationStage from './ConversationStage';
import VisitedStage from './VisitedStage';
import QuotationStage from './QuotationStage';
const VisitDialog = lazy(() => import('./VisitDialog'));         // dialogs download only when they are opened
const QuotationDialog = lazy(() => import('./QuotationDialog'));

const Info = ({ k, children }) => <Box sx={{ minWidth: 0 }}><Typography variant="caption" color="text.secondary">{k}</Typography><Typography sx={{ wordBreak: 'break-word', fontWeight: 500 }}>{children || '–'}</Typography></Box>;

function describe(a) {
  const d = a.details || {};
  switch (a.action) {
    case 'prospect.created': return `Prospect created from a ${d.source === 'contact' ? 'contact form' : 'property enquiry'}${d.property ? ` (${d.property})` : ''}`;
    case 'prospect.enquiry_added': return `Another enquiry received${d.property ? ` about ${d.property}` : ''}`;
    case 'prospect.converted': return 'Converted from prospect to customer';
    case 'customer.created': return 'Customer record created at the Conversation stage';
    case 'customer.updated': return 'Requirements / interest level updated';
    case 'conversation.added': return `${d.type} conversation added`;
    case 'visit.created': return `Site visit ${d.status?.toLowerCase()} for ${d.date} ${d.time}`;
    case 'visit.updated': return `Site visit updated (${d.status})`;
    case 'visit.rescheduled': return `Site visit rescheduled from ${d.from} to ${d.to}`;
    case 'quotation.created': return `Quotation #${d.version} created (${d.status})`;
    case 'quotation.updated': return `Quotation #${d.version} updated (${d.status})`;
    case 'stage.changed': return `Moved from ${stageLabel(d.from)} to ${stageLabel(d.to)}${d.automatic ? ' (automatic)' : ''}`;
    case 'quotation.emailed': return `Quotation #${d.version} emailed to ${d.to}`;
    case 'customer.assigned': return `Assigned to ${d.to}`;
    default: return a.action;
  }
}

export default function CustomerProfile({ customerId, onClose, onChanged }) {
  const toast = useToast();
  const { isAdmin } = useAuth();
  const [staff, setStaff] = useState(null);       // administrators can reassign the customer
  const full = useMediaQuery((t) => t.breakpoints.down('md'));
  const [data, setData] = useState(null); const [error, setError] = useState('');
  const [selected, setSelected] = useState(0);         // the stage being viewed
  const [dlg, setDlg] = useState(null);                // 'visit' | 'quotation'

  const load = useCallback(async () => { const { data: d } = await api.get(`/crm/customers/${customerId}`); setData(d); return d; }, [customerId]);
  useEffect(() => { load().then((d) => setSelected(stageIndex(d.customer.stage))).catch((e) => setError(errMsg(e))); }, [load]);

  // Reload from the database; optionally jump the view to the customer's (new) real stage.
  const refresh = useCallback(async (toCurrent = false) => {
    try { const d = await load(); onChanged?.(); if (toCurrent) setSelected(stageIndex(d.customer.stage)); } catch (e) { toast.error(errMsg(e)); }
  }, [load, onChanged, toast]);

  useEffect(() => { if (isAdmin) api.get('/users/assignable').then((r) => setStaff(r.data.data)).catch(() => {}); }, [isAdmin]);
  const reassign = async (id) => {
    try { await api.patch(`/crm/customers/${customerId}/assign`, { staff_id: id }); toast.success('Customer reassigned.'); await refresh(); }
    catch (e) { toast.error(errMsg(e)); }
  };

  const c = data?.customer;
  const current = c ? stageIndex(c.stage) : 0;                 // real pipeline stage, from the database
  const common = { data, refresh, goTo: setSelected, currentIndex: current };

  return (
    <Dialog open onClose={onClose} fullWidth maxWidth="md" fullScreen={full} scroll="paper" aria-labelledby="customer-title">
      <Stack direction="row" alignItems="flex-start" justifyContent="space-between" gap={2} sx={{ px: { xs: 2, sm: 3 }, pt: 2.5, pb: 1.5 }}>
        <Box sx={{ minWidth: 0 }}>
          <Typography id="customer-title" variant="h5" component="h2" sx={{ fontFamily: 'inherit', fontWeight: 700 }}>{c ? c.name : 'Customer'}</Typography>
          {c && <Typography variant="caption" color="text.secondary">Customer C-{pad(c.id)}</Typography>}
        </Box>
        <IconButton onClick={onClose} aria-label="Close" edge="end"><CloseRounded /></IconButton>
      </Stack>
      <DialogContent dividers sx={{ px: { xs: 2, sm: 3 }, bgcolor: '#f7f8fb' }}>
        {error && <Alert severity="error">{error}</Alert>}
        {!data && !error && <Box sx={{ py: 10, textAlign: 'center' }}><CircularProgress aria-label="Loading customer" /></Box>}
        {data && (
          <>
            <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: { xs: '1fr 1fr', sm: 'repeat(3, 1fr)' }, bgcolor: 'white', border: '1px solid', borderColor: 'divider', borderRadius: '10px', p: 2.5 }}>
              <Info k="Phone">{c.phone && <a href={`tel:${c.phone}`}>{c.phone}</a>}</Info>
              <Info k="Email">{c.email && <a href={`mailto:${c.email}`}>{c.email}</a>}</Info>
              <Info k="Interested property">{c.property_title}</Info>
              <Info k="Converted on">{fmtDate(c.converted_at)}</Info>
              <Info k="Current stage"><Chip size="small" color="primary" label={stageLabel(c.stage)} /></Info>
              <Info k="Interest level">{c.interest_level && <span style={{ textTransform: 'capitalize' }}>{c.interest_level}</span>}</Info>
              <Box sx={{ minWidth: 0 }}>
                <Typography variant="caption" color="text.secondary">Assigned to</Typography>
                {isAdmin && staff ? (
                  <Select size="small" fullWidth displayEmpty value={staff.some((s) => String(s.id) === String(c.assigned_to)) ? String(c.assigned_to) : ''} onChange={(e) => reassign(e.target.value)} inputProps={{ 'aria-label': 'Assigned to' }}>
                    {!staff.some((s) => String(s.id) === String(c.assigned_to)) && <MenuItem value="" disabled>{c.assigned_name || 'Unassigned'}</MenuItem>}
                    {staff.map((s) => <MenuItem key={s.id} value={String(s.id)}>{s.name}{s.role === 'admin' ? ' (admin)' : ''}</MenuItem>)}
                  </Select>
                ) : <Typography sx={{ fontWeight: 500 }}>{c.assigned_name || '–'}</Typography>}
              </Box>
            </Box>

            <Box sx={{ bgcolor: 'white', border: '1px solid', borderColor: 'divider', borderRadius: '10px', px: { xs: 1, sm: 4 }, py: 2.5, my: 2.5 }}>
              <CrmStepper steps={STAGES} current={current} selected={selected} onSelect={setSelected} />
              {selected !== current && <Typography variant="caption" color="text.secondary" sx={{ display: 'block', textAlign: 'center', mt: 1.5 }}>You’re viewing {STAGES[selected].label}. The customer’s stage is still {stageLabel(c.stage)}.</Typography>}
            </Box>

            <Box key={selected} role="region" aria-label={`${STAGES[selected].label} stage`} sx={{ '@keyframes stageIn': { from: { opacity: 0, transform: 'translateY(8px)' }, to: { opacity: 1, transform: 'none' } }, animation: 'stageIn .28s ease', '@media (prefers-reduced-motion: reduce)': { animation: 'none' } }}>
              {selected === 0 && <ConversationStage {...common} onMoveVisited={() => setDlg('visit')} />}
              {selected === 1 && <VisitedStage {...common} onMoveQuotation={() => setDlg('quotation')} />}
              {selected === 2 && <QuotationStage {...common} />}
            </Box>

            <Accordion disableGutters elevation={0} sx={{ mt: 2.5, border: '1px solid', borderColor: 'divider', borderRadius: '10px !important', '&:before': { display: 'none' } }}>
              <AccordionSummary expandIcon={<ExpandMoreRounded />}><Typography sx={{ fontWeight: 600 }}>Activity log ({data.activity.length})</Typography></AccordionSummary>
              <AccordionDetails>
                <Stack spacing={1}>{data.activity.map((a) => (
                  <Box key={a.id}><Typography variant="body2">{describe(a)}</Typography><Typography variant="caption" color="text.secondary">{fmtDateTime(a.created_at)} · {a.actor_name || 'System'}</Typography></Box>))}</Stack>
              </AccordionDetails>
            </Accordion>
          </>
        )}
      </DialogContent>
      {dlg === 'visit' && <Suspense fallback={null}><VisitDialog mode="move" customer={c} onClose={() => setDlg(null)} onSaved={async () => { setDlg(null); await refresh(true); }} /></Suspense>}
      {dlg === 'quotation' && <Suspense fallback={null}><QuotationDialog mode="move" customer={c} onClose={() => setDlg(null)} onSaved={async () => { setDlg(null); await refresh(true); }} /></Suspense>}
    </Dialog>
  );
}
