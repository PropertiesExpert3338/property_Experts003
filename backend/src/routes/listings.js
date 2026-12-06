/*
 * Copyright (c) 2026 PropertyBricks. All Rights Reserved.
 * Proprietary software of Tanmay Nirgude and Sahil Somani. Copying, modification,
 * redistribution, sublicensing or commercial use without written permission is
 * prohibited. See the LICENSE file in the project root.
 */
// "List your property": any signed-in person can list, see, edit and delete THEIR OWN listings (and only those).
//  - Every query below is tied to req.user.id, and a listing that is not yours answers 404 (not 403), so nobody can even
//    tell that someone else's listing exists.
//  - The owner's name, phone and residential address go to listing_owners; they are never written to `properties`.
//  - A user can never set featured, tag, listing_source, listing_status or created_by: those fields are ignored if sent.
const express = require('express');
const rateLimit = require('express-rate-limit');
const router = express.Router();
const db = require('../config/db');
const { requireAuth } = require('../middleware/auth');
const { publicCache } = require('../lib/cache');
const { IMAGES, JOIN, PUBLIC_COLS, isId, bad, imageBody, text, parseProperty, canonicalCity, FIELDS, parsePlot, savePlot, deleteObjects, sceneKeys, handleImageUpload, presignImageUpload, commitImageUpload } = require('../services/propertyShared');

const MAX_LISTINGS = Math.max(Number(process.env.MAX_LISTINGS_PER_USER) || 10, 1);
const SUBMIT_GAP_SECONDS = Math.max(Number(process.env.LISTING_SUBMIT_GAP_SECONDS) || 30, 1);
const autoPublish = () => process.env.LISTING_AUTO_PUBLISH !== 'false'; // set LISTING_AUTO_PUBLISH=false to hold new listings for approval
const notFound = (res) => res.status(404).json({ error: 'Listing not found' });

// One new listing per person every 30 seconds (counted per account, not per IP, so shared Wi-Fi is never punished).
const createLimiter = rateLimit({
  windowMs: SUBMIT_GAP_SECONDS * 1000, limit: 1, standardHeaders: 'draft-7', legacyHeaders: false,
  skipFailedRequests: true, // a form with a typo (400) or a full account (403) does not start the 30 s wait; only a listing that was saved does
  keyGenerator: (req) => `listing:${req.user.id}`,
  message: { error: `Please wait ${SUBMIT_GAP_SECONDS} seconds before listing another property.` },
});
const imageUploadLimiter = rateLimit({
  windowMs: 10 * 60 * 1000, limit: 60, standardHeaders: 'draft-7', legacyHeaders: false,
  keyGenerator: (req) => `listing-images:${req.user.id}`,
  message: { error: 'Too many photo uploads. Please wait a few minutes.' },
});

// Owner details. The phone is stored as +91XXXXXXXXXX after removing spaces, dashes, a leading 0, 91 or +91.
function parseOwner(b) {
  // Text only: an object or array sent in these fields would otherwise be turned into text like "[object Object]" and accepted.
  if (![b.owner_name, b.owner_phone, b.owner_address].every((v) => typeof v === 'string')) return { error: 'Name, phone number and address must be text.' };
  const name = text(b.owner_name, 80).replace(/\s+/g, ' ');
  const digits = String(b.owner_phone ?? '').replace(/[\s\-().]/g, '').replace(/^\+?91(?=\d{10}$)/, '').replace(/^0(?=\d{10}$)/, '');
  const address = text(b.owner_address, 300);
  if (name.length < 2 || name.length > 80) return { error: 'Enter your full name (2 to 80 characters).' };
  if (!/^[6-9]\d{9}$/.test(digits)) return { error: 'Enter a valid 10-digit mobile number.' };
  if (address.length < 5 || address.length > 300) return { error: 'Enter your residential address (5 to 300 characters).' };
  return { value: { owner_name: name, owner_phone: `+91${digits}`, owner_address: address } };
}
function parsePropertyAddress(b) {
  if (typeof b.property_address !== 'string') return { error: 'Enter the property address (5 to 300 characters).' };
  const a = text(b.property_address, 300);
  if (a.length < 5 || a.length > 300) return { error: 'Enter the property address (5 to 300 characters).' };
  return { value: a };
}
const parseAll = (body) => {
  const prop = parseProperty(body || {});
  if (prop.error) return prop;
  const owner = parseOwner(body || {});
  if (owner.error) return owner;
  const addr = parsePropertyAddress(body || {});
  if (addr.error) return addr;
  // Users cannot promote their own listing or attach image links from other sites (photos are uploaded as files).
  prop.value.featured = false; prop.value.tag = null;
  return { property: prop.value, owner: owner.value, address: addr.value };
};

