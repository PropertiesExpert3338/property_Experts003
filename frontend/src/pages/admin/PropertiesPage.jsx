/*
 * Copyright (c) 2026 PropertyBricks. All Rights Reserved.
 * Proprietary software of Tanmay Nirgude and Sahil Somani. Copying, modification,
 * redistribution, sublicensing or commercial use without written permission is
 * prohibited. See the LICENSE file in the project root.
 */
import { lazy, Suspense, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Alert, Box, Button, Chip, CircularProgress, IconButton, Stack, Table, TableBody, TableCell, TableContainer, TableHead, TableRow, TextField, ToggleButton, ToggleButtonGroup, Tooltip, Typography } from '@mui/material';
import AddRounded from '@mui/icons-material/AddRounded';
import EditOutlined from '@mui/icons-material/EditOutlined';
import DeleteOutline from '@mui/icons-material/DeleteOutline';
import OpenInNewRounded from '@mui/icons-material/OpenInNewRounded';
import ThreeSixtyRounded from '@mui/icons-material/ThreeSixtyRounded';
import VisibilityOutlined from '@mui/icons-material/VisibilityOutlined';
import VisibilityOffOutlined from '@mui/icons-material/VisibilityOffOutlined';
import { api, errMsg } from '../../lib/api';
import { useFacets } from '../../context/CatalogContext';
import { usePaged } from '../../lib/usePaged';
import { fromApi } from '../../lib/format';
import Confirm from '../../components/ConfirmDialog';
import { useAuth } from '../../context/AuthContext';

const ClientListingDrawer = lazy(() => import('../../components/crm/ClientListingDrawer')); // owner details code downloads only when a Client chip is clicked
const SOURCES = [['all', 'All'], ['admin', 'Admin listings'], ['client', 'Client listings'], ['pending', 'Pending']];
const toRow = (r) => ({ ...fromApi(r), client: r.client === true, listingStatus: r.listing_status || 'published' });

const wrap = { border: '1px solid', borderColor: 'divider', borderRadius: '10px', bgcolor: 'white' };

