/*
 * Copyright (c) 2026 PropertyBricks. All Rights Reserved.
 * Proprietary software of Tanmay Nirgude and Sahil Somani. Copying, modification,
 * redistribution, sublicensing or commercial use without written permission is
 * prohibited. See the LICENSE file in the project root.
 */
import { useEffect, useRef, useState } from 'react';
import { cachedGet, errMsg } from './api';

/**
 * Numbered pages: loads ONE page of a list from an API that answers { data, total }.
 *  - `page` (1, 2, 3 ...) is controlled by the caller, so it can live in the address bar and the Back button works.
 *  - Every page is remembered for `cacheTtl` ms, so returning to a page is instant.
 *  - The next page is fetched quietly in the background, so clicking "next" is usually instant too.
 *  - Only typing in a search box waits (`debounce`); clicking a page number never does.
 */
export function usePage(path, params = {}, { page = 1, pageSize = 6, map = (x) => x, debounce = 0, cacheTtl = 30000 } = {}) {
  const [state, setState] = useState({ items: [], total: 0, loading: true, error: '' });
  const [attempt, setAttempt] = useState(0);
  const key = JSON.stringify(params);
  const mapRef = useRef(map); mapRef.current = map;
  const prevKey = useRef(key);

  useEffect(() => {
    let live = true;
    const wait = prevKey.current !== key ? debounce : 0;
    prevKey.current = key;
    setState((s) => ({ ...s, loading: true, error: '' }));
    const t = setTimeout(async () => {
      const query = (offset) => ({ ...JSON.parse(key), limit: pageSize, offset });
      try {
        const data = await cachedGet(path, { params: query((page - 1) * pageSize), ttl: cacheTtl });
        if (!live) return;
        const total = data.total ?? data.data.length;
        setState({ items: data.data.map((r) => mapRef.current(r)), total, loading: false, error: '' });
        if (page * pageSize < total) cachedGet(path, { params: query(page * pageSize), ttl: cacheTtl }).catch(() => {}); // warm the next page
      } catch (e) {
        if (live) setState((s) => ({ ...s, loading: false, error: errMsg(e, 'Could not load the list.') }));
      }
    }, wait);
    return () => { live = false; clearTimeout(t); };
  }, [path, key, page, pageSize, cacheTtl, debounce, attempt]);

  return { ...state, reload: () => setAttempt((n) => n + 1) };
}
