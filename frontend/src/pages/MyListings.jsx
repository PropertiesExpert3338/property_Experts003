/*
 * Copyright (c) 2026 PropertyBricks. All Rights Reserved.
 * Proprietary software of Tanmay Nirgude and Sahil Somani. Copying, modification,
 * redistribution, sublicensing or commercial use without written permission is
 * prohibited. See the LICENSE file in the project root.
 */
import { useCallback, useEffect, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { Alert, Box, Button, Chip, CircularProgress, Container, Stack, Typography } from '@mui/material';
import AddRounded from '@mui/icons-material/AddRounded';
import EditOutlined from '@mui/icons-material/EditOutlined';
import DeleteOutline from '@mui/icons-material/DeleteOutline';
import OpenInNewRounded from '@mui/icons-material/OpenInNewRounded';
import LockOutlined from '@mui/icons-material/LockOutlined';
import { api, errMsg } from '../lib/api';
import { useFacets } from '../context/CatalogContext';
import { useToast } from '../context/ToastContext';
import { fmtDate } from '../lib/crm';
import Confirm from '../components/ConfirmDialog';
import useStartListing from '../lib/useStartListing';

const STATUS = {
  published: { label: 'Published', color: 'success', note: 'Visible to everyone on the website.' },
  pending: { label: 'Pending approval', color: 'warning', note: 'Our team is reviewing it. It is not on the website yet.' },
  unpublished: { label: 'Unpublished', color: 'default', note: 'Hidden from the website. Contact us if you think this is a mistake.' },
};

// Only the signed-in person's own listings are ever returned by the API, so nothing here has to filter by owner.
export default function MyListings() {
  const [rows, setRows] = useState(null);
  const [limit, setLimit] = useState(10);
  const [error, setError] = useState('');
  const [target, setTarget] = useState(null);
  const [busy, setBusy] = useState(false);
  const { invalidate } = useFacets();
  const toast = useToast();
  const nav = useNavigate();
  const { state } = useLocation();
  const startListing = useStartListing();

  useEffect(() => { document.title = 'My listings · propertiesExperts'; }, []);
  const load = useCallback(() => {
    setError('');
    return api.get('/listings/mine').then(({ data }) => { setRows(data.data); setLimit(data.limit); }).catch((e) => setError(errMsg(e, 'Could not load your listings.')));
  }, []);
  useEffect(() => { load(); }, [load]);
  // After saving an edit the form sends people back here with a note; show it once and clear it so a refresh does not repeat it.
  useEffect(() => { if (state?.saved) { toast.success(`“${state.saved}” was updated.`); nav('/my-listings', { replace: true, state: null }); } }, [state, toast, nav]);

  const remove = async () => {
    setBusy(true);
    try { await api.delete(`/listings/${target.id}`); toast.success(`“${target.title}” was deleted.`); setTarget(null); invalidate(); await load(); }
    catch (e) { toast.error(errMsg(e)); setTarget(null); } finally { setBusy(false); }
  };

  if (error && !rows) return <Container maxWidth="md" sx={{ py: 8 }}><Alert severity="error" action={<Button color="inherit" size="small" onClick={load}>Try again</Button>}>{error}</Alert></Container>;
  if (!rows) return <Box sx={{ py: 12, textAlign: 'center' }}><CircularProgress aria-label="Loading your listings" /></Box>;

  return (
    <Container maxWidth="md" sx={{ py: { xs: 3, md: 6 }, px: { xs: 1.5, sm: 3 } }}>
      <Stack direction="row" justifyContent="space-between" alignItems="flex-end" flexWrap="wrap" gap={2} sx={{ mb: { xs: 2, md: 3 } }}>
        <Box>
          <Typography variant="h3" component="h1" sx={{ fontSize: { xs: 28, md: 40 } }}>My listings</Typography>
          <Typography color="text.secondary" sx={{ fontSize: { xs: 14.5, md: 16 } }}>{rows.length} of {limit} listings used</Typography>
        </Box>
        <Button variant="contained" startIcon={<AddRounded />} onClick={startListing} disabled={rows.length >= limit} sx={{ width: { xs: '100%', sm: 'auto' }, minHeight: { xs: 48, sm: 36 }, borderRadius: { xs: '12px', sm: 1 } }}>List a property</Button>
      </Stack>

      {rows.length === 0 && (
        <Box sx={{ border: '1px dashed', borderColor: 'divider', borderRadius: '10px', bgcolor: 'white', textAlign: 'center', py: 8, px: 2 }}>
          <Typography variant="h6" sx={{ fontWeight: 700 }}>You have not listed a property yet</Typography>
          <Typography color="text.secondary" sx={{ mt: 1, mb: 3 }}>Add your first one. It takes about five minutes.</Typography>
          <Button variant="contained" onClick={startListing}>List your property</Button>
        </Box>
      )}

      <Stack spacing={{ xs: 2, md: 2.5 }}>
        {rows.map((p) => {
          const st = STATUS[p.listing_status] || STATUS.pending;
          const cover = p.images?.[0]?.url;
          return (
            <Box key={p.id} component="article" sx={{ bgcolor: 'white', border: '1px solid', borderColor: 'divider', borderRadius: '10px', overflow: 'hidden' }}>
              <Box sx={{ display: 'flex', flexDirection: { xs: 'column', sm: 'row' } }}>
                <Box sx={{ width: { xs: '100%', sm: 220 }, height: { xs: 190, sm: 'auto' }, minHeight: { sm: 160 }, bgcolor: '#e8edf0', flexShrink: 0 }}>
                  {cover && <Box component="img" src={cover} alt={`${p.title} cover`} loading="lazy" sx={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }} />}
                </Box>
                <Box sx={{ p: { xs: 2, md: 2.5 }, flex: 1, minWidth: 0 }}>
                  <Stack direction="row" alignItems="center" gap={1} flexWrap="wrap">
                    <Typography variant="h6" component="h2" sx={{ fontWeight: 700, overflowWrap: 'anywhere' }}>{p.title}</Typography>
                    <Chip size="small" color={st.color} label={st.label} />
                  </Stack>
                  <Typography color="text.secondary" sx={{ mt: 0.5 }}>{[p.property_subtype || p.property_type, p.city].filter(Boolean).join(' · ')} · {p.price_label}</Typography>
                  <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5 }}>{st.note} Listed on {fmtDate(p.created_at)}.</Typography>
                  <Box sx={{ mt: 1.5, p: 1.5, bgcolor: '#f8fafc', borderRadius: '8px' }}>
                    <Stack direction="row" spacing={0.75} alignItems="center" sx={{ color: 'text.secondary', mb: 0.5 }}><LockOutlined sx={{ fontSize: 16 }} /><Typography variant="caption" sx={{ fontWeight: 600 }}>Your private details (only you and our team can see these)</Typography></Stack>
                    <Typography variant="body2" sx={{ overflowWrap: 'anywhere' }}>{p.owner_name} · {p.owner_phone}</Typography>
                    <Typography variant="body2" color="text.secondary" sx={{ overflowWrap: 'anywhere' }}>{p.owner_address}</Typography>
                  </Box>
                  <Box sx={{ mt: 2, display: 'grid', gap: 1, gridTemplateColumns: { xs: 'repeat(3, minmax(0, 1fr))', sm: 'repeat(3, auto)' }, justifyContent: { sm: 'start' }, '& .MuiButton-root': { minHeight: { xs: 44, sm: 30 }, px: { xs: 0.5, sm: 1 }, borderRadius: { xs: '10px', sm: 1 }, bgcolor: { xs: '#f3f6f4', sm: 'transparent' } }, '& .MuiButton-outlined': { bgcolor: { xs: 'white', sm: 'transparent' } } }}>
                    <Button size="small" component={Link} to={`/property/${p.id}`} startIcon={<OpenInNewRounded />}>View</Button>
                    <Button size="small" variant="outlined" component={Link} to={`/my-listings/${p.id}/edit`} startIcon={<EditOutlined />}>Edit</Button>
                    <Button size="small" color="error" onClick={() => setTarget(p)} startIcon={<DeleteOutline />}>Delete</Button>
                  </Box>
                </Box>
              </Box>
            </Box>
          );
        })}
      </Stack>
      <Confirm open={!!target} busy={busy} title="Delete this listing?" text={`“${target?.title}”, its photos and your saved details for it will be removed for good.`} onCancel={() => setTarget(null)} onConfirm={remove} />
    </Container>
  );
}
