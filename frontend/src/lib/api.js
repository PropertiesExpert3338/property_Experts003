/*
 * Copyright (c) 2026 PropertyBricks. All Rights Reserved.
 * Proprietary software of Tanmay Nirgude and Sahil Somani. Copying, modification,
 * redistribution, sublicensing or commercial use without written permission is
 * prohibited. See the LICENSE file in the project root.
 */
import axios from 'axios';

const TOKEN_KEY = 'haven_token';
export const api = axios.create({ baseURL: import.meta.env.VITE_API_URL || 'http://localhost:5000/api', timeout: 120000 }); // allow free hosting time to wake up
export const apiAssetUrl = (url) => (url ? new URL(url, `${api.defaults.baseURL.replace(/\/+$/, '')}/`).href : url);

export const getToken = () => { try { return localStorage.getItem(TOKEN_KEY); } catch { return null; } };
export const setToken = (t) => { try { t ? localStorage.setItem(TOKEN_KEY, t) : localStorage.removeItem(TOKEN_KEY); } catch { /* storage blocked */ } };

api.interceptors.request.use((cfg) => { const t = getToken(); if (t) cfg.headers.Authorization = `Bearer ${t}`; return cfg; });
api.interceptors.response.use((r) => r, (err) => {
  // An expired or revoked token: drop it and tell the auth context.
  if (err.response?.status === 401 && getToken()) { setToken(null); window.dispatchEvent(new Event('haven:unauthorized')); }
  return Promise.reject(err);
});

// Small in-memory cache for public GET requests (listings, property pages, filters).
//  - a repeat request inside `ttl` ms is answered instantly, with no network call;
//  - identical requests that are already on their way share one call;
//  - clearApiCache() is called after anything is added, edited, deleted or after sign-in / sign-out.
const store = new Map(); const inflight = new Map();
export function cachedGet(path, { params, ttl = 30000 } = {}) {
  const key = `${path}?${JSON.stringify(params || {})}`;
  const hit = store.get(key);
  if (hit && Date.now() - hit.t < ttl) return Promise.resolve(hit.data);
  if (inflight.has(key)) return inflight.get(key);
  const gen = generation;
  const p = api.get(path, { params }).then(({ data }) => {
    if (gen === generation) { store.set(key, { t: Date.now(), data }); if (store.size > 80) store.delete(store.keys().next().value); } // a clear that happened mid-request wins
    return data;
  }).finally(() => inflight.delete(key));
  inflight.set(key, p);
  return p;
}
let generation = 0;
export const clearApiCache = () => { generation += 1; store.clear(); inflight.clear(); };

export const errMsg = (e, fallback = 'Something went wrong. Please try again.') =>
  e?.response?.data?.error || (e?.userMessage && e.message) || (e?.code === 'ERR_NETWORK' || e?.code === 'ECONNABORTED' ? 'Cannot reach the server right now. Please try again in a moment.' : fallback);
