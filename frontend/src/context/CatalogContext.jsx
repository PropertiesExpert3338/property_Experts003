/*
 * Copyright (c) 2026 PropertyBricks. All Rights Reserved.
 * Proprietary software of Tanmay Nirgude and Sahil Somani. Copying, modification,
 * redistribution, sublicensing or commercial use without written permission is
 * prohibited. See the LICENSE file in the project root.
 */
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { api, clearApiCache, errMsg } from '../lib/api';
import { fromApi } from '../lib/format';

// Nothing is fetched until a screen asks for it:
//  - useFacets(): just the city and property-type names for filter menus (tiny request).
//  - useCatalog(): a list of up to 100 properties, only for pickers inside dialogs (visit / quotation forms).
// Listing pages fetch their own pages with usePaged instead of using this.
const Ctx = createContext(null);

export function CatalogProvider({ children }) {
  const [facets, setFacets] = useState({ cities: [], types: [], loaded: false, error: '' });
  const [list, setList] = useState({ properties: [], loaded: false, loading: false, error: '' });
  const [version, setVersion] = useState(0);
  const facetsBusy = useRef(false); const listBusy = useRef(false);

  const loadFacets = useCallback(async () => {
    if (facetsBusy.current) return; facetsBusy.current = true;
    try { const { data } = await api.get('/properties/facets'); setFacets({ cities: data.cities, types: data.types, loaded: true, error: '' }); }
    catch (e) { setFacets((f) => ({ ...f, loaded: true, error: errMsg(e) })); } finally { facetsBusy.current = false; }
  }, []);
  const loadList = useCallback(async () => {
    if (listBusy.current) return; listBusy.current = true;
    setList((l) => ({ ...l, loading: true, error: '' }));
    try { const { data } = await api.get('/properties', { params: { limit: 100 } }); setList({ properties: data.data.map(fromApi), loaded: true, loading: false, error: '' }); }
    catch (e) { setList({ properties: [], loaded: true, loading: false, error: errMsg(e, 'Could not load properties.') }); } finally { listBusy.current = false; }
  }, []);

  // After a property is added, edited or deleted, whatever was loaded is refetched the next time a screen needs it.
  const invalidate = useCallback(() => { clearApiCache(); setFacets((f) => ({ ...f, loaded: false })); setList((l) => ({ ...l, loaded: false })); setVersion((v) => v + 1); }, []);

  const value = useMemo(() => ({ facets, list, loadFacets, loadList, invalidate, version }), [facets, list, loadFacets, loadList, invalidate, version]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useFacets() {
  const c = useContext(Ctx);
  useEffect(() => { if (!c.facets.loaded) c.loadFacets(); }, [c.facets.loaded, c.loadFacets]);
  return { cities: c.facets.cities, types: c.facets.types, loading: !c.facets.loaded, invalidate: c.invalidate };
}

export function useCatalog() {
  const c = useContext(Ctx);
  useEffect(() => { if (!c.list.loaded) c.loadList(); }, [c.list.loaded, c.loadList]);
  return { properties: c.list.properties, loading: !c.list.loaded || c.list.loading, error: c.list.error, reload: c.loadList, invalidate: c.invalidate };
}
