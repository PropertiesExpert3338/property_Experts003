/*
 * Copyright (c) 2026 PropertyBricks. All Rights Reserved.
 * Proprietary software of Tanmay Nirgude and Sahil Somani. Copying, modification,
 * redistribution, sublicensing or commercial use without written permission is
 * prohibited. See the LICENSE file in the project root.
 */
import { Link } from 'react-router-dom';
import { Box, Container, Stack, Typography, IconButton } from '@mui/material';
import PhoneRounded from '@mui/icons-material/PhoneRounded';
import EmailRounded from '@mui/icons-material/EmailRounded';
import Logo from './Logo';
import MobileFooter from './MobileFooter';
import { MAIN_TYPES } from '../config/propertyTypes';
import { CONTACT, SOCIALS, GOLD, MUTED, COPYRIGHT_NOTICE, PRIVACY_NOTICE } from './footerData';
const linkSx = { color: MUTED, fontSize: 14, py: { xs: 0.75, md: 0 }, textDecoration: 'none', transition: 'color .2s', '&:hover': { color: 'white' } };

const Heading = ({ children }) => (
  <Typography sx={{ fontSize: 12, fontWeight: 600, letterSpacing: '.14em', textTransform: 'uppercase', color: GOLD, mb: { xs: 0.5, md: 1.5 } }}>{children}</Typography>
);

// Same menu as the navbar
const MENU = [['Home', '/'], ...MAIN_TYPES.map((t) => [t, `/?type=${encodeURIComponent(t)}#listings`]), ['Contact', '/contact']];

const ABOUT_FACTS = ['Villas, apartments, farmhouses and plots', 'Listings across Maharashtra', 'Clear prices, areas and locations', 'Personal help from enquiry to site visit'];

const ContactLine = ({ icon, children, href }) => (
  <Box component="a" href={href} sx={{ display: 'flex', alignItems: 'center', gap: 1.25, color: MUTED, textDecoration: 'none', fontSize: 14, minHeight: { xs: 40, md: 'auto' }, minWidth: 0, overflowWrap: 'anywhere', transition: 'color .2s', '&:hover': { color: 'white' } }}>
    <Box sx={{ color: GOLD, display: 'grid', placeItems: 'center', flex: 'none' }}>{icon}</Box>{children}
  </Box>
);

function DesktopFooter() {
  return (
    <Box component="footer" sx={{ display: { xs: 'none', sm: 'block' }, position: 'relative', bgcolor: 'primary.dark', color: 'white', mt: { xs: 5, md: 10 }, pt: { xs: 4, md: 8 }, pb: { xs: 'max(24px, env(safe-area-inset-bottom))', md: 4 } }}>
      <Box aria-hidden sx={{ position: 'absolute', top: 0, left: 0, right: 0, height: 3, background: `linear-gradient(90deg, transparent, ${GOLD}, transparent)` }} />
      <Container maxWidth="lg" sx={{ px: { xs: 1.5, sm: 3 } }}>
        <Box sx={{ display: 'grid', gap: { xs: 3, md: 5 }, gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr', md: '1.3fr 1fr 1.7fr 1.4fr' } }}>
          <Box sx={{ gridColumn: { xs: 'auto', sm: '1 / 3', md: 'auto' } }}>
            <Logo size={46} variant="dark" />
            <Typography sx={{ color: MUTED, mt: 1, maxWidth: 320, fontSize: 14, lineHeight: 1.6 }}>Homes across Maharashtra, with the details you need to compare them.</Typography>
            <Stack direction="row" spacing={1} flexWrap="wrap" useFlexGap sx={{ mt: 2 }}>
              {SOCIALS.filter((x) => x.url).map(({ label, Icon, url }) => (
                <IconButton key={label} component="a" href={url} target="_blank" rel="noopener noreferrer" aria-label={label} sx={{ width: 44, height: 44, color: GOLD, border: '1px solid rgba(196,154,101,.5)', '&:hover': { bgcolor: GOLD, color: '#12302a' } }}>
                  <Icon fontSize="small" />
                </IconButton>
              ))}
            </Stack>
          </Box>
          <Box component="nav" aria-label="Footer" sx={{ gridColumn: { xs: 'auto', sm: '1 / 3', md: 'auto' } }}>
            <Heading>Menu</Heading>
            {/* two columns on phones and tablets so the list is short; one column on desktop */}
            <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr 1fr', md: '1fr' }, columnGap: 2, rowGap: { xs: 0, md: 1 } }}>
              {MENU.map(([t, to]) => <Typography key={t} component={Link} to={to} sx={{ ...linkSx, display: 'flex', alignItems: 'center', minHeight: { xs: 40, md: 'auto' } }}>{t}</Typography>)}
            </Box>
          </Box>
          <Box sx={{ gridColumn: { xs: 'auto', sm: '1 / 3', md: 'auto' } }}>
            <Heading>About</Heading>
            <Typography sx={{ color: MUTED, fontSize: 14, lineHeight: 1.7 }}>propertiesExperts helps families and investors find homes across Maharashtra. Every listing shows the details that matter, so you can compare options with confidence and visit only the ones worth your time.</Typography>
            <Stack component="ul" spacing={0.75} sx={{ listStyle: 'none', p: 0, m: 0, mt: 1.5, display: { xs: 'none', sm: 'flex' } }}>
              {ABOUT_FACTS.map((f) => (
                <Stack key={f} component="li" direction="row" spacing={1} alignItems="flex-start" sx={{ color: MUTED, fontSize: 13.5 }}>
                  <Box aria-hidden sx={{ width: 5, height: 5, mt: '9px', flex: 'none', borderRadius: '50%', bgcolor: GOLD }} /><span>{f}</span>
                </Stack>
              ))}
            </Stack>
          </Box>
          <Box sx={{ gridColumn: { xs: 'auto', sm: '1 / 3', md: 'auto' } }}>
            <Heading>Contact</Heading>
            <Typography sx={{ fontWeight: 500, mb: { xs: 0.5, md: 1 } }}>{CONTACT.name}</Typography>
            <Stack spacing={{ xs: 0, md: 1.25 }}>
              <ContactLine href={`tel:${CONTACT.tel}`} icon={<PhoneRounded sx={{ fontSize: 17 }} />}>{CONTACT.phone}</ContactLine>
              <ContactLine href={`mailto:${CONTACT.email}`} icon={<EmailRounded sx={{ fontSize: 17 }} />}>{CONTACT.email}</ContactLine>
            </Stack>
          </Box>
        </Box>
        <Stack direction={{ xs: 'column', sm: 'row' }} justifyContent="space-between" spacing={0.5} sx={{ color: '#8fa399', fontSize: { xs: 12, sm: 13 }, textAlign: { xs: 'center', sm: 'left' }, mt: { xs: 3, md: 6 }, pt: { xs: 2, md: 3 }, borderTop: '1px solid rgba(255,255,255,.12)' }}>
          <Typography sx={{ fontSize: 'inherit' }}>{COPYRIGHT_NOTICE}</Typography>
          <Typography sx={{ fontSize: 'inherit' }}>{PRIVACY_NOTICE}</Typography>
          <Typography sx={{ fontSize: 'inherit' }}>Demo catalogue. Prices, locations and descriptions are illustrative; replace them before launch.</Typography>
        </Stack>
      </Container>
    </Box>
  );
}

export default function Footer() {
  return <><MobileFooter /><DesktopFooter /></>; // phones (under 600 px) get the compact footer; tablets and desktops get the full one
}
