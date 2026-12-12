/*
 * Copyright (c) 2026 PropertyBricks. All Rights Reserved.
 * Proprietary software of Tanmay Nirgude and Sahil Somani. Copying, modification,
 * redistribution, sublicensing or commercial use without written permission is
 * prohibited. See the LICENSE file in the project root.
 */
import { lazy, Suspense, useEffect } from 'react';
import { Routes, Route, useLocation, Navigate } from 'react-router-dom';
import { useAuth } from './context/AuthContext';
import { Box, CircularProgress } from '@mui/material';
import Header from './components/Header';
import Footer from './components/Footer';
import RequireAdmin from './components/RequireAdmin';
import RequireAuth from './components/RequireAuth';
import NotFoundBlock from './components/NotFoundBlock';
import { loadContactPage, loadPropertyPage, whenIdle } from './lib/prefetch';
import { setSeoMetadata } from './lib/seo';
const Home = lazy(() => import('./pages/Home'));
const PropertyDetail = lazy(loadPropertyPage);
const Contact = lazy(loadContactPage);
const Login = lazy(() => import('./pages/Auth').then((m) => ({ default: m.Login })));
const Register = lazy(() => import('./pages/Auth').then((m) => ({ default: m.Register })));
const AdminLayout = lazy(() => import('./pages/admin/AdminLayout'));
const DashboardPage = lazy(() => import('./pages/admin/DashboardPage')); // the chart library only downloads when the dashboard opens
const PropertiesPage = lazy(() => import('./pages/admin/PropertiesPage'));
const EnquiriesPage = lazy(() => import('./pages/admin/EnquiriesPage'));
const ProspectsPage = lazy(() => import('./pages/admin/ProspectsPage'));
const CustomersPage = lazy(() => import('./pages/admin/CustomersPage'));
const TeamPage = lazy(() => import('./pages/admin/TeamPage'));
const PropertyForm = lazy(() => import('./pages/PropertyForm'));
const ListProperty = lazy(() => import('./pages/ListProperty'));
const MyListings = lazy(() => import('./pages/MyListings'));
const SignInDialog = lazy(() => import('./components/SignInDialog')); // Google's sign-in script only loads when this pop-up opens

function ScrollManager() {
  const { pathname, hash } = useLocation();
  useEffect(() => {
    if (hash) setTimeout(() => document.querySelector(hash)?.scrollIntoView(), 0);
    else window.scrollTo(0, 0);
  }, [pathname, hash]);
  return null;
}

function RouteMetadata() {
  const { pathname } = useLocation();
  useEffect(() => {
    if (pathname === '/' || pathname === '/contact' || /^\/property\/[^/]+$/.test(pathname)) return;

    const privateRoute = /^\/(admin|login|register|list-property|my-listings)(\/|$)/.test(pathname);
    setSeoMetadata({
      title: privateRoute ? 'Account | propertiesExperts' : 'Page not found | propertiesExperts',
      description: privateRoute ? 'Account and property management page.' : 'The requested page could not be found.',
      robots: 'noindex,nofollow',
    });
  }, [pathname]);
  return null;
}

// /admin opens the dashboard, or, for staff without it, the first module they are allowed to use.
const LANDING = [['dashboard', '/admin'], ['prospects', '/admin/crm/prospects'], ['customers', '/admin/crm/customers'], ['properties', '/admin/properties'], ['enquiries', '/admin/enquiries']];
function AdminIndex() {
  const { can } = useAuth();
  if (can('dashboard')) return <Suspense fallback={null}><DashboardPage /></Suspense>;
  const next = LANDING.find(([m]) => can(m));
  return next ? <Navigate to={next[1]} replace /> : <NotFoundBlock title="No modules enabled" text="An administrator hasn’t enabled any modules for your account yet." action="Back to home" />;
}

export default function App() {
  const { prompt } = useAuth();
  useEffect(() => { whenIdle(() => { loadPropertyPage().catch(() => {}); loadContactPage().catch(() => {}); }); }, []); // once the home page is ready, fetch the next likely pages quietly
  return (
    <Box sx={{ minHeight: ['100vh', '100dvh'], display: 'flex', flexDirection: 'column' }}>
      <Header /><ScrollManager /><RouteMetadata />
      <Box component="main" sx={{ flex: 1 }}>
        <Suspense fallback={<Box sx={{ py: 10, textAlign: 'center' }}><CircularProgress aria-label="Loading page" /></Box>}>
        <Routes>
          <Route path="/" element={<Home />} />
          <Route path="/property/:id" element={<PropertyDetail />} />
          <Route path="/contact" element={<Contact />} />
          <Route path="/login" element={<Login />} />
          <Route path="/register" element={<Register />} />
          <Route element={<RequireAuth />}>
            <Route path="/list-property" element={<ListProperty />} />
            <Route path="/my-listings" element={<MyListings />} />
            <Route path="/my-listings/:id/edit" element={<ListProperty />} />
          </Route>
          <Route element={<RequireAdmin crm />}>
            <Route element={<AdminLayout />}>
              <Route path="/admin" element={<AdminIndex />} />
              <Route element={<RequireAdmin module="prospects" />}><Route path="/admin/crm/prospects" element={<ProspectsPage />} /></Route>
              <Route element={<RequireAdmin module="customers" />}><Route path="/admin/crm/customers" element={<CustomersPage />} /></Route>
              <Route element={<RequireAdmin module="properties" />}><Route path="/admin/properties" element={<PropertiesPage />} /></Route>
              <Route element={<RequireAdmin module="enquiries" />}><Route path="/admin/enquiries" element={<EnquiriesPage />} /></Route>
              <Route element={<RequireAdmin />}><Route path="/admin/team" element={<TeamPage />} /></Route>
            </Route>
          </Route>
          <Route element={<RequireAdmin module="properties" action="create" />}><Route path="/admin/properties/new" element={<PropertyForm />} /></Route>
          <Route element={<RequireAdmin module="properties" action="edit" />}><Route path="/admin/properties/:id/edit" element={<PropertyForm />} /></Route>
          <Route path="*" element={<NotFoundBlock />} />
        </Routes>
        </Suspense>
      </Box>
      <Footer />
      {prompt.open && <Suspense fallback={null}><SignInDialog /></Suspense>}
    </Box>
  );
}
