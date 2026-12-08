/*
 * Copyright (c) 2026 PropertyBricks. All Rights Reserved.
 * Proprietary software of Tanmay Nirgude and Sahil Somani. Copying, modification,
 * redistribution, sublicensing or commercial use without written permission is
 * prohibited. See the LICENSE file in the project root.
 */
const express = require('express');
const rateLimit = require('express-rate-limit');
const router = express.Router();
const db = require('../config/db');
const { requirePerm, requireAnyPerm, requireAdmin, optionalAuth } = require('../middleware/auth');
const { can } = require('../config/permissions');
const { publicCache } = require('../lib/cache');
const { IMAGES, JOIN, PUBLIC_COLS, isId, bad, imageBody, parseProperty, canonicalCity, FIELDS, parsePlot, savePlot, deleteObjects, sceneKeys, panoramaAssetUrl, loadTour, handleImageUpload, presignImageUpload, commitImageUpload } = require('../services/propertyShared');

const imageUploadLimiter = rateLimit({
  windowMs: 10 * 60 * 1000, limit: 60, standardHeaders: 'draft-7', legacyHeaders: false,
  keyGenerator: (req) => `property-images:${req.user.id}`,
  message: { error: 'Too many photo uploads. Please wait a few minutes.' },
});

// Public reads are answered from memory for a few seconds (and merged when many people ask at once). Every write below calls
// publicCache.clear(). `no-cache` + the automatic ETag means a browser asks "has this changed?" and gets a tiny 304 reply when not.
const revalidate = (res) => res.set('Cache-Control', 'public, no-cache');

/* ------------------------------ public reads ------------------------------ */

const LAKH = 'p.price_lakh'; // stored, indexed number (migration 016); "₹2.85 Cr" = 285, "₹48 Lac" = 48. Lets price filters and sorting use an index.
// "Nashik, Maharashtra  villa" -> ['Nashik', 'Maharashtra', 'villa'] (at most 6 words of 50 characters)
const searchWords = (q) => String(q || '').split(/[\s,]+/).map((w) => w.trim().slice(0, 50)).filter(Boolean).slice(0, 6);
const SORTS = {
  featured: 'p.featured DESC, p.created_at DESC, p.id DESC',
  low: `${LAKH} ASC, p.id DESC`,
  high: `${LAKH} DESC, p.id DESC`,
  area: 'p.area_sqft DESC NULLS LAST, p.id DESC',
};
const BUDGETS = { u1: [0, 100], '1-2': [100, 200], '2-4': [200, 400], '4+': [400, null] };

// Listings are served one page at a time: ?limit=12&offset=0 plus optional q, city, type, budget, sort. `total` is the match count.
router.get('/', async (req, res, next) => {
  try {
    const { q, type, city, budget, sort } = req.query;
    const limit = Math.min(Math.max(Number(req.query.limit) || 12, 1), 100);
    const offset = Math.max(Number(req.query.offset) || 0, 0);
    const values = []; const where = ["p.listing_status = 'published'"]; // hidden (pending / unpublished) listings never appear in public lists
    const add = (v) => { values.push(v); return `$${values.length}`; };
    // Search box: every word must match somewhere (title, city, state, "City, State" or property type), so "nashik villa" and
    // "Nashik, Maharashtra" work. %, _ and \\ typed by the visitor are matched literally instead of acting as wildcards.
    for (const word of searchWords(q)) {
      const n = add(`%${word.replace(/[\\%_]/g, '\\$&')}%`);
      where.push(`(p.title ILIKE ${n} OR p.city ILIKE ${n} OR p.state ILIKE ${n} OR (p.city || ', ' || p.state) ILIKE ${n} OR p.property_type ILIKE ${n} OR p.property_main_type ILIKE ${n} OR p.property_subtype ILIKE ${n})`);
    }
    // City filter ignores capital letters and stray spaces ("nashik", "Nashik " and "Nashik" are the same city).
    if (city && city !== 'all') where.push(`lower(btrim(p.city)) = lower(btrim(${add(String(city).slice(0, 80))}))`);
    if (type && type !== 'all' && type !== 'All') { const n = add(String(type)); where.push(`(p.property_main_type=${n} OR p.property_type=${n} OR p.property_subtype=${n})`); }
    const range = BUDGETS[budget];
    if (range) { where.push(`${LAKH} >= ${add(range[0])}`); if (range[1] != null) where.push(`${LAKH} < ${add(range[1])}`); }
    const cond = where.length ? `WHERE ${where.join(' AND ')}` : '';
    const key = `list:${cond}:${JSON.stringify(values)}:${sort}:${limit}:${offset}`;
    const out = await publicCache.wrap(key, async () => {
      const countValues = [...values];
      const pageValues = [...values, limit, offset];
      const lim = `$${values.length + 1}`, off = `$${values.length + 2}`;
      // The match count and the page of ids do not depend on each other, so they run at the same time.
      const [totalRes, idRes] = await Promise.all([
        db.query(`SELECT COUNT(*)::int AS n FROM properties p ${cond}`, countValues),
        db.query(`SELECT p.id FROM properties p ${cond} ORDER BY ${SORTS[sort] || SORTS.featured} LIMIT ${lim} OFFSET ${off}`, pageValues),
      ]);
      const ids = idRes.rows.map((r) => r.id);
      let rows = [];
      // Page of ids first, then only those rows with their photos.
      if (ids.length) {
        rows = (await db.query(`SELECT ${PUBLIC_COLS}, ${IMAGES} FROM properties p ${JOIN} WHERE p.id = ANY($1::bigint[]) GROUP BY p.id`, [ids])).rows;
        const pos = new Map(ids.map((id, i) => [String(id), i]));
        rows.sort((a, b) => pos.get(String(a.id)) - pos.get(String(b.id)));
      }
      return { data: rows, total: totalRes.rows[0].n, limit, offset };
    });
    revalidate(res);
    return res.json(out);
  } catch (e) { next(e); }
});

