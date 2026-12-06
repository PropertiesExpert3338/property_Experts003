/*
 * Copyright (c) 2026 PropertyBricks. All Rights Reserved.
 * Proprietary software of Tanmay Nirgude and Sahil Somani. Copying, modification,
 * redistribution, sublicensing or commercial use without written permission is
 * prohibited. See the LICENSE file in the project root.
 */
// Upload Panorama: the rooms of a 360° tour.
//   1. POST /presign checks authorization and limits, and creates a short-lived upload ID;
//   2. POST /upload sends each prepared image through the API to R2, avoiding browser-to-bucket CORS;
//   3. POST /commit verifies the stored files before saving the room.
// Task 11 adds renaming, start room, order and the clickable arrows (hotspots) between rooms.
// Who may use this: the owner of a client listing, an administrator, or staff who may edit properties. Anyone else gets 404.
const crypto = require('crypto');
const express = require('express');
const rateLimit = require('express-rate-limit');
const { HeadObjectCommand, GetObjectCommand, PutObjectCommand } = require('@aws-sdk/client-s3');
const router = express.Router();
const db = require('../config/db');
const r2 = require('../config/r2');
const { optionalAuth, requireAuth } = require('../middleware/auth');
const { can } = require('../config/permissions');
const { publicCache } = require('../lib/cache');
const { presignPut, CACHE_CONTROL } = require('../lib/r2Presign');
const { imageInfo } = require('../lib/imageSize');
const { isId, bad, text, deleteObjects, panoramaAssetUrl, validPanoramaAssetToken } = require('../services/propertyShared');

const MAX_SCENES = Math.max(Number(process.env.MAX_PANORAMA_SCENES) || 8, 1);
const MAX_BYTES = 4 * 1024 * 1024;          // keep each API body below Vercel's request-size ceiling
const MAX_THUMB_BYTES = 300 * 1024;         // the 512 x 256 preview
const MIN_W = 1024, MAX_W = 4096, MAX_H = 2048; // full 360° photos are 2:1; phone Panorama shots are wider (up to 12:1) and show as partial panoramas
const MIN_RATIO = 1.94, MAX_RATIO = 12;
const EXT = { 'image/webp': 'webp', 'image/jpeg': 'jpg' };
const TYPE_OF = { webp: 'image/webp', jpg: 'image/jpeg' };
const UUID_V4 = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
const panoramaBodyParser = express.raw({ type: Object.keys(EXT), limit: MAX_BYTES });
const panoramaBody = (req, res, next) => panoramaBodyParser(req, res, (error) => {
  if (error?.type === 'entity.too.large') return res.status(413).json({ error: 'A panorama can be 4 MB at most.' });
  next(error);
});
const notFound = (res) => res.status(404).json({ error: 'Property not found' });
const configured = () => Boolean(r2 && process.env.R2_BUCKET_NAME && process.env.R2_PUBLIC_URL && process.env.R2_ACCOUNT_ID);
const keyRe = (propertyId) => new RegExp(`^panoramas/${propertyId}/([0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12})(-thumb)?\\.(webp|jpg)$`);

const limiter = rateLimit({
  windowMs: 10 * 60 * 1000, limit: 60, standardHeaders: 'draft-7', legacyHeaders: false,
  keyGenerator: (req) => `panorama:${req.user.id}`,
  message: { error: 'Too many panorama uploads. Please wait a few minutes.' },
});

// The property, if this person may change its tour; otherwise null (and the caller answers 404, never 403).
async function editable(user, propertyId, q = db) {
  if (!isId(propertyId)) return null;
  const p = (await q.query('SELECT id, created_by, listing_source FROM properties WHERE id=$1', [propertyId])).rows[0];
  if (!p) return null;
  if (can(user, 'properties', 'edit')) return p;
  return p.listing_source === 'client' && String(p.created_by) === String(user.id) ? p : null;
}

const shape = (s, hotspots = []) => ({
  id: s.id, name: s.name, sort_order: s.sort_order, is_start: s.is_start, url: panoramaAssetUrl(s.property_id, s.id, 'full'), thumb_url: s.thumb_key ? panoramaAssetUrl(s.property_id, s.id, 'thumb') : null,
  width: s.width, height: s.height, size_bytes: Number(s.size_bytes), initial_yaw: s.initial_yaw,
  hotspots: hotspots.map((h) => ({ id: h.id, target_scene_id: h.target_scene_id, label: h.label, yaw: h.yaw, pitch: h.pitch })),
});

