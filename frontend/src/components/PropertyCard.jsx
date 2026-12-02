/*
 * Copyright (c) 2026 PropertyBricks. All Rights Reserved.
 * Proprietary software of Tanmay Nirgude and Sahil Somani. Copying, modification,
 * redistribution, sublicensing or commercial use without written permission is
 * prohibited. See the LICENSE file in the project root.
 */
import { memo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Box, Chip, IconButton, Skeleton, Stack, Typography } from '@mui/material';
import FavoriteBorderRounded from '@mui/icons-material/FavoriteBorderRounded';
import FavoriteRounded from '@mui/icons-material/FavoriteRounded';
import BedOutlined from '@mui/icons-material/BedOutlined';
import BathtubOutlined from '@mui/icons-material/BathtubOutlined';
import SquareFootRounded from '@mui/icons-material/SquareFootRounded';
import LocationOnOutlined from '@mui/icons-material/LocationOnOutlined';
import { imgSrc, imgSrcSet } from '../lib/img';
import { prefetchProperty } from '../lib/prefetch';

// Very narrow phones (under 360 px) get a shorter label so the status is never cut off.
const SHORT_STATUS = { 'Ready to move': 'Ready', 'Under construction': 'Under constr.' };
const NARROW = '@media (max-width:359px)';
export const StatusDot = ({ status }) => (
  <Stack direction="row" spacing={0.75} alignItems="center" sx={{ fontSize: { xs: 11.5, sm: 13 }, color: 'text.secondary', whiteSpace: 'nowrap', minWidth: 0, '& span': { overflow: 'hidden', textOverflow: 'ellipsis' }, '& .short': { display: 'none' }, [NARROW]: { '& .full': { display: SHORT_STATUS[status] ? 'none' : 'inline' }, '& .short': { display: SHORT_STATUS[status] ? 'inline' : 'none' } } }}>
    <Box sx={{ width: 8, height: 8, flexShrink: 0, borderRadius: '50%', bgcolor: status === 'Ready to move' ? '#2f8f5b' : '#c58a1b' }} /><span className="full">{status}</span><span className="short">{SHORT_STATUS[status] || status}</span>
  </Stack>
);

// On phones a card is a compact row (small photo on the left, details on the right) so about three fit on one screen;
// from tablet width up it is the large photo-on-top card.
const THUMB = 104;
const rowOnPhone = { display: { xs: 'grid', sm: 'block' }, gridTemplateColumns: { xs: `${THUMB}px minmax(0, 1fr)` } };

// Same outline as a real card, so the page does not jump when the listings arrive.
export const PropertyCardSkeleton = () => (
  <Box aria-hidden sx={{ bgcolor: 'background.paper', border: '1px solid', borderColor: 'divider', borderRadius: '10px', overflow: 'hidden', ...rowOnPhone }}>
    <Skeleton variant="rectangular" animation="wave" sx={{ aspectRatio: { sm: '4 / 3' }, height: { xs: '100%', sm: 'auto' }, minHeight: { xs: 98, sm: 0 }, width: '100%' }} />
    <Box sx={{ p: { xs: '8px 10px', sm: 2.5 } }}>
      <Skeleton width="45%" sx={{ height: { xs: 22, sm: 34 } }} /><Skeleton width="80%" sx={{ height: { xs: 18, sm: 26 } }} /><Skeleton width="55%" sx={{ height: { xs: 16, sm: 22 } }} />
      <Skeleton width="100%" sx={{ height: { xs: 16, sm: 20 }, mt: { xs: 0.5, sm: 2.5 } }} />
    </Box>
  </Box>
);

