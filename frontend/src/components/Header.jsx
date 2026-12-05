/*
 * Copyright (c) 2026 PropertyBricks. All Rights Reserved.
 * Proprietary software of Tanmay Nirgude and Sahil Somani. Copying, modification,
 * redistribution, sublicensing or commercial use without written permission is
 * prohibited. See the LICENSE file in the project root.
 */
import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { AppBar, Toolbar, Container, Box, Button, Divider, IconButton, Drawer, List, ListItemButton, ListItemText, Menu, MenuItem, Stack, Typography } from '@mui/material';
import MenuRounded from '@mui/icons-material/MenuRounded';
import CloseRounded from '@mui/icons-material/CloseRounded';
import { useAuth } from '../context/AuthContext';
import { MAIN_TYPES } from '../config/propertyTypes';
import Logo from './Logo';
import useStartListing from '../lib/useStartListing';

export default function Header() {
  const [open, setOpen] = useState(false);
  const [anchor, setAnchor] = useState(null);
  const { user, canCrm, can, logout } = useAuth();
  const nav = useNavigate();
  const startListing = useStartListing();
  const links = [...MAIN_TYPES.map((type) => [type, `/?type=${encodeURIComponent(type)}#listings`]), ['Contact', '/contact']];
  const signOut = () => { setAnchor(null); setOpen(false); logout(); nav('/'); };
  const first = user?.name?.split(' ')[0];

  return (
    <AppBar position="sticky" elevation={0} color="inherit" sx={{ bgcolor: 'background.paper', borderBottom: '1px solid', borderColor: 'divider' }}>
      <Container maxWidth="lg" sx={{ px: { xs: 1.5, sm: 3 } }}>
        <Toolbar disableGutters sx={{ minHeight: { xs: 56, md: 68 }, gap: { xs: 1, md: 4 } }}>
          <Box component={Link} to="/" aria-label="propertiesExperts home" sx={{ display: { xs: 'none', md: 'inline-flex' }, textDecoration: 'none' }}><Logo size={44} /></Box>
          <Box component={Link} to="/" aria-label="propertiesExperts home" sx={{ display: { xs: 'inline-flex', md: 'none' }, textDecoration: 'none', minWidth: 0 }}><Logo size={34} /></Box>
          <Stack component="nav" aria-label="Main" direction="row" spacing={0.5} sx={{ display: { xs: 'none', md: 'flex' } }}>
            {links.map(([t, to]) => <Button key={t} component={Link} to={to} color="inherit" sx={{ color: 'text.secondary' }}>{t}</Button>)}
          </Stack>
          <Box sx={{ flex: 1 }} />
          <Button variant="outlined" onClick={startListing} sx={{ display: { xs: 'none', sm: 'inline-flex' }, whiteSpace: 'nowrap' }}>List your property</Button>
          {user ? (
            <>
              <Button variant="outlined" onClick={(e) => setAnchor(e.currentTarget)} aria-haspopup="menu" sx={{ display: { xs: 'none', sm: 'inline-flex' } }}>{first}</Button>
              <Menu anchorEl={anchor} open={!!anchor} onClose={() => setAnchor(null)}>
                <Box sx={{ px: 2, py: 1 }}><Typography sx={{ fontWeight: 600 }}>{user.name}</Typography><Typography variant="caption" color="text.secondary">{user.access.label}</Typography></Box>
                <Divider />
                <MenuItem component={Link} to="/my-listings" onClick={() => setAnchor(null)}>My listings</MenuItem>
                {canCrm && <MenuItem component={Link} to="/admin" onClick={() => setAnchor(null)}>Admin dashboard</MenuItem>}
                {can('prospects', 'view') && <MenuItem component={Link} to="/admin/crm/prospects" onClick={() => setAnchor(null)}>CRM</MenuItem>}
                {can('properties', 'create') && <MenuItem component={Link} to="/admin/properties/new" onClick={() => setAnchor(null)}>Add property (admin)</MenuItem>}
                <MenuItem onClick={signOut}>Sign out</MenuItem>
              </Menu>
            </>
          ) : (
            <Button component={Link} to="/login" variant="contained" sx={{ display: { xs: 'none', sm: 'inline-flex' } }}>Sign in</Button>
          )}
          <IconButton aria-label="Open menu" edge="end" sx={{ display: { md: 'none' } }} onClick={() => setOpen(true)}><MenuRounded /></IconButton>
        </Toolbar>
      </Container>
      <Drawer anchor="right" open={open} onClose={() => setOpen(false)} PaperProps={{ sx: { width: 'min(86vw, 320px)' } }}>
        <Stack sx={{ height: '100%' }}>
          <Stack direction="row" alignItems="center" justifyContent="space-between" sx={{ pl: 2.5, pr: 1, minHeight: 52, borderBottom: '1px solid', borderColor: 'divider' }}>
            <Logo size={30} />
            <IconButton aria-label="Close menu" onClick={() => setOpen(false)}><CloseRounded /></IconButton>
          </Stack>
          <List sx={{ flex: 1, overflowY: 'auto', py: 1 }}>
            {[...links, ...(user ? [['My listings', '/my-listings']] : []), ...(canCrm ? [['Admin dashboard', '/admin']] : []), ...(can('prospects', 'view') ? [['CRM', '/admin/crm/prospects']] : []), ...(can('properties', 'create') ? [['Add property (admin)', '/admin/properties/new']] : [])].map(([t, to]) => (
              <ListItemButton key={t} component={Link} to={to} onClick={() => setOpen(false)} sx={{ minHeight: 52, px: 2.5 }}><ListItemText primary={t} primaryTypographyProps={{ fontWeight: 600, fontSize: 16 }} /></ListItemButton>
            ))}
          </List>
          <Box sx={{ p: 2, borderTop: '1px solid', borderColor: 'divider' }}>
            <Button fullWidth size="large" variant="outlined" onClick={() => { setOpen(false); startListing(); }} sx={{ mb: 1.5 }}>List your property</Button>
            {user
              ? <Button fullWidth size="large" variant="outlined" onClick={signOut}>Sign out ({first})</Button>
              : <Button fullWidth size="large" component={Link} to="/login" variant="contained" onClick={() => setOpen(false)}>Sign in</Button>}
          </Box>
        </Stack>
      </Drawer>
    </AppBar>
  );
}
