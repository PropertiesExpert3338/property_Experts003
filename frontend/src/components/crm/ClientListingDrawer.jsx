/*
 * Copyright (c) 2026 PropertyBricks. All Rights Reserved.
 * Proprietary software of Tanmay Nirgude and Sahil Somani. Copying, modification,
 * redistribution, sublicensing or commercial use without written permission is
 * prohibited. See the LICENSE file in the project root.
 */
import { useEffect, useState } from 'react';
import { Alert, Box, Button, Chip, CircularProgress, Divider, Drawer, IconButton, Stack, Typography } from '@mui/material';
import CloseRounded from '@mui/icons-material/CloseRounded';
import PhoneOutlined from '@mui/icons-material/PhoneOutlined';
import WhatsApp from '@mui/icons-material/WhatsApp';
import LockOutlined from '@mui/icons-material/LockOutlined';
import { api, errMsg } from '../../lib/api';
import { fmtDate, fmtDateTime } from '../../lib/crm';

// +919876543210 -> +91 98765 43210
const showPhone = (p) => (/^\+91\d{10}$/.test(p || '') ? `+91 ${p.slice(3, 8)} ${p.slice(8)}` : p || '–');
const digits = (p) => String(p || '').replace(/\D/g, '');
const STATUS = { published: ['Published', 'success'], pending: ['Pending approval', 'warning'], unpublished: ['Unpublished', 'default'] };

const Field = ({ k, children }) => (
  <Box><Typography variant="caption" color="text.secondary">{k}</Typography><Typography sx={{ wordBreak: 'break-word', whiteSpace: 'pre-wrap' }}>{children || '–'}</Typography></Box>
);
const Stat = ({ n, label, color }) => (
  <Box sx={{ flex: 1, border: '1px solid', borderColor: 'divider', borderRadius: '8px', p: 1.5, textAlign: 'center' }}>
    <Typography variant="h5" sx={{ fontWeight: 700, color }}>{n}</Typography><Typography variant="caption" color="text.secondary">{label}</Typography>
  </Box>
);

/**
 * Admin-only: who listed this property and which leads it produced. The API answers 403 to anyone but an administrator, and
 * every time this opens the server writes a line to the audit log (so there is a record of who looked at the owner's details).
 */
export default function ClientListingDrawer({ propertyId, onClose, onOpenCustomer }) {
  const [d, setD] = useState(null);
  const [err, setErr] = useState('');
  useEffect(() => {
    let live = true;
    setD(null); setErr('');
    api.get(`/crm/client-listings/${propertyId}`).then((r) => { if (live) setD(r.data); }).catch((e) => { if (live) setErr(errMsg(e, 'Could not load the client details.')); });
    return () => { live = false; };
  }, [propertyId]);

  const o = d?.owner, l = d?.listing;
  const st = l && (STATUS[l.listing_status] || STATUS.pending);
  const tel = digits(o?.phone);
  return (
    <Drawer anchor="right" open onClose={onClose} PaperProps={{ sx: { width: { xs: '100%', sm: 460 } }, role: 'dialog', 'aria-label': 'Client listing details' }}>
      <Stack direction="row" alignItems="flex-start" justifyContent="space-between" gap={1} sx={{ p: 2.5, borderBottom: '1px solid', borderColor: 'divider' }}>
        <Box sx={{ minWidth: 0 }}>
          <Stack direction="row" gap={1} alignItems="center" flexWrap="wrap"><Chip size="small" color="info" label="Client listing" />{st && <Chip size="small" color={st[1]} label={st[0]} />}</Stack>
          <Typography variant="h6" sx={{ fontWeight: 700, mt: 1, overflowWrap: 'anywhere' }}>{l?.title || 'Client listing'}</Typography>
          {l && <Typography variant="body2" color="text.secondary">{[l.city, l.state].filter(Boolean).join(', ')} · {l.price_label}</Typography>}
        </Box>
        <IconButton aria-label="Close" onClick={onClose}><CloseRounded /></IconButton>
      </Stack>

      <Box sx={{ p: 2.5, overflowY: 'auto', flex: 1 }}>
        {err && <Alert severity="error">{err}</Alert>}
        {!d && !err && <Box sx={{ py: 8, textAlign: 'center' }}><CircularProgress aria-label="Loading" /></Box>}
        {d && (
          <>
            <Stack direction="row" spacing={0.75} alignItems="center" sx={{ color: 'text.secondary', mb: 1.5 }}><LockOutlined sx={{ fontSize: 16 }} /><Typography variant="caption">Private to administrators. Opening this is recorded in the audit log.</Typography></Stack>
            <Typography sx={{ fontWeight: 700, mb: 1.5 }}>Owner</Typography>
            <Stack spacing={1.75}>
              <Field k="Name">{o.name}</Field>
              <Box>
                <Typography variant="caption" color="text.secondary">Phone</Typography>
                <Stack direction="row" alignItems="center" gap={1} flexWrap="wrap">
                  <Typography sx={{ fontWeight: 600 }}>{showPhone(o.phone)}</Typography>
                  <Button size="small" variant="outlined" startIcon={<PhoneOutlined />} component="a" href={`tel:+${tel}`}>Call</Button>
                  <Button size="small" variant="outlined" color="success" startIcon={<WhatsApp />} component="a" href={`https://wa.me/${tel}`} target="_blank" rel="noopener noreferrer">WhatsApp</Button>
                </Stack>
              </Box>
              <Field k="Owner’s residential address">{o.address}</Field>
              <Field k="Property address">{l.property_address}</Field>
              <Field k={o.google_account ? 'Linked Google account' : 'Linked account email'}>{o.account_email}</Field>
              <Field k="Listed on">{fmtDate(l.listed_at)}</Field>
            </Stack>

            <Divider sx={{ my: 3 }} />
            <Typography sx={{ fontWeight: 700, mb: 1.5 }}>Leads for this listing</Typography>
            <Stack direction="row" spacing={1.5} sx={{ mb: 2 }}>
              <Stat n={d.counts.total} label="Total leads" /><Stat n={d.counts.new} label="New" color="warning.main" /><Stat n={d.counts.converted} label="Converted" color="success.main" />
            </Stack>
            {d.leads.length === 0 && <Typography color="text.secondary" variant="body2">Nobody has enquired about this property yet.</Typography>}
            <Stack spacing={1.25}>
              {d.leads.map((x) => (
                <Box key={x.prospect_id} sx={{ border: '1px solid', borderColor: 'divider', borderRadius: '8px', p: 1.5 }}>
                  <Stack direction="row" justifyContent="space-between" alignItems="center" gap={1}>
                    <Typography sx={{ fontWeight: 600, overflowWrap: 'anywhere' }}>{x.name}</Typography>
                    <Chip size="small" color={x.status === 'converted' ? 'success' : 'default'} label={x.status === 'converted' ? 'Converted' : 'New'} />
                  </Stack>
                  {x.phone && <Typography variant="body2"><a href={`tel:+91${digits(x.phone).slice(-10)}`}>{x.phone}</a></Typography>}
                  <Typography variant="caption" color="text.secondary" display="block">{x.enquiry_count} {x.enquiry_count === 1 ? 'enquiry' : 'enquiries'} · last {fmtDateTime(x.last_enquiry_at)}</Typography>
                  {x.status === 'converted' && x.customer_id && <Button size="small" sx={{ mt: 0.5, ml: -1 }} onClick={() => onOpenCustomer(x.customer_id)}>Open customer profile</Button>}
                </Box>
              ))}
            </Stack>
          </>
        )}
      </Box>
    </Drawer>
  );
}
