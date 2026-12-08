/*
 * Copyright (c) 2026 PropertyBricks. All Rights Reserved.
 * Proprietary software of Tanmay Nirgude and Sahil Somani. Copying, modification,
 * redistribution, sublicensing or commercial use without written permission is
 * prohibited. See the LICENSE file in the project root.
 */
import { lazy, Suspense, useEffect, useMemo, useState } from 'react';
import { Link, Navigate, useNavigate, useParams } from 'react-router-dom';
import { Alert, Autocomplete, Box, Button, CircularProgress, Container, IconButton, MenuItem, Stack, TextField, Typography } from '@mui/material';
import LockOutlined from '@mui/icons-material/LockOutlined';
import CameraAltRounded from '@mui/icons-material/CameraAltRounded';
import UploadFileOutlined from '@mui/icons-material/UploadFileOutlined';
import CheckCircleOutline from '@mui/icons-material/CheckCircleOutline';
import CloseRounded from '@mui/icons-material/CloseRounded';
import ThreeSixtyRounded from '@mui/icons-material/ThreeSixtyRounded';
import { api, errMsg } from '../lib/api';
import { useAuth } from '../context/AuthContext';
import { useFacets } from '../context/CatalogContext';
import NotFoundBlock from '../components/NotFoundBlock';
import CameraCapture from '../components/CameraCapture';
import { MAX_SOURCE_IMAGE_BYTES, prefetchListingImages, prepareListingImage, uploadWithConcurrency } from '../lib/listingImageUpload';
import { uploadListingImage } from '../lib/uploadListingImage';
import { MAIN_TYPES, PROPERTY_TYPES } from '../config/propertyTypes';
import ImageSizeLimitDialog from '../components/ImageSizeLimitDialog';

// The drawing tool and its maths only download when this page is opened and the section scrolls into use.
const PlotAreaCalculator = lazy(() => import('../components/PlotAreaCalculator'));
const TourEditor = lazy(() => import('../components/tour/TourEditor')); // the viewer library only downloads once the first room is added

const STATUSES = ['Ready to move', 'Under construction'];
const MAX_PHOTOS = 12;
const whole = (s) => s === '' || /^\d{1,8}$/.test(s);
// Same clean-up the server does, so what is checked here is what the server will accept: +91 / 91 / 0 and spaces are ignored.
const tenDigits = (s) => String(s || '').replace(/[\s\-().]/g, '').replace(/^\+?91(?=\d{10}$)/, '').replace(/^0(?=\d{10}$)/, '');
const EMPTY = { title: '', property_main_type: '', property_subtype: '', city: '', state: 'Maharashtra', price_label: '', bedrooms: '', bathrooms: '', area_sqft: '', status: 'Ready to move', description: '', property_address: '', owner_name: '', owner_phone: '', owner_address: '' };

const Section = ({ n, title, note, children }) => (
  <Box component="section" sx={{ bgcolor: 'white', border: '1px solid', borderColor: 'divider', borderRadius: { xs: '14px', sm: '10px' }, p: { xs: 2, sm: 4 } }}>
    <Stack direction="row" spacing={1.5} alignItems="center" sx={{ mb: note ? 0.5 : 2.5 }}>
      <Box sx={{ width: 28, height: 28, borderRadius: '50%', display: 'grid', placeItems: 'center', bgcolor: 'primary.main', color: 'white', fontSize: 14, fontWeight: 700, flexShrink: 0 }}>{n}</Box>
      <Typography variant="h6" component="h2" sx={{ fontWeight: 700, fontSize: { xs: 17, sm: 20 }, lineHeight: 1.3 }}>{title}</Typography>
    </Stack>
    {note && <Typography variant="body2" color="text.secondary" sx={{ mb: 2.5, ml: { xs: 0, sm: '44px' }, mt: { xs: 1, sm: 0 } }}>{note}</Typography>}
    {children}
  </Box>
);

/**
 * One page for both jobs: /list-property creates a listing, /my-listings/:id/edit changes one of the signed-in person's own.
 * The server decides everything that matters (ownership, status, who may feature a listing); this page only mirrors its rules so
 * mistakes are caught before sending.
 */