/* ------------------------- admin list (all listings) ------------------------ */

// The admin Properties page. Unlike the public list it also shows unpublished / pending listings.
// Only an ADMINISTRATOR is told which listings came from clients (`client`) and what their moderation status is; staff with the
// properties permission get the same rows without that marker, and the `source` filter is ignored for them.
// Never cached and never shared: it is the only list that contains hidden listings.
router.get('/admin', requirePerm('properties', 'view'), async (req, res, next) => {
  try {
    const isAdmin = req.user.role === 'admin';
    const limit = Math.min(Math.max(Number(req.query.limit) || 20, 1), 100);
    const offset = Math.max(Number(req.query.offset) || 0, 0);
    const values = []; const where = [];
    const add = (v) => { values.push(v); return `$${values.length}`; };
    for (const word of searchWords(req.query.q)) {
      const n = add(`%${word.replace(/[\\%_]/g, '\\$&')}%`);
      where.push(`(p.title ILIKE ${n} OR p.city ILIKE ${n} OR p.state ILIKE ${n} OR (p.city || ', ' || p.state) ILIKE ${n} OR p.property_type ILIKE ${n} OR p.property_main_type ILIKE ${n} OR p.property_subtype ILIKE ${n})`);
    }
    const source = isAdmin ? req.query.source : 'all';
    if (source === 'admin') where.push("p.listing_source = 'admin'");
    else if (source === 'client') where.push("p.listing_source = 'client'");
    else if (source === 'pending') where.push("p.listing_status = 'pending'");
    else if (!isAdmin) where.push("p.listing_status = 'published'"); // staff keep seeing what the public sees
    const cond = where.length ? `WHERE ${where.join(' AND ')}` : '';
    const [totalRes, idRes] = await Promise.all([
      db.query(`SELECT COUNT(*)::int AS n FROM properties p ${cond}`, values),
      db.query(`SELECT p.id FROM properties p ${cond} ORDER BY ${SORTS[req.query.sort] || SORTS.featured} LIMIT $${values.length + 1} OFFSET $${values.length + 2}`, [...values, limit, offset]),
    ]);
    const ids = idRes.rows.map((r) => r.id);
    let rows = [];
    if (ids.length) {
      const extra = isAdmin ? ', (p.listing_source = \'client\') AS client, p.listing_status' : '';
      rows = (await db.query(`SELECT ${PUBLIC_COLS}${extra}, ${IMAGES} FROM properties p ${JOIN} WHERE p.id = ANY($1::bigint[]) GROUP BY p.id`, [ids])).rows;
      const pos = new Map(ids.map((id, i) => [String(id), i]));
      rows.sort((a, b) => pos.get(String(a.id)) - pos.get(String(b.id)));
    }
    res.set('Cache-Control', 'private, no-store').json({ data: rows, total: totalRes.rows[0].n, limit, offset });
  } catch (e) { next(e); }
});