// The listing as its owner sees it (their own private details included).
// Same as the public photo list, plus each photo's id so the owner can remove one.
const MY_IMAGES = IMAGES.replace("json_build_object('url'", "json_build_object('id',m.id,'url'");
const MINE = `SELECT ${PUBLIC_COLS}, p.listing_status, ${MY_IMAGES},
  o.owner_name, o.owner_phone, o.owner_address,
  (SELECT json_build_object('points',pl.points,'lengths',pl.lengths,'unit',pl.unit) FROM property_plots pl WHERE pl.property_id=p.id) AS plot
  FROM properties p ${JOIN} LEFT JOIN listing_owners o ON o.property_id=p.id`;
const WHERE_MINE = `WHERE p.created_by=$1 AND p.listing_source='client'`;
const one = async (userId, id) => (await db.query(`${MINE} ${WHERE_MINE} AND p.id=$2 GROUP BY p.id, o.property_id`, [userId, id])).rows[0];

router.post('/', requireAuth, createLimiter, async (req, res, next) => {
  const parsed = parseAll(req.body);
  if (parsed.error) return bad(res, parsed.error);
  const client = await db.connect();
  try {
    await client.query('BEGIN');
    // Serialises this person's own submissions so two quick requests cannot slip past the per-person limit.
    await client.query('SELECT pg_advisory_xact_lock(hashtext($1))', [`listing:${req.user.id}`]);
    const mine = Number((await client.query("SELECT COUNT(*) AS n FROM properties WHERE created_by=$1 AND listing_source='client'", [req.user.id])).rows[0].n);
    if (mine >= MAX_LISTINGS) { await client.query('ROLLBACK'); return res.status(403).json({ error: `You can list up to ${MAX_LISTINGS} properties. Delete one to add another.` }); }
    const v = parsed.property; v.city = await canonicalCity(client, v.city);
    const ins = await client.query(
      `INSERT INTO properties(${FIELDS.join(',')},is_demo,created_by,listing_source,listing_status,property_address)
       VALUES(${FIELDS.map((_, i) => '$' + (i + 1)).join(',')},false,$${FIELDS.length + 1},'client',$${FIELDS.length + 2},$${FIELDS.length + 3}) RETURNING id`,
      [...FIELDS.map((k) => v[k]), req.user.id, autoPublish() ? 'published' : 'pending', parsed.address]);
    const id = ins.rows[0].id;
    await client.query('INSERT INTO listing_owners(property_id,user_id,owner_name,owner_phone,owner_address) VALUES($1,$2,$3,$4,$5)',
      [id, req.user.id, parsed.owner.owner_name, parsed.owner.owner_phone, parsed.owner.owner_address]);
    await client.query('COMMIT');
    publicCache.clear();
    res.status(201).json(await one(req.user.id, id));
  } catch (e) { await client.query('ROLLBACK').catch(() => {}); next(e); } finally { client.release(); }
});

router.get('/mine', requireAuth, async (req, res, next) => {
  try {
    const rows = (await db.query(`${MINE} ${WHERE_MINE} GROUP BY p.id, o.property_id ORDER BY p.created_at DESC, p.id DESC`, [req.user.id])).rows;
    res.set('Cache-Control', 'private, no-store').json({ data: rows, limit: MAX_LISTINGS });
  } catch (e) { next(e); }
});

router.get('/:id', requireAuth, async (req, res, next) => {
  try {
    if (!isId(req.params.id)) return notFound(res);
    const row = await one(req.user.id, req.params.id);
    if (!row) return notFound(res);
    res.set('Cache-Control', 'private, no-store').json(row);
  } catch (e) { next(e); }
});

router.put('/:id', requireAuth, async (req, res, next) => {
  if (!isId(req.params.id)) return notFound(res);
  const parsed = parseAll(req.body);
  if (parsed.error) return bad(res, parsed.error);
  const client = await db.connect();
  try {
    await client.query('BEGIN');
    const own = await client.query("SELECT id FROM properties WHERE id=$1 AND created_by=$2 AND listing_source='client' FOR UPDATE", [req.params.id, req.user.id]);
    if (!own.rowCount) { await client.query('ROLLBACK'); return notFound(res); }
    const v = parsed.property; v.city = await canonicalCity(client, v.city);
    // tag and featured are deliberately not in this list: only an administrator can change them.
    const EDITABLE = FIELDS.filter((k) => k !== 'tag' && k !== 'featured');
    await client.query(`UPDATE properties SET ${EDITABLE.map((k, i) => `${k}=$${i + 1}`).join(',')}, property_address=$${EDITABLE.length + 1} WHERE id=$${EDITABLE.length + 2}`,
      [...EDITABLE.map((k) => v[k]), parsed.address, req.params.id]);
    await client.query(`INSERT INTO listing_owners(property_id,user_id,owner_name,owner_phone,owner_address) VALUES($1,$2,$3,$4,$5)
      ON CONFLICT (property_id) DO UPDATE SET owner_name=EXCLUDED.owner_name, owner_phone=EXCLUDED.owner_phone, owner_address=EXCLUDED.owner_address, updated_at=NOW()`,
      [req.params.id, req.user.id, parsed.owner.owner_name, parsed.owner.owner_phone, parsed.owner.owner_address]);
    await client.query('COMMIT');
    publicCache.clear();
    res.json(await one(req.user.id, req.params.id));
  } catch (e) { await client.query('ROLLBACK').catch(() => {}); next(e); } finally { client.release(); }
});

