/*
 * Copyright (c) 2026 PropertyBricks. All Rights Reserved.
 * Proprietary software of Tanmay Nirgude and Sahil Somani. Copying, modification,
 * redistribution, sublicensing or commercial use without written permission is
 * prohibited. See the LICENSE file in the project root.
 */
import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Alert, Badge, Box, Button, Chip, Container, IconButton, InputBase, MenuItem, Pagination, Select, Stack, Typography, useMediaQuery } from '@mui/material';
import SearchRounded from '@mui/icons-material/SearchRounded';
import TuneRounded from '@mui/icons-material/TuneRounded';
import SellOutlined from '@mui/icons-material/SellOutlined';
import EventAvailableOutlined from '@mui/icons-material/EventAvailableOutlined';
import SupportAgentOutlined from '@mui/icons-material/SupportAgentOutlined';
import PropertyCard, { PropertyCardSkeleton } from '../components/PropertyCard';
import { useFacets } from '../context/CatalogContext';
import { usePage } from '../lib/usePage';
import useStartListing from '../lib/useStartListing';
import { BUDGETS, fromApi } from '../lib/format';
import { setSeoMetadata } from '../lib/seo';

const SORTS = { featured: 'Featured first', low: 'Price: low to high', high: 'Price: high to low', area: 'Largest area' };
const PAGE_SIZE = 6; // 3 columns x 2 rows on desktop, 2 x 3 on tablets, a short list of compact cards on phones
const GRID = { display: 'grid', gap: { xs: 1.25, sm: 3 }, gridTemplateColumns: { xs: '1fr', sm: 'repeat(2, 1fr)', lg: 'repeat(3, 1fr)' } };
const HIGHLIGHTS = [[SellOutlined, 'Clear pricing'], [EventAvailableOutlined, 'Easy visits'], [SupportAgentOutlined, 'Expert help']];
const scrollToListings = () => document.getElementById('listings')?.scrollIntoView();

// One cell of the search bar. On phones the three drop-downs sit side by side under the search box; on desktop everything is one row.
function Field({ label, noLeftXs, noLeftMd, hideLabelXs, children }) {
  return (
    <Box sx={{ flex: 1, minWidth: 0, px: { xs: 0.875, md: 2.5 }, py: { xs: 0.5, md: 1.25 }, '&:first-of-type': { px: { xs: 0, md: 2.5 }, pt: { xs: 0, md: 1.25 }, pb: { xs: 0.5, md: 1.25 } }, borderLeftWidth: { xs: noLeftXs ? 0 : 1, md: noLeftMd ? 0 : 1 }, borderLeftStyle: 'solid', borderLeftColor: 'divider' }}>
      <Typography variant="caption" sx={{ display: { xs: hideLabelXs ? 'none' : 'block', md: 'block' }, fontWeight: 600, color: 'text.secondary', fontSize: { xs: 10.5, md: 12 }, lineHeight: { xs: 1.2, md: 1.66 }, whiteSpace: 'nowrap' }}>{label}</Typography>
      {children}
    </Box>
  );
}
// Keeps the current choice in the list even before the filter lists have loaded (for example a shared link such as /?city=Pune).
const withCurrent = (list, current) => (current !== 'all' && !list.includes(current) ? [...list, current] : list);
const Pick = ({ label, value, onChange, options }) => (
  <Select variant="standard" disableUnderline fullWidth value={value} onChange={(e) => onChange(e.target.value)} SelectDisplayProps={{ 'aria-label': label }}
    sx={{ fontWeight: 500, fontSize: { xs: 13, md: 16 }, '& .MuiSelect-select': { py: { xs: 0.25, md: 0.5 }, pr: { xs: '15px !important', md: '32px !important' } }, '& .MuiSelect-icon': { fontSize: { xs: 18, md: 24 }, right: { xs: -3, md: 0 } } }}>
    {options.map(([v, t]) => <MenuItem key={v} value={v}>{t}</MenuItem>)}
  </Select>
);

