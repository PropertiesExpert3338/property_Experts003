/*
 * Copyright (c) 2026 PropertyBricks. All Rights Reserved.
 * Proprietary software of Tanmay Nirgude and Sahil Somani. Copying, modification,
 * redistribution, sublicensing or commercial use without written permission is
 * prohibited. See the LICENSE file in the project root.
 */
const express = require('express');
const router = express.Router();
const crypto = require('crypto');
const { DeleteObjectCommand, PutObjectCommand } = require('@aws-sdk/client-s3');
const db = require('../config/db');
const r2 = require('../config/r2');
const { requirePerm, requireAnyPerm } = require('../middleware/auth');
const { can } = require('../config/permissions');
const { isValidPropertyTypePair } = require('../config/propertyTypes');
const { publicCache } = require('../lib/cache');

const IMAGES = `COALESCE(json_agg(json_build_object('url',m.file_url,'alt',m.alt_text,'uploaded',m.object_key IS NOT NULL) ORDER BY m.sort_order, m.id) FILTER (WHERE m.id IS NOT NULL),'[]') AS images`;
const JOIN = `LEFT JOIN media_files m ON m.property_id=p.id AND m.file_type='image'`;
const isId = (v) => /^\d{1,15}$/.test(String(v));
const bad = (res, msg) => res.status(400).json({ error: msg });
const MAX_IMAGE_BYTES = 4 * 1024 * 1024;
const IMAGE_TYPES = {
  'image/jpeg': { ext: 'jpg', matches: (b) => b.length >= 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff },
  'image/png': { ext: 'png', matches: (b) => b.length >= 8 && b.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) },
  'image/webp': { ext: 'webp', matches: (b) => b.length >= 12 && b.toString('ascii', 0, 4) === 'RIFF' && b.toString('ascii', 8, 12) === 'WEBP' },
};
// Public reads are answered from memory for a few seconds (and merged when many people ask at once). Every write below calls
// publicCache.clear(). `no-cache` + the automatic ETag means a browser asks "has this changed?" and gets a tiny 304 reply when not.
const revalidate = (res) => res.set('Cache-Control', 'public, no-cache');

/* ------------------------------ public reads ------------------------------ */

