/*
 * Copyright (c) 2026 PropertyBricks. All Rights Reserved.
 * Proprietary software of Tanmay Nirgude and Sahil Somani. Copying, modification,
 * redistribution, sublicensing or commercial use without written permission is
 * prohibited. See the LICENSE file in the project root.
 */
import { Link } from 'react-router-dom';
import { Box, Button, IconButton, Stack, Typography } from '@mui/material';
import HomeOutlined from '@mui/icons-material/HomeOutlined';
import ApartmentOutlined from '@mui/icons-material/ApartmentOutlined';
import PlaceOutlined from '@mui/icons-material/PlaceOutlined';
import VpnKeyOutlined from '@mui/icons-material/VpnKeyOutlined';
import MailOutline from '@mui/icons-material/MailOutline';
import PersonOutline from '@mui/icons-material/PersonOutline';
import PhoneOutlined from '@mui/icons-material/PhoneOutlined';
import ChevronRightRounded from '@mui/icons-material/ChevronRightRounded';
import ArrowForwardRounded from '@mui/icons-material/ArrowForwardRounded';
import Logo from './Logo';
import useStartListing from '../lib/useStartListing';
import { MAIN_TYPES } from '../config/propertyTypes';
import { CONTACT, SOCIALS, GOLD, MUTED, COPYRIGHT_NOTICE, PRIVACY_NOTICE } from './footerData';

const LINE = 'rgba(196,154,101,.28)';
const ICONS = { Home: HomeOutlined, Properties: ApartmentOutlined, 'Plots / Lands': PlaceOutlined, Rentals: VpnKeyOutlined, Contact: MailOutline };
const MENU = [['Home', '/'], ...MAIN_TYPES.map((t) => [t, `/?type=${encodeURIComponent(t)}#listings`]), ['Contact', '/contact']];