export default function Home() {
  const { cities: CITIES, types: TYPES } = useFacets();
  const startListing = useStartListing();
  const [sp, setSp] = useSearchParams();
  const search = sp.toString();
  const isPhone = useMediaQuery((t) => t.breakpoints.down('sm'));
  const [showFilters, setShowFilters] = useState(false); // phones: City / Type / Budget open from the filter icon
  const f = { q: sp.get('q') || '', city: sp.get('city') || 'all', type: sp.get('type') || 'all', budget: sp.get('budget') || 'any', sort: sp.get('sort') || 'featured' };
  const page = Math.max(1, parseInt(sp.get('page'), 10) || 1);
  // Changing any filter goes back to page 1.
  const set = (k, v) => { const n = new URLSearchParams(sp); v && !['all', 'any', 'featured'].includes(v) ? n.set(k, v) : n.delete(k); n.delete('page'); setSp(n, { replace: true }); };
  // The page number lives in the address, so Back from a property returns to the same page.
  const goPage = (p, { replace = false, scroll = true } = {}) => { const n = new URLSearchParams(sp); p > 1 ? n.set('page', String(p)) : n.delete('page'); setSp(n, { replace }); if (scroll) scrollToListings(); };
  const range = BUDGETS.find((b) => b.id === f.budget) || BUDGETS[0];
  const { items: list, total, loading, error, reload } = usePage(
    '/properties', { q: f.q.trim(), city: f.city, type: f.type, budget: f.budget, sort: f.sort }, { page, pageSize: PAGE_SIZE, map: fromApi, debounce: 300, cacheTtl: 30000 });
  const pageCount = Math.max(1, Math.ceil(total / PAGE_SIZE));
  useEffect(() => {
    setSeoMetadata({
      title: 'Properties for Sale and Rent in Maharashtra | propertiesExperts',
      description: 'Browse homes, flats, plots and other properties for sale or rent across Maharashtra. Compare listing details and contact propertiesExperts with your enquiry.',
      canonicalPath: '/',
      robots: search ? 'noindex,follow' : 'index,follow',
      schema: [
        { '@context': 'https://schema.org', '@type': 'Organization', name: 'propertiesExperts', url: 'https://propertiesexperts.in/' },
        { '@context': 'https://schema.org', '@type': 'WebSite', name: 'propertiesExperts', url: 'https://propertiesexperts.in/' },
      ],
    });
  }, [search]);
  // A page that no longer exists (for example after a property was deleted) falls back to the last one.
  useEffect(() => { if (!loading && !error && total > 0 && page > pageCount) goPage(pageCount, { replace: true, scroll: false }); }); // eslint-disable-line react-hooks/exhaustive-deps
  const from = (page - 1) * PAGE_SIZE + 1;
  const active = [f.q && ['q', `“${f.q}”`], f.city !== 'all' && ['city', f.city], f.type !== 'all' && ['type', f.type], f.budget !== 'any' && ['budget', range.label]].filter(Boolean);
  const clear = () => setSp({}, { replace: true });
  const filterCount = [f.city !== 'all', f.type !== 'all', f.budget !== 'any'].filter(Boolean).length;

  return (
    <>
      <Box className="hero" sx={{ color: 'white' }}>
        <Container maxWidth="lg" sx={{ pt: { xs: 3, sm: 8, md: 12 }, pb: { xs: 3, sm: 8, md: 11 }, px: { xs: 1.5, sm: 3 } }}>
          <Typography variant="h1" sx={{ fontSize: { xs: 30, sm: 42, md: 68 }, maxWidth: 720, textWrap: 'balance' }}>Properties for sale and rent across Maharashtra</Typography>
          <Typography sx={{ fontSize: { xs: 15, sm: 18 }, lineHeight: 1.5, mt: { xs: 1, sm: 2 }, maxWidth: 520, color: 'rgba(255,255,255,.85)' }}>Villas, apartments and farmhouses in Nashik, Pune, Mumbai and beyond.</Typography>
          <Stack direction="row" component="ul" sx={{ listStyle: 'none', p: 0, m: 0, mt: { xs: 1.75, sm: 2.5 }, flexWrap: 'wrap', columnGap: { xs: 2, sm: 3 }, rowGap: 1 }}>
            {HIGHLIGHTS.map(([Icon, label]) => (
              <Stack key={label} component="li" direction="row" alignItems="center" spacing={0.75} sx={{ fontSize: { xs: 12.5, sm: 14 }, fontWeight: 500, color: 'rgba(255,255,255,.92)' }}>
                <Icon sx={{ fontSize: { xs: 16, sm: 19 }, color: '#e3c394' }} /><span>{label}</span>
              </Stack>
            ))}
          </Stack>
          <Button onClick={startListing} variant="outlined" size="small" sx={{ mt: { xs: 1.5, sm: 2 }, color: 'white', borderColor: 'rgba(255,255,255,.55)', textTransform: 'none', '&:hover': { borderColor: 'white', bgcolor: 'rgba(255,255,255,.1)' } }}>Own a property? List it with us</Button>
          <Stack role="search" direction={{ xs: 'column', md: 'row' }} alignItems={{ md: 'center' }} sx={{ mt: { xs: 2.25, sm: 5 }, bgcolor: 'white', color: 'text.primary', borderRadius: { xs: '14px', md: '14px' }, p: { xs: 0.625, md: 1 }, maxWidth: 1000, boxShadow: '0 20px 50px rgba(0,0,0,.22)' }}>
            <Field label="Search" noLeftXs noLeftMd hideLabelXs>
              <Stack direction="row" alignItems="center" spacing={1} sx={{ bgcolor: { xs: '#f3f5f2', md: 'transparent' }, borderRadius: '10px', px: { xs: 1.25, md: 0 }, minHeight: { xs: 44, md: 'auto' } }}>
                <SearchRounded sx={{ display: { md: 'none' }, color: 'text.secondary', fontSize: 22 }} />
                <InputBase fullWidth placeholder="Name, city or type" value={f.q} onChange={(e) => set('q', e.target.value)}
                  onKeyDown={(e) => { if (e.key === 'Enter') { e.target.blur(); scrollToListings(); } }}
                  inputProps={{ 'aria-label': 'Search properties', enterKeyHint: 'search' }} sx={{ fontWeight: 500, fontSize: { xs: 16, md: 16 }, py: { xs: 0.25, md: 0 } }} />
                <IconButton aria-label="Filters" aria-expanded={showFilters} onClick={() => setShowFilters((v) => !v)} sx={{ display: { sm: 'none' }, mr: -0.75, width: 40, height: 40, color: showFilters || filterCount ? 'primary.main' : 'text.secondary', bgcolor: showFilters ? 'rgba(31,74,61,.1)' : 'transparent' }}>
                  <Badge color="secondary" badgeContent={filterCount} invisible={!filterCount}><TuneRounded /></Badge>
                </IconButton>
              </Stack>
            </Field>
            {/* On phones these three share one row (grid); on desktop `contents` lets them join the single row above. */}
            <Box sx={{ display: { xs: showFilters ? 'grid' : 'none', sm: 'grid', md: 'contents' }, gridTemplateColumns: 'minmax(0, 1fr) minmax(0, 1fr) minmax(0, 1.1fr)', borderTopWidth: { xs: 1, md: 0 }, borderTopStyle: 'solid', borderTopColor: 'divider' }}>
              <Field label="City" noLeftXs><Pick label="City" value={f.city} onChange={(v) => set('city', v)} options={[['all', 'All cities'], ...withCurrent(CITIES, f.city).map((c) => [c, c])]} /></Field>
              <Field label={<><Box component="span" sx={{ display: { xs: 'none', md: 'inline' } }}>Property type</Box><Box component="span" sx={{ display: { md: 'none' } }}>Type</Box></>}><Pick label="Property type" value={f.type} onChange={(v) => set('type', v)} options={[['all', 'All types'], ...withCurrent(TYPES, f.type).map((t) => [t, t])]} /></Field>
              <Field label="Budget"><Pick label="Budget" value={f.budget} onChange={(v) => set('budget', v)} options={BUDGETS.map((b) => [b.id, b.label])} /></Field>
            </Box>
            <Button variant="contained" size="large" startIcon={<SearchRounded />} onClick={scrollToListings} sx={{ display: { xs: 'none', md: 'inline-flex' }, m: 0.5, px: 3, minHeight: 52 }}>Search</Button>
          </Stack>
        </Container>
      </Box>

      <Container maxWidth="lg" id="listings" sx={{ pt: { xs: 3, sm: 6, md: 8 }, px: { xs: 1.5, sm: 3 }, scrollMarginTop: { xs: 60, md: 72 } }}>
        <Stack direction="row" justifyContent="space-between" alignItems="flex-end" spacing={1.5} sx={{ mb: { xs: 1.25, sm: 3 } }}>
          <Box sx={{ minWidth: 0 }}>
            <Typography variant="h2" sx={{ fontSize: { xs: 22, md: 40 } }}>Properties</Typography>
            <Typography color="text.secondary" sx={{ mt: 0.25, fontSize: { xs: 12.5, sm: 16 } }}>
              {loading ? 'Loading…' : total === 0 ? 'No matches' : total <= PAGE_SIZE ? `Showing all ${total}` : `Showing ${from}–${from + list.length - 1} of ${total}`}
            </Typography>
          </Box>
          <Select size="small" value={f.sort} onChange={(e) => set('sort', e.target.value)} inputProps={{ 'aria-label': 'Sort properties' }} sx={{ minWidth: { xs: 0, sm: 200 }, width: { xs: 158, sm: 'auto' }, bgcolor: 'white', fontSize: { xs: 13.5, sm: 16 }, '& .MuiSelect-select': { py: { xs: 0.75, sm: 1 }, pl: { xs: 1.25, sm: 1.75 } } }}>
            {Object.entries(SORTS).map(([k, t]) => <MenuItem key={k} value={k}>{t}</MenuItem>)}
          </Select>
        </Stack>
        {active.length > 0 && (
          <Stack direction="row" flexWrap="wrap" alignItems="center" sx={{ gap: 0.75, mb: { xs: 1.25, sm: 3 } }}>
            {active.map(([k, t]) => <Chip key={k} size={isPhone ? 'small' : 'medium'} label={t} variant="outlined" onDelete={() => set(k, '')} />)}
            <Button size="small" onClick={clear}>Clear all</Button>
          </Stack>
        )}
        {loading ? (
          <Box role="status" aria-label="Loading properties" sx={GRID}>{Array.from({ length: PAGE_SIZE }, (_, i) => <PropertyCardSkeleton key={i} />)}</Box>
        ) : error ? (
          <Alert severity="error" action={<Button color="inherit" size="small" onClick={reload}>Try again</Button>}>{error}</Alert>
        ) : list.length > 0 ? (
          <>
            <Box sx={GRID}>{list.map((p, i) => <PropertyCard key={p.id} p={p} eager={i < 3} />)}</Box>
            {pageCount > 1 && (
              <Stack component="nav" aria-label="Pages of properties" alignItems="center" spacing={0.75} sx={{ mt: { xs: 2, sm: 4 } }}>
                <Pagination count={pageCount} page={page} onChange={(_, v) => goPage(v)} color="primary" shape="rounded" boundaryCount={1} siblingCount={isPhone ? 0 : 1} size={isPhone ? 'medium' : 'large'} />
                <Typography variant="caption" color="text.secondary">Page {page} of {pageCount}</Typography>
              </Stack>
            )}
          </>
        ) : (
          <Box sx={{ py: { xs: 5, sm: 8 }, px: 2, textAlign: 'center', border: '1px dashed', borderColor: 'divider', borderRadius: '10px' }}>
            <Typography variant="h5" component="p">No properties match these filters</Typography>
            <Typography color="text.secondary" sx={{ my: 1 }}>Try a different city or budget, or clear the filters.</Typography>
            <Button variant="contained" onClick={clear}>Clear filters</Button>
          </Box>
        )}
      </Container>
    </>
  );
}
