/*
 * Copyright (c) 2026 PropertyBricks. All Rights Reserved.
 * Proprietary software of Tanmay Nirgude and Sahil Somani. Copying, modification,
 * redistribution, sublicensing or commercial use without written permission is
 * prohibited. See the LICENSE file in the project root.
 */
import { Box, Button, Stack, Typography } from '@mui/material';
import ArrowBackRounded from '@mui/icons-material/ArrowBackRounded';
import ArrowForwardRounded from '@mui/icons-material/ArrowForwardRounded';
import LockOutlined from '@mui/icons-material/LockOutlined';

export const cardSx = { border: '1px solid', borderColor: 'divider', borderRadius: '10px', bgcolor: 'white', p: { xs: 2, sm: 2.5 } };
export const Card = ({ title, action, children, sx }) => (
  <Box sx={{ ...cardSx, ...sx }}>
    {(title || action) && <Stack direction="row" justifyContent="space-between" alignItems="center" gap={2} sx={{ mb: 1.5 }}>{title && <Typography variant="subtitle1" sx={{ fontWeight: 700 }}>{title}</Typography>}{action}</Stack>}
    {children}
  </Box>
);

/** Previous / Next row at the bottom of a stage. `next` can be a real pipeline move or just "view the next stage". */
export function StageFooter({ prev, next }) {
  return (
    <Stack direction={{ xs: 'column-reverse', sm: 'row' }} justifyContent="space-between" alignItems={{ xs: 'stretch', sm: 'center' }} gap={1.5} sx={{ mt: 3, pt: 2.5, borderTop: '1px solid', borderColor: 'divider' }}>
      <Box>{prev && <Button startIcon={<ArrowBackRounded />} onClick={prev.onClick} fullWidth sx={{ justifyContent: { xs: 'center', sm: 'flex-start' } }}>{prev.label}</Button>}</Box>
      {next && (
        <Stack alignItems={{ xs: 'stretch', sm: 'flex-end' }} gap={0.5}>
          <Button variant={next.primary === false ? 'outlined' : 'contained'} endIcon={<ArrowForwardRounded />} onClick={next.onClick} disabled={next.disabled}>{next.label}</Button>
          {next.hint && <Typography variant="caption" color="text.secondary" sx={{ textAlign: { xs: 'center', sm: 'right' } }}>{next.hint}</Typography>}
        </Stack>
      )}
    </Stack>
  );
}

export function Locked({ title, children }) {
  return (
    <Box sx={{ ...cardSx, textAlign: 'center', py: 5, bgcolor: '#f8fafc', borderStyle: 'dashed' }}>
      <LockOutlined sx={{ color: 'text.secondary', mb: 1 }} />
      <Typography sx={{ fontWeight: 700 }}>{title}</Typography>
      <Typography color="text.secondary" variant="body2" sx={{ mt: 0.5, maxWidth: 440, mx: 'auto' }}>{children}</Typography>
    </Box>
  );
}
