/*
 * Copyright (c) 2026 PropertyBricks. All Rights Reserved.
 * Proprietary software of Tanmay Nirgude and Sahil Somani. Copying, modification,
 * redistribution, sublicensing or commercial use without written permission is
 * prohibited. See the LICENSE file in the project root.
 */
import { NavLink, Outlet } from 'react-router-dom';
import { Box, Container, List, ListItemButton, ListItemIcon, ListItemText, Typography } from '@mui/material';
import HomeWorkOutlined from '@mui/icons-material/HomeWorkOutlined';
import MarkEmailUnreadOutlined from '@mui/icons-material/MarkEmailUnreadOutlined';
import PersonSearchOutlined from '@mui/icons-material/PersonSearchOutlined';
import GroupsOutlined from '@mui/icons-material/GroupsOutlined';
import DashboardOutlined from '@mui/icons-material/DashboardOutlined';
import AdminPanelSettingsOutlined from '@mui/icons-material/AdminPanelSettingsOutlined';
import { useAuth } from '../../context/AuthContext';

const SECTIONS = [
  { heading: 'Overview', items: [{ to: '/admin', module: 'dashboard', label: 'Dashboard', icon: <DashboardOutlined fontSize="small" />, end: true }] },
  { heading: 'Website', items: [{ to: '/admin/properties', module: 'properties', label: 'Properties', icon: <HomeWorkOutlined fontSize="small" /> }, { to: '/admin/enquiries', module: 'enquiries', label: 'Enquiries', icon: <MarkEmailUnreadOutlined fontSize="small" /> }] },
  { heading: 'CRM', items: [{ to: '/admin/crm/prospects', module: 'prospects', label: 'Prospects', icon: <PersonSearchOutlined fontSize="small" /> }, { to: '/admin/crm/customers', module: 'customers', label: 'Customers', icon: <GroupsOutlined fontSize="small" /> }] },
  { heading: 'Settings', adminOnly: true, items: [{ to: '/admin/team', label: 'Staff & permissions', icon: <AdminPanelSettingsOutlined fontSize="small" /> }] },
];

const itemSx = {
  borderRadius: '8px', mb: 0.25, color: 'text.secondary',
  '&.active': { bgcolor: 'primary.main', color: '#fff', '& .MuiListItemIcon-root': { color: '#fff' }, '&:hover': { bgcolor: 'primary.dark' } },
};

export default function AdminLayout() {
  const { isAdmin, can } = useAuth();
  // Staff only see the modules an administrator ticked for them.
  const sections = SECTIONS.filter((s) => isAdmin || !s.adminOnly)
    .map((s) => ({ ...s, items: s.items.filter((i) => !i.module || can(i.module, 'view')) })).filter((s) => s.items.length);
  return (
    <Container maxWidth="xl" sx={{ py: { xs: 2.5, md: 4 }, display: 'flex', gap: { md: 4 }, flexDirection: { xs: 'column', md: 'row' }, alignItems: 'flex-start' }}>
      {/* desktop sidebar */}
      <Box component="nav" aria-label="Admin" sx={{ display: { xs: 'none', md: 'block' }, width: 230, flexShrink: 0, position: 'sticky', top: 92, bgcolor: 'white', border: '1px solid', borderColor: 'divider', borderRadius: '10px', p: 1.5 }}>
        {sections.map((s) => (
          <Box key={s.heading} sx={{ mb: 1 }}>
            <Typography variant="overline" color="text.secondary" sx={{ px: 1.5, letterSpacing: '.08em' }}>{s.heading}</Typography>
            <List disablePadding>
              {s.items.map((i) => (
                <ListItemButton key={i.to} component={NavLink} to={i.to} end={i.end} sx={itemSx}>
                  <ListItemIcon sx={{ minWidth: 34, color: 'inherit' }}>{i.icon}</ListItemIcon><ListItemText primary={i.label} primaryTypographyProps={{ fontWeight: 600, fontSize: 14 }} />
                </ListItemButton>
              ))}
            </List>
          </Box>
        ))}
      </Box>
      {/* mobile: one scrollable row */}
      <Box component="nav" aria-label="Admin" sx={{ display: { xs: 'flex', md: 'none' }, gap: 1, overflowX: 'auto', width: '100%', pb: 1 }}>
        {sections.flatMap((s) => s.items).map((i) => (
          <ListItemButton key={i.to} component={NavLink} to={i.to} end={i.end} sx={{ ...itemSx, flex: '0 0 auto', width: 'auto', bgcolor: 'white', border: '1px solid', borderColor: 'divider', px: 1.75, py: 0.75, '&.active': { ...itemSx['&.active'], borderColor: 'primary.main' } }}>
            <ListItemText primary={i.label} primaryTypographyProps={{ fontWeight: 600, fontSize: 14, noWrap: true }} />
          </ListItemButton>
        ))}
      </Box>
      <Box sx={{ flex: 1, minWidth: 0, width: '100%' }}>
        {!sections.length ? <Typography color="text.secondary" sx={{ py: 6, textAlign: 'center' }}>No modules have been enabled for your account yet. Please ask an administrator.</Typography> : <Outlet />}
      </Box>
    </Container>
  );
}