router.get('/assets/:propertyId/:sceneId/:part', optionalAuth, async (req, res, next) => {
  try {
    const { propertyId, sceneId, part } = req.params;
    if (!isId(propertyId) || !isId(sceneId) || !['full', 'thumb'].includes(part)) return res.sendStatus(404);
    const scene = (await db.query(
      `SELECT ps.object_key, ps.thumb_key, p.listing_status, p.created_by
       FROM panorama_scenes ps JOIN properties p ON p.id=ps.property_id
       WHERE ps.property_id=$1 AND ps.id=$2`,
      [propertyId, sceneId]
    )).rows[0];
    if (!scene) return res.sendStatus(404);
    const visible = scene.listing_status === 'published' || (req.user && (
      String(scene.created_by) === String(req.user.id) || can(req.user, 'properties', 'view')
    ));
    if (!visible && !validPanoramaAssetToken(req.query.token, propertyId, sceneId, part)) return res.sendStatus(404);

    const key = part === 'full' ? scene.object_key : scene.thumb_key;
    const match = typeof key === 'string' ? keyRe(propertyId).exec(key) : null;
    if (!match || (part === 'thumb' ? !match[2] : !!match[2])) return res.sendStatus(404);
    if (!r2 || !process.env.R2_BUCKET_NAME) return res.status(503).json({ error: 'Panorama images are not available right now.' });

    let object;
    try {
      object = await r2.send(new GetObjectCommand({ Bucket: process.env.R2_BUCKET_NAME, Key: key }));
    } catch (e) {
      if (e?.$metadata?.httpStatusCode === 404 || e?.name === 'NotFound' || e?.name === 'NoSuchKey') return res.sendStatus(404);
      return next(e);
    }
    if (!object.Body || typeof object.Body.pipe !== 'function') return res.status(502).json({ error: 'Panorama image could not be read.' });

    res.set({
      'Content-Type': TYPE_OF[match[3]],
      'Cache-Control': scene.listing_status === 'published' ? CACHE_CONTROL : 'private, no-store',
      'Cross-Origin-Resource-Policy': 'cross-origin',
      'X-Content-Type-Options': 'nosniff',
    });
    if (Number.isSafeInteger(object.ContentLength) && object.ContentLength >= 0) res.set('Content-Length', String(object.ContentLength));
    if (object.ETag) res.set('ETag', object.ETag);
    object.Body.on('error', (e) => { if (res.headersSent) res.destroy(e); else next(e); });
    object.Body.pipe(res);
  } catch (e) { next(e); }
});

router.get('/property/:propertyId', requireAuth, async (req, res, next) => {
  try {
    const p = await editable(req.user, req.params.propertyId);
    if (!p) return notFound(res);
    const scenes = (await db.query('SELECT * FROM panorama_scenes WHERE property_id=$1 ORDER BY sort_order, id', [p.id])).rows;
    const spots = scenes.length ? (await db.query('SELECT * FROM panorama_hotspots WHERE scene_id = ANY($1::bigint[]) ORDER BY id', [scenes.map((s) => s.id)])).rows : [];
    res.set('Cache-Control', 'private, no-store').json({ data: scenes.map((s) => shape(s, spots.filter((h) => String(h.scene_id) === String(s.id)))), limit: MAX_SCENES });
  } catch (e) { next(e); }
});