// memo: a card only re-renders when its own property changes, not every time the list around it updates (for example when the next page loads).
const PropertyCard = memo(function PropertyCard({ p }) {
  const [saved, setSaved] = useState(false);
  const warm = () => prefetchProperty(p.id);
  const img = p.images[0];
  const spec = { alignItems: 'center', minWidth: 0, '& svg': { fontSize: { xs: 15, sm: 20 } } };
  return (
    <Box component="article" sx={{ position: 'relative', bgcolor: 'background.paper', border: '1px solid', borderColor: 'divider', borderRadius: '10px', overflow: 'hidden', contentVisibility: 'auto', containIntrinsicSize: { xs: 'auto 104px', sm: 'auto 430px' }, '&:hover': { borderColor: '#aebbb3' }, '&:hover img': { transform: 'scale(1.03)' } }}>
      <Box component={Link} to={`/property/${p.id}`} onMouseEnter={warm} onFocus={warm} onTouchStart={warm} sx={{ color: 'inherit', textDecoration: 'none', ...rowOnPhone }}>
        <Box sx={{ position: 'relative', aspectRatio: { sm: '4 / 3' }, minHeight: { xs: 98, sm: 0 }, overflow: 'hidden', bgcolor: '#e4e9e5' }}>
          {img && <Box component="img" src={imgSrc(img, 800)} srcSet={imgSrcSet(img, [240, 480, 800, 1200])} sizes="(min-width:1200px) 380px, (min-width:600px) 45vw, 104px" width="800" height="600" alt={p.title} loading="lazy" decoding="async" sx={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover', display: 'block', transition: 'transform .4s ease', '@media (prefers-reduced-motion: reduce)': { transition: 'none' } }} />}
          <Chip size="small" label={p.tag === 'New' ? 'Just added' : p.tag} sx={{ position: 'absolute', left: { xs: 6, sm: 12 }, top: { xs: 'auto', sm: 12 }, bottom: { xs: 6, sm: 'auto' }, bgcolor: 'white', height: { xs: 20, sm: 24 }, fontSize: { xs: 10.5, sm: 13 }, '& .MuiChip-label': { px: { xs: 0.875, sm: 1 } } }} />
        </Box>
        <Box sx={{ p: { xs: '8px 10px', sm: 2.5 }, minWidth: 0, display: 'flex', flexDirection: 'column', justifyContent: 'center' }}>
          <Stack direction="row" justifyContent="space-between" alignItems="baseline" spacing={1}>
            <Typography sx={{ fontSize: { xs: 16.5, sm: 22 }, fontWeight: 700, fontVariantNumeric: 'tabular-nums', lineHeight: { xs: 1.3, sm: 1.5 }, flexShrink: 0 }}>{p.price}</Typography>
            <StatusDot status={p.status} />
          </Stack>
          <Typography variant="h6" component="h3" sx={{ fontSize: { xs: 14, sm: 17 }, fontWeight: 600, mt: { xs: 0, sm: 0.5 }, lineHeight: { xs: 1.35, sm: 1.6 }, overflow: { xs: 'hidden', sm: 'visible' }, textOverflow: 'ellipsis', whiteSpace: { xs: 'nowrap', sm: 'normal' } }}>{p.title}</Typography>
          <Stack direction="row" alignItems="center" spacing={0.5} sx={{ color: 'text.secondary', mt: { xs: 0.125, sm: 0.5 }, minWidth: 0 }}>
            <LocationOnOutlined sx={{ fontSize: { xs: 14, sm: 16 }, flexShrink: 0 }} /><Typography variant="body2" noWrap sx={{ fontSize: { xs: 12.5, sm: 14 } }}>{p.location}</Typography>
          </Stack>
          <Stack direction="row" spacing={{ xs: 1.5, sm: 2.5 }} sx={{ color: 'text.secondary', fontSize: { xs: 12, sm: 14 }, mt: { xs: 0.75, sm: 2 }, pt: { xs: 0, sm: 1.5 }, borderTopWidth: { xs: 0, sm: 1 }, borderTopStyle: 'solid', borderTopColor: 'divider' }}>
            <Stack direction="row" spacing={0.5} title={`${p.bedrooms} bedrooms`} sx={spec}><BedOutlined /><span>{p.bedrooms}<Box component="span" sx={{ display: { xs: 'none', sm: 'inline' } }}> bed</Box></span></Stack>
            <Stack direction="row" spacing={0.5} title={`${p.bathrooms} bathrooms`} sx={spec}><BathtubOutlined /><span>{p.bathrooms}<Box component="span" sx={{ display: { xs: 'none', sm: 'inline' } }}> bath</Box></span></Stack>
            <Stack direction="row" spacing={0.5} sx={spec}><SquareFootRounded /><span>{p.area} sq.ft.</span></Stack>
          </Stack>
        </Box>
      </Box>
      <IconButton aria-label={saved ? 'Remove from saved' : 'Save property'} aria-pressed={saved} onClick={() => setSaved(!saved)} sx={{ position: 'absolute', top: { xs: 4, sm: 8 }, right: { xs: 'auto', sm: 8 }, left: { xs: THUMB - 36, sm: 'auto' }, p: { xs: 0.5, sm: 1 }, bgcolor: 'rgba(255,255,255,.92)', '&:hover': { bgcolor: 'white' }, '& svg': { fontSize: { xs: 18, sm: 24 } } }}>
        {saved ? <FavoriteRounded color="error" /> : <FavoriteBorderRounded />}
      </IconButton>
    </Box>
  );
});
export default PropertyCard;
