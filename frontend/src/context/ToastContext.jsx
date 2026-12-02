/*
 * Copyright (c) 2026 PropertyBricks. All Rights Reserved.
 * Proprietary software of Tanmay Nirgude and Sahil Somani. Copying, modification,
 * redistribution, sublicensing or commercial use without written permission is
 * prohibited. See the LICENSE file in the project root.
 */
import { createContext, useCallback, useContext, useMemo, useState } from 'react';
import { Alert, Button, Snackbar } from '@mui/material';

const Ctx = createContext(null);
export const useToast = () => useContext(Ctx);

export function ToastProvider({ children }) {
  const [t, setT] = useState(null);
  const show = useCallback((severity, message, action) => setT({ severity, message, action, key: Date.now() }), []);
  const api = useMemo(() => ({ success: (m, a) => show('success', m, a), error: (m) => show('error', m) }), [show]);
  return (
    <Ctx.Provider value={api}>
      {children}
      <Snackbar key={t?.key} open={!!t} autoHideDuration={t?.severity === 'error' ? 8000 : 5000} onClose={(_, r) => r !== 'clickaway' && setT(null)} anchorOrigin={{ vertical: 'bottom', horizontal: 'center' }}>
        {t ? (
          <Alert severity={t.severity} variant="filled" onClose={() => setT(null)} sx={{ width: '100%' }}
            action={t.action ? <Button color="inherit" size="small" onClick={() => { t.action.onClick(); setT(null); }}>{t.action.label}</Button> : undefined}>{t.message}</Alert>
        ) : undefined}
      </Snackbar>
    </Ctx.Provider>
  );
}
