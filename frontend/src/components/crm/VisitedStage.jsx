/*
 * Copyright (c) 2026 PropertyBricks. All Rights Reserved.
 * Proprietary software of Tanmay Nirgude and Sahil Somani. Copying, modification,
 * redistribution, sublicensing or commercial use without written permission is
 * prohibited. See the LICENSE file in the project root.
 */
import { lazy, Suspense, useState } from 'react';
import { Accordion, AccordionDetails, AccordionSummary, Box, Button, Chip, Stack, Typography } from '@mui/material';
import ExpandMoreRounded from '@mui/icons-material/ExpandMoreRounded';
import { fmtDateTime, fmtHM, fmtYMD } from '../../lib/crm';
import { Card, Locked, StageFooter } from './ui';
import { useAuth } from '../../context/AuthContext';
const VisitDialog = lazy(() => import('./VisitDialog'));

const COLOR = { Scheduled: 'info', Completed: 'success', Cancelled: 'default' };
const Field = ({ k, v }) => <Box><Typography variant="caption" color="text.secondary">{k}</Typography><Typography variant="body2" sx={{ whiteSpace: 'pre-wrap', wordBreak: 'break-word' }}>{v || '–'}</Typography></Box>;

export default function VisitedStage({ data, refresh, goTo, currentIndex, onMoveQuotation }) {
  const { customer, visits, conversations } = data;
  const [dlg, setDlg] = useState(null); // { mode, visit }
  const { can } = useAuth();
  if (currentIndex < 1) return <Locked title="Not started yet">Record a conversation, then use “Move to Visited” in the Conversation stage to schedule the site visit.</Locked>;
  const hasCompleted = visits.some((v) => v.status === 'Completed');
  const atThisStage = currentIndex === 1;

  return (
    <Stack spacing={2.5}>
      <Card title={`Site visits (${visits.length})`} action={can('visits', 'create') && <Button size="small" variant="outlined" onClick={() => setDlg({ mode: 'new' })}>Schedule another visit</Button>}>
        {!visits.length && <Typography color="text.secondary" variant="body2">No site visits recorded.</Typography>}
        <Stack spacing={1.5}>
          {visits.map((v) => (
            <Box key={v.id} sx={{ border: '1px solid', borderColor: 'divider', borderRadius: '8px', p: 2 }}>
              <Stack direction="row" justifyContent="space-between" alignItems="flex-start" gap={1} flexWrap="wrap">
                <Box><Typography sx={{ fontWeight: 700 }}>{v.property_title || v.site_location}</Typography>{v.property_title && <Typography variant="body2" color="text.secondary">{v.site_location}</Typography>}</Box>
                <Stack direction="row" gap={1} alignItems="center"><Chip size="small" color={COLOR[v.status]} label={v.status} />{can('visits', 'edit') && <Button size="small" onClick={() => setDlg({ mode: 'edit', visit: v })}>Update / Reschedule</Button>}</Stack>
              </Stack>
              <Box sx={{ display: 'grid', gap: 1.5, mt: 1.5, gridTemplateColumns: { xs: '1fr 1fr', sm: 'repeat(3, 1fr)' } }}>
                <Field k="Scheduled date" v={fmtYMD(v.visit_date)} /><Field k="Scheduled time" v={fmtHM(v.visit_time)} />
                <Field k="Actual visit date" v={v.actual_visit_date && v.actual_visit_date !== v.visit_date ? fmtYMD(v.actual_visit_date) : v.actual_visit_date ? 'As scheduled' : '–'} />
              </Box>
              {(v.feedback || v.notes) && <Box sx={{ display: 'grid', gap: 1.5, mt: 1.5, gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr' } }}><Field k="Customer feedback" v={v.feedback} /><Field k="Visit notes" v={v.notes} /></Box>}
            </Box>
          ))}
        </Stack>
      </Card>

      <Accordion disableGutters elevation={0} sx={{ border: '1px solid', borderColor: 'divider', borderRadius: '10px !important', '&:before': { display: 'none' } }}>
        <AccordionSummary expandIcon={<ExpandMoreRounded />}><Typography sx={{ fontWeight: 600 }}>Previous conversation history ({conversations.length})</Typography></AccordionSummary>
        <AccordionDetails>
          <Stack spacing={1.5}>{conversations.map((cv) => (
            <Box key={cv.id} sx={{ borderLeft: '3px solid', borderColor: 'divider', pl: 1.5 }}>
              <Typography variant="caption" color="text.secondary">{cv.comm_type} · {fmtDateTime(cv.occurred_at)} · {cv.added_by_name || 'unknown'}</Typography>
              <Typography variant="body2" sx={{ whiteSpace: 'pre-wrap', wordBreak: 'break-word' }}>{cv.details}</Typography>
            </Box>))}</Stack>
          <Button size="small" sx={{ mt: 1.5 }} onClick={() => goTo(0)}>Open Conversation stage</Button>
        </AccordionDetails>
      </Accordion>

      <StageFooter prev={{ label: 'Previous: Conversation', onClick: () => goTo(0) }} next={atThisStage && !can('quotations', 'create') ? null : atThisStage
        ? { label: 'Move to Quotation', onClick: onMoveQuotation, disabled: !hasCompleted, hint: hasCompleted ? 'Next you’ll enter the pricing and negotiation details.' : 'Mark a site visit as Completed to continue.' }
        : currentIndex > 1 ? { label: 'Next: Quotation', onClick: () => goTo(2), primary: false } : null} />

      {dlg && <Suspense fallback={null}><VisitDialog mode={dlg.mode} visit={dlg.visit} customer={customer} onClose={() => setDlg(null)} onSaved={async () => { setDlg(null); await refresh(); }} /></Suspense>}
    </Stack>
  );
}
