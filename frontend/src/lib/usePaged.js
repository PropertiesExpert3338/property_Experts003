/*
 * Copyright (c) 2026 PropertyBricks. All Rights Reserved.
 * Proprietary software of Tanmay Nirgude and Sahil Somani. Copying, modification,
 * redistribution, sublicensing or commercial use without written permission is
 * prohibited. See the LICENSE file in the project root.
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import { api, cachedGet, errMsg } from './api';

/**
 * Loads a list one page at a time from an API that answers { data, total }.
 * The first page loads when the filters change (search typing can be debounced); further pages load on `loadMore()`.
 * `cacheTtl` (ms) keeps the first page in memory so going back to a list is instant; leave it 0 for admin lists that must always be fresh.
 * A request that is no longer wanted (filters changed, page left) is cancelled instead of being downloaded and thrown away.
 */
export function usePaged(path, params = {}, { pageSize = 12, map = (x) => x, debounce = 0, enabled = true, cacheTtl = 0 } = {}) {
  const [state, setState] = useState({ items: [], total: 0, loading: true, loadingMore: false, error: '' });
  const run = useRef(0);                       // ignores answers that arrive after the filters changed
  const key = JSON.stringify(params);
  const mapRef = useRef(map); mapRef.current = map;
  const ctrl = useRef(null);                      // lets us cancel the request that is still running

  const fetchPage = useCallback(async (offset, replace) => {
    const id = ++run.current;
    ctrl.current?.abort();
    setState((s) => ({ ...s, loading: replace, loadingMore: !replace, error: '' }));
    try {
      const params = { ...JSON.parse(key), limit: pageSize, offset };
      let data;
      if (cacheTtl > 0 && offset === 0) data = await cachedGet(path, { params, ttl: cacheTtl });
      else { ctrl.current = new AbortController(); data = (await api.get(path, { params, signal: ctrl.current.signal })).data; }
      if (id !== run.current) return;
      const rows = data.data.map((r) => mapRef.current(r));
      setState((s) => ({ items: replace ? rows : [...s.items, ...rows.filter((r) => !s.items.some((x) => x.id === r.id))], total: data.total ?? rows.length, loading: false, loadingMore: false, error: '' }));
    } catch (e) {
      if (id !== run.current || e?.code === 'ERR_CANCELED') return;
      setState((s) => ({ ...s, loading: false, loadingMore: false, error: errMsg(e, 'Could not load the list.') }));
    }
  }, [path, key, pageSize, cacheTtl]);

  useEffect(() => {
    if (!enabled) return undefined;
    const t = setTimeout(() => fetchPage(0, true), debounce);
    return () => clearTimeout(t);
  }, [fetchPage, debounce, enabled]);

  useEffect(() => () => ctrl.current?.abort(), []); // leaving the page cancels whatever is still loading

  const loadMore = useCallback(() => { setState((s) => { if (!s.loading && !s.loadingMore && s.items.length < s.total) fetchPage(s.items.length, false); return s; }); }, [fetchPage]);
  const reload = useCallback(() => fetchPage(0, true), [fetchPage]);
  const setItems = useCallback((fn) => setState((s) => { const items = typeof fn === 'function' ? fn(s.items) : fn; return { ...s, items, total: Math.max(s.total - (s.items.length - items.length), items.length) }; }), []);
  return { ...state, hasMore: state.items.length < state.total, loadMore, reload, setItems };
}
