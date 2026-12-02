/*
 * Copyright (c) 2026 PropertyBricks. All Rights Reserved.
 * Proprietary software of Tanmay Nirgude and Sahil Somani. Copying, modification,
 * redistribution, sublicensing or commercial use without written permission is
 * prohibited. See the LICENSE file in the project root.
 */
import { Box, ButtonBase, Typography } from '@mui/material';
import CheckRounded from '@mui/icons-material/CheckRounded';

const BLUE = '#2563eb', RING = 'rgba(37,99,235,.22)', GREY = '#d5dbe5';
const CIRCLE = 40;

/**
 * Horizontal, clickable stepper.
 *  current  = the customer's real pipeline stage (from the database)
 *  selected = the stage being viewed; clicking a step only changes this, never the customer's stage
 */
export default function CrmStepper({ steps, current, selected, onSelect }) {
  return (
    <Box component="ol" aria-label="Customer pipeline" sx={{ display: 'flex', m: 0, p: 0, listStyle: 'none', '@media (prefers-reduced-motion: reduce)': { '& *': { transition: 'none !important' } } }}>
      {steps.map((s, i) => {
        const done = i < current, active = i === current, isSel = i === selected;
        const state = done ? 'Completed' : active ? 'In progress' : 'Pending';
        return (
          <Box component="li" key={s.id} sx={{ flex: 1, position: 'relative', minWidth: 0 }}>
            {i < steps.length - 1 && (
              <Box aria-hidden sx={{ position: 'absolute', top: CIRCLE / 2 + 4 - 2, left: `calc(50% + ${CIRCLE / 2 + 4}px)`, width: `calc(100% - ${CIRCLE + 8}px)`, height: 4, borderRadius: 2, bgcolor: done ? BLUE : GREY, transition: 'background-color .4s ease' }} />
            )}
            <ButtonBase onClick={() => onSelect(i)} aria-current={isSel ? 'step' : undefined} aria-label={`Step ${i + 1} of ${steps.length}: ${s.label}, ${state}${isSel ? ', currently viewing' : ''}`}
              sx={{ display: 'flex', flexDirection: 'column', width: '100%', pt: 0.5, pb: 0.5, px: 0.5, borderRadius: '10px', '&:focus-visible': { outline: `3px solid ${RING}`, outlineOffset: 2 } }}>
              <Box sx={{
                position: 'relative', zIndex: 1, width: CIRCLE, height: CIRCLE, borderRadius: '50%', display: 'grid', placeItems: 'center', fontWeight: 700, fontSize: 16,
                border: `2px solid ${BLUE}`, bgcolor: done || active ? BLUE : '#fff', color: done || active ? '#fff' : BLUE,
                boxShadow: active ? `0 0 0 5px ${RING}` : '0 0 0 0 transparent', transition: 'background-color .3s ease, color .3s ease, box-shadow .3s ease, transform .2s ease',
                transform: isSel ? 'scale(1.06)' : 'scale(1)',
              }}>
                {done ? <CheckRounded sx={{ fontSize: 22 }} /> : i + 1}
              </Box>
              <Typography component="span" sx={{ mt: 1.25, fontSize: { xs: 13, sm: 15 }, fontWeight: isSel ? 700 : 600, color: isSel ? BLUE : 'text.primary', lineHeight: 1.2, transition: 'color .3s ease' }}>{s.label}</Typography>
              <Typography component="span" variant="caption" sx={{ mt: 0.25, fontSize: { xs: 11, sm: 12 }, color: done || active ? BLUE : 'text.secondary' }}>{state}</Typography>
              <Box aria-hidden sx={{ mt: 0.75, height: 3, borderRadius: 2, bgcolor: BLUE, width: isSel ? 28 : 0, transition: 'width .3s ease' }} />
            </ButtonBase>
          </Box>
        );
      })}
    </Box>
  );
}