// Price labels such as "₹2.85 Cr" / "₹48 Lac" as a number of lakh, so listings can be filtered and sorted by price on the server.
const LAKH = `(CASE WHEN regexp_replace(p.price_label,'[^0-9.]','','g') ~ '^[0-9]+(\\.[0-9]+)?$' THEN regexp_replace(p.price_label,'[^0-9.]','','g')::numeric ELSE 0 END * CASE WHEN p.price_label ~* 'cr' THEN 100 ELSE 1 END)`;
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
    const values = []; const where = [];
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
        rows = (await db.query(`SELECT p.*, ${IMAGES} FROM properties p ${JOIN} WHERE p.id = ANY($1::bigint[]) GROUP BY p.id`, [ids])).rows;
        const pos = new Map(ids.map((id, i) => [String(id), i]));
        rows.sort((a, b) => pos.get(String(a.id)) - pos.get(String(b.id)));
      }
      return { data: rows, total: totalRes.rows[0].n, limit, offset };
    });
    revalidate(res);
    return res.json(out);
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
              SELECT lower(c) AS k, c AS v, COUNT(*) AS n FROM (SELECT regexp_replace(btrim(city), '\\s+', ' ', 'g') AS c FROM properties WHERE city IS NOT NULL) s WHERE c <> '' GROUP BY c
            ) g ORDER BY k, n DESC, v
          ) t ORDER BY k`),
        db.query(`SELECT DISTINCT property_type AS v FROM properties WHERE property_type IS NOT NULL AND property_type <> '' ORDER BY 1`),
      ]);
      return { cities: c.rows.map((r) => r.v), types: t.rows.map((r) => r.v) };
    }, 120000);
    res.set('Cache-Control', 'public, max-age=60').json(out);
  } catch (e) { next(e); }
});

const fetchOne = async (id) => {
  const r = await db.query(`SELECT p.*, ${IMAGES} FROM properties p ${JOIN} WHERE p.id=$1 GROUP BY p.id`, [id]);
  return r.rows[0];
};

router.get('/:id', async (req, res, next) => {
  try {
    if (!isId(req.params.id)) return res.status(404).json({ error: 'Property not found' });
    const row = await publicCache.wrap(`one:${req.params.id}`, () => fetchOne(req.params.id)); // "not found" is never cached
    if (!row) return res.status(404).json({ error: 'Property not found' });
    revalidate(res);
    res.json(row);
  } catch (e) { next(e); }
});

// The saved plot layout is public to read. Only admins can write it (below).
router.get('/:id/plot', async (req, res, next) => {
  try {
    if (!isId(req.params.id)) return res.status(404).json({ error: 'Property not found' });
    const plot = await publicCache.wrap(`plot:${req.params.id}`, async () => (await db.query('SELECT points, lengths, unit, updated_at FROM property_plots WHERE property_id=$1', [req.params.id])).rows[0] || { none: true });
    revalidate(res);
    res.json({ plot: plot.none ? null : plot });
  } catch (e) { next(e); }
});

/* ----------------------------- admin-only writes ---------------------------- */

const text = (v, max) => (v == null ? '' : String(v).trim().slice(0, max + 1));
const intOrNull = (v) => (v === '' || v == null ? null : Number(v));

function parseProperty(b) {
  const p = {
    title: text(b.title, 150),
    property_main_type: text(b.property_main_type, 60),
    property_subtype: text(b.property_subtype, 80),
    property_type: text(b.property_subtype, 80),
    city: text(b.city, 80).replace(/\s+/g, ' '),
    state: text(b.state, 80) || 'Maharashtra', price_label: text(b.price_label, 40),
    bedrooms: intOrNull(b.bedrooms), bathrooms: intOrNull(b.bathrooms), area_sqft: intOrNull(b.area_sqft),
    status: text(b.status, 40) || null, tag: text(b.tag, 30) || null, description: text(b.description, 5000) || null,
    featured: b.featured === true || b.featured === 'true',
  };
  if (!p.title || p.title.length > 150) return { error: 'Title is required (150 characters maximum).' };
  if (!p.property_main_type) return { error: 'Main type is required.' };
  if (!p.property_subtype) return { error: 'Subtype is required.' };
  if (!isValidPropertyTypePair(p.property_main_type, p.property_subtype)) return { error: 'Choose a valid subtype for the selected main type.' };
  if (!p.city || p.city.length > 80) return { error: 'City is required.' };
  if (!p.price_label || p.price_label.length > 40 || !/\d/.test(p.price_label)) return { error: 'Enter a price such as ₹1.25 Cr or ₹48 Lac.' };
  for (const k of ['bedrooms', 'bathrooms', 'area_sqft']) {
    if (p[k] !== null && !(Number.isInteger(p[k]) && p[k] >= 0 && p[k] <= 10000000)) return { error: `${k.replace('_', ' ')} must be a whole number.` };
  }
  if ((p.description || '').length > 5000 || (p.status || '').length > 40 || (p.tag || '').length > 30) return { error: 'One of the text fields is too long.' };
  let images = [];
  if (b.images !== undefined) {
    if (!Array.isArray(b.images) || b.images.length > 12) return { error: 'Add up to 12 image links.' };
    for (const raw of b.images) {
      let u; try { u = new URL(String(raw).trim()); } catch { return { error: `"${String(raw).slice(0, 60)}" is not a valid image link.` }; }
      if (!['http:', 'https:'].includes(u.protocol) || u.href.length > 2048) return { error: 'Image links must start with http:// or https://.' };
      images.push(u.href);
    }
  } else images = undefined;
  return { value: p, images };
}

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

// If the city already exists with different capital letters, reuse that spelling so the filter never lists one city twice.
const canonicalCity = async (client, city) => {
  const r = await client.query('SELECT city FROM properties WHERE lower(btrim(city)) = lower($1) GROUP BY city ORDER BY COUNT(*) DESC, city LIMIT 1', [city]);
  return r.rows[0]?.city || city;
};
const FIELDS = ['title', 'property_main_type', 'property_subtype', 'property_type', 'city', 'state', 'price_label', 'bedrooms', 'bathrooms', 'area_sqft', 'status', 'tag', 'description', 'featured'];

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
    res.status(201).json(await fetchOne(ins.rows[0].id));
  } catch (e) { await client.query('ROLLBACK').catch(() => {}); next(e); } finally { client.release(); }
});

router.post('/:id/images', requireAnyPerm([['properties', 'edit'], ['properties', 'create']]), express.raw({ type: Object.keys(IMAGE_TYPES), limit: MAX_IMAGE_BYTES }), async (req, res, next) => {
  if (!isId(req.params.id)) return res.status(404).json({ error: 'Property not found' });
  if (!r2 || !process.env.R2_BUCKET_NAME || !process.env.R2_PUBLIC_URL) {
    return res.status(503).json({ error: 'Image uploads are not configured. Please contact the administrator.' });
  }
  const mimeType = req.headers['content-type']?.split(';')[0].trim().toLowerCase();
  const imageType = IMAGE_TYPES[mimeType];
  if (!imageType || !Buffer.isBuffer(req.body) || !req.body.length || !imageType.matches(req.body)) {
    return res.status(400).json({ error: 'Choose a valid JPEG, PNG or WebP image.' });
  }

  const client = await db.connect();
  let objectKey;
  let transaction = false;
  try {
    await client.query('BEGIN');
    transaction = true;
    const property = await client.query('SELECT id,title,created_by FROM properties WHERE id=$1 FOR UPDATE', [req.params.id]);
    if (!property.rowCount) {
      await client.query('ROLLBACK'); transaction = false;
      return res.status(404).json({ error: 'Property not found' });
    }
    const p = property.rows[0];
    const mayEditAny = can(req.user, 'properties', 'edit');
    const isCreator = can(req.user, 'properties', 'create') && String(p.created_by) === String(req.user.id);
    if (!mayEditAny && !isCreator) {
      await client.query('ROLLBACK'); transaction = false;
      return res.status(403).json({ error: 'You do not have permission to add images to this property.' });
    }
    const count = await client.query("SELECT COUNT(*)::int AS n FROM media_files WHERE property_id=$1 AND file_type='image'", [req.params.id]);
    if (count.rows[0].n >= 12) {
      await client.query('ROLLBACK'); transaction = false;
      return res.status(400).json({ error: 'A property can have up to 12 images.' });
    }

    objectKey = `properties/${req.params.id}/${crypto.randomUUID()}.${imageType.ext}`;
    await r2.send(new PutObjectCommand({
      Bucket: process.env.R2_BUCKET_NAME,
      Key: objectKey,
      Body: req.body,
      ContentLength: req.body.length,
      ContentType: mimeType,
    }));
    const fileUrl = `${process.env.R2_PUBLIC_URL.replace(/\/+$/, '')}/${objectKey}`;
    const start = await client.query("SELECT COALESCE(MAX(sort_order)+1,0) AS n FROM media_files WHERE property_id=$1 AND file_type='image'", [req.params.id]);
    const inserted = await client.query(
      `INSERT INTO media_files(property_id,file_name,object_key,file_type,mime_type,file_size,file_url,alt_text,sort_order)
       VALUES($1,$2,$3,'image',$4,$5,$6,$7,$8)
       RETURNING id,file_name,file_url AS url,alt_text,sort_order`,
      [req.params.id, `property-${req.params.id}-${crypto.randomUUID()}.${imageType.ext}`, objectKey, mimeType, req.body.length, fileUrl, `${p.title} property photo`, Number(start.rows[0].n)]
    );
    await client.query('COMMIT'); transaction = false;
    publicCache.clear();
    return res.status(201).json({ image: inserted.rows[0] });
  } catch (e) {
    if (transaction) await client.query('ROLLBACK').catch(() => {});
    if (objectKey) {
      try { await r2.send(new DeleteObjectCommand({ Bucket: process.env.R2_BUCKET_NAME, Key: objectKey })); }
      catch (cleanupError) { console.error('Could not remove an unregistered property image from R2', cleanupError); }
    }
    return next(e);
  } finally { client.release(); }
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
    res.json(await fetchOne(req.params.id));
  } catch (e) { await client.query('ROLLBACK').catch(() => {}); next(e); } finally { client.release(); }
});

router.delete('/:id', requirePerm('properties', 'delete'), async (req, res, next) => {
  try {
    if (!isId(req.params.id)) return res.status(404).json({ error: 'Property not found' });
    const r = await db.query('DELETE FROM properties WHERE id=$1', [req.params.id]);
    if (!r.rowCount) return res.status(404).json({ error: 'Property not found' });
    publicCache.clear();
    res.json({ ok: true });
  } catch (e) { next(e); }
});

/* Plot layouts: the drawing canvas is 600 x 400, 3 to 20 corners, one length per side. */
function parsePlot(b) {
  const { points, lengths, unit } = b || {};
  if (!['ft', 'm', 'yd'].includes(unit)) return { error: 'Choose a unit: ft, m or yd.' };
  if (!Array.isArray(points) || points.length < 3 || points.length > 20) return { error: 'A plot needs between 3 and 20 corners.' };
  if (!Array.isArray(lengths) || lengths.length !== points.length) return { error: 'Enter one length for every side.' };
  const pts = [];
  for (const p of points) {
    if (!p || !Number.isFinite(p.x) || !Number.isFinite(p.y) || p.x < 0 || p.x > 600 || p.y < 0 || p.y > 400) return { error: 'The drawing has a corner outside the canvas.' };
    pts.push({ x: Math.round(p.x), y: Math.round(p.y) });
  }
  const lens = lengths.map(Number);
  if (lens.some((n) => !Number.isFinite(n) || n <= 0 || n > 1000000)) return { error: 'Every side length must be a number greater than 0.' };
  return { value: { points: pts, lengths: lens, unit } };
}

router.put('/:id/plot', requirePerm('properties', 'edit'), async (req, res, next) => {
  try {
    if (!isId(req.params.id)) return res.status(404).json({ error: 'Property not found' });
    const parsed = parsePlot(req.body);
    if (parsed.error) return bad(res, parsed.error);
    const exists = await db.query('SELECT 1 FROM properties WHERE id=$1', [req.params.id]);
    if (!exists.rowCount) return res.status(404).json({ error: 'Property not found' });
    const { points, lengths, unit } = parsed.value;
    const r = await db.query(`INSERT INTO property_plots(property_id,points,lengths,unit,updated_by,updated_at) VALUES($1,$2,$3,$4,$5,NOW())
      ON CONFLICT (property_id) DO UPDATE SET points=EXCLUDED.points, lengths=EXCLUDED.lengths, unit=EXCLUDED.unit, updated_by=EXCLUDED.updated_by, updated_at=NOW()
      RETURNING points, lengths, unit, updated_at`, [req.params.id, JSON.stringify(points), JSON.stringify(lengths), unit, req.user.id]);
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
