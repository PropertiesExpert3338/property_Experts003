/*
 * Copyright (c) 2026 PropertyBricks. All Rights Reserved.
 * Proprietary software of Tanmay Nirgude and Sahil Somani. Copying, modification,
 * redistribution, sublicensing or commercial use without written permission is
 * prohibited. See the LICENSE file in the project root.
 */
import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { Box, CircularProgress } from '@mui/material';
import { useAuth } from '../context/AuthContext';
import NotFoundBlock from './NotFoundBlock';

// Route guard for the admin area. `crm`: any staff; `module`/`action`: staff with that permission ticked; default: administrators only. The server's answer (user.access) decides what shows here; the API still checks every request itself.
export default function RequireAdmin({ crm = false, module = null, action = 'view' }) {
  const { user, ready, isAdmin, canCrm, can } = useAuth();
  const loc = useLocation();
  if (!ready) return <Box sx={{ py: 12, textAlign: 'center' }}><CircularProgress aria-label="Checking your session" /></Box>;
  if (!user) return <Navigate to="/login" replace state={{ from: loc.pathname }} />;
  const allowed = module ? can(module, action) : crm ? canCrm : isAdmin;
  if (!allowed) return <NotFoundBlock title={module ? 'No access' : 'Administrators only'} text="Your account doesn’t have permission to open this page. Ask an administrator if you need it." action="Back to home" />;
  return <Outlet />;
}
