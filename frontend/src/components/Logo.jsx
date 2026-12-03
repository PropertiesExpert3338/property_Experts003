/*
 * Copyright (c) 2026 PropertyBricks. All Rights Reserved.
 * Proprietary software of Tanmay Nirgude and Sahil Somani. Copying, modification,
 * redistribution, sublicensing or commercial use without written permission is
 * prohibited. See the LICENSE file in the project root.
 */
import { useId } from 'react';
import { Box } from '@mui/material';
import { serif } from '../theme';

const THEME = {
  light: { mark: '#12302a', word: '#12302a', g1: '#d9aa66', g2: '#9a7239', accent: '#9a7239' },
  dark: { mark: '#eef0e4', word: '#ffffff', g1: '#f0d3a0', g2: '#c49a65', accent: '#f0d3a0' },
};

export function LogoMark({ size = 36, variant = 'light' }) {
  const t = THEME[variant];
  const id = useId();
  return (
    <Box component="svg" viewBox="0 0 100 100" role="img" aria-label="propertiesExperts logo" sx={{ width: size, height: size, flex: 'none', display: 'block', overflow: 'visible' }}>
      <defs>
        <linearGradient id={id} x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor={t.g1} /><stop offset="1" stopColor={t.g2} /></linearGradient>
      </defs>
      <path d="M6 96V51L43 17 84 51V82" fill="none" stroke={t.mark} strokeWidth="6" strokeLinejoin="miter" />
      <path d="M29 96V58L59 31 82 51" fill="none" stroke={`url(#${id})`} strokeWidth="6" strokeLinejoin="miter" />
      <path d="M52 10 96 47V96H52V58L72 42" fill="none" stroke={t.mark} strokeWidth="6" strokeLinejoin="miter" />
    </Box>
  );
}

// Mark + wordmark. `size` is the mark height in px; the text scales with it.
export default function Logo({ size = 36, variant = 'light', text = true }) {
  const t = THEME[variant];
  return (
    <Box sx={{
      display: 'inline-flex', alignItems: 'center', gap: `${Math.round(size * 0.26)}px`, maxWidth: '100%', lineHeight: 1,
    }}>
      <LogoMark size={size} variant={variant} />
      {text && (
        <Box component="span" sx={{ fontFamily: serif, fontSize: size * 0.8, fontWeight: 700, letterSpacing: '-0.035em', lineHeight: 1, pb: `${Math.round(size * 0.06)}px`, color: t.word, whiteSpace: 'nowrap' }}>
          properties<Box component="span" sx={{ color: t.accent, fontStyle: 'italic' }}>Experts</Box>
        </Box>
      )}
    </Box>
  );
}
