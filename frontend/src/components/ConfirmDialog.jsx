/*
 * Copyright (c) 2026 PropertyBricks. All Rights Reserved.
 * Proprietary software of Tanmay Nirgude and Sahil Somani. Copying, modification,
 * redistribution, sublicensing or commercial use without written permission is
 * prohibited. See the LICENSE file in the project root.
 */
import { Button, Dialog, DialogActions, DialogContent, DialogContentText, DialogTitle } from '@mui/material';

export default function Confirm({ open, title, text, onCancel, onConfirm, busy, confirmLabel = 'Delete', busyLabel = 'Deleting…', color = 'error' }) {
  return (
    <Dialog open={open} onClose={busy ? undefined : onCancel}>
      <DialogTitle>{title}</DialogTitle>
      <DialogContent><DialogContentText>{text}</DialogContentText></DialogContent>
      <DialogActions><Button onClick={onCancel} disabled={busy}>Cancel</Button><Button color={color} variant="contained" onClick={onConfirm} disabled={busy}>{busy ? busyLabel : confirmLabel}</Button></DialogActions>
    </Dialog>
  );
}
