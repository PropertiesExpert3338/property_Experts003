/*
 * Copyright (c) 2026 PropertyBricks. All Rights Reserved.
 * Proprietary software of Tanmay Nirgude and Sahil Somani. Copying, modification,
 * redistribution, sublicensing or commercial use without written permission is
 * prohibited. See the LICENSE file in the project root.
 */
import { lazy, Suspense, useCallback, useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { Alert, Breadcrumbs, Box, Button, Chip, CircularProgress, Container, Dialog, DialogContent, IconButton, Link as MuiLink, Skeleton, Stack, Typography, useMediaQuery } from '@mui/material';
import BedOutlined from '@mui/icons-material/BedOutlined';
import BathtubOutlined from '@mui/icons-material/BathtubOutlined';
import SquareFootRounded from '@mui/icons-material/SquareFootRounded';
import LocationOnOutlined from '@mui/icons-material/LocationOnOutlined';
import ArrowBackIosNewRounded from '@mui/icons-material/ArrowBackIosNewRounded';
import ArrowForwardIosRounded from '@mui/icons-material/ArrowForwardIosRounded';
import CloseRounded from '@mui/icons-material/CloseRounded';
import IosShareRounded from '@mui/icons-material/IosShareRounded';
import ThreeSixtyRounded from '@mui/icons-material/ThreeSixtyRounded';
import ApartmentOutlined from '@mui/icons-material/ApartmentOutlined';
import BackButton from '../components/BackButton';
import EnquiryForm from '../components/EnquiryForm';
import { StatusDot } from '../components/PropertyCard';
import NotFoundBlock from '../components/NotFoundBlock';
import TourSection from '../components/tour/TourSection';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { api, cachedGet, clearApiCache, errMsg } from '../lib/api';
import { useInView } from '../lib/useInView';
import { imgSrc, imgSrcSet } from '../lib/img';
import { fromApi, perSqft } from '../lib/format';
import { propertyIdFromSlug, propertyPath, setSeoMetadata, SITE_ORIGIN } from '../lib/seo';

// The plot calculator sits at the very bottom of the page, so its code and its drawing logic only download when you scroll near it.
const PlotAreaCalculator = lazy(() => import('../components/PlotAreaCalculator'));

const Row = ({ k, v }) => (
  <Stack direction="row" justifyContent="space-between" alignItems="baseline" sx={{ py: { xs: 1.5, md: 1.5 }, gap: 2, borderBottom: '1px solid', borderColor: 'divider', fontSize: { xs: 14.5, md: 16 } }}>
    <Typography color="text.secondary" sx={{ fontSize: 'inherit', flexShrink: 0 }}>{k}</Typography><Typography sx={{ fontWeight: 600, textAlign: 'right', fontSize: 'inherit', minWidth: 0, overflowWrap: 'anywhere' }}>{v}</Typography>
  </Stack>
);

const GLASS = { color: 'white', bgcolor: 'rgba(14,30,25,.58)', backdropFilter: 'blur(8px)', WebkitBackdropFilter: 'blur(8px)' };

// Phones: a full-width gallery you swipe through (the grid below is for tablets and desktops). Pictures after the first load only as you swipe near them.
function PhoneGallery({ photos, title, onOpen, onShare }) {
  const track = useRef(null);
  const [i, setI] = useState(0);
  const onScroll = () => { const el = track.current; if (!el) return; const n = Math.round(el.scrollLeft / el.clientWidth); setI((c) => (c === n ? c : n)); };
  const dots = Math.min(photos.length, 7), active = photos.length <= 7 ? i : Math.min(dots - 1, Math.round((i / (photos.length - 1)) * (dots - 1)));
  return (
    <Box sx={{ position: 'relative', mx: { xs: -1.5, sm: 0 }, mt: 0.5, borderRadius: { xs: '0 0 20px 20px', sm: '16px' }, overflow: 'hidden', bgcolor: '#e4e9e5' }}>
      <Box ref={track} onScroll={onScroll} sx={{ display: 'flex', overflowX: 'auto', scrollSnapType: 'x mandatory', overscrollBehaviorX: 'contain', scrollbarWidth: 'none', '&::-webkit-scrollbar': { display: 'none' } }}>
        {photos.map((src, k) => (
          <Box key={`${k}-${src}`} component="button" type="button" onClick={() => onOpen(k)} aria-label={`Open photo ${k + 1} of ${photos.length}`} sx={{ flex: '0 0 100%', scrollSnapAlign: 'center', scrollSnapStop: 'always', display: 'block', p: 0, border: 0, bgcolor: 'transparent', aspectRatio: { xs: '4 / 3', sm: '16 / 9' }, cursor: 'zoom-in' }}>
            <Box component="img" src={imgSrc(src, 900)} srcSet={imgSrcSet(src, [480, 800, 1100])} sizes="100vw" loading={k === 0 ? 'eager' : 'lazy'} fetchpriority={k === 0 ? 'high' : 'auto'} decoding="async" draggable={false} alt={`${title}, photo ${k + 1}`} sx={{ display: 'block', width: '100%', height: '100%', objectFit: 'cover' }} />
          </Box>
        ))}
      </Box>
      <Box aria-hidden sx={{ position: 'absolute', left: 0, right: 0, bottom: 0, height: 64, pointerEvents: 'none', background: 'linear-gradient(180deg, transparent, rgba(10,24,19,.45))' }} />
      <IconButton aria-label="Share this property" onClick={onShare} sx={{ position: 'absolute', top: 10, right: 10, width: 40, height: 40, ...GLASS, '&:hover': { bgcolor: 'rgba(14,30,25,.8)' } }}><IosShareRounded sx={{ fontSize: 20 }} /></IconButton>
      {photos.length > 1 && <>
        <Typography aria-live="polite" sx={{ position: 'absolute', right: 12, bottom: 12, px: 1.25, py: 0.25, borderRadius: 5, fontSize: 12.5, fontWeight: 600, fontVariantNumeric: 'tabular-nums', ...GLASS }}>{i + 1} / {photos.length}</Typography>
        <Stack aria-hidden direction="row" spacing={0.625} justifyContent="center" sx={{ position: 'absolute', left: 12, right: 64, bottom: 18, pointerEvents: 'none' }}>
          {Array.from({ length: dots }, (_, d) => <Box key={d} sx={{ height: 6, width: d === active ? 18 : 6, borderRadius: 3, bgcolor: d === active ? 'white' : 'rgba(255,255,255,.55)', transition: 'width .2s ease' }} />)}
        </Stack>
      </>}
    </Box>
  );
}

// Phones: long descriptions are folded to a few lines, so the facts, tour and enquiry form are not pushed far down the page.
function Description({ text, folded }) {
  const [open, setOpen] = useState(false);
  const long = folded && (text || '').length > 230;
  return (
    <>
      <Typography color="text.secondary" sx={{ mt: 1.5, lineHeight: 1.75, maxWidth: 680, fontSize: { xs: 15, md: 16 }, ...(long && !open ? { display: '-webkit-box', WebkitLineClamp: 4, WebkitBoxOrient: 'vertical', overflow: 'hidden' } : {}) }}>{text}</Typography>
      {long && <Button size="small" onClick={() => setOpen((v) => !v)} aria-expanded={open} sx={{ mt: 0.5, ml: -1, minHeight: 40, px: 1, fontWeight: 700 }}>{open ? 'Show less' : 'Read more'}</Button>}
    </>
  );
}

export default function PropertyDetail() {
  const { id: slug } = useParams();
  const id = propertyIdFromSlug(slug);
  const navigate = useNavigate();
  const { can } = useAuth();
  const isAdmin = can('properties', 'edit');
  const [p, setP] = useState(null);
  const [plot, setPlot] = useState(null);
  const [status, setStatus] = useState('loading'); // loading | ready | missing | error
  const [error, setError] = useState('');
  const [galleryStart, setGalleryStart] = useState(0);
  const swipeX = useRef(0);
  const [previewIndex, setPreviewIndex] = useState(null);
  const [plotRef, plotNear] = useInView('600px');
  const isPhone = useMediaQuery((t) => t.breakpoints.down('md'));
  const toast = useToast();
  const [enquiryShown, setEnquiryShown] = useState(false); // the bottom "Enquire now" bar steps aside while the form itself is on screen

  const load = useCallback(() => {
    let live = true;
    setStatus('loading'); setP(null);
    Promise.all([cachedGet(`/properties/${id}`, { ttl: 60000 }), cachedGet(`/properties/${id}/plot`, { ttl: 60000 })]) // often already fetched when the card was hovered
      .then(([a, b]) => { if (live) { setP(fromApi(a)); setPlot(b.plot); setStatus('ready'); } })
      .catch((e) => { if (live) { setStatus(e.response?.status === 404 ? 'missing' : 'error'); setError(errMsg(e, 'Could not load this property.')); } });
    return () => { live = false; };
  }, [id]);
  useEffect(() => {
    if (!id) {
      setP(null);
      setStatus('missing');
      return undefined;
    }
    return load();
  }, [id, load]);
  useEffect(() => {
    if (status === 'ready' && p) {
      const path = propertyPath(p);
      if (window.location.pathname !== path) navigate(path, { replace: true });

      const description = p.description || `${p.title} in ${p.location}. View the available property details and contact propertiesExperts to enquire.`;
      const propertyKind = `${p.type} ${p.mainType} ${p.subtype}`.toLowerCase();
      const isLand = /\b(plot|land|farm|agricultural)\b/.test(propertyKind);
      const schemaType = isLand
        ? 'Place'
        : /\b(apartment|flat|studio|penthouse)\b/.test(propertyKind)
          ? 'Apartment'
          : /\b(house|villa|bungalow|duplex)\b/.test(propertyKind)
            ? 'House'
            : /\b(residential|residence)\b/.test(propertyKind)
              ? 'Residence'
              : 'Place';
      const schema = p.isDemo ? undefined : [
        {
          '@context': 'https://schema.org',
          '@type': schemaType,
          name: p.title,
          description,
          url: new URL(path, SITE_ORIGIN).href,
          ...(p.images.length ? { image: p.images } : {}),
          ...(p.city || p.state ? {
            address: {
              '@type': 'PostalAddress',
              ...(p.city ? { addressLocality: p.city } : {}),
              ...(p.state ? { addressRegion: p.state } : {}),
              addressCountry: 'IN',
            },
          } : {}),
          ...(['Apartment', 'House', 'Residence'].includes(schemaType) && Number(String(p.area).replace(/,/g, '')) > 0 ? {
            floorSize: { '@type': 'QuantitativeValue', value: Number(String(p.area).replace(/,/g, '')), unitCode: 'FTK' },
          } : {}),
        },
        {
          '@context': 'https://schema.org',
          '@type': 'BreadcrumbList',
          itemListElement: [
            { '@type': 'ListItem', position: 1, name: 'Home', item: `${SITE_ORIGIN}/` },
            { '@type': 'ListItem', position: 2, name: p.title, item: new URL(path, SITE_ORIGIN).href },
          ],
        },
      ];

      setSeoMetadata({
        title: `${p.title} in ${p.city || 'Maharashtra'} | propertiesExperts`,
        description,
        canonicalPath: path,
        robots: p.isDemo ? 'noindex,follow' : 'index,follow',
        image: p.images[0],
        schema,
      });
    } else if (status === 'loading') {
      setSeoMetadata({
        title: 'Property details | propertiesExperts',
        description: 'View property information and enquire with the propertiesExperts team.',
        robots: 'noindex,follow',
      });
    } else if (status === 'missing' || status === 'error') {
      setSeoMetadata({
        title: status === 'missing' ? 'Property not found | propertiesExperts' : 'Property temporarily unavailable | propertiesExperts',
        description: 'This property listing is unavailable. Browse current properties across Maharashtra.',
        robots: 'noindex,nofollow',
      });
    }
  }, [id, navigate, p, status]);
  useEffect(() => { setGalleryStart(0); setPreviewIndex(null); }, [id]);
  useEffect(() => {
    if (status !== 'ready' || typeof IntersectionObserver === 'undefined') return undefined;
    const el = document.getElementById('enquire');
    if (!el) return undefined;
    const io = new IntersectionObserver(([e]) => setEnquiryShown(e.isIntersecting), { threshold: 0.25 });
    io.observe(el);
    return () => { io.disconnect(); setEnquiryShown(false); };
  }, [status, id]);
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
  const share = async () => {
    const data = { title: p.title, text: `${p.title} · ${p.price}`, url: window.location.href };
    try {
      if (navigator.share) await navigator.share(data);
      else { await navigator.clipboard.writeText(data.url); toast.success('Link copied.'); }
    } catch (e) { if (e?.name !== 'AbortError') toast.error('Could not share this property.'); }
  };
  const stepGallery = (step) => setGalleryStart((start) => (start + step + photos.length) % photos.length);
  const stepPreview = (step) => setPreviewIndex((current) => (current + step + photos.length) % photos.length);

  if (status === 'loading') return <Container sx={{ py: 12, textAlign: 'center' }}><CircularProgress aria-label="Loading property" /></Container>;
  if (status === 'error') return <Container sx={{ py: 10, maxWidth: 'sm' }}><Alert severity="error" action={<Button color="inherit" size="small" onClick={load}>Try again</Button>}>{error}</Alert></Container>;
  if (status === 'missing' || !p) return <NotFoundBlock title="Property not found" />;
  const showPlot = isAdmin || !!plot;
  const gallery = photos.length > 0 && (
    <>
      {isPhone ? <PhoneGallery photos={photos} title={p.title} onOpen={setPreviewIndex} onShare={share} /> : <>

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
      </>}
        <Dialog open={previewIndex !== null} onClose={() => setPreviewIndex(null)} maxWidth="xl" fullWidth fullScreen={isPhone} aria-label="Property photo preview" PaperProps={{ sx: { bgcolor: '#111', borderRadius: { xs: 0, md: 2 }, overflow: 'hidden' } }}>
          <DialogContent onTouchStart={(e) => { swipeX.current = e.touches[0].clientX; }} onTouchEnd={(e) => { const dx = e.changedTouches[0].clientX - swipeX.current; if (photos.length > 1 && Math.abs(dx) > 50) stepPreview(dx < 0 ? 1 : -1); }} sx={{ position: 'relative', display: 'flex', alignItems: 'center', justifyContent: 'center', p: 0, minHeight: { xs: 0, md: '78vh' }, bgcolor: '#111' }}>
            {previewIndex !== null && <Box component="img" src={imgSrc(photos[previewIndex], 1800)} alt={`${p.title}, photo ${previewIndex + 1}`} sx={{ display: 'block', maxWidth: '100%', maxHeight: { xs: '86dvh', md: '82vh' }, objectFit: 'contain' }} />}
            <IconButton aria-label="Close photo preview" onClick={() => setPreviewIndex(null)} sx={{ position: 'absolute', top: 'max(12px, env(safe-area-inset-top))', right: 12, color: 'white', bgcolor: 'rgba(0,0,0,.5)', '&:hover': { bgcolor: 'rgba(0,0,0,.75)' } }}><CloseRounded /></IconButton>
            {photos.length > 1 && <>
              <IconButton aria-label="Previous photo" onClick={() => stepPreview(-1)} sx={{ position: 'absolute', left: { xs: 8, sm: 20 }, top: '50%', transform: 'translateY(-50%)', color: 'white', bgcolor: 'rgba(0,0,0,.5)', '&:hover': { bgcolor: 'rgba(0,0,0,.75)' } }}><ArrowBackIosNewRounded /></IconButton>
              <IconButton aria-label="Next photo" onClick={() => stepPreview(1)} sx={{ position: 'absolute', right: { xs: 8, sm: 20 }, top: '50%', transform: 'translateY(-50%)', color: 'white', bgcolor: 'rgba(0,0,0,.5)', '&:hover': { bgcolor: 'rgba(0,0,0,.75)' } }}><ArrowForwardIosRounded /></IconButton>
            </>}
            <Typography variant="body2" sx={{ position: 'absolute', bottom: 'max(14px, env(safe-area-inset-bottom))', left: '50%', transform: 'translateX(-50%)', color: 'white', bgcolor: 'rgba(0,0,0,.55)', borderRadius: 5, px: 1.5, py: 0.5 }}>{previewIndex === null ? '' : `${previewIndex + 1} / ${photos.length}`}</Typography>
          </DialogContent>
        </Dialog>
    </>
  );
  const facts = [[<BedOutlined />, p.bedrooms, 'Bedrooms'], [<BathtubOutlined />, p.bathrooms, 'Bathrooms'], [<SquareFootRounded />, p.area, 'Sq.ft.']];
  return (
    <Container maxWidth="lg" sx={{ pt: { xs: 1, md: 5 }, pb: { xs: 'calc(92px + env(safe-area-inset-bottom, 0px))', md: 5 }, px: { xs: 1.5, sm: 3 } }}>
      <Breadcrumbs aria-label="Breadcrumb" sx={{ mb: { xs: 1, md: 2 }, fontSize: 13 }}>
        <MuiLink component={Link} to="/" underline="hover" color="inherit">Home</MuiLink>
        {p.city && <Typography color="text.secondary" sx={{ fontSize: 'inherit' }}>{p.city}</Typography>}
        <Typography color="text.primary" sx={{ fontSize: 'inherit' }}>{p.title}</Typography>
      </Breadcrumbs>
      <BackButton sx={{ mb: { xs: 0.5, md: 2 } }} />

      {isPhone && gallery}

      <Stack direction={{ xs: 'column', md: 'row' }} justifyContent="space-between" alignItems={{ md: 'flex-end' }} spacing={{ xs: 1.5, md: 2 }} sx={{ mt: { xs: 2, md: 0 }, mb: { xs: 2, md: 3 } }}>
        <Box>
          <Stack direction="row" alignItems="center" spacing={1.5} sx={{ mb: 1 }}>
            {p.status && <StatusDot status={p.status} />}
            {isPhone && p.type && <Chip size="small" icon={<ApartmentOutlined />} label={p.type} variant="outlined" sx={{ maxWidth: '60%', fontWeight: 600, '& .MuiChip-icon': { fontSize: 16 } }} />}
          </Stack>
          <Typography variant="h1" sx={{ fontSize: { xs: 27, md: 52 }, lineHeight: { xs: 1.12, md: 1.05 }, textWrap: 'balance', overflowWrap: { xs: 'anywhere', md: 'normal' } }}>{p.title}</Typography>
          <Stack direction="row" spacing={0.5} alignItems="flex-start" color="text.secondary" sx={{ mt: 1, fontSize: { xs: 14.5, md: 16 } }}><LocationOnOutlined fontSize="small" sx={{ mt: '1px' }} /><span>{p.location}</span></Stack>
        </Box>
        <Box sx={{ textAlign: { md: 'right' }, display: { xs: 'flex', md: 'block' }, alignItems: 'baseline', flexWrap: 'wrap', columnGap: 1.25, flexShrink: { md: 0 } }}>
          {isAdmin && <Button component={Link} to={`/admin/properties/${p.id}/edit`} size="small" variant="outlined" sx={{ mb: { md: 1.5 }, mr: { xs: 'auto', md: 0 }, order: { xs: 3, md: 0 }, display: { md: 'block' } }}>Edit property</Button>}
          <Typography sx={{ fontSize: { xs: 28, md: 34 }, fontWeight: 700, lineHeight: 1.05, fontVariantNumeric: 'tabular-nums', color: { xs: 'primary.main', md: 'text.primary' } }}>{p.price}</Typography>
          <Typography variant="body2" color="text.secondary" sx={{ mt: { md: 0.5 } }}>{perSqft(p) && <>About ₹{perSqft(p)} per sq.ft.</>}</Typography>
        </Box>
      </Stack>
      {isPhone && p.hasTour && <Button fullWidth variant="contained" startIcon={<ThreeSixtyRounded />} onClick={() => document.getElementById('tour')?.scrollIntoView()} sx={{ mb: 2.5, minHeight: 48, borderRadius: '12px', fontSize: 15, fontWeight: 700 }}>Take the 360° tour</Button>}

      {!isPhone && gallery}

      <Box sx={{ display: 'grid', gap: { xs: 3, md: 7 }, mt: { xs: 1.5, md: 5 }, gridTemplateColumns: { md: 'minmax(0, 1fr) 360px' }, alignItems: 'start' }}>
        <Box>
          <Box sx={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: { xs: 1, md: 0 }, border: { md: '1px solid' }, borderColor: 'divider', borderRadius: '10px', bgcolor: { md: 'white' }, '& > div + div': { borderLeft: { md: '1px solid' }, borderColor: 'divider' } }}>
            {facts.map(([icon, val, label]) => (
              <Stack key={label} alignItems="center" spacing={0.25} sx={{ py: { xs: 1.5, md: 2 }, minWidth: 0, color: 'primary.main', borderRadius: { xs: '14px', md: 0 }, bgcolor: { xs: '#edf2ee', md: 'transparent' } }}>{icon}<Typography sx={{ fontWeight: 700, color: 'text.primary', fontSize: { xs: 17, md: 16 }, lineHeight: 1.3 }}>{val}</Typography><Typography variant="caption" color="text.secondary" sx={{ lineHeight: 1.2 }}>{label}</Typography></Stack>
            ))}
          </Box>
          <Typography variant="h3" component="h2" sx={{ fontSize: { xs: 22, md: 28 }, mt: { xs: 3.5, md: 5 } }}>About this property</Typography>
          <Description text={p.description} folded={isPhone} />
          <Typography variant="h3" component="h2" sx={{ fontSize: { xs: 22, md: 28 }, mt: { xs: 3.5, md: 5 }, mb: 0.5 }}>Details</Typography>
          <Box sx={{ maxWidth: 680, borderTop: '1px solid', borderColor: 'divider' }}>
            <Row k="Property type" v={p.type} /><Row k="Status" v={p.status} /><Row k="Location" v={p.location} /><Row k="Built-up area" v={`${p.area} sq.ft.`} /><Row k="Listing ID" v={`HV-${String(p.id).padStart(4, '0')}`} />
          </Box>
          {/* Only listings that have a tour show this; the viewer itself loads when the button is pressed. */}
          {p.hasTour && <Box id="tour" sx={{ scrollMarginTop: { xs: 68, md: 92 } }}><TourSection key={p.id} propertyId={p.id} poster={photos[0]} title={p.title} /></Box>}
        </Box>
        <Box id="enquire" sx={{ position: { md: 'sticky' }, top: 92, scrollMarginTop: 68, bgcolor: 'white', border: '1px solid', borderColor: 'divider', borderRadius: { xs: '16px', md: '10px' }, p: { xs: 2.5, md: 3 }, boxShadow: { xs: '0 6px 24px rgba(14,36,30,.07)', md: 'none' } }}>
          <Typography variant="h5" component="h2" sx={{ fontFamily: 'Newsreader, Georgia, serif', fontWeight: 500, mb: 0.5, fontSize: { xs: 23, md: 24 } }}>Interested in this property?</Typography>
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

      {/* Phones only: the enquiry form is far down the page, so price and an "Enquire now" button stay within thumb reach (until the form itself is on screen). */}
      <Stack direction="row" alignItems="center" justifyContent="space-between" spacing={2} sx={{ display: { xs: 'flex', md: 'none' }, position: 'fixed', left: 0, right: 0, bottom: 0, zIndex: (t) => t.zIndex.appBar - 1, px: 2, pt: 1.25, pb: 'max(10px, env(safe-area-inset-bottom))', bgcolor: 'rgba(255,255,255,.96)', backdropFilter: 'blur(10px)', WebkitBackdropFilter: 'blur(10px)', borderTop: '1px solid', borderColor: 'divider', boxShadow: '0 -6px 20px rgba(14,36,30,.08)', transform: enquiryShown ? 'translateY(110%)' : 'none', visibility: enquiryShown ? 'hidden' : 'visible', transition: `transform .25s ease, visibility 0s linear ${enquiryShown ? '.25s' : '0s'}`, '@media (prefers-reduced-motion: reduce)': { transition: 'none' } }}>
        <Box sx={{ minWidth: 0 }}>
          <Typography noWrap sx={{ fontSize: 21, fontWeight: 700, lineHeight: 1.2, fontVariantNumeric: 'tabular-nums' }}>{p.price}</Typography>
          {perSqft(p) && <Typography variant="caption" color="text.secondary" noWrap sx={{ display: 'block', lineHeight: 1.3 }}>About ₹{perSqft(p)} per sq.ft.</Typography>}
        </Box>
        <Button variant="contained" size="large" onClick={() => document.getElementById('enquire')?.scrollIntoView()} sx={{ flexShrink: 0, px: 3.5, minHeight: 48, borderRadius: '12px', fontSize: 15.5, fontWeight: 700 }}>Enquire now</Button>
      </Stack>
    </Container>
  );
}
