/*
 * Copyright (c) 2026 PropertyBricks. All Rights Reserved.
 * Proprietary software of Tanmay Nirgude and Sahil Somani. Copying, modification,
 * redistribution, sublicensing or commercial use without written permission is
 * prohibited. See the LICENSE file in the project root.
 */
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Alert, Box, Button, Chip, CircularProgress, IconButton, Stack, Table, TableBody, TableCell, TableContainer, TableHead, TableRow, TextField, Tooltip, Typography } from '@mui/material';
import AddRounded from '@mui/icons-material/AddRounded';
import EditOutlined from '@mui/icons-material/EditOutlined';
import DeleteOutline from '@mui/icons-material/DeleteOutline';
import OpenInNewRounded from '@mui/icons-material/OpenInNewRounded';
import { api, errMsg } from '../../lib/api';
import { useFacets } from '../../context/CatalogContext';
import { usePaged } from '../../lib/usePaged';
import { fromApi } from '../../lib/format';
import Confirm from '../../components/ConfirmDialog';
import { useAuth } from '../../context/AuthContext';

const wrap = { border: '1px solid', borderColor: 'divider', borderRadius: '10px', bgcolor: 'white' };

export default function PropertiesPage() {
  const { can } = useAuth();
  const [search, setSearch] = useState('');
  const { invalidate } = useFacets();
  // 20 listings at a time; the search runs on the server.
  const { items: properties, total, loading, loadingMore, error, hasMore, loadMore, reload } = usePaged('/properties', { q: search.trim(), sort: 'featured' }, { pageSize: 20, map: fromApi, debounce: 300 });
  const [target, setTarget] = useState(null);
  const [busy, setBusy] = useState(false);
  const [fail, setFail] = useState('');
  const remove = async () => {
    setBusy(true); setFail('');
    try { await api.delete(`/properties/${target.id}`); setTarget(null); invalidate(); await reload(); } catch (e) { setFail(errMsg(e)); setTarget(null); } finally { setBusy(false); }
  };
  if (error && !properties.length) return <Alert severity="error" action={<Button color="inherit" size="small" onClick={reload}>Try again</Button>}>{error}</Alert>;
  return (
    <>
      <Stack direction="row" justifyContent="space-between" alignItems="flex-end" flexWrap="wrap" gap={2} sx={{ mb: 3 }}>
        <Box><Typography variant="h4" component="h1">Properties</Typography><Typography color="text.secondary">Add, edit or remove listings. Only administrators can do this.</Typography></Box>
        {can('properties', 'create') && <Button component={Link} to="/admin/properties/new" variant="contained" startIcon={<AddRounded />}>Add property</Button>}
      </Stack>
      {fail && <Alert severity="error" sx={{ mb: 2 }} onClose={() => setFail('')}>{fail}</Alert>}
      <TextField size="small" label="Search listings" value={search} onChange={(e) => setSearch(e.target.value)} sx={{ mb: 2, width: { xs: '100%', sm: 320 }, bgcolor: 'white' }} />
      <TableContainer sx={wrap}>
        <Table size="small">
          <TableHead><TableRow><TableCell>Property</TableCell><TableCell>Type</TableCell><TableCell>City</TableCell><TableCell>Price</TableCell><TableCell>Status</TableCell><TableCell align="right">Actions</TableCell></TableRow></TableHead>
          <TableBody>
            {properties.map((p) => (
              <TableRow key={p.id} hover>
                <TableCell sx={{ fontWeight: 600 }}>{p.title}{p.featured && <Chip size="small" label="Featured" sx={{ ml: 1 }} />}</TableCell>
                <TableCell>{p.type}</TableCell><TableCell>{p.location.split(',')[0]}</TableCell><TableCell sx={{ whiteSpace: 'nowrap' }}>{p.price}</TableCell><TableCell>{p.status || '–'}</TableCell>
                <TableCell align="right" sx={{ whiteSpace: 'nowrap' }}>
                  <Tooltip title="View page"><IconButton component={Link} to={`/property/${p.id}`} aria-label={`View ${p.title}`}><OpenInNewRounded fontSize="small" /></IconButton></Tooltip>
                  {can('properties', 'edit') && <Tooltip title="Edit"><IconButton component={Link} to={`/admin/properties/${p.id}/edit`} aria-label={`Edit ${p.title}`}><EditOutlined fontSize="small" /></IconButton></Tooltip>}
                  {can('properties', 'delete') && <Tooltip title="Delete"><IconButton color="error" onClick={() => setTarget(p)} aria-label={`Delete ${p.title}`}><DeleteOutline fontSize="small" /></IconButton></Tooltip>}
                </TableCell>
              </TableRow>
            ))}
            {loading && <TableRow><TableCell colSpan={6} align="center" sx={{ py: 5 }}><CircularProgress size={28} aria-label="Loading" /></TableCell></TableRow>}
            {!loading && !properties.length && <TableRow><TableCell colSpan={6} align="center" sx={{ py: 5, color: 'text.secondary' }}>No properties yet. Use “Add property” to create the first one.</TableCell></TableRow>}
          </TableBody>
        </Table>
      </TableContainer>
      {properties.length > 0 && (
        <Stack direction="row" alignItems="center" justifyContent="space-between" sx={{ mt: 2 }}>
          <Typography variant="body2" color="text.secondary">Showing {properties.length} of {total}</Typography>
          {hasMore && <Button onClick={loadMore} disabled={loadingMore}>{loadingMore ? 'Loading…' : 'Load more'}</Button>}
        </Stack>
      )}
      <Confirm open={!!target} busy={busy} title="Delete this property?" text={`“${target?.title}” and its saved plot layout will be removed. Enquiries about it are kept.`} onCancel={() => setTarget(null)} onConfirm={remove} />
    </>
  );
}
