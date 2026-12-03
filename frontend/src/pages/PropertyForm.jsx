/*
 * Copyright (c) 2026 PropertyBricks. All Rights Reserved.
 * Proprietary software of Tanmay Nirgude and Sahil Somani. Copying, modification,
 * redistribution, sublicensing or commercial use without written permission is
 * prohibited. See the LICENSE file in the project root.
 */
import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { Alert, Autocomplete, Box, Button, CircularProgress, Container, FormControlLabel, MenuItem, Stack, Switch, TextField, Typography } from '@mui/material';
import { api, errMsg } from '../lib/api';
import { useFacets } from '../context/CatalogContext';
import NotFoundBlock from '../components/NotFoundBlock';
import { MAIN_TYPES, PROPERTY_TYPES } from '../config/propertyTypes';

const EMPTY = { title: '', property_main_type: '', property_subtype: '', property_type: '', city: '', state: 'Maharashtra', price_label: '', bedrooms: '', bathrooms: '', area_sqft: '', status: 'Ready to move', tag: '', description: '', featured: false, images: '' };
const STATUSES = ['Ready to move', 'Under construction'];
const whole = (s) => s === '' || /^\d{1,8}$/.test(s);

export default function PropertyForm() {
  const { id } = useParams();
  const editing = !!id;
  const nav = useNavigate();
  const { cities, invalidate } = useFacets();
  const [v, setV] = useState(EMPTY);
  const [state, setState] = useState(editing ? 'loading' : 'ready'); // loading | ready | missing
  const [err, setErr] = useState({});
  const [fail, setFail] = useState('');
  const [busy, setBusy] = useState(false);
  const [uploadFiles, setUploadFiles] = useState([]);
  const [storedImages, setStoredImages] = useState([]);
  const [createdId, setCreatedId] = useState(null);
  const savedId = editing ? id : createdId;
  useEffect(() => { document.title = `${editing ? 'Edit' : 'Add'} property · propertybricks`; }, [editing]);

  useEffect(() => {
    if (!editing) return;
    let live = true;
    api.get(`/properties/${id}`).then(({ data: r }) => {
      if (!live) return;
      setV({ title: r.title, property_main_type: r.property_main_type || '', property_subtype: r.property_subtype || r.property_type || '', property_type: r.property_subtype || r.property_type || '', city: r.city, state: r.state || '', price_label: r.price_label, bedrooms: r.bedrooms ?? '', bathrooms: r.bathrooms ?? '', area_sqft: r.area_sqft ?? '', status: r.status || '', tag: r.tag || '', description: r.description || '', featured: !!r.featured, images: (r.images || []).filter((i) => !i.uploaded).map((i) => i.url).join('\n') });
      setStoredImages((r.images || []).filter((i) => i.uploaded));
      setState('ready');
    }).catch((e) => { if (live) { setState(e.response?.status === 404 ? 'missing' : 'ready'); setFail(errMsg(e, 'Could not load this property.')); } });
    return () => { live = false; };
  }, [editing, id]);

  const set = (k) => (e) => setV({ ...v, [k]: e.target.value });
  const num = (k) => (e) => { const x = e.target.value.replace(/\D/g, '').slice(0, 8); setV({ ...v, [k]: x }); };
  const chooseImages = (e) => {
    const chosen = Array.from(e.target.files || []);
    e.target.value = '';
    const valid = chosen.filter((file) => ['image/jpeg', 'image/png', 'image/webp'].includes(file.type) && file.size > 0 && file.size <= 4 * 1024 * 1024);
    if (valid.length !== chosen.length) setFail('Choose JPEG, PNG or WebP images no larger than 4 MB each.');
    const linkCount = v.images.split('\n').filter((s) => s.trim()).length;
    const available = Math.max(12 - linkCount - storedImages.length - uploadFiles.length, 0);
    if (valid.length > available) setErr((p) => ({ ...p, images: 'A property can have up to 12 images in total.' }));
    setUploadFiles((current) => [...current, ...valid.slice(0, available)]);
  };

  const submit = async (e) => {
    e.preventDefault();
    const er = {};
    if (!v.title.trim()) er.title = 'Enter a title';
    if (!v.property_main_type) er.property_main_type = 'Select a main type';
    if (!v.property_subtype) er.property_subtype = 'Select a subtype';
    if (!v.city.trim()) er.city = 'Enter a city';
    if (!/\d/.test(v.price_label)) er.price_label = 'Enter a price such as ₹1.25 Cr or ₹48 Lac';
    ['bedrooms', 'bathrooms', 'area_sqft'].forEach((k) => { if (!whole(String(v[k]))) er[k] = 'Whole number only'; });
    const urls = v.images.split('\n').map((s) => s.trim()).filter(Boolean);
    if (urls.length + storedImages.length + uploadFiles.length > 12) er.images = 'A property can have up to 12 images in total.';
    else if (urls.some((u) => !/^https?:\/\/\S+$/i.test(u))) er.images = 'Each line must be a full link starting with http:// or https://';
    setErr(er); setFail('');
    if (Object.keys(er).length) return;
    setBusy(true);
    try {
      const body = { ...v, title: v.title.trim(), property_type: v.property_subtype, city: v.city.trim(), state: v.state.trim(), price_label: v.price_label.trim(), images: urls };
      const { data } = savedId ? await api.put(`/properties/${savedId}`, body) : await api.post('/properties', body);
      const propertyId = data.id;
      if (!savedId) setCreatedId(propertyId);
      for (const file of uploadFiles) {
        const { data: uploaded } = await api.post(`/properties/${propertyId}/images`, file, { headers: { 'Content-Type': file.type } });
        setStoredImages((current) => [...current, { ...uploaded.image, uploaded: true }]);
        setUploadFiles((current) => current.filter((item) => item !== file));
      }
      invalidate();
      nav(`/property/${data.id}`);
    } catch (x) { setFail(errMsg(x)); setBusy(false); }
  };

  if (state === 'loading') return <Box sx={{ py: 12, textAlign: 'center' }}><CircularProgress aria-label="Loading property" /></Box>;
  if (state === 'missing') return <NotFoundBlock title="Property not found" action="Back to properties" to="/admin/properties" />;

  return (
    <Container maxWidth="md" sx={{ py: { xs: 4, md: 6 } }}>
      <Typography variant="h3" component="h1" sx={{ fontSize: { xs: 32, md: 40 }, mb: 3 }}>{editing ? 'Edit property' : 'Add property'}</Typography>
      <Box component="form" noValidate onSubmit={submit} sx={{ bgcolor: 'white', border: '1px solid', borderColor: 'divider', borderRadius: '10px', p: { xs: 2.5, sm: 4 } }}>
        <Stack spacing={2.5}>
          <TextField label="Title" value={v.title} onChange={set('title')} error={!!err.title} helperText={err.title} required inputProps={{ maxLength: 150 }} />
          <Box sx={{ display: 'grid', gap: 2.5, gridTemplateColumns: { sm: '1fr 1fr' } }}>
            <TextField select label="Main type" value={v.property_main_type} onChange={(e) => setV((p) => ({ ...p, property_main_type: e.target.value, property_subtype: '', property_type: '' }))} required error={!!err.property_main_type} helperText={err.property_main_type}>
              {MAIN_TYPES.map((type) => <MenuItem key={type} value={type}>{type}</MenuItem>)}
            </TextField>
            <TextField select label="Subtype" value={v.property_subtype} onChange={(e) => setV((p) => ({ ...p, property_subtype: e.target.value, property_type: e.target.value }))} required disabled={!v.property_main_type} error={!!err.property_subtype} helperText={err.property_subtype || (!v.property_main_type ? 'Select a main type first' : '')}>
              {(PROPERTY_TYPES[v.property_main_type] || []).map((type) => <MenuItem key={type} value={type}>{type}</MenuItem>)}
            </TextField>
            <TextField label="Price" value={v.price_label} onChange={set('price_label')} error={!!err.price_label} helperText={err.price_label || 'Use Cr or Lac so sorting and filters work'} required placeholder="₹1.25 Cr" inputProps={{ maxLength: 40 }} />
            <Autocomplete freeSolo options={cities} inputValue={v.city} onInputChange={(_, x) => setV((p) => ({ ...p, city: x }))} renderInput={(p) => <TextField {...p} label="City" required error={!!err.city} helperText={err.city} />} />
            <TextField label="State" value={v.state} onChange={set('state')} inputProps={{ maxLength: 80 }} />
            <TextField label="Bedrooms" value={v.bedrooms} onChange={num('bedrooms')} error={!!err.bedrooms} helperText={err.bedrooms} inputProps={{ inputMode: 'numeric' }} />
            <TextField label="Bathrooms" value={v.bathrooms} onChange={num('bathrooms')} error={!!err.bathrooms} helperText={err.bathrooms} inputProps={{ inputMode: 'numeric' }} />
            <TextField label="Area (sq.ft.)" value={v.area_sqft} onChange={num('area_sqft')} error={!!err.area_sqft} helperText={err.area_sqft} inputProps={{ inputMode: 'numeric' }} />
            <TextField select label="Status" value={v.status} onChange={set('status')}><MenuItem value="">Not set</MenuItem>{STATUSES.map((s) => <MenuItem key={s} value={s}>{s}</MenuItem>)}</TextField>
            <TextField label="Label on card" value={v.tag} onChange={set('tag')} helperText="Optional, e.g. Premium or New" inputProps={{ maxLength: 30 }} />
            <FormControlLabel control={<Switch checked={v.featured} onChange={(e) => setV({ ...v, featured: e.target.checked })} />} label="Show first (featured)" />
          </Box>
          <TextField label="Description" value={v.description} onChange={set('description')} multiline minRows={4} inputProps={{ maxLength: 5000 }} />
          <TextField label="Image links (one per line)" value={v.images} onChange={set('images')} multiline minRows={3} error={!!err.images} helperText={err.images || 'The first image is the cover. Saving replaces the image links on this listing.'} placeholder="https://…" />
          <Box>
            <Typography variant="subtitle2" sx={{ mb: 1 }}>Upload images from your device</Typography>
            <Button component="label" variant="outlined" disabled={busy || storedImages.length + uploadFiles.length + v.images.split('\n').filter((s) => s.trim()).length >= 12}>
              Choose images
              <input hidden type="file" accept="image/jpeg,image/png,image/webp" multiple onChange={chooseImages} />
            </Button>
            <Typography variant="caption" display="block" sx={{ mt: 0.75 }}>Select multiple JPEG, PNG or WebP files (up to 4 MB each, 12 images total).</Typography>
            {storedImages.length > 0 && <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 1, mt: 1.5 }}>
              {storedImages.map((image) => <Box key={image.id || image.url} component="img" src={image.url} alt={image.alt || 'Property photo'} sx={{ width: 76, height: 60, objectFit: 'cover', borderRadius: 1 }} />)}
            </Box>}
            {uploadFiles.map((file) => <Stack key={`${file.name}-${file.lastModified}`} direction="row" spacing={1} alignItems="center" sx={{ mt: 1 }}>
              <Typography variant="body2" noWrap sx={{ maxWidth: 280 }}>{file.name}</Typography>
              <Button size="small" disabled={busy} onClick={() => setUploadFiles((current) => current.filter((item) => item !== file))}>Remove</Button>
            </Stack>)}
          </Box>
          {fail && <Alert severity="error">{fail}</Alert>}
          <Stack direction="row" spacing={1.5} justifyContent="flex-end">
            <Button component={Link} to="/admin/properties" disabled={busy}>Cancel</Button>
            <Button type="submit" variant="contained" disabled={busy}>{busy ? 'Saving…' : savedId ? 'Save changes' : 'Add property'}</Button>
          </Stack>
        </Stack>
      </Box>
    </Container>
  );
}
