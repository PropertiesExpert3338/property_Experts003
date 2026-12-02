/*
 * Copyright (c) 2026 PropertyBricks. All Rights Reserved.
 * Proprietary software of Tanmay Nirgude and Sahil Somani. Copying, modification,
 * redistribution, sublicensing or commercial use without written permission is
 * prohibited. See the LICENSE file in the project root.
 */
import { useId } from 'react';
import { Box } from '@mui/material';
import { serif } from '../theme';

// PROPRIETARY BRAND ASSET: the PropertyBricks logo mark and wordmark are original brand assets covered by BRAND-LICENSE.md.
// Do not copy, recolour, modify or reuse without written permission. Newsreader (the wordmark font) is a third-party open-source font under its own licence.
// Geometry of the propertybricks mark: a roof over a stack of houses ("bricks"). Drawn on a 400 x 400 grid.
const ROOF = '115,208 315,115 515,208 515,262 315,167 115,262';
const HOUSES = [
  '248,257 315,222 382,257 382,305 248,305',
  '115,309 182,274 248,309 248,358 115,358', '382,309 449,274 515,309 515,358 382,358',
  '248,362 315,327 382,362 382,410 248,410',
  '115,414 182,379 248,414 248,463 115,463', '382,414 449,379 515,414 515,463 382,463',
  '248,467 315,432 382,467 382,515 248,515',
];

const THEME = {
  light: { bricks: '#12302a', word: '#12302a', g1: '#d9aa66', g2: '#9a7239', accent: '#9a7239' },   // for light backgrounds
  dark: { bricks: '#eef0e4', word: '#ffffff', g1: '#f0d3a0', g2: '#c49a65', accent: '#d9b47c' },    // for the green footer
};

export function LogoMark({ size = 36, variant = 'light' }) {
  const t = THEME[variant];
  const id = useId();
  return (
    <Box component="svg" viewBox="105 105 420 420" role="img" aria-label="propertybricks" sx={{ width: size, height: size, flex: 'none', display: 'block', overflow: 'visible' }}>
      <defs>
        <linearGradient id={id} x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor={t.g1} /><stop offset="1" stopColor={t.g2} /></linearGradient>
      </defs>
      <polygon className="pb-roof" points={ROOF} fill={`url(#${id})`} />
      <g className="pb-bricks" fill={t.bricks}>{HOUSES.map((p) => <polygon key={p} points={p} />)}</g>
    </Box>
  );
}

// Mark + wordmark. `size` is the mark height in px; the text scales with it.
export default function Logo({ size = 36, variant = 'light', text = true }) {
  const t = THEME[variant];
  return (
    <Box sx={{
      display: 'inline-flex', alignItems: 'center', gap: `${Math.round(size * 0.26)}px`, maxWidth: '100%', lineHeight: 1,
      '& .pb-roof': { transition: 'transform .35s cubic-bezier(.3,1.4,.5,1)' },
      '@media (hover:hover)': { '&:hover .pb-roof': { transform: 'translateY(-14px)' } }, // no stuck hover state on touch screens
      '@media (prefers-reduced-motion:reduce)': { '& .pb-roof': { transition: 'none' }, '&:hover .pb-roof': { transform: 'none' } },
    }}>
      <LogoMark size={size} variant={variant} />
      {text && (
        <Box component="span" sx={{ fontFamily: serif, fontSize: size * 0.8, fontWeight: 600, letterSpacing: '-0.02em', lineHeight: 1, pb: `${Math.round(size * 0.06)}px`, color: t.word, whiteSpace: 'nowrap' }}>
          property<Box component="span" sx={{ color: t.accent, fontStyle: 'italic' }}>bricks</Box>
        </Box>
      )}
    </Box>
  );
}
