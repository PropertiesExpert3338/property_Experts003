/*
 * Copyright (c) 2026 PropertyBricks. All Rights Reserved.
 * Proprietary software of Tanmay Nirgude and Sahil Somani. Copying, modification,
 * redistribution, sublicensing or commercial use without written permission is
 * prohibited. See the LICENSE file in the project root.
 */
import { api, apiAssetUrl, cachedGet } from './api';

// Page chunks that are very likely to be opened next. Calling these early downloads the file in the background;
// the router's lazy() then finds it already loaded, so the page opens instantly.
export const loadPropertyPage = () => import('../pages/PropertyDetail');
export const loadContactPage = () => import('../pages/Contact');

// Run a task when the browser has nothing better to do, and not at all on data-saver or very slow connections.
export function whenIdle(fn) {
  const c = typeof navigator !== 'undefined' ? navigator.connection : null;
  if (c && (c.saveData || /(^|-)2g$/.test(c.effectiveType || ''))) return;
  if (typeof requestIdleCallback === 'function') requestIdleCallback(fn, { timeout: 4000 });
  else setTimeout(fn, 1500);
}

// Hovering (or focusing / touching) a listing card warms up the property page: its code and its data.
const warmed = new Set();
export function prefetchProperty(id) {
  if (warmed.has(id)) return;
  warmed.add(id); setTimeout(() => warmed.delete(id), 60000);
  loadPropertyPage().catch(() => {});
  cachedGet(`/properties/${id}`, { ttl: 60000 }).catch(() => {});
  cachedGet(`/properties/${id}/plot`, { ttl: 60000 }).catch(() => {});
}

// Opens the network connection to the API (DNS + TLS) while the app is still starting, so the first request is faster.
export function warmApi() {
  try {
    const origin = new URL(api.defaults.baseURL, window.location.href).origin;
    if (origin === window.location.origin) return;
    const l = document.createElement('link'); l.rel = 'preconnect'; l.href = origin; l.crossOrigin = 'anonymous';
    document.head.appendChild(l);
  } catch { /* nothing to warm up */ }
}

// Downloads a picture into the browser cache ahead of time (used for 360° rooms). `crossOrigin` must match what the viewer
// asks for, otherwise the browser cannot reuse the cached copy.
const warmedImages = new Set();
export function warmImage(url) {
  if (!url || warmedImages.has(url)) return;
  warmedImages.add(url);
  const img = new Image(); img.crossOrigin = 'anonymous'; img.decoding = 'async'; img.src = apiAssetUrl(url);
}