// Publish or hide a CLIENT listing (administrators only). Listings added by the team are always published.
router.patch('/:id/status', requireAdmin, async (req, res, next) => {
  try {
    if (!isId(req.params.id)) return res.status(404).json({ error: 'Property not found' });
    const status = req.body?.listing_status;
    if (!['published', 'unpublished'].includes(status)) return bad(res, 'Status must be published or unpublished.');
    const r = await db.query("UPDATE properties SET listing_status=$1 WHERE id=$2 AND listing_source='client' RETURNING id, listing_status", [status, req.params.id]);
    if (!r.rowCount) return res.status(404).json({ error: 'Client listing not found' });
    publicCache.clear();
    res.json({ id: r.rows[0].id, listing_status: r.rows[0].listing_status });
  } catch (e) { next(e); }
});

// Cities and property types for the filter menus, without loading any listings.
router.get('/facets', async (_req, res, next) => {
  try {
    const out = await publicCache.wrap('facets', async () => {
      const [c, t] = await Promise.all([
        // One entry per city, however it was typed (the most common spelling wins).
        db.query(`SELECT v FROM (
            SELECT DISTINCT ON (k) k, v FROM (
              SELECT lower(c) AS k, c AS v, COUNT(*) AS n FROM (SELECT regexp_replace(btrim(city), '\\s+', ' ', 'g') AS c FROM properties WHERE city IS NOT NULL AND listing_status = 'published') s WHERE c <> '' GROUP BY c
            ) g ORDER BY k, n DESC, v
          ) t ORDER BY k`),
        db.query(`SELECT DISTINCT property_type AS v FROM properties WHERE property_type IS NOT NULL AND property_type <> '' AND listing_status = 'published' ORDER BY 1`),
      ]);
      return { cities: c.rows.map((r) => r.v), types: t.rows.map((r) => r.v) };
    }, 120000);
    res.set('Cache-Control', 'public, max-age=60').json(out);
  } catch (e) { next(e); }
});

// `_status` and `_by` are for the server's own decisions only; strip() removes them before anything is sent to a browser.
const IMAGES_WITH_ID = IMAGES.replace("json_build_object('url'", "json_build_object('id',m.id,'url'");
const fetchOne = async (id, includeImageIds = false) => {
  const imageFields = includeImageIds ? IMAGES_WITH_ID : IMAGES;
  const r = await db.query(`SELECT ${PUBLIC_COLS}, p.listing_status AS _status, p.created_by AS _by, EXISTS (SELECT 1 FROM panorama_scenes ps WHERE ps.property_id = p.id) AS has_tour, ${imageFields} FROM properties p ${JOIN} WHERE p.id=$1 GROUP BY p.id`, [id]);
  return r.rows[0];
};
const strip = ({ _status, _by, ...open }) => open;
// A published listing is visible to everyone. A hidden one only to its owner and to staff who may view properties.
const visibleTo = (row, user) => row._status === 'published' || (!!user && (String(row._by) === String(user.id) || can(user, 'properties', 'view')));

router.get('/:id', optionalAuth, async (req, res, next) => {
  try {
    if (!isId(req.params.id)) return res.status(404).json({ error: 'Property not found' });
    const row = await publicCache.wrap(`one:${req.params.id}`, () => fetchOne(req.params.id)); // "not found" is never cached
    if (!row || !visibleTo(row, req.user)) return res.status(404).json({ error: 'Property not found' });
    if (row._status === 'published') revalidate(res); else res.set('Cache-Control', 'private, no-store');
    const mayManageImages = can(req.user, 'properties', 'edit')
      || (can(req.user, 'properties', 'create') && String(row._by) === String(req.user.id));
    const response = mayManageImages ? await fetchOne(req.params.id, true) : row;
    if (!response) return res.status(404).json({ error: 'Property not found' });
    res.json(strip(response));
  } catch (e) { next(e); }
});

// The 360° tour (rooms + arrows) in one answer. The page only asks for it after the visitor opens the tour, so listings
// without a tour (and visitors who never click) never pay for it. Same visibility rule as the listing itself.
router.get('/:id/tour', optionalAuth, async (req, res, next) => {
  try {
    if (!isId(req.params.id)) return res.status(404).json({ error: 'Property not found' });
    const row = await publicCache.wrap(`one:${req.params.id}`, () => fetchOne(req.params.id));
    if (!row || !visibleTo(row, req.user)) return res.status(404).json({ error: 'Property not found' });
    const scenes = await publicCache.wrap(`tour:${req.params.id}`, () => loadTour(db, req.params.id));
    if (!scenes) return res.status(404).json({ error: 'This listing has no 360° tour' });
    if (row._status === 'published') revalidate(res); else res.set('Cache-Control', 'private, no-store');
    const visibleScenes = row._status === 'published' ? scenes : scenes.map((s) => ({
      ...s,
      url: panoramaAssetUrl(req.params.id, s.id, 'full'),
      thumb_url: s.thumb_url ? panoramaAssetUrl(req.params.id, s.id, 'thumb') : null,
    }));
    res.json({ scenes: visibleScenes });
  } catch (e) { next(e); }
});

