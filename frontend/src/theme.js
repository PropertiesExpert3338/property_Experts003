/*
 * Copyright (c) 2026 PropertyBricks. All Rights Reserved.
 * Proprietary software of Tanmay Nirgude and Sahil Somani. Copying, modification,
 * redistribution, sublicensing or commercial use without written permission is
 * prohibited. See the LICENSE file in the project root.
 */
import { createTheme } from '@mui/material';
const sans = '"Instrument Sans","Helvetica Neue",Arial,sans-serif';
export const serif = '"Newsreader",Georgia,serif';
const head = { fontFamily: serif, fontWeight: 500, letterSpacing: '-0.015em' };
export default createTheme({
  palette: { primary: { main: '#1f4a3d', dark: '#12302a' }, secondary: { main: '#9a7239' }, background: { default: '#f7f8f5', paper: '#fff' }, text: { primary: '#17251f', secondary: '#5d6a63' }, divider: '#dfe5e0' },
  typography: { fontFamily: sans, h1: { ...head, lineHeight: 1.05 }, h2: head, h3: head, h4: head, button: { textTransform: 'none', fontWeight: 600 } },
  shape: { borderRadius: 8 },
  components: { MuiButton: { defaultProps: { disableElevation: true } }, MuiChip: { styleOverrides: { root: { borderRadius: 4, fontWeight: 600 } } } },
});
