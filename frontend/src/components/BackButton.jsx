/*
 * Copyright (c) 2026 PropertyBricks. All Rights Reserved.
 * Proprietary software of Tanmay Nirgude and Sahil Somani. Copying, modification,
 * redistribution, sublicensing or commercial use without written permission is
 * prohibited. See the LICENSE file in the project root.
 */
import { useNavigate } from 'react-router-dom';
import { Button } from '@mui/material';
import ArrowBackRounded from '@mui/icons-material/ArrowBackRounded';

// Small "Back" button. Goes to the previous page (so the list keeps its page number and filters);
// if the page was opened directly and there is nothing to go back to, it goes to `fallback` instead.
export default function BackButton({ fallback = '/#listings', sx }) {
  const nav = useNavigate();
  const hasHistory = (window.history.state?.idx ?? 0) > 0;
  return (
    <Button onClick={() => (hasHistory ? nav(-1) : nav(fallback))} startIcon={<ArrowBackRounded sx={{ fontSize: '18px !important' }} />} size="small" color="inherit"
      sx={{ color: 'text.secondary', fontWeight: 600, fontSize: 14, minHeight: 36, px: 1, ml: -1, '&:hover': { color: 'text.primary', bgcolor: 'rgba(0,0,0,.04)' }, ...sx }}>
      Back
    </Button>
  );
}
