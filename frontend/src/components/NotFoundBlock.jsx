/*
 * Copyright (c) 2026 PropertyBricks. All Rights Reserved.
 * Proprietary software of Tanmay Nirgude and Sahil Somani. Copying, modification,
 * redistribution, sublicensing or commercial use without written permission is
 * prohibited. See the LICENSE file in the project root.
 */
import { useEffect } from 'react';
import { Link } from 'react-router-dom';
import { Button, Container, Typography } from '@mui/material';
import { setSeoMetadata } from '../lib/seo';

export default function NotFoundBlock({ title = 'Page not found', text = 'It may have been removed, or the link is incorrect.', action = 'Browse properties', to = '/' }) {
  useEffect(() => {
    setSeoMetadata({
      title: `${title} | propertiesExperts`,
      description: text,
      robots: 'noindex,nofollow',
    });
  }, [title, text]);

  return (
    <Container sx={{ py: 12, textAlign: 'center' }}>
      <Typography variant="h3" component="h1">{title}</Typography>
      <Typography color="text.secondary" sx={{ mt: 1 }}>{text}</Typography>
      <Button component={Link} to={to} variant="contained" sx={{ mt: 3 }}>{action}</Button>
    </Container>
  );
}