// Step 1: validate, then hand out upload links (one for the picture, one optional for its small preview).
router.post('/presign', requireAuth, limiter, async (req, res, next) => {
  try {
    const b = req.body || {};
    const p = await editable(req.user, b.property_id);
    if (!p) return notFound(res);
    const type = String(b.content_type || ''), size = Number(b.size_bytes);
    if (!EXT[type]) return bad(res, 'Upload a WebP or JPEG panorama.');
    if (!Number.isInteger(size) || size <= 0) return bad(res, 'The file size is missing.');
    if (size > MAX_BYTES) return bad(res, 'A panorama can be 4 MB at most.');
    const wantThumb = b.thumb_content_type != null || b.thumb_size_bytes != null;
    const tType = String(b.thumb_content_type || ''), tSize = Number(b.thumb_size_bytes);
    if (wantThumb) {
      if (!EXT[tType]) return bad(res, 'The preview must be a WebP or JPEG image.');
      if (!Number.isInteger(tSize) || tSize <= 0 || tSize > MAX_THUMB_BYTES) return bad(res, 'The preview image must be 300 KB or smaller.');
    }
    const n = Number((await db.query('SELECT COUNT(*) AS n FROM panorama_scenes WHERE property_id=$1', [p.id])).rows[0].n);
    if (n >= MAX_SCENES) return bad(res, `A listing can have up to ${MAX_SCENES} rooms.`);
    if (!configured()) return res.status(503).json({ error: 'Panorama uploads are not configured. Please contact the administrator.' });
    const id = crypto.randomUUID();
    const mk = (suffix, t) => { const key = `panoramas/${p.id}/${id}${suffix}.${EXT[t]}`; const s = presignPut({ key, contentType: t, expires: 300 }); return s && { key, url: s.url, headers: s.headers }; };
    const full = mk('', type), thumb = wantThumb ? mk('-thumb', tType) : null;
    if (!full) return res.status(503).json({ error: 'Panorama uploads are not configured. Please contact the administrator.' });
    res.set('Cache-Control', 'private, no-store').json({ upload: { id, expires_in: 300, method: 'PUT', full, thumb } });
  } catch (e) { next(e); }
});

router.post('/upload/:propertyId/:uploadId/:part', requireAuth, limiter, panoramaBody, async (req, res, next) => {
  try {
    const { propertyId, uploadId, part } = req.params;
    const p = await editable(req.user, propertyId);
    if (!p) return notFound(res);
    if (!UUID_V4.test(uploadId) || !['full', 'thumb'].includes(part)) return bad(res, 'That upload link is invalid.');
    if (!configured()) return res.status(503).json({ error: 'Panorama uploads are not configured. Please contact the administrator.' });

    const type = String(req.headers['content-type'] || '').split(';')[0].trim().toLowerCase();
    const ext = EXT[type];
    const bytes = req.body;
    const maxBytes = part === 'thumb' ? MAX_THUMB_BYTES : MAX_BYTES;
    if (!ext || !Buffer.isBuffer(bytes) || !bytes.length) return bad(res, 'Upload a valid WebP or JPEG panorama.');
    if (bytes.length > maxBytes) return bad(res, part === 'thumb' ? 'The preview image must be 300 KB or smaller.' : 'A panorama can be 4 MB at most.');
    const info = imageInfo(bytes);
    if (!info || info.type !== type) return bad(res, 'The uploaded file is not a valid WebP or JPEG image.');

    const suffix = part === 'thumb' ? '-thumb' : '';
    const key = `panoramas/${p.id}/${uploadId}${suffix}.${ext}`;
    await r2.send(new PutObjectCommand({
      Bucket: process.env.R2_BUCKET_NAME,
      Key: key,
      Body: bytes,
      ContentLength: bytes.length,
      ContentType: type,
      CacheControl: CACHE_CONTROL,
    }));
    res.status(201).json({ uploaded: true, key });
  } catch (e) { next(e); }
});

// What R2 actually holds for a key: size, content type and the first bytes (for the real image type and pixel size).
async function inspect(key) {
  const Bucket = process.env.R2_BUCKET_NAME;
  const head = await r2.send(new HeadObjectCommand({ Bucket, Key: key })).catch((e) => (e?.$metadata?.httpStatusCode === 404 || e?.name === 'NotFound' ? null : Promise.reject(e)));
  if (!head) return null;
  const got = await r2.send(new GetObjectCommand({ Bucket, Key: key, Range: 'bytes=0-262143' }));
  const bytes = Buffer.from(await got.Body.transformToByteArray());
  return { size: Number(head.ContentLength), type: String(head.ContentType || '').split(';')[0].trim().toLowerCase(), cache: head.CacheControl || '', info: imageInfo(bytes) };
}

