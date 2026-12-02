/*
 * Copyright (c) 2026 PropertyBricks. All Rights Reserved.
 * Proprietary software of Tanmay Nirgude and Sahil Somani. Copying, modification,
 * redistribution, sublicensing or commercial use without written permission is
 * prohibited. See the LICENSE file in the project root.
 */
import { useState } from 'react';
import { Accordion, AccordionDetails, AccordionSummary, Alert, Box, Button, Chip, MenuItem, Stack, TextField, ToggleButton, ToggleButtonGroup, Typography } from '@mui/material';
import ExpandMoreRounded from '@mui/icons-material/ExpandMoreRounded';
import PhoneOutlined from '@mui/icons-material/PhoneOutlined';
import ChatBubbleOutline from '@mui/icons-material/ChatBubbleOutline';
import EmailOutlined from '@mui/icons-material/EmailOutlined';
import EventOutlined from '@mui/icons-material/EventOutlined';
import StickyNote2Outlined from '@mui/icons-material/StickyNote2Outlined';
import MoreHorizRounded from '@mui/icons-material/MoreHorizRounded';
import { api, errMsg } from '../../lib/api';
import { useToast } from '../../context/ToastContext';
import { fmtDate, fmtDateTime, fmtYMD, toLocalInput } from '../../lib/crm';
import { Card, StageFooter } from './ui';
import { useAuth } from '../../context/AuthContext';

const TYPES = ['Call', 'WhatsApp', 'Email', 'Meeting', 'Note', 'Other'];
const ICON = { Call: PhoneOutlined, WhatsApp: ChatBubbleOutline, Email: EmailOutlined, Meeting: EventOutlined, Note: StickyNote2Outlined, Other: MoreHorizRounded };
const BLANK = () => ({ comm_type: 'Call', occurred_at: toLocalInput(), details: '', follow_up_date: '' });

