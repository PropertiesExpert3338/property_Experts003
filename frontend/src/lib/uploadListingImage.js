/*
 * Copyright (c) 2026 PropertyBricks. All Rights Reserved. Proprietary software.
 */
import axios from 'axios';
import { api } from './api';

export async function uploadListingImage(path, file) {
  const { data: { upload } } = await api.post(`${path}/presign`, { content_type: file.type, size_bytes: file.size });
  await axios.put(upload.url, file, { headers: upload.headers });
  const { data } = await api.post(`${path}/commit`, { key: upload.key });
  return data.image;
}