// Step 3: the browser says "it is uploaded"; we check R2 and only then save the room.
router.post('/commit', requireAuth, limiter, async (req, res, next) => {
  const keys = [];
  try {
    const b = req.body || {};
    const p = await editable(req.user, b.property_id);
    if (!p) return notFound(res);
    const name = text(b.name, 60).replace(/\s+/g, ' ');
    if (!name || name.length > 60) return bad(res, 'Give the room a name (60 characters at most), for example Living room.');
    // Keys must be exactly the ones /presign hands out for THIS listing, so nobody can claim another listing's file.
    const re = keyRe(p.id);
    const fm = typeof b.key === 'string' ? re.exec(b.key) : null;
    if (!fm || fm[2]) return bad(res, 'That file does not belong to this listing.');
    keys.push(b.key);
    let thumbKey = null;
    if (b.thumb_key != null && b.thumb_key !== '') {
      const tm = typeof b.thumb_key === 'string' ? re.exec(b.thumb_key) : null;
      if (!tm || !tm[2] || tm[1] !== fm[1]) return bad(res, 'That preview does not belong to this listing.');
      thumbKey = b.thumb_key; keys.push(thumbKey);
    }
    if (!configured()) return res.status(503).json({ error: 'Panorama uploads are not configured. Please contact the administrator.' });
    const discard = async (msg) => { await deleteObjects(keys); return bad(res, msg); };

    const full = await inspect(b.key);
    if (!full) return bad(res, 'The file did not arrive. Please upload it again.');
    if (full.type !== TYPE_OF[fm[3]] || !full.info || full.info.type !== full.type) return discard('The uploaded file is not a valid WebP or JPEG image.');
    if (full.size <= 0 || full.size > MAX_BYTES) return discard('A panorama can be 4 MB at most.');
    const { width, height } = full.info;
    if (width < MIN_W || width > MAX_W || height > MAX_H || height < 1 || width / height < MIN_RATIO || width / height > MAX_RATIO) {
      return discard(`Panoramas must be a wide picture (at least twice as wide as tall), between ${MIN_W} and ${MAX_W} pixels wide.`);
    }
    if (thumbKey) {
      const t = await inspect(thumbKey);
      const tExt = /\.(webp|jpg)$/.exec(thumbKey)[1];
      if (!t || t.type !== TYPE_OF[tExt] || !t.info || t.info.type !== t.type || t.size > MAX_THUMB_BYTES) return discard('The preview image is missing or invalid. Please upload it again.');
    }

    const client = await db.connect();
    try {
      await client.query('BEGIN');
      await client.query('SELECT pg_advisory_xact_lock(hashtext($1))', [`panorama:${p.id}`]); // two rooms saved at once cannot slip past the limit
      const st = (await client.query('SELECT COUNT(*)::int AS n, COALESCE(MAX(sort_order)+1,0) AS next FROM panorama_scenes WHERE property_id=$1', [p.id])).rows[0];
      if (st.n >= MAX_SCENES) { await client.query('ROLLBACK'); return discard(`A listing can have up to ${MAX_SCENES} rooms.`); }
      const row = (await client.query(
        `INSERT INTO panorama_scenes(property_id,name,sort_order,is_start,object_key,thumb_key,width,height,size_bytes)
         VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9) RETURNING *`,
        [p.id, name, Number(st.next), st.n === 0, b.key, thumbKey, width, height, full.size])).rows[0];
      await client.query('COMMIT');
      publicCache.clear();
      res.status(201).json({ scene: shape(row), cache_control: CACHE_CONTROL });
    } catch (e) {
      await client.query('ROLLBACK').catch(() => {});
      if (e.code === '23505') return bad(res, 'That upload was already saved.'); // same key committed twice: keep the first, leave its files alone
      await deleteObjects(keys);
      throw e;
    } finally { client.release(); }
  } catch (e) { next(e); }
});

// Removes a room: its row, its hotspots (and hotspots pointing at it), and both files in R2.
router.delete('/scenes/:id', requireAuth, async (req, res, next) => {
  try {
    if (!isId(req.params.id)) return notFound(res);
    const client = await db.connect();
    let files = [];
    try {
      await client.query('BEGIN');
      const s = (await client.query('SELECT id, property_id, is_start, object_key, thumb_key FROM panorama_scenes WHERE id=$1 FOR UPDATE', [req.params.id])).rows[0];
      if (!s || !(await editable(req.user, s.property_id, client))) { await client.query('ROLLBACK'); return notFound(res); }
      await client.query('DELETE FROM panorama_scenes WHERE id=$1', [s.id]);
      if (s.is_start) await client.query('UPDATE panorama_scenes SET is_start=true WHERE id=(SELECT id FROM panorama_scenes WHERE property_id=$1 ORDER BY sort_order, id LIMIT 1)', [s.property_id]);
      await client.query('COMMIT');
      files = [s.object_key, s.thumb_key].filter(Boolean);
    } catch (e) { await client.query('ROLLBACK').catch(() => {}); throw e; } finally { client.release(); }
    await deleteObjects(files);
    publicCache.clear();
    res.json({ ok: true });
  } catch (e) { next(e); }
});