export default function ConversationStage({ data, refresh, goTo, currentIndex, onMoveVisited }) {
  const toast = useToast();
  const { can } = useAuth();
  const { customer: c, conversations, enquiries } = data;
  const [f, setF] = useState(BLANK); const [err, setErr] = useState(''); const [busy, setBusy] = useState(false);
  const [oldestFirst, setOldestFirst] = useState(true);
  const [interest, setInterest] = useState(c.interest_level); const [reqs, setReqs] = useState(c.requirements || ''); const [savingReq, setSavingReq] = useState(false);
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });

  const add = async (e) => {
    e.preventDefault();
    if (!f.details.trim()) return setErr('Write what was discussed.');
    if (!f.occurred_at || Number.isNaN(new Date(f.occurred_at).getTime())) return setErr('Enter a valid date and time.');
    setErr(''); setBusy(true);
    try {
      await api.post(`/crm/customers/${c.id}/conversations`, { comm_type: f.comm_type, occurred_at: new Date(f.occurred_at).toISOString(), details: f.details.trim(), follow_up_date: f.follow_up_date || null });
      toast.success('Conversation saved.'); setF(BLANK()); await refresh();
    } catch (x) { setErr(errMsg(x)); } finally { setBusy(false); }
  };
  const saveReq = async () => {
    setSavingReq(true);
    try { await api.patch(`/crm/customers/${c.id}`, { interest_level: interest, requirements: reqs }); toast.success('Requirements saved.'); await refresh(); }
    catch (x) { toast.error(errMsg(x)); } finally { setSavingReq(false); }
  };
  const reqDirty = (interest || null) !== (c.interest_level || null) || reqs.trim() !== (c.requirements || '');
  const list = oldestFirst ? conversations : [...conversations].reverse();
  const atThisStage = currentIndex === 0;

  return (
    <Stack spacing={2.5}>
      <Card title="Requirements & interest">
        <Stack spacing={2}>
          <Box>
            <Typography variant="caption" color="text.secondary" id="interest-label">Level of interest</Typography>
            <ToggleButtonGroup exclusive size="small" value={interest} onChange={(_, v) => setInterest(v)} aria-labelledby="interest-label" sx={{ display: 'flex', mt: 0.5 }}>
              {['low', 'medium', 'high'].map((v) => <ToggleButton key={v} value={v} sx={{ flex: 1, textTransform: 'capitalize', fontWeight: 600 }}>{v}</ToggleButton>)}
            </ToggleButtonGroup>
          </Box>
          <TextField label="Requirements and preferences" size="small" multiline minRows={2} value={reqs} onChange={(e) => setReqs(e.target.value)} placeholder="Budget, size, location, timeline, must-haves…" inputProps={{ maxLength: 3000 }} />
          <Box><Button variant="outlined" size="small" onClick={saveReq} disabled={!reqDirty || savingReq || !can('customers', 'edit')}>{savingReq ? 'Saving…' : 'Save'}</Button></Box>
        </Stack>
      </Card>

      {can('conversations', 'create') && <Card title="Add a conversation">
        <Box component="form" noValidate onSubmit={add}>
          <Stack spacing={2}>
            <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr 1fr' } }}>
              <TextField select size="small" label="Type" value={f.comm_type} onChange={set('comm_type')}>{TYPES.map((t) => <MenuItem key={t} value={t}>{t}</MenuItem>)}</TextField>
              <TextField size="small" type="datetime-local" label="Date and time" value={f.occurred_at} onChange={set('occurred_at')} InputLabelProps={{ shrink: true }} />
              <TextField size="small" type="date" label="Follow-up date (optional)" value={f.follow_up_date} onChange={set('follow_up_date')} InputLabelProps={{ shrink: true }} />
            </Box>
            <TextField size="small" label="Discussion details" multiline minRows={3} value={f.details} onChange={set('details')} inputProps={{ maxLength: 5000 }} placeholder="What was discussed, what the customer said, next steps…" />
            {err && <Alert severity="error">{err}</Alert>}
            <Box><Button type="submit" variant="contained" disabled={busy}>{busy ? 'Saving…' : 'Add conversation'}</Button></Box>
          </Stack>
        </Box>
      </Card>

      }

      <Card title={`Conversation history (${conversations.length})`} action={conversations.length > 1 && <Button size="small" onClick={() => setOldestFirst(!oldestFirst)}>{oldestFirst ? 'Oldest first' : 'Newest first'}</Button>}>
        {!conversations.length && <Typography color="text.secondary" variant="body2">No conversations yet. Record your first call, WhatsApp, email or meeting above.</Typography>}
        <Box component="ol" sx={{ listStyle: 'none', m: 0, p: 0, ml: 1.5, borderLeft: '2px solid', borderColor: 'divider' }}>
          {list.map((cv) => {
            const Icon = ICON[cv.comm_type] || MoreHorizRounded;
            return (
              <Box component="li" key={cv.id} sx={{ position: 'relative', pl: 3, pb: 2.5, '&:last-child': { pb: 0 } }}>
                <Box aria-hidden sx={{ position: 'absolute', left: -14, top: 0, width: 26, height: 26, borderRadius: '50%', bgcolor: '#eaf1ff', color: '#2563eb', display: 'grid', placeItems: 'center', border: '2px solid #fff' }}><Icon sx={{ fontSize: 15 }} /></Box>
                <Stack direction="row" gap={1} alignItems="center" flexWrap="wrap"><Chip size="small" label={cv.comm_type} /><Typography variant="caption" color="text.secondary">{fmtDateTime(cv.occurred_at)}</Typography></Stack>
                <Typography variant="body2" sx={{ mt: 0.75, whiteSpace: 'pre-wrap', wordBreak: 'break-word' }}>{cv.details}</Typography>
                <Stack direction="row" gap={1} alignItems="center" flexWrap="wrap" sx={{ mt: 0.75 }}>
                  {cv.follow_up_date && <Chip size="small" color="warning" variant="outlined" label={`Follow up ${fmtYMD(cv.follow_up_date)}`} />}
                  <Typography variant="caption" color="text.secondary">Added by {cv.added_by_name || 'unknown'}</Typography>
                </Stack>
              </Box>
            );
          })}
        </Box>
      </Card>

      {enquiries.length > 0 && (
        <Accordion disableGutters elevation={0} sx={{ border: '1px solid', borderColor: 'divider', borderRadius: '10px !important', '&:before': { display: 'none' } }}>
          <AccordionSummary expandIcon={<ExpandMoreRounded />}><Typography sx={{ fontWeight: 600 }}>Original enquiries ({enquiries.length})</Typography></AccordionSummary>
          <AccordionDetails><Stack spacing={1.25}>{enquiries.map((e) => (
            <Box key={e.id} sx={{ borderLeft: '3px solid', borderColor: 'divider', pl: 1.5 }}>
              <Typography variant="body2" sx={{ fontWeight: 600 }}>{e.property_title || (e.source === 'contact' ? 'Contact form' : 'Removed property')} <Typography component="span" variant="caption" color="text.secondary">· {fmtDate(e.created_at)}</Typography></Typography>
              {e.message && <Typography variant="body2" color="text.secondary" sx={{ whiteSpace: 'pre-wrap' }}>{e.message}</Typography>}
            </Box>))}</Stack></AccordionDetails>
        </Accordion>
      )}

      <StageFooter prev={null} next={atThisStage && !can('visits', 'create') ? null : atThisStage
        ? { label: 'Move to Visited', onClick: onMoveVisited, disabled: !conversations.length, hint: conversations.length ? 'Next you’ll enter the site visit details.' : 'Record at least one conversation to continue.' }
        : { label: 'Next: Visited', onClick: () => goTo(1), primary: false }} />
    </Stack>
  );
}