export default function PropertiesPage() {
  const { can, isAdmin } = useAuth();
  const nav = useNavigate();
  const [search, setSearch] = useState('');
  const [source, setSource] = useState('all');
  const [drawer, setDrawer] = useState(null); // id of the client listing whose owner details are open
  const { invalidate } = useFacets();
  // 20 listings at a time; the search runs on the server.
  const { items: properties, total, loading, loadingMore, error, hasMore, loadMore, reload } = usePaged('/properties/admin', { q: search.trim(), sort: 'featured', source: isAdmin ? source : 'all' }, { pageSize: 20, map: toRow, debounce: 300 });
  const [target, setTarget] = useState(null);
  const [busy, setBusy] = useState(false);
  const [fail, setFail] = useState('');
  const remove = async () => {
    setBusy(true); setFail('');
    try { await api.delete(`/properties/${target.id}`); setTarget(null); invalidate(); await reload(); } catch (e) { setFail(errMsg(e)); setTarget(null); } finally { setBusy(false); }
  };
  const setStatus = async (p, listing_status) => {
    setFail('');
    try { await api.patch(`/properties/${p.id}/status`, { listing_status }); invalidate(); await reload(); } catch (e) { setFail(errMsg(e)); }
  };
  if (error && !properties.length) return <Alert severity="error" action={<Button color="inherit" size="small" onClick={reload}>Try again</Button>}>{error}</Alert>;
  return (
    <>
      <Stack direction="row" justifyContent="space-between" alignItems="flex-end" flexWrap="wrap" gap={2} sx={{ mb: 3 }}>
        <Box><Typography variant="h4" component="h1">Properties</Typography><Typography color="text.secondary">Add, edit or remove listings. Only administrators can do this.</Typography></Box>
        {can('properties', 'create') && <Button component={Link} to="/admin/properties/new" variant="contained" startIcon={<AddRounded />}>Add property</Button>}
      </Stack>
      {fail && <Alert severity="error" sx={{ mb: 2 }} onClose={() => setFail('')}>{fail}</Alert>}
      <Stack direction={{ xs: 'column', md: 'row' }} gap={2} alignItems={{ md: 'center' }} sx={{ mb: 2 }}>
        <TextField size="small" label="Search listings" value={search} onChange={(e) => setSearch(e.target.value)} sx={{ width: { xs: '100%', sm: 320 }, bgcolor: 'white' }} />
        {isAdmin && (
          <ToggleButtonGroup exclusive size="small" value={source} onChange={(_, v) => v && setSource(v)} aria-label="Filter listings" sx={{ bgcolor: 'white', flexWrap: 'wrap' }}>
            {SOURCES.map(([id, label]) => <ToggleButton key={id} value={id} sx={{ textTransform: 'none', px: 1.75 }}>{label}</ToggleButton>)}
          </ToggleButtonGroup>
        )}
      </Stack>
      <TableContainer sx={wrap}>
        <Table size="small">
          <TableHead><TableRow><TableCell>Property</TableCell><TableCell>Type</TableCell><TableCell>City</TableCell><TableCell>Price</TableCell><TableCell>Status</TableCell><TableCell align="right">Actions</TableCell></TableRow></TableHead>
          <TableBody>
            {properties.map((p) => (
              <TableRow key={p.id} hover>
                <TableCell sx={{ fontWeight: 600 }}>{p.title}{p.featured && <Chip size="small" label="Featured" sx={{ ml: 1 }} />}
                  {p.client && <Tooltip title="Listed by a client. Click to see the owner and leads."><Chip size="small" color="info" label="Client" onClick={() => setDrawer(p.id)} sx={{ ml: 1 }} /></Tooltip>}
                  {p.client && p.listingStatus !== 'published' && <Chip size="small" color={p.listingStatus === 'pending' ? 'warning' : 'default'} label={p.listingStatus === 'pending' ? 'Pending' : 'Unpublished'} sx={{ ml: 1 }} />}</TableCell>
                <TableCell>{p.type}</TableCell><TableCell>{p.location.split(',')[0]}</TableCell><TableCell sx={{ whiteSpace: 'nowrap' }}>{p.price}</TableCell><TableCell>{p.status || '–'}</TableCell>
                <TableCell align="right" sx={{ whiteSpace: 'nowrap' }}>
                  <Tooltip title="View page"><IconButton component={Link} to={`/property/${p.id}`} aria-label={`View ${p.title}`}><OpenInNewRounded fontSize="small" /></IconButton></Tooltip>
                  {can('properties', 'edit') && <Tooltip title="Manage 360° tour"><IconButton component={Link} to={`/admin/properties/${p.id}/edit#property-tour`} aria-label={`Manage 360° tour for ${p.title}`}><ThreeSixtyRounded fontSize="small" /></IconButton></Tooltip>}
                  {isAdmin && p.client && (p.listingStatus === 'published'
                    ? <Tooltip title="Unpublish (hide from the website)"><IconButton onClick={() => setStatus(p, 'unpublished')} aria-label={`Unpublish ${p.title}`}><VisibilityOffOutlined fontSize="small" /></IconButton></Tooltip>
                    : <Tooltip title="Publish (show on the website)"><IconButton color="success" onClick={() => setStatus(p, 'published')} aria-label={`Publish ${p.title}`}><VisibilityOutlined fontSize="small" /></IconButton></Tooltip>)}
                  {can('properties', 'edit') && <Tooltip title="Edit"><IconButton component={Link} to={`/admin/properties/${p.id}/edit`} aria-label={`Edit ${p.title}`}><EditOutlined fontSize="small" /></IconButton></Tooltip>}
                  {can('properties', 'delete') && <Tooltip title="Delete"><IconButton color="error" onClick={() => setTarget(p)} aria-label={`Delete ${p.title}`}><DeleteOutline fontSize="small" /></IconButton></Tooltip>}
                </TableCell>
              </TableRow>
            ))}
            {loading && <TableRow><TableCell colSpan={6} align="center" sx={{ py: 5 }}><CircularProgress size={28} aria-label="Loading" /></TableCell></TableRow>}
            {!loading && !properties.length && <TableRow><TableCell colSpan={6} align="center" sx={{ py: 5, color: 'text.secondary' }}>{source === 'all' ? 'No properties yet. Use “Add property” to create the first one.' : 'No listings match this filter.'}</TableCell></TableRow>}
          </TableBody>
        </Table>
      </TableContainer>
      {properties.length > 0 && (
        <Stack direction="row" alignItems="center" justifyContent="space-between" sx={{ mt: 2 }}>
          <Typography variant="body2" color="text.secondary">Showing {properties.length} of {total}</Typography>
          {hasMore && <Button onClick={loadMore} disabled={loadingMore}>{loadingMore ? 'Loading…' : 'Load more'}</Button>}
        </Stack>
      )}
      {drawer && <Suspense fallback={null}><ClientListingDrawer propertyId={drawer} onClose={() => setDrawer(null)} onOpenCustomer={(cid) => nav(`/admin/crm/customers?open=${cid}`)} /></Suspense>}
      <Confirm open={!!target} busy={busy} title="Delete this property?" text={`“${target?.title}” and its saved plot layout will be removed. Enquiries about it are kept.`} onCancel={() => setTarget(null)} onConfirm={remove} />
    </>
  );
}