// The saved plot layout is public to read (for a visible listing). The people who may write it are checked below.
router.get('/:id/plot', optionalAuth, async (req, res, next) => {
  try {
    if (!isId(req.params.id)) return res.status(404).json({ error: 'Property not found' });
    const row = await publicCache.wrap(`one:${req.params.id}`, () => fetchOne(req.params.id));
    if (!row || !visibleTo(row, req.user)) return res.status(404).json({ error: 'Property not found' });
    const plot = await publicCache.wrap(`plot:${req.params.id}`, async () => (await db.query('SELECT points, lengths, unit, updated_at FROM property_plots WHERE property_id=$1', [req.params.id])).rows[0] || { none: true });
    if (row._status === 'published') revalidate(res); else res.set('Cache-Control', 'private, no-store');
    res.json({ plot: plot.none ? null : plot });
  } catch (e) { next(e); }
});

/* ----------------------------- admin-only writes ---------------------------- */

const writeImages = async (client, propertyId, title, urls) => {
  // Only replaces image links typed into the admin form; files uploaded to R2 (they have an object_key) are left alone.
  await client.query("DELETE FROM media_files WHERE property_id=$1 AND file_type='image' AND object_key IS NULL", [propertyId]);
  if (!urls.length) return;
  const start = Number((await client.query("SELECT COALESCE(MAX(sort_order)+1,0) AS n FROM media_files WHERE property_id=$1", [propertyId])).rows[0].n);
  // One INSERT for all photos instead of one database round trip per photo.
  await client.query(
    `INSERT INTO media_files(property_id,file_name,file_type,mime_type,file_url,alt_text,sort_order)
     SELECT $1::bigint, $1::text || '-' || ($4::int + t.n) || '.jpg', 'image', 'image/jpeg', t.url, $2::text || ' property photo ' || t.n, $4::int + t.n - 1
     FROM unnest($3::text[]) WITH ORDINALITY AS t(url, n)`,
    [propertyId, title, urls, start]);
};

router.post('/', requirePerm('properties', 'create'), async (req, res, next) => {
  const parsed = parseProperty(req.body || {});
  if (parsed.error) return bad(res, parsed.error);
  const client = await db.connect();
  try {
    await client.query('BEGIN');
    const v = parsed.value; v.city = await canonicalCity(client, v.city);
    const ins = await client.query(`INSERT INTO properties(${FIELDS.join(',')},is_demo,created_by) VALUES(${FIELDS.map((_, i) => '$' + (i + 1)).join(',')},false,$${FIELDS.length + 1}) RETURNING id`, [...FIELDS.map((k) => v[k]), req.user.id]);
    if (parsed.images?.length) await writeImages(client, ins.rows[0].id, v.title, parsed.images);
    await client.query('COMMIT');
    publicCache.clear();
    res.status(201).json(strip(await fetchOne(ins.rows[0].id)));
  } catch (e) { await client.query('ROLLBACK').catch(() => {}); next(e); } finally { client.release(); }
});

const mayUploadPropertyImage = (req) => (p) => {
  const mayEditAny = can(req.user, 'properties', 'edit');
  const isCreator = can(req.user, 'properties', 'create') && String(p.created_by) === String(req.user.id);
  return mayEditAny || isCreator;
};

router.post('/:id/images/presign', requireAnyPerm([['properties', 'edit'], ['properties', 'create']]), imageUploadLimiter, (req, res, next) => presignImageUpload(req, res, next, mayUploadPropertyImage(req)));
router.post('/:id/images/commit', requireAnyPerm([['properties', 'edit'], ['properties', 'create']]), imageUploadLimiter, (req, res, next) => commitImageUpload(req, res, next, mayUploadPropertyImage(req)));
router.post('/:id/images', requireAnyPerm([['properties', 'edit'], ['properties', 'create']]), imageUploadLimiter, imageBody, (req, res, next) => handleImageUpload(req, res, next, mayUploadPropertyImage(req)));