/* ---------- Task 11: rooms and hotspots (edited from the tour editor) ---------- */
const MAX_HOTSPOTS = 20; // per room
const label = (v) => text(v, 60).replace(/\s+/g, ' ');
const num = (v, lo, hi) => (typeof v === 'number' && Number.isFinite(v) && v >= lo && v <= hi ? v : null);

// A room, if this person may change its tour (404 otherwise, same as everywhere else).
async function sceneFor(user, id, q = db, lock = false) {
  if (!isId(id)) return null;
  const s = (await q.query(`SELECT * FROM panorama_scenes WHERE id=$1${lock ? ' FOR UPDATE' : ''}`, [id])).rows[0];
  return s && (await editable(user, s.property_id, q)) ? s : null;
}

// Rename a room, make it the start room, or set the direction the viewer first looks at.
router.patch('/scenes/:id', requireAuth, async (req, res, next) => {
  const client = await db.connect();
  try {
    await client.query('BEGIN');
    const s = await sceneFor(req.user, req.params.id, client, true);
    if (!s) { await client.query('ROLLBACK'); return res.status(404).json({ error: 'Room not found' }); }
    const b = req.body || {};
    if (b.name !== undefined) {
      const name = label(b.name);
      if (!name || name.length > 60) { await client.query('ROLLBACK'); return bad(res, 'Give the room a name (60 characters at most).'); }
      await client.query('UPDATE panorama_scenes SET name=$1 WHERE id=$2', [name, s.id]);
    }
    if (b.initial_yaw !== undefined) {
      const yaw = num(b.initial_yaw, -180, 180);
      if (yaw === null) { await client.query('ROLLBACK'); return bad(res, 'The starting direction must be between -180 and 180.'); }
      await client.query('UPDATE panorama_scenes SET initial_yaw=$1 WHERE id=$2', [yaw, s.id]);
    }
    if (b.is_start === true) {
      await client.query('SELECT pg_advisory_xact_lock(hashtext($1))', [`panorama:${s.property_id}`]);
      await client.query('UPDATE panorama_scenes SET is_start=false WHERE property_id=$1 AND is_start', [s.property_id]); // unique index: only one start room
      await client.query('UPDATE panorama_scenes SET is_start=true WHERE id=$1', [s.id]);
    } else if (b.is_start === false && s.is_start) { await client.query('ROLLBACK'); return bad(res, 'A tour needs a start room. Choose another room as the start instead.'); }
    const row = (await client.query('SELECT * FROM panorama_scenes WHERE id=$1', [s.id])).rows[0];
    await client.query('COMMIT');
    publicCache.clear();
    res.json({ scene: shape(row) });
  } catch (e) { await client.query('ROLLBACK').catch(() => {}); next(e); } finally { client.release(); }
});

// New order of the rooms: `ids` must list every room of the listing exactly once.
router.put('/property/:propertyId/order', requireAuth, async (req, res, next) => {
  const client = await db.connect();
  try {
    const p = await editable(req.user, req.params.propertyId, client);
    if (!p) return notFound(res);
    const ids = Array.isArray(req.body?.ids) ? req.body.ids.map(String) : null;
    if (!ids || ids.some((x) => !isId(x)) || new Set(ids).size !== ids.length) return bad(res, 'Send every room once, in the order you want.');
    await client.query('BEGIN');
    await client.query('SELECT pg_advisory_xact_lock(hashtext($1))', [`panorama:${p.id}`]);
    const have = (await client.query('SELECT id FROM panorama_scenes WHERE property_id=$1', [p.id])).rows.map((r) => String(r.id));
    if (have.length !== ids.length || have.some((x) => !ids.includes(x))) { await client.query('ROLLBACK'); return bad(res, 'The list of rooms is out of date. Reload the page and try again.'); }
    for (let i = 0; i < ids.length; i++) await client.query('UPDATE panorama_scenes SET sort_order=$1 WHERE id=$2 AND property_id=$3', [i, ids[i], p.id]);
    await client.query('COMMIT');
    publicCache.clear();
    res.json({ ok: true });
  } catch (e) { await client.query('ROLLBACK').catch(() => {}); next(e); } finally { client.release(); }
});