export default function ListProperty() {
  const { id: editId } = useParams();
  const editing = !!editId;
  const { user, isAdmin } = useAuth();
  const nav = useNavigate();
  const { cities, invalidate } = useFacets();
  const [v, setV] = useState({ ...EMPTY, owner_name: editing ? '' : user?.name || '' });
  const [load, setLoad] = useState(editing ? 'loading' : 'ready'); // loading | ready | missing
  const [err, setErr] = useState({});
  const [fail, setFail] = useState('');
  const [busy, setBusy] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(null);
  const [files, setFiles] = useState([]);            // chosen on this device, not uploaded yet
  const [cameraOpen, setCameraOpen] = useState(false);
  const [stored, setStored] = useState([]);          // already on the listing
  const [oversizedCount, setOversizedCount] = useState(0);
  const [plot, setPlot] = useState(null);            // { points, lengths, unit } handed back by the calculator
  const [plotDirty, setPlotDirty] = useState(false); // plot was added, changed or removed on this page
  const [createdId, setCreatedId] = useState(null);  // set once the listing exists, so a retry never creates a second one
  const [done, setDone] = useState(null);            // { id, status } after a successful create
  const savedId = editing ? editId : createdId;

  useEffect(() => { document.title = `${editing ? 'Edit your listing' : 'List your property'} · propertiesExperts`; }, [editing]);

  useEffect(() => {
    if (!editing) return;
    let live = true;
    api.get(`/listings/${editId}`).then(({ data: r }) => {
      if (!live) return;
      setV({ title: r.title, property_main_type: r.property_main_type || '', property_subtype: r.property_subtype || r.property_type || '', city: r.city, state: r.state || '', price_label: r.price_label, bedrooms: r.bedrooms ?? '', bathrooms: r.bathrooms ?? '', area_sqft: r.area_sqft ?? '', status: r.status || '', description: r.description || '', property_address: r.property_address || '', owner_name: r.owner_name || '', owner_phone: (r.owner_phone || '').replace(/^\+91/, ''), owner_address: r.owner_address || '' });
      setStored((r.images || []).filter((i) => i.uploaded));
      setPlot(r.plot || null);
      setLoad('ready');
    }).catch((e) => { if (live) { setLoad(e.response?.status === 404 ? 'missing' : 'error'); setFail(errMsg(e, 'Could not load this listing.')); } });
    return () => { live = false; };
  }, [editing, editId]);

  // Thumbnails of the photos chosen on this device (released when they change).
  const previews = useMemo(() => files.map((f) => URL.createObjectURL(f)), [files]);
  useEffect(() => () => previews.forEach((u) => URL.revokeObjectURL(u)), [previews]);

  const set = (k) => (e) => setV((p) => ({ ...p, [k]: e.target.value }));
  const num = (k) => (e) => { const x = e.target.value.replace(/\D/g, '').slice(0, 8); setV((p) => ({ ...p, [k]: x })); };
  const addImages = (chosen) => {
    const oversized = chosen.filter((f) => f.size > MAX_SOURCE_IMAGE_BYTES);
    if (oversized.length) setOversizedCount(oversized.length);
    const valid = chosen.filter((f) => ['image/jpeg', 'image/png', 'image/webp'].includes(f.type) && f.size > 0 && f.size <= MAX_SOURCE_IMAGE_BYTES);
    const invalid = chosen.some((f) => f.size <= MAX_SOURCE_IMAGE_BYTES && (!['image/jpeg', 'image/png', 'image/webp'].includes(f.type) || f.size === 0));
    setFail(invalid ? 'Choose JPEG, PNG or WebP photos.' : '');
    const room = Math.max(MAX_PHOTOS - stored.length - files.length, 0);
    setErr((p) => ({ ...p, photos: valid.length > room ? `A listing can have up to ${MAX_PHOTOS} photos in total.` : '' }));
    prefetchListingImages(valid.slice(0, room));
    setFiles((cur) => [...cur, ...valid.slice(0, room)]);
  };
  const chooseImages = (e) => { const chosen = Array.from(e.target.files || []); e.target.value = ''; addImages(chosen); };
  const removeStored = async (img) => {
    setFail('');
    try { await api.delete(`/listings/${savedId}/images/${img.id}`); setStored((cur) => cur.filter((x) => x.id !== img.id)); invalidate(); }
    catch (e) { setFail(errMsg(e, 'Could not remove that photo.')); }
  };

  const validate = () => {
    const er = {};
    const name = v.owner_name.trim().replace(/\s+/g, ' ');
    if (name.length < 2 || name.length > 80) er.owner_name = 'Enter your full name (2 to 80 characters)';
    if (!/^[6-9]\d{9}$/.test(tenDigits(v.owner_phone))) er.owner_phone = 'Enter a valid 10-digit mobile number';
    const oa = v.owner_address.trim(); if (oa.length < 5 || oa.length > 300) er.owner_address = 'Enter your residential address (5 to 300 characters)';
    if (!v.title.trim()) er.title = 'Enter a title';
    if (!v.property_main_type) er.property_main_type = 'Select a main type';
    if (!v.property_subtype) er.property_subtype = 'Select a subtype';
    if (!v.city.trim()) er.city = 'Enter a city';
    if (!/\d/.test(v.price_label)) er.price_label = 'Enter a price such as ₹1.25 Cr or ₹48 Lac';
    ['bedrooms', 'bathrooms', 'area_sqft'].forEach((k) => { if (!whole(String(v[k]))) er[k] = 'Whole number only'; });
    const pa = v.property_address.trim(); if (pa.length < 5 || pa.length > 300) er.property_address = 'Enter the property address (5 to 300 characters)';
    return er;
  };

  const submit = async (e) => {
    e.preventDefault();
    const er = validate();
    setErr(er); setFail('');
    if (Object.keys(er).length) { document.querySelector('[aria-invalid="true"]')?.focus(); return; }
    setBusy(true);
    try {
      const body = { ...v, owner_name: v.owner_name.trim(), owner_phone: tenDigits(v.owner_phone), owner_address: v.owner_address.trim(), title: v.title.trim(), property_address: v.property_address.trim(), property_type: v.property_subtype, city: v.city.trim(), state: v.state.trim(), price_label: v.price_label.trim(), description: v.description.trim() };
      const { data } = savedId ? await api.put(`/listings/${savedId}`, body) : await api.post('/listings', body);
      const listingId = data.id;
      if (!savedId) setCreatedId(listingId);
      const pendingFiles = [...files];
      if (pendingFiles.length) setUploadProgress({ done: 0, total: pendingFiles.length });
      await uploadWithConcurrency(pendingFiles, async (file) => {
        const prepared = await prepareListingImage(file);
        const image = await uploadListingImage(`/listings/${listingId}/images`, prepared);
        setStored((cur) => [...cur, { ...image, uploaded: true }]);
        setFiles((cur) => cur.filter((x) => x !== file));
        setUploadProgress((cur) => cur && { ...cur, done: cur.done + 1 });
      });
      setUploadProgress(null);
      if (plotDirty) {
        if (plot) await api.put(`/listings/${listingId}/plot`, plot); else await api.delete(`/listings/${listingId}/plot`);
        setPlotDirty(false);
      }
      invalidate();
      if (editing) nav('/my-listings', { state: { saved: data.title } });
      else setDone({ id: listingId, status: data.listing_status, title: data.title });
    } catch (x) { setUploadProgress(null); setFail(errMsg(x)); setBusy(false); return; }
    setBusy(false);
  };

  if (load === 'loading') return <Box sx={{ py: 12, textAlign: 'center' }}><CircularProgress aria-label="Loading your listing" /></Box>;
  if (isAdmin && !editing) return <Navigate to="/admin/properties/new" replace />;
  if (load === 'missing') return <NotFoundBlock title="Listing not found" text="It may have been removed, or it does not belong to your account." action="Back to my listings" to="/my-listings" />;
  if (load === 'error') return <Container maxWidth="sm" sx={{ py: 10 }}><Alert severity="error" action={<Button color="inherit" size="small" onClick={() => window.location.reload()}>Try again</Button>}>{fail}</Alert></Container>;

  if (done) {
    const live = done.status === 'published';
    return (
      <Container maxWidth="sm" sx={{ py: { xs: 6, md: 10 }, textAlign: 'center' }}>
        <CheckCircleOutline sx={{ fontSize: 64, color: 'success.main' }} />
        <Typography variant="h4" component="h1" sx={{ mt: 2, fontWeight: 700 }}>{live ? 'Your property is live' : 'Thanks, we received your listing'}</Typography>
        <Typography color="text.secondary" sx={{ mt: 1.5, lineHeight: 1.7 }}>
          {live ? `“${done.title}” is now visible on the website.` : `“${done.title}” will appear on the website once our team has approved it.`} Your phone number and personal address stay private: only our team can see them.
        </Typography>
        <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1.5} justifyContent="center" sx={{ mt: 4 }}>
          <Button component={Link} to="/my-listings" variant="contained">Go to my listings</Button>
          <Button component={Link} to={`/my-listings/${done.id}/edit`} variant="outlined" startIcon={<ThreeSixtyRounded />}>Add a 360° tour</Button>
          {live && <Button component={Link} to={`/property/${done.id}`} variant="outlined">View the listing</Button>}
          <Button variant="text" onClick={() => { setDone(null); setCreatedId(null); setV({ ...EMPTY, owner_name: v.owner_name, owner_phone: v.owner_phone, owner_address: v.owner_address }); setFiles([]); setStored([]); setPlot(null); setPlotDirty(false); }}>List another property</Button>
        </Stack>
      </Container>
    );
  }

  const photoCount = stored.length + files.length;
  return (
    <Container maxWidth="md" sx={{ py: { xs: 3, md: 6 }, px: { xs: 1.5, sm: 3 } }}>
      <Typography variant="h3" component="h1" sx={{ fontSize: { xs: 28, md: 40 }, mb: 1 }}>{editing ? 'Edit your listing' : 'List your property'}</Typography>
      <Typography color="text.secondary" sx={{ mb: 3, maxWidth: 640 }}>Tell us about your property. It takes about five minutes. You can come back and change it any time from “My listings”.</Typography>
      <Box component="form" noValidate onSubmit={submit}>
        <Stack spacing={{ xs: 2, sm: 3 }}>
          <Section n={1} title="Your contact details (private)" note="Only you and administrators can see these details. They are never shown to other visitors.">
            <Stack spacing={2.5}>
              <Box sx={{ display: 'grid', gap: 2.5, gridTemplateColumns: { sm: '1fr 1fr' } }}>
                <TextField label="Full name" value={v.owner_name} onChange={set('owner_name')} error={!!err.owner_name} helperText={err.owner_name} required autoComplete="name" inputProps={{ maxLength: 80 }} />
                <TextField label="Phone number" value={v.owner_phone} onChange={(e) => setV((p) => ({ ...p, owner_phone: e.target.value.replace(/[^\d+\s\-]/g, '').slice(0, 16) }))} error={!!err.owner_phone} helperText={err.owner_phone || '10-digit mobile number'} required autoComplete="tel" inputProps={{ inputMode: 'tel' }} InputProps={{ startAdornment: <Typography sx={{ mr: 1, color: 'text.secondary' }}>+91</Typography> }} />
              </Box>
              <TextField label="Owner's residential address" value={v.owner_address} onChange={set('owner_address')} error={!!err.owner_address} helperText={err.owner_address || 'Where you live. This is not the property’s address.'} required multiline minRows={2} autoComplete="street-address" inputProps={{ maxLength: 300 }} />
              <Stack direction="row" spacing={1} alignItems="center" sx={{ color: 'text.secondary' }}><LockOutlined fontSize="small" /><Typography variant="body2">Your name, phone number and home address are visible only to you and administrators.</Typography></Stack>
            </Stack>
          </Section>

          <Section n={2} title="Property details">
            <Stack spacing={2.5}>
              <TextField label="Title" value={v.title} onChange={set('title')} error={!!err.title} helperText={err.title || 'For example: 3 BHK flat near Gangapur Road'} required inputProps={{ maxLength: 150 }} />
              <Box sx={{ display: 'grid', gap: 2.5, gridTemplateColumns: { sm: '1fr 1fr' } }}>
                <TextField select label="Main type" value={v.property_main_type} onChange={(e) => setV((p) => ({ ...p, property_main_type: e.target.value, property_subtype: '' }))} required error={!!err.property_main_type} helperText={err.property_main_type}>
                  {MAIN_TYPES.map((t) => <MenuItem key={t} value={t}>{t}</MenuItem>)}
                </TextField>
                <TextField select label="Subtype" value={v.property_subtype} onChange={set('property_subtype')} required disabled={!v.property_main_type} error={!!err.property_subtype} helperText={err.property_subtype || (!v.property_main_type ? 'Select a main type first' : '')}>
                  {(PROPERTY_TYPES[v.property_main_type] || []).map((t) => <MenuItem key={t} value={t}>{t}</MenuItem>)}
                </TextField>
                <TextField label="Price" value={v.price_label} onChange={set('price_label')} error={!!err.price_label} helperText={err.price_label || 'Use Cr or Lac, for example ₹1.25 Cr'} required placeholder="₹1.25 Cr" inputProps={{ maxLength: 40 }} />
                <TextField select label="Status" value={v.status} onChange={set('status')}><MenuItem value="">Not set</MenuItem>{STATUSES.map((s) => <MenuItem key={s} value={s}>{s}</MenuItem>)}</TextField>
                <Autocomplete freeSolo options={cities} inputValue={v.city} onInputChange={(_, x) => setV((p) => ({ ...p, city: x }))} renderInput={(p) => <TextField {...p} label="City" required error={!!err.city} helperText={err.city} />} />
                <TextField label="State" value={v.state} onChange={set('state')} inputProps={{ maxLength: 80 }} />
                <TextField label="Bedrooms" value={v.bedrooms} onChange={num('bedrooms')} error={!!err.bedrooms} helperText={err.bedrooms} inputProps={{ inputMode: 'numeric' }} />
                <TextField label="Bathrooms" value={v.bathrooms} onChange={num('bathrooms')} error={!!err.bathrooms} helperText={err.bathrooms} inputProps={{ inputMode: 'numeric' }} />
                <TextField label="Area (sq.ft.)" value={v.area_sqft} onChange={num('area_sqft')} error={!!err.area_sqft} helperText={err.area_sqft} inputProps={{ inputMode: 'numeric' }} />
              </Box>
              <TextField label="Property address" value={v.property_address} onChange={set('property_address')} error={!!err.property_address} helperText={err.property_address || 'Where the property is: plot or building, area, city. This is shown on the listing.'} required multiline minRows={2} inputProps={{ maxLength: 300 }} />
              <TextField label="Description" value={v.description} onChange={set('description')} multiline minRows={4} inputProps={{ maxLength: 5000 }} helperText="Optional. Mention facilities, nearby landmarks and anything a buyer should know." />
            </Stack>
          </Section>

          <Section n={3} title="Photos" note={`JPEG, PNG or WebP, up to 50 MB each. Photos are optimized on your device before upload; ${MAX_PHOTOS} photos maximum.`}>
            <Stack direction="row" spacing={1} flexWrap="wrap" useFlexGap sx={{ '& .MuiButton-root': { flex: { xs: '1 1 0', sm: '0 0 auto' }, minHeight: { xs: 48, sm: 36 }, borderRadius: { xs: '12px', sm: 1 } } }}>
              <Button component="label" variant="outlined" startIcon={<UploadFileOutlined />} disabled={busy || photoCount >= MAX_PHOTOS}>
                Choose file
                <input hidden type="file" accept="image/jpeg,image/png,image/webp" multiple onChange={chooseImages} />
              </Button>
              <Button variant="outlined" startIcon={<CameraAltRounded />} disabled={busy || photoCount >= MAX_PHOTOS} onClick={() => setCameraOpen(true)}>
                Take photo
              </Button>
            </Stack>
            <Typography variant="caption" sx={{ ml: { xs: 0, sm: 1.5 }, mt: { xs: 1, sm: 0 }, display: { xs: 'block', sm: 'inline' } }} color={err.photos ? 'error' : 'text.secondary'}>{err.photos || `${photoCount} of ${MAX_PHOTOS} added`}</Typography>
            {photoCount > 0 && (
              <Box sx={{ display: 'grid', gap: 1.5, mt: 2, gridTemplateColumns: { xs: 'repeat(3, 1fr)', sm: 'repeat(4, 1fr)', md: 'repeat(6, 1fr)' } }}>
                {stored.map((img) => (
                  <Box key={img.id || img.url} sx={{ position: 'relative' }}>
                    <Box component="img" src={img.url} alt={img.alt || 'Property photo'} sx={{ width: '100%', aspectRatio: '4 / 3', objectFit: 'cover', borderRadius: 1, display: 'block' }} />
                    <IconButton size="small" aria-label="Remove photo" disabled={busy} onClick={() => removeStored(img)} sx={{ position: 'absolute', top: 2, right: 2, bgcolor: 'rgba(255,255,255,.9)', '&:hover': { bgcolor: 'white' } }}><CloseRounded fontSize="small" /></IconButton>
                  </Box>
                ))}
                {files.map((f, i) => (
                  <Box key={`${f.name}-${f.lastModified}-${i}`} sx={{ position: 'relative' }}>
                    <Box component="img" src={previews[i]} alt={f.name} sx={{ width: '100%', aspectRatio: '4 / 3', objectFit: 'cover', borderRadius: 1, display: 'block', opacity: 0.85 }} />
                    <IconButton size="small" aria-label={`Remove ${f.name}`} disabled={busy} onClick={() => setFiles((cur) => cur.filter((x) => x !== f))} sx={{ position: 'absolute', top: 2, right: 2, bgcolor: 'rgba(255,255,255,.9)', '&:hover': { bgcolor: 'white' } }}><CloseRounded fontSize="small" /></IconButton>
                  </Box>
                ))}
              </Box>
            )}
          </Section>

          <Section n={4} title="Plot area calculator" note="Optional. If you are selling a plot or land, sketch its outline and enter the side lengths to show the area to buyers.">
            <Suspense fallback={<Box sx={{ py: 4, textAlign: 'center' }}><CircularProgress size={28} aria-label="Loading the calculator" /></Box>}>
              <Box sx={{ '& #plot-calculator': { mt: 0 } }}>
                <PlotAreaCalculator
                  key={savedId || 'new'}
                  property={{ id: savedId || 0, title: v.title.trim() || 'Your property', area: v.area_sqft || '–' }}
                  savedPlot={plot} canEdit
                  title="Draw your plot" intro="Click the grid to mark each corner, then enter the length of every side."
                  savedMessage="Plot added. It is sent with your listing when you press the button at the bottom."
                  onSave={async (body) => { setPlot(body); setPlotDirty(true); }}
                  onRemove={async () => { setPlot(null); setPlotDirty(true); }}
                />
              </Box>
            </Suspense>
          </Section>

          <Section n={5} title="360° tour" note="Optional. Add a 360° photo of each room and link the rooms with arrows, so buyers can walk through your property.">
            {savedId ? (
              <Suspense fallback={<Box sx={{ py: 4, textAlign: 'center' }}><CircularProgress size={28} aria-label="Loading the tour editor" /></Box>}>
                <TourEditor key={savedId} propertyId={savedId} />
              </Suspense>
            ) : (
              <Stack direction="row" spacing={2} alignItems="center" sx={{ border: '1px dashed', borderColor: 'divider', borderRadius: '10px', p: 2, bgcolor: '#f8fafc' }}>
                <ThreeSixtyRounded sx={{ color: 'text.secondary', fontSize: 36 }} />
                <Box><Typography sx={{ fontWeight: 600 }}>Add panorama tour (optional)</Typography><Typography variant="body2" color="text.secondary">Submit your listing first. You can then add your 360° rooms right away, or later from “My listings”.</Typography></Box>
              </Stack>
            )}
          </Section>

          {fail && <Alert severity="error">{fail}</Alert>}
          {/* Phones: Cancel and Submit stay pinned to the bottom of the screen, so the long form never has to be scrolled back down. */}
          <Stack direction="row" spacing={1.5} justifyContent="flex-end" alignItems="center" sx={{ position: { xs: 'sticky', sm: 'static' }, bottom: 0, zIndex: 2, mx: { xs: -1.5, sm: 0 }, px: { xs: 1.5, sm: 0 }, pt: { xs: 1.25, sm: 0 }, pb: { xs: 'max(10px, env(safe-area-inset-bottom))', sm: 0 }, bgcolor: { xs: 'rgba(247,248,245,.95)', sm: 'transparent' }, backdropFilter: { xs: 'blur(8px)', sm: 'none' }, borderTop: { xs: '1px solid', sm: 0 }, borderColor: 'divider', '& .MuiButton-root': { minHeight: { xs: 48, sm: 36 }, borderRadius: { xs: '12px', sm: 1 } }, '& .MuiButton-contained': { flex: { xs: 1, sm: '0 0 auto' } } }}>
            <Button component={Link} to={editing ? '/my-listings' : '/'} disabled={busy}>Cancel</Button>
            <Button type="submit" variant="contained" size="large" disabled={busy}>{busy ? uploadProgress ? `Preparing/uploading photos (${uploadProgress.done}/${uploadProgress.total})…` : 'Saving…' : editing || createdId ? 'Save changes' : 'Submit listing'}</Button>
          </Stack>
        </Stack>
      </Box>
      <CameraCapture open={cameraOpen} onClose={() => setCameraOpen(false)} onCapture={(file) => addImages([file])} />
      <ImageSizeLimitDialog count={oversizedCount} onClose={() => setOversizedCount(0)} />
    </Container>
  );
}
