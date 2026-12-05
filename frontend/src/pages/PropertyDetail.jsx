/*
 * Copyright (c) 2026 PropertyBricks. All Rights Reserved.
 * Proprietary software of Tanmay Nirgude and Sahil Somani. Copying, modification,
 * redistribution, sublicensing or commercial use without written permission is
 * prohibited. See the LICENSE file in the project root.
 */
import { lazy, Suspense, useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { Alert, Box, Button, Chip, CircularProgress, Container, Dialog, DialogContent, IconButton, Skeleton, Stack, Typography } from '@mui/material';
import BedOutlined from '@mui/icons-material/BedOutlined';
import BathtubOutlined from '@mui/icons-material/BathtubOutlined';
import SquareFootRounded from '@mui/icons-material/SquareFootRounded';
import LocationOnOutlined from '@mui/icons-material/LocationOnOutlined';
import ArrowBackIosNewRounded from '@mui/icons-material/ArrowBackIosNewRounded';
import ArrowForwardIosRounded from '@mui/icons-material/ArrowForwardIosRounded';
import CloseRounded from '@mui/icons-material/CloseRounded';
import BackButton from '../components/BackButton';
import EnquiryForm from '../components/EnquiryForm';
import { StatusDot } from '../components/PropertyCard';
import NotFoundBlock from '../components/NotFoundBlock';
import TourSection from '../components/tour/TourSection';
import { useAuth } from '../context/AuthContext';
import { api, cachedGet, clearApiCache, errMsg } from '../lib/api';
import { useInView } from '../lib/useInView';
import { imgSrc, imgSrcSet } from '../lib/img';
import { fromApi, perSqft } from '../lib/format';

// The plot calculator sits at the very bottom of the page, so its code and its drawing logic only download when you scroll near it.
const PlotAreaCalculator = lazy(() => import('../components/PlotAreaCalculator'));

const Row = ({ k, v }) => (
  <Stack direction="row" justifyContent="space-between" sx={{ py: { xs: 1.25, md: 1.5 }, gap: 2, borderBottom: '1px solid', borderColor: 'divider' }}>
    <Typography color="text.secondary">{k}</Typography><Typography sx={{ fontWeight: 600, textAlign: 'right' }}>{v}</Typography>
  </Stack>
);

export default function PropertyDetail() {
  const { id } = useParams();
  const { can } = useAuth();
  const isAdmin = can('properties', 'edit');
  const [p, setP] = useState(null);
  const [plot, setPlot] = useState(null);
  const [status, setStatus] = useState('loading'); // loading | ready | missing | error
  const [error, setError] = useState('');
  const [galleryStart, setGalleryStart] = useState(0);
  const [previewIndex, setPreviewIndex] = useState(null);
  const [plotRef, plotNear] = useInView('600px');

  const load = useCallback(() => {
    let live = true;
    setStatus('loading'); setP(null);
    Promise.all([cachedGet(`/properties/${id}`, { ttl: 60000 }), cachedGet(`/properties/${id}/plot`, { ttl: 60000 })]) // often already fetched when the card was hovered
      .then(([a, b]) => { if (live) { setP(fromApi(a)); setPlot(b.plot); setStatus('ready'); } })
      .catch((e) => { if (live) { setStatus(e.response?.status === 404 ? 'missing' : 'error'); setError(errMsg(e, 'Could not load this property.')); } });
    return () => { live = false; };
  }, [id]);
  useEffect(() => load(), [load]);
  useEffect(() => { document.title = p ? `${p.title} · propertiesExperts` : 'propertiesExperts'; }, [p]);
  useEffect(() => { setGalleryStart(0); setPreviewIndex(null); }, [id]);
  useEffect(() => {
    if (previewIndex === null) return undefined;
    const onKeyDown = (event) => {
      if (event.key === 'ArrowRight') setPreviewIndex((current) => (current + 1) % (p?.images.length || 1));
      if (event.key === 'ArrowLeft') setPreviewIndex((current) => (current - 1 + (p?.images.length || 1)) % (p?.images.length || 1));
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [previewIndex, p?.images.length]);

  const savePlot = async (body) => { const { data } = await api.put(`/properties/${id}/plot`, body); clearApiCache(); setPlot(data.plot); };
  const removePlot = async () => { await api.delete(`/properties/${id}/plot`); clearApiCache(); setPlot(null); };
  const photos = p?.images || [];
  const stepGallery = (step) => setGalleryStart((start) => (start + step + photos.length) % photos.length);
  const stepPreview = (step) => setPreviewIndex((current) => (current + step + photos.length) % photos.length);

  if (status === 'loading') return <Container sx={{ py: 12, textAlign: 'center' }}><CircularProgress aria-label="Loading property" /></Container>;
  if (status === 'error') return <Container sx={{ py: 10, maxWidth: 'sm' }}><Alert severity="error" action={<Button color="inherit" size="small" onClick={load}>Try again</Button>}>{error}</Alert></Container>;
  if (status === 'missing' || !p) return <NotFoundBlock title="Property not found" />;
  const showPlot = isAdmin || !!plot;
  const facts = [[<BedOutlined />, p.bedrooms, 'Bedrooms'], [<BathtubOutlined />, p.bathrooms, 'Bathrooms'], [<SquareFootRounded />, p.area, 'Sq.ft.']];
  return (
    <Container maxWidth="lg" sx={{ pt: { xs: 1.5, md: 5 }, pb: { xs: 11, md: 5 }, px: { xs: 1.5, sm: 3 } }}>
      <BackButton sx={{ mb: { xs: 1, md: 2 } }} />

      <Stack direction={{ xs: 'column', md: 'row' }} justifyContent="space-between" alignItems={{ md: 'flex-end' }} spacing={{ xs: 1.5, md: 2 }} sx={{ mb: { xs: 2, md: 3 } }}>
        <Box>
          <Stack direction="row" spacing={1.5} alignItems="center" sx={{ mb: 1 }}><Chip size="small" label={p.tag === 'New' ? 'Just added' : p.tag} color="primary" />{p.status && <StatusDot status={p.status} />}</Stack>
          <Typography variant="h1" sx={{ fontSize: { xs: 30, md: 52 } }}>{p.title}</Typography>
          <Stack direction="row" spacing={0.5} alignItems="center" color="text.secondary" sx={{ mt: 1 }}><LocationOnOutlined fontSize="small" /><span>{p.location}</span></Stack>
        </Box>
        <Box sx={{ textAlign: { md: 'right' } }}>
          {isAdmin && <Button component={Link} to={`/admin/properties/${p.id}/edit`} size="small" variant="outlined" sx={{ mb: 1.5 }}>Edit property</Button>}
          <Typography sx={{ fontSize: { xs: 26, md: 34 }, fontWeight: 700, lineHeight: 1, fontVariantNumeric: 'tabular-nums' }}>{p.price}</Typography>
          <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5 }}>{perSqft(p) && <>About ₹{perSqft(p)} per sq.ft.</>}</Typography>
        </Box>
      </Stack>

      {photos.length > 0 && <>
        <Box sx={{ position: 'relative' }}>
          <Box sx={{ display: 'grid', gap: 1, gridTemplateColumns: photos.length > 2 ? { xs: '1fr 1fr', md: '2fr 1fr' } : photos.length === 2 ? '1fr 1fr' : '1fr', gridTemplateRows: { md: photos.length > 2 ? '232px 232px' : '464px' } }}>
            {Array.from({ length: Math.min(3, photos.length) }, (_, i) => {
              const imageIndex = (galleryStart + i) % photos.length;
              const src = photos[imageIndex];
              const main = i === 0;
              return <Box key={`${imageIndex}-${src}`} component="button" type="button" onClick={() => setPreviewIndex(imageIndex)} aria-label={`Preview photo ${imageIndex + 1} of ${photos.length}`} sx={{ position: 'relative', display: 'block', width: '100%', minWidth: 0, border: 0, p: 0, overflow: 'hidden', borderRadius: '10px', bgcolor: '#e4e9e5', cursor: 'zoom-in', gridColumn: { xs: photos.length > 2 && main ? '1 / 3' : 'auto', md: 'auto' }, gridRow: { md: photos.length > 2 && main ? '1 / 3' : 'auto' }, height: { xs: photos.length > 2 && main ? 220 : photos.length === 1 ? 260 : 170, md: '100%' }, '&:hover img': { transform: 'scale(1.025)' }, '&:focus-visible': { outlineOffset: '-4px' } }}>
                <Box component="img" src={imgSrc(src, main ? 1200 : 800)} srcSet={imgSrcSet(src, main ? [640, 1000, 1400] : [400, 800])} sizes={main ? '(min-width:1200px) 780px, 100vw' : '(min-width:900px) 390px, 50vw'} loading={main && galleryStart === 0 ? 'eager' : 'lazy'} fetchpriority={main && galleryStart === 0 ? 'high' : 'auto'} decoding="async" alt={`${p.title}, photo ${imageIndex + 1}`} sx={{ width: '100%', height: '100%', display: 'block', objectFit: 'cover', transition: 'transform .25s ease', '@media (prefers-reduced-motion: reduce)': { transition: 'none' } }} />
              </Box>;
            })}
          </Box>
          {photos.length > 1 && <>
            <IconButton aria-label="Previous property photos" onClick={() => stepGallery(-1)} sx={{ position: 'absolute', left: 12, top: '50%', transform: 'translateY(-50%)', color: 'white', bgcolor: 'rgba(16, 28, 24, .65)', '&:hover': { bgcolor: 'rgba(16, 28, 24, .85)' } }}><ArrowBackIosNewRounded /></IconButton>
            <IconButton aria-label="Next property photos" onClick={() => stepGallery(1)} sx={{ position: 'absolute', right: 12, top: '50%', transform: 'translateY(-50%)', color: 'white', bgcolor: 'rgba(16, 28, 24, .65)', '&:hover': { bgcolor: 'rgba(16, 28, 24, .85)' } }}><ArrowForwardIosRounded /></IconButton>
          </>}
        </Box>
        {photos.length > 1 && <Stack direction="row" alignItems="center" justifyContent="center" spacing={0.25} sx={{ mt: 1 }}>
          {photos.map((_, index) => <IconButton key={index} aria-label={`Show property photo set ${index + 1}`} aria-pressed={galleryStart === index} onClick={() => setGalleryStart(index)} size="small" sx={{ p: 0.75 }}>
            <Box sx={{ width: galleryStart === index ? 18 : 7, height: 7, borderRadius: 4, bgcolor: galleryStart === index ? 'primary.main' : 'text.disabled', transition: 'width .2s ease' }} />
          </IconButton>)}
          <Typography variant="caption" color="text.secondary" sx={{ ml: 1 }}>{galleryStart + 1} / {photos.length}</Typography>
        </Stack>}
        <Dialog open={previewIndex !== null} onClose={() => setPreviewIndex(null)} maxWidth="xl" fullWidth aria-label="Property photo preview" PaperProps={{ sx: { bgcolor: '#111', borderRadius: { xs: 0, sm: 2 }, overflow: 'hidden' } }}>
          <DialogContent sx={{ position: 'relative', display: 'flex', alignItems: 'center', justifyContent: 'center', p: 0, minHeight: { xs: '60vh', md: '78vh' }, bgcolor: '#111' }}>
            {previewIndex !== null && <Box component="img" src={imgSrc(photos[previewIndex], 1800)} alt={`${p.title}, photo ${previewIndex + 1}`} sx={{ display: 'block', maxWidth: '100%', maxHeight: '82vh', objectFit: 'contain' }} />}
            <IconButton aria-label="Close photo preview" onClick={() => setPreviewIndex(null)} sx={{ position: 'absolute', top: 12, right: 12, color: 'white', bgcolor: 'rgba(0,0,0,.5)', '&:hover': { bgcolor: 'rgba(0,0,0,.75)' } }}><CloseRounded /></IconButton>
            {photos.length > 1 && <>
              <IconButton aria-label="Previous photo" onClick={() => stepPreview(-1)} sx={{ position: 'absolute', left: { xs: 8, sm: 20 }, top: '50%', transform: 'translateY(-50%)', color: 'white', bgcolor: 'rgba(0,0,0,.5)', '&:hover': { bgcolor: 'rgba(0,0,0,.75)' } }}><ArrowBackIosNewRounded /></IconButton>
              <IconButton aria-label="Next photo" onClick={() => stepPreview(1)} sx={{ position: 'absolute', right: { xs: 8, sm: 20 }, top: '50%', transform: 'translateY(-50%)', color: 'white', bgcolor: 'rgba(0,0,0,.5)', '&:hover': { bgcolor: 'rgba(0,0,0,.75)' } }}><ArrowForwardIosRounded /></IconButton>
            </>}
            <Typography variant="body2" sx={{ position: 'absolute', bottom: 12, left: '50%', transform: 'translateX(-50%)', color: 'white', bgcolor: 'rgba(0,0,0,.55)', borderRadius: 5, px: 1.5, py: 0.5 }}>{previewIndex === null ? '' : `${previewIndex + 1} / ${photos.length}`}</Typography>
          </DialogContent>
        </Dialog>
      </>}

      <Box sx={{ display: 'grid', gap: { xs: 3, md: 7 }, mt: { xs: 3, md: 5 }, gridTemplateColumns: { md: 'minmax(0, 1fr) 360px' }, alignItems: 'start' }}>
        <Box>
          <Stack direction="row" sx={{ border: '1px solid', borderColor: 'divider', borderRadius: '10px', bgcolor: 'white', '& > div + div': { borderLeft: '1px solid', borderColor: 'divider' } }}>
            {facts.map(([icon, val, label]) => (
              <Stack key={label} alignItems="center" spacing={0.25} sx={{ flex: 1, py: 2, color: 'primary.main' }}>{icon}<Typography sx={{ fontWeight: 700, color: 'text.primary' }}>{val}</Typography><Typography variant="caption" color="text.secondary">{label}</Typography></Stack>
            ))}
          </Stack>
          <Typography variant="h3" component="h2" sx={{ fontSize: { xs: 24, md: 28 }, mt: { xs: 3, md: 5 } }}>About this property</Typography>
          <Typography color="text.secondary" sx={{ mt: 1.5, lineHeight: 1.75, maxWidth: 680 }}>{p.description}</Typography>
          <Typography variant="h3" component="h2" sx={{ fontSize: { xs: 24, md: 28 }, mt: { xs: 3, md: 5 }, mb: 1 }}>Details</Typography>
          <Box sx={{ maxWidth: 680, borderTop: '1px solid', borderColor: 'divider' }}>
            <Row k="Property type" v={p.type} /><Row k="Status" v={p.status} /><Row k="Location" v={p.location} /><Row k="Built-up area" v={`${p.area} sq.ft.`} /><Row k="Listing ID" v={`HV-${String(p.id).padStart(4, '0')}`} />
          </Box>
          {/* Only listings that have a tour show this; the viewer itself loads when the button is pressed. */}
          {p.hasTour && <TourSection key={p.id} propertyId={p.id} />}
        </Box>
        <Box id="enquire" sx={{ position: { md: 'sticky' }, top: 92, scrollMarginTop: 68, bgcolor: 'white', border: '1px solid', borderColor: 'divider', borderRadius: '10px', p: { xs: 2, md: 3 } }}>
          <Typography variant="h5" component="h2" sx={{ fontFamily: 'Newsreader, Georgia, serif', fontWeight: 500, mb: 0.5 }}>Interested in this property?</Typography>
          <Typography variant="body2" color="text.secondary" sx={{ mb: 2.5 }}>Leave your number and we’ll call you back.</Typography>
          <EnquiryForm property={p} />
        </Box>
      </Box>

      {/* Visitors only see this section when a plot layout was saved (admins always get the editor), so everyone else never downloads it. */}
      <Box ref={plotRef} sx={{ minHeight: showPlot && !plotNear ? 480 : 0 }}>
        {showPlot && plotNear && (
          <Suspense fallback={<Skeleton variant="rounded" height={480} sx={{ mt: { xs: 6, md: 8 } }} />}>
            <PlotAreaCalculator key={`${p.id}-${isAdmin}`} property={p} savedPlot={plot} canEdit={isAdmin} onSave={savePlot} onRemove={removePlot} />
          </Suspense>
        )}
      </Box>

      {/* Phones only: the enquiry form is far down the page, so price and a "Enquire now" button stay within thumb reach. */}
      <Stack direction="row" alignItems="center" justifyContent="space-between" spacing={2} sx={{ display: { xs: 'flex', md: 'none' }, position: 'fixed', left: 0, right: 0, bottom: 0, zIndex: (t) => t.zIndex.appBar - 1, px: 2, py: 1, bgcolor: 'white', borderTop: '1px solid', borderColor: 'divider', boxShadow: '0 -4px 16px rgba(0,0,0,.06)' }}>
        <Box sx={{ minWidth: 0 }}>
          <Typography sx={{ fontSize: 20, fontWeight: 700, lineHeight: 1.2, fontVariantNumeric: 'tabular-nums' }}>{p.price}</Typography>
          {perSqft(p) && <Typography variant="caption" color="text.secondary" noWrap sx={{ display: 'block' }}>About ₹{perSqft(p)} per sq.ft.</Typography>}
        </Box>
        <Button variant="contained" size="large" onClick={() => document.getElementById('enquire')?.scrollIntoView()} sx={{ flexShrink: 0, px: 3 }}>Enquire now</Button>
      </Stack>
    </Container>
  );
}