router.delete('/:id', requireAuth, async (req, res, next) => {
  try {
    if (!isId(req.params.id)) return notFound(res);
    const client = await db.connect();
    let keys = [];
    try {
      await client.query('BEGIN');
      const own = await client.query("SELECT id FROM properties WHERE id=$1 AND created_by=$2 AND listing_source='client' FOR UPDATE", [req.params.id, req.user.id]);
      if (!own.rowCount) { await client.query('ROLLBACK'); return notFound(res); }
      keys = (await client.query('SELECT object_key FROM media_files WHERE property_id=$1 AND object_key IS NOT NULL', [req.params.id])).rows.map((r) => r.object_key);
      keys = keys.concat(await sceneKeys(client, req.params.id)); // 360° room pictures and previews
      await client.query('DELETE FROM properties WHERE id=$1', [req.params.id]); // owner row, photos, plot and tour go with it (ON DELETE CASCADE)
      await client.query('COMMIT');
    } catch (e) { await client.query('ROLLBACK').catch(() => {}); throw e; } finally { client.release(); }
    await deleteObjects(keys); // the uploaded photo and panorama files are removed from R2 as well
    publicCache.clear();
    res.json({ ok: true });
  } catch (e) { next(e); }
});

// Photos: same checks as the admin upload (type, size, 12 maximum), but only for the owner's own client listing.
const mayUploadClientImage = (req) => (p) => (p.listing_source === 'client' && String(p.created_by) === String(req.user.id) ? true : 'hidden');
router.post('/:id/images/presign', requireAuth, imageUploadLimiter, (req, res, next) => presignImageUpload(req, res, next, mayUploadClientImage(req)));
router.post('/:id/images/commit', requireAuth, imageUploadLimiter, (req, res, next) => commitImageUpload(req, res, next, mayUploadClientImage(req)));
router.post('/:id/images', requireAuth, imageUploadLimiter, imageBody, (req, res, next) => handleImageUpload(req, res, next, mayUploadClientImage(req)));

router.delete('/:id/images/:imageId', requireAuth, async (req, res, next) => {
  try {
    if (!isId(req.params.id) || !isId(req.params.imageId)) return notFound(res);
    const r = await db.query(`DELETE FROM media_files m USING properties p WHERE m.id=$3 AND m.property_id=p.id AND p.id=$1 AND p.created_by=$2 AND p.listing_source='client' AND m.file_type='image' RETURNING m.object_key`,
      [req.params.id, req.user.id, req.params.imageId]);
    if (!r.rowCount) return notFound(res);
    await deleteObjects(r.rows.map((x) => x.object_key).filter(Boolean));
    publicCache.clear();
    res.json({ ok: true });
  } catch (e) { next(e); }
});

router.put('/:id/plot', requireAuth, async (req, res, next) => {
  try {
    if (!isId(req.params.id)) return notFound(res);
    const parsed = parsePlot(req.body);
    if (parsed.error) return bad(res, parsed.error);
    const own = await db.query("SELECT 1 FROM properties WHERE id=$1 AND created_by=$2 AND listing_source='client'", [req.params.id, req.user.id]);
    if (!own.rowCount) return notFound(res);
    const plot = await savePlot(req.params.id, parsed.value, req.user.id);
    publicCache.clear();
    res.json({ plot });
  } catch (e) { next(e); }
});

router.delete('/:id/plot', requireAuth, async (req, res, next) => {
  try {
    if (!isId(req.params.id)) return notFound(res);
    const own = await db.query("SELECT 1 FROM properties WHERE id=$1 AND created_by=$2 AND listing_source='client'", [req.params.id, req.user.id]);
    if (!own.rowCount) return notFound(res);
    await db.query('DELETE FROM property_plots WHERE property_id=$1', [req.params.id]);
    publicCache.clear();
    res.json({ ok: true });
  } catch (e) { next(e); }
});

module.exports = router;
