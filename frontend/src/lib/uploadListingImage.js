/*
 * Copyright (c) 2026 PropertyBricks. All Rights Reserved. Proprietary software.
 */
import { api } from './api';

export async function uploadListingImage(path, file) {
  const { data } = await api.post(path, file, {
    headers: { 'Content-Type': file.type },
    timeout: 120000,
  });
  return data.image;
}
