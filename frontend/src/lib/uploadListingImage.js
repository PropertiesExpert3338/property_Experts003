/*
 * Copyright (c) 2026 PropertyBricks. All Rights Reserved. Proprietary software.
 */
import axios from 'axios';
import { api } from './api';

export async function uploadListingImage(path, file) {
  const { data: { upload } } = await api.post(`${path}/presign`, { content_type: file.type, size_bytes: file.size });
  let lastErr;
  for (let attempt = 1; attempt <= 4; attempt++) { // a dropped mobile connection is retried quietly before the person sees anything
    try { await axios.put(upload.url, file, { headers: upload.headers, timeout: 120000 }); lastErr = null; break; }
    catch (e) { lastErr = e; if (e?.response?.status && e.response.status < 500) break; await new Promise((r) => setTimeout(r, 800 * attempt)); }
  }
  const e = lastErr;
  if (e)
  {
    // The API answered (presign worked) but the storage bucket did not: nearly always the bucket's CORS rule not listing this website's address.
    if (e?.response?.status) throw Object.assign(new Error(`The photo storage refused the upload (${e.response.status}). Please try again.`), { userMessage: true });
    throw Object.assign(new Error('The photo could not be sent to the storage service. If it keeps happening, the storage CORS rule needs this website address added (https://propertiesexperts.in and https://www.propertiesexperts.in).'), { userMessage: true });
  }
  const { data } = await api.post(`${path}/commit`, { key: upload.key });
  return data.image;
}
