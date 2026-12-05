/*
 * Copyright (c) 2026 PropertyBricks. All Rights Reserved.
 * Proprietary software of Tanmay Nirgude and Sahil Somani. Copying, modification,
 * redistribution, sublicensing or commercial use without written permission is
 * prohibited. See the LICENSE file in the project root.
 */
import { useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

export const LIST_PATH = '/list-property';

// Customers use the private client-listing form; administrators create team listings through the admin form.
// Everyone else signs in first and returns to the appropriate form.
export default function useStartListing() {
  const { user, ready, isAdmin, openSignIn } = useAuth();
  const nav = useNavigate();
  return useCallback(() => {
    if (isAdmin) { nav('/admin/properties/new'); return; }
    // While a saved session is still being checked, go ahead: the route guard waits for the answer and asks only if needed.
    if (user || !ready) nav(LIST_PATH); else openSignIn(LIST_PATH);
  }, [user, ready, isAdmin, nav, openSignIn]);
}