// A clickable arrow in one room that jumps to another room of the same listing. yaw/pitch come from where the person clicked.
router.post('/scenes/:id/hotspots', requireAuth, async (req, res, next) => {
  const client = await db.connect();
  try {
    await client.query('BEGIN');
    const s = await sceneFor(req.user, req.params.id, client, true);
    if (!s) { await client.query('ROLLBACK'); return res.status(404).json({ error: 'Room not found' }); }
    const b = req.body || {};
    const yaw = num(b.yaw, -180, 180), pitch = num(b.pitch, -90, 90), text1 = label(b.label);
    if (yaw === null || pitch === null) { await client.query('ROLLBACK'); return bad(res, 'Click on the picture to choose where the arrow goes.'); }
    if (!text1 || text1.length > 60) { await client.query('ROLLBACK'); return bad(res, 'Give the arrow a label (60 characters at most), for example Kitchen.'); }
    if (!isId(b.target_scene_id) || String(b.target_scene_id) === String(s.id)) { await client.query('ROLLBACK'); return bad(res, 'Choose a different room for the arrow to open.'); }
    const t = (await client.query('SELECT id FROM panorama_scenes WHERE id=$1 AND property_id=$2', [b.target_scene_id, s.property_id])).rows[0]; // same listing only
    if (!t) { await client.query('ROLLBACK'); return bad(res, 'Choose a room from this listing.'); }
    const n = Number((await client.query('SELECT COUNT(*) AS n FROM panorama_hotspots WHERE scene_id=$1', [s.id])).rows[0].n);
    if (n >= MAX_HOTSPOTS) { await client.query('ROLLBACK'); return bad(res, `A room can have up to ${MAX_HOTSPOTS} arrows.`); }
    const h = (await client.query('INSERT INTO panorama_hotspots(scene_id,target_scene_id,label,yaw,pitch) VALUES($1,$2,$3,$4,$5) RETURNING *', [s.id, t.id, text1, yaw, pitch])).rows[0];
    await client.query('COMMIT');
    publicCache.clear();
    res.status(201).json({ hotspot: { id: h.id, target_scene_id: h.target_scene_id, label: h.label, yaw: h.yaw, pitch: h.pitch } });
  } catch (e) { await client.query('ROLLBACK').catch(() => {}); next(e); } finally { client.release(); }
});

async function hotspotFor(user, id) {
  if (!isId(id)) return null;
  const h = (await db.query('SELECT h.*, s.property_id FROM panorama_hotspots h JOIN panorama_scenes s ON s.id=h.scene_id WHERE h.id=$1', [id])).rows[0];
  return h && (await editable(user, h.property_id)) ? h : null;
}

router.patch('/hotspots/:id', requireAuth, async (req, res, next) => {
  try {
    const h = await hotspotFor(req.user, req.params.id);
    if (!h) return res.status(404).json({ error: 'Arrow not found' });
    const name = label(req.body?.label);
    if (!name || name.length > 60) return bad(res, 'Give the arrow a label (60 characters at most).');
    await db.query('UPDATE panorama_hotspots SET label=$1 WHERE id=$2', [name, h.id]);
    publicCache.clear();
    res.json({ hotspot: { id: h.id, target_scene_id: h.target_scene_id, label: name, yaw: h.yaw, pitch: h.pitch } });
  } catch (e) { next(e); }
});

router.delete('/hotspots/:id', requireAuth, async (req, res, next) => {
  try {
    const h = await hotspotFor(req.user, req.params.id);
    if (!h) return res.status(404).json({ error: 'Arrow not found' });
    await db.query('DELETE FROM panorama_hotspots WHERE id=$1', [h.id]);
    publicCache.clear();
    res.json({ ok: true });
  } catch (e) { next(e); }
});

module.exports = router;