// Compact footer for phones only (the full footer is in Footer.jsx and shows from 600 px up).
export default function MobileFooter() {
  const startListing = useStartListing();
  const socials = SOCIALS.filter((x) => x.url);
  return (
    <Box component="footer" sx={{ display: { xs: 'block', sm: 'none' }, position: 'relative', overflow: 'hidden', color: 'white', mt: 5, pt: 3.5, pb: 'max(20px, env(safe-area-inset-bottom))', px: 2.5, background: 'linear-gradient(180deg,#12302a 0%,#0d2620 100%)' }}>
      {/* faint skyline in the corner */}
      <Box aria-hidden component="svg" viewBox="0 0 200 160" sx={{ position: 'absolute', top: 40, right: -10, width: 190, height: 150, opacity: 0.22, pointerEvents: 'none' }}>
        <path d="M10 160V90l30-20v90zM48 160V60l40-28v128zM96 160V100l30-18v78zM132 160V20l36-14v154z" fill="none" stroke={GOLD} strokeWidth="1.2" />
      </Box>
      <Box aria-hidden sx={{ position: 'absolute', top: 0, left: 0, right: 0, height: 3, background: `linear-gradient(90deg, transparent, ${GOLD}, transparent)` }} />

      <Box sx={{ position: 'relative' }}>
        <Logo size={38} variant="dark" />
        <Typography sx={{ color: 'rgba(255,255,255,.88)', mt: 1.5, maxWidth: 270, fontSize: 15, lineHeight: 1.5 }}>Homes across Maharashtra, with the details you need to compare them.</Typography>
        {socials.length > 0 && (
          <Stack direction="row" spacing={1.25} flexWrap="wrap" useFlexGap sx={{ mt: 2.25 }}>
            {socials.map(({ label, Icon, url }) => (
              <IconButton key={label} component="a" href={url} target="_blank" rel="noopener noreferrer" aria-label={label} sx={{ width: 40, height: 40, color: GOLD, border: `1px solid ${GOLD}`, '&:hover': { bgcolor: GOLD, color: '#12302a' } }}>
                <Icon sx={{ fontSize: 20 }} />
              </IconButton>
            ))}
          </Stack>
        )}

        <Box component="nav" aria-label="Footer" sx={{ mt: 3, borderTop: `1px solid ${LINE}` }}>
          {MENU.map(([t, to]) => {
            const Icon = ICONS[t] || HomeOutlined;
            return (
              <Box key={t} component={Link} to={to} sx={{ display: 'flex', alignItems: 'center', gap: 2, minHeight: 50, color: 'white', textDecoration: 'none', fontSize: 16, borderBottom: `1px solid ${LINE}`, '&:active': { bgcolor: 'rgba(255,255,255,.04)' } }}>
                <Icon sx={{ fontSize: 22, color: GOLD }} />
                <Box component="span" sx={{ flex: 1 }}>{t}</Box>
                <ChevronRightRounded sx={{ color: MUTED }} />
              </Box>
            );
          })}
        </Box>

        <Button fullWidth onClick={startListing} sx={{ mt: 3, minHeight: 46, border: `1px solid ${GOLD}`, color: GOLD, fontWeight: 700, '&:hover': { bgcolor: GOLD, color: '#12302a' } }}>List your property</Button>

        <Stack direction="row" alignItems="center" spacing={1.5} sx={{ mt: 2, p: 1.5, borderRadius: '14px', border: `1px solid ${LINE}`, bgcolor: 'rgba(255,255,255,.04)' }}>
          <Box sx={{ width: 46, height: 46, flex: 'none', display: 'grid', placeItems: 'center', borderRadius: '10px', bgcolor: 'rgba(255,255,255,.07)', color: GOLD }}><HomeOutlined /></Box>
          <Box sx={{ flex: 1, minWidth: 0, pl: 1.25, borderLeft: `1px solid ${LINE}` }}>
            <Typography sx={{ fontWeight: 600, fontSize: 16, lineHeight: 1.25 }}>Get in Touch</Typography>
            <Typography sx={{ color: MUTED, fontSize: 12, lineHeight: 1.35 }}>Have a property to list or a query?</Typography>
          </Box>
          <Button component={Link} to="/contact" endIcon={<ArrowForwardRounded sx={{ fontSize: '17px !important' }} />} sx={{ flex: 'none', bgcolor: '#e6b873', color: '#12302a', fontWeight: 700, fontSize: 13.5, px: 1.5, minHeight: 40, whiteSpace: 'nowrap', '&:hover': { bgcolor: '#f0c787' } }}>Contact Us</Button>
        </Stack>

        <Box sx={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1.5fr', mt: 2.5, textAlign: 'center' }}>
          {[
            [PersonOutline, CONTACT.name, null],
            [PhoneOutlined, CONTACT.phone, `tel:${CONTACT.tel}`],
            [MailOutline, CONTACT.email, `mailto:${CONTACT.email}`],
          ].map(([Icon, text, href], i) => (
            <Box key={text} component={href ? 'a' : 'div'} href={href || undefined} sx={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 0.5, px: 0.75, minWidth: 0, color: 'white', textDecoration: 'none', borderLeft: i ? `1px solid ${LINE}` : 0 }}>
              <Icon sx={{ color: GOLD, fontSize: 22 }} />
              <Box component="span" sx={{ fontSize: 12.5, lineHeight: 1.3, overflowWrap: 'anywhere' }}>{text}</Box>
            </Box>
          ))}
        </Box>

        <Box sx={{ mt: 3, pt: 2.25, borderTop: `1px solid ${LINE}`, textAlign: 'center', color: '#8fa399' }}>
          <Typography sx={{ fontSize: 13.5, color: 'rgba(255,255,255,.9)' }}>{COPYRIGHT_NOTICE}</Typography>
          <Typography sx={{ fontSize: 12, mt: 0.75, lineHeight: 1.45 }}>{PRIVACY_NOTICE}</Typography>
          <Typography sx={{ fontSize: 12, mt: 0.75, lineHeight: 1.45 }}>Demo catalogue. Prices, locations and descriptions are illustrative; replace them before launch.</Typography>
        </Box>
      </Box>
    </Box>
  );
}