router.delete('/:id/images/:imageId', requireAnyPerm([['properties', 'edit'], ['properties', 'create']]), async (req, res, next) => {
  try {
    if (!isId(req.params.id) || !isId(req.params.imageId)) return res.status(404).json({ error: 'Property not found' });
    const property = (await db.query('SELECT id,created_by,listing_source FROM properties WHERE id=$1', [req.params.id])).rows[0];
    if (!property) return res.status(404).json({ error: 'Property not found' });
    if (!mayUploadPropertyImage(req)(property)) return res.status(403).json({ error: 'You do not have permission to remove images from this property.' });
    const removed = await db.query(
      "DELETE FROM media_files WHERE id=$1 AND property_id=$2 AND file_type='image' AND object_key IS NOT NULL RETURNING object_key",
      [req.params.imageId, req.params.id]
    );
    if (!removed.rowCount) return res.status(404).json({ error: 'Image not found' });
    await deleteObjects(removed.rows.map((row) => row.object_key).filter(Boolean));
    publicCache.clear();
    res.json({ ok: true });
  } catch (e) { next(e); }
});

router.put('/:id', requirePerm('properties', 'edit'), async (req, res, next) => {
  if (!isId(req.params.id)) return res.status(404).json({ error: 'Property not found' });
  const parsed = parseProperty(req.body || {});
  if (parsed.error) return bad(res, parsed.error);
  const client = await db.connect();
  try {
    await client.query('BEGIN');
    const v = parsed.value; v.city = await canonicalCity(client, v.city);
    const up = await client.query(`UPDATE properties SET ${FIELDS.map((k, i) => `${k}=$${i + 1}`).join(',')} WHERE id=$${FIELDS.length + 1} RETURNING id`, [...FIELDS.map((k) => v[k]), req.params.id]);
    if (!up.rowCount) { await client.query('ROLLBACK'); return res.status(404).json({ error: 'Property not found' }); }
    if (parsed.images) await writeImages(client, req.params.id, v.title, parsed.images);
    await client.query('COMMIT');
    publicCache.clear();
    res.json(strip(await fetchOne(req.params.id)));
  } catch (e) { await client.query('ROLLBACK').catch(() => {}); next(e); } finally { client.release(); }
});

router.delete('/:id', requirePerm('properties', 'delete'), async (req, res, next) => {
  let client;
  try {
    if (!isId(req.params.id)) return res.status(404).json({ error: 'Property not found' });
    client = await db.connect();
    await client.query('BEGIN');
    const property = await client.query('SELECT id FROM properties WHERE id=$1 FOR UPDATE', [req.params.id]);
    if (!property.rowCount) { await client.query('ROLLBACK'); return res.status(404).json({ error: 'Property not found' }); }
    const files = [
      ...(await client.query('SELECT object_key FROM media_files WHERE property_id=$1 AND object_key IS NOT NULL', [req.params.id])).rows.map((r) => r.object_key),
      ...(await sceneKeys(client, req.params.id)),
    ]; // Read photo and tour keys before cascading deletes remove their database rows.
    await client.query('DELETE FROM properties WHERE id=$1', [req.params.id]);
    await client.query('COMMIT');
    await deleteObjects(files);
    publicCache.clear();
    res.json({ ok: true });
  } catch (e) {
    if (client) await client.query('ROLLBACK').catch(() => {});
    next(e);
  } finally { client?.release(); }
});

router.put('/:id/plot', requirePerm('properties', 'edit'), async (req, res, next) => {
  try {
    if (!isId(req.params.id)) return res.status(404).json({ error: 'Property not found' });
    const parsed = parsePlot(req.body);
    if (parsed.error) return bad(res, parsed.error);
    const exists = await db.query('SELECT 1 FROM properties WHERE id=$1', [req.params.id]);
    if (!exists.rowCount) return res.status(404).json({ error: 'Property not found' });
    const r = { rows: [await savePlot(req.params.id, parsed.value, req.user.id)] };
    publicCache.clear();
    res.json({ plot: r.rows[0] });
  } catch (e) { next(e); }
});

router.delete('/:id/plot', requirePerm('properties', 'edit'), async (req, res, next) => {
  try {
    if (!isId(req.params.id)) return res.status(404).json({ error: 'Property not found' });
    await db.query('DELETE FROM property_plots WHERE property_id=$1', [req.params.id]);
    publicCache.clear();
    res.json({ ok: true });
  } catch (e) { next(e); }
});

module.exports = router;
