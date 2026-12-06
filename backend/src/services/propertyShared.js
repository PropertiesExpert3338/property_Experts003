/*
 * Copyright (c) 2026 PropertyBricks. All Rights Reserved.
 * Proprietary software of Tanmay Nirgude and Sahil Somani. Copying, modification,
 * redistribution, sublicensing or commercial use without written permission is
 * prohibited. See the LICENSE file in the project root.
 */
// Rules and helpers shared by the admin routes (routes/properties.js) and the client-listing routes (routes/listings.js),
// so a listing is validated, photographed and drawn the same way whoever creates it.
const crypto = require('crypto');
const express = require('express');
const { DeleteObjectCommand, GetObjectCommand, HeadObjectCommand, PutObjectCommand } = require('@aws-sdk/client-s3');
const jwt = require('jsonwebtoken');
const db = require('../config/db');
const r2 = require('../config/r2');
const { secret } = require('../config/auth');
const { presignPut, CACHE_CONTROL } = require('../lib/r2Presign');
const { isValidPropertyTypePair } = require('../config/propertyTypes');
const { publicCache } = require('../lib/cache');

const IMAGES = `COALESCE(json_agg(json_build_object('url',m.file_url,'alt',m.alt_text,'uploaded',m.object_key IS NOT NULL) ORDER BY m.sort_order, m.id) FILTER (WHERE m.id IS NOT NULL),'[]') AS images`;
const JOIN = `LEFT JOIN media_files m ON m.property_id=p.id AND m.file_type='image'`;
// The ONLY property columns the public website may receive. Never `p.*`: created_by (who listed it), listing_source (the
// admin-only "client" marker) and listing_status stay on the server. Owner details are in another table, listing_owners.
const PUBLIC_COLS = 'p.id,p.title,p.property_type,p.property_main_type,p.property_subtype,p.city,p.state,p.price_label,p.bedrooms,p.bathrooms,p.area_sqft,p.status,p.description,p.featured,p.is_demo,p.property_address,p.created_at';
const isId = (v) => /^\d{1,15}$/.test(String(v));
const bad = (res, msg) => res.status(400).json({ error: msg });
const MAX_IMAGE_BYTES = 4 * 1024 * 1024;
const MAX_IMAGES = 12;
const IMAGE_TYPES = {
  'image/jpeg': { ext: 'jpg', matches: (b) => b.length >= 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff },
  'image/png': { ext: 'png', matches: (b) => b.length >= 8 && b.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) },
  'image/webp': { ext: 'webp', matches: (b) => b.length >= 12 && b.toString('ascii', 0, 4) === 'RIFF' && b.toString('ascii', 8, 12) === 'WEBP' },
};
const imageBody = express.raw({ type: Object.keys(IMAGE_TYPES), limit: MAX_IMAGE_BYTES });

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
    status: text(b.status, 40) || null, description: text(b.description, 5000) || null,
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
  if ((p.description || '').length > 5000 || (p.status || '').length > 40) return { error: 'One of the text fields is too long.' };
  let images = [];
  if (b.images !== undefined) {
    if (!Array.isArray(b.images) || b.images.length > MAX_IMAGES) return { error: 'Add up to 12 image links.' };
    for (const raw of b.images) {
      let u; try { u = new URL(String(raw).trim()); } catch { return { error: `"${String(raw).slice(0, 60)}" is not a valid image link.` }; }
      if (!['http:', 'https:'].includes(u.protocol) || u.href.length > 2048) return { error: 'Image links must start with http:// or https://.' };
      images.push(u.href);
    }
  } else images = undefined;
  return { value: p, images };
}

// If the city already exists with different capital letters, reuse that spelling so the filter never lists one city twice.
const canonicalCity = async (client, city) => {
  const r = await client.query('SELECT city FROM properties WHERE lower(btrim(city)) = lower($1) GROUP BY city ORDER BY COUNT(*) DESC, city LIMIT 1', [city]);
  return r.rows[0]?.city || city;
};
const FIELDS = ['title', 'property_main_type', 'property_subtype', 'property_type', 'city', 'state', 'price_label', 'bedrooms', 'bathrooms', 'area_sqft', 'status', 'description', 'featured'];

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

const savePlot = async (propertyId, plot, userId) => (await db.query(`INSERT INTO property_plots(property_id,points,lengths,unit,updated_by,updated_at) VALUES($1,$2,$3,$4,$5,NOW())
  ON CONFLICT (property_id) DO UPDATE SET points=EXCLUDED.points, lengths=EXCLUDED.lengths, unit=EXCLUDED.unit, updated_by=EXCLUDED.updated_by, updated_at=NOW()
  RETURNING points, lengths, unit, updated_at`, [propertyId, JSON.stringify(plot.points), JSON.stringify(plot.lengths), plot.unit, userId])).rows[0];

// Removes files from R2, one failure never stops the others (a leftover file is harmless, a failed request is not).
const deleteObjects = async (keys) => {
  if (!r2 || !process.env.R2_BUCKET_NAME) return;
  for (const Key of keys) {
    try { await r2.send(new DeleteObjectCommand({ Bucket: process.env.R2_BUCKET_NAME, Key })); }
    catch (e) { console.error('Could not remove a file from R2', Key, e.message); }
  }
};

// R2 files of a listing's 360° tour rooms. Read it BEFORE deleting the property (the rows go with it), delete the files after.
const sceneKeys = async (q, propertyId) => (await q.query('SELECT object_key, thumb_key FROM panorama_scenes WHERE property_id=$1', [propertyId])).rows.flatMap((r) => [r.object_key, r.thumb_key]).filter(Boolean);

const panoramaAssetPath = (propertyId, sceneId, part) => `panoramas/assets/${propertyId}/${sceneId}/${part}`;
const panoramaAssetUrl = (propertyId, sceneId, part) => {
  const token = jwt.sign({ purpose: 'panorama_asset', propertyId: String(propertyId), sceneId: String(sceneId), part }, secret, { expiresIn: '30m' });
  return `${panoramaAssetPath(propertyId, sceneId, part)}?token=${encodeURIComponent(token)}`;
};
const validPanoramaAssetToken = (token, propertyId, sceneId, part) => {
  try {
    const payload = jwt.verify(token, secret, { algorithms: ['HS256'] });
    return payload.purpose === 'panorama_asset' && payload.propertyId === String(propertyId) && payload.sceneId === String(sceneId) && payload.part === part;
  } catch { return false; }
};

// The public 360° tour of a listing: rooms in order, with their arrows. Only what a visitor needs (no sizes, no keys, no owner data).
// Files live in R2 under content-hash names and are served with `Cache-Control: immutable`, so the browser keeps them.
async function loadTour(q, propertyId) {
  const scenes = (await q.query('SELECT id, name, sort_order, is_start, object_key, thumb_key, width, height, initial_yaw FROM panorama_scenes WHERE property_id=$1 ORDER BY sort_order, id', [propertyId])).rows;
  if (!scenes.length) return null; // "no tour" is never cached
  const spots = (await q.query('SELECT id, scene_id, target_scene_id, label, yaw, pitch FROM panorama_hotspots WHERE scene_id = ANY($1::bigint[]) ORDER BY id', [scenes.map((s) => s.id)])).rows;
  return scenes.map((s) => ({
    id: s.id, name: s.name, sort_order: s.sort_order, is_start: s.is_start, url: panoramaAssetPath(propertyId, s.id, 'full'), thumb_url: s.thumb_key ? panoramaAssetPath(propertyId, s.id, 'thumb') : null,
    width: s.width, height: s.height, initial_yaw: s.initial_yaw,
    hotspots: spots.filter((h) => String(h.scene_id) === String(s.id)).map((h) => ({ id: h.id, target_scene_id: h.target_scene_id, label: h.label, yaw: h.yaw, pitch: h.pitch })),
  }));
}

// Stores one uploaded photo in R2 and registers it. `mayUpload(propertyRow)` decides who is allowed: the admin route and
// the owner route differ only in that rule; validation, the 12-photo limit and cleanup on failure are identical.
async function handleImageUpload(req, res, next, mayUpload) {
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
    const property = await client.query('SELECT id,title,created_by,listing_source FROM properties WHERE id=$1 FOR UPDATE', [req.params.id]);
    const p = property.rows[0];
    const verdict = p ? mayUpload(p) : 'missing';
    if (verdict !== true) {
      await client.query('ROLLBACK'); transaction = false;
      return verdict === 'hidden' || verdict === 'missing'
        ? res.status(404).json({ error: 'Property not found' })
        : res.status(403).json({ error: 'You do not have permission to add images to this property.' });
    }
    const count = await client.query("SELECT COUNT(*)::int AS n, COALESCE(MAX(sort_order)+1,0) AS next FROM media_files WHERE property_id=$1 AND file_type='image'", [req.params.id]);
    if (count.rows[0].n >= MAX_IMAGES) {
      await client.query('ROLLBACK'); transaction = false;
      return res.status(400).json({ error: 'A property can have up to 12 images.' });
    }
    objectKey = `properties/${req.params.id}/${crypto.randomUUID()}.${imageType.ext}`;
    await r2.send(new PutObjectCommand({ Bucket: process.env.R2_BUCKET_NAME, Key: objectKey, Body: req.body, ContentLength: req.body.length, ContentType: mimeType }));
    const fileUrl = `${process.env.R2_PUBLIC_URL.replace(/\/+$/, '')}/${objectKey}`;
    const inserted = await client.query(
      `INSERT INTO media_files(property_id,file_name,object_key,file_type,mime_type,file_size,file_url,alt_text,sort_order)
       VALUES($1,$2,$3,'image',$4,$5,$6,$7,$8)
       RETURNING id,file_name,file_url AS url,alt_text,sort_order`,
      [req.params.id, `property-${req.params.id}-${crypto.randomUUID()}.${imageType.ext}`, objectKey, mimeType, req.body.length, fileUrl, `${p.title} property photo`, Number(count.rows[0].next)]
    );
    await client.query('COMMIT'); transaction = false;
    publicCache.clear();
    return res.status(201).json({ image: inserted.rows[0] });
  } catch (e) {
    if (transaction) await client.query('ROLLBACK').catch(() => {});
    if (objectKey) await deleteObjects([objectKey]);
    return next(e);
  } finally { client.release(); }
}

const imageUploadKey = (propertyId) => new RegExp(`^properties/${propertyId}/([0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12})\\.(jpg|png|webp)$`);
const imageAccessError = (res, verdict) => verdict === 'hidden' || verdict === 'missing'
  ? res.status(404).json({ error: 'Property not found' })
  : res.status(403).json({ error: 'You do not have permission to add images to this property.' });

async function presignImageUpload(req, res, next, mayUpload) {
  try {
    if (!isId(req.params.id)) return res.status(404).json({ error: 'Property not found' });
    const type = String(req.body?.content_type || '').split(';')[0].trim().toLowerCase();
    const size = Number(req.body?.size_bytes);
    if (!IMAGE_TYPES[type]) return bad(res, 'Choose a JPEG, PNG or WebP image.');
    if (!Number.isInteger(size) || size <= 0) return bad(res, 'The image size is missing.');
    if (size > MAX_IMAGE_BYTES) return bad(res, 'Each image must be 4 MB or smaller.');

    const property = (await db.query(
      `SELECT p.id,p.created_by,p.listing_source,
        (SELECT COUNT(*)::int FROM media_files WHERE property_id=p.id AND file_type='image') AS image_count
       FROM properties p WHERE p.id=$1`, [req.params.id])).rows[0];
    const verdict = property ? mayUpload(property) : 'missing';
    if (verdict !== true) return imageAccessError(res, verdict);
    if (property.image_count >= MAX_IMAGES) return bad(res, `A property can have up to ${MAX_IMAGES} images.`);
    if (!r2 || !process.env.R2_BUCKET_NAME || !process.env.R2_PUBLIC_URL) {
      return res.status(503).json({ error: 'Image uploads are not configured. Please contact the administrator.' });
    }

    const key = `properties/${req.params.id}/${crypto.randomUUID()}.${IMAGE_TYPES[type].ext}`;
    const signed = presignPut({ key, contentType: type, contentLength: size, expires: 60 });
    if (!signed) return res.status(503).json({ error: 'Image uploads are not configured. Please contact the administrator.' });
    res.set('Cache-Control', 'private, no-store').json({ upload: { key, ...signed } });
  } catch (e) { next(e); }
}

async function commitImageUpload(req, res, next, mayUpload) {
  let client;
  let objectKey;
  let transaction = false;
  let cleanupObject = false;
  let keepObject = false;
  try {
    if (!isId(req.params.id)) return res.status(404).json({ error: 'Property not found' });
    objectKey = typeof req.body?.key === 'string' ? req.body.key : '';
    const match = imageUploadKey(req.params.id).exec(objectKey);
    if (!match) return bad(res, 'That file does not belong to this listing.');
    if (!r2 || !process.env.R2_BUCKET_NAME || !process.env.R2_PUBLIC_URL) {
      return res.status(503).json({ error: 'Image uploads are not configured. Please contact the administrator.' });
    }

    const property = (await db.query('SELECT id,title,created_by,listing_source FROM properties WHERE id=$1', [req.params.id])).rows[0];
    const verdict = property ? mayUpload(property) : 'missing';
    if (verdict !== true) return imageAccessError(res, verdict);
    // The three checks are independent, so they run at the same time instead of one after another.
    const notFound = (e) => (e?.$metadata?.httpStatusCode === 404 || e?.name === 'NotFound' || e?.name === 'NoSuchKey' ? null : Promise.reject(e));
    const [registered, head, stored] = await Promise.all([
      db.query('SELECT id FROM media_files WHERE object_key=$1', [objectKey]),
      r2.send(new HeadObjectCommand({ Bucket: process.env.R2_BUCKET_NAME, Key: objectKey })).catch(notFound),
      r2.send(new GetObjectCommand({ Bucket: process.env.R2_BUCKET_NAME, Key: objectKey, Range: 'bytes=0-11' })).catch(notFound),
    ]);
    if (registered.rowCount) return bad(res, 'This upload was already saved.');
    cleanupObject = true;
    if (!head || !stored) return bad(res, 'The file did not arrive. Please upload it again.');
    const mimeType = String(head.ContentType || '').split(';')[0].trim().toLowerCase();
    const imageType = IMAGE_TYPES[mimeType];
    if (!imageType || imageType.ext !== match[2]) return bad(res, 'The uploaded file type is invalid.');
    if (!Number.isInteger(Number(head.ContentLength)) || Number(head.ContentLength) <= 0 || Number(head.ContentLength) > MAX_IMAGE_BYTES) {
      return bad(res, 'Each image must be 4 MB or smaller.');
    }
    const signature = Buffer.from(await stored.Body.transformToByteArray());
    if (!imageType.matches(signature)) return bad(res, 'The uploaded file is not a valid image.');

    client = await db.connect();
    await client.query('BEGIN'); transaction = true;
    const locked = await client.query('SELECT id,title,created_by,listing_source FROM properties WHERE id=$1 FOR UPDATE', [req.params.id]);
    const current = locked.rows[0];
    const currentVerdict = current ? mayUpload(current) : 'missing';
    if (currentVerdict !== true) {
      await client.query('ROLLBACK'); transaction = false;
      return imageAccessError(res, currentVerdict);
    }
    const existing = await client.query('SELECT id FROM media_files WHERE object_key=$1', [objectKey]);
    if (existing.rowCount) {
      await client.query('ROLLBACK'); transaction = false;
      cleanupObject = false;
      return bad(res, 'This upload was already saved.');
    }
    const count = await client.query("SELECT COUNT(*)::int AS n FROM media_files WHERE property_id=$1 AND file_type='image'", [req.params.id]);
    if (count.rows[0].n >= MAX_IMAGES) {
      await client.query('ROLLBACK'); transaction = false;
      return bad(res, `A property can have up to ${MAX_IMAGES} images.`);
    }
    const start = await client.query("SELECT COALESCE(MAX(sort_order)+1,0) AS n FROM media_files WHERE property_id=$1 AND file_type='image'", [req.params.id]);
    const fileUrl = `${process.env.R2_PUBLIC_URL.replace(/\/+$/, '')}/${objectKey}`;
    const inserted = await client.query(
      `INSERT INTO media_files(property_id,file_name,object_key,file_type,mime_type,file_size,file_url,alt_text,sort_order)
       VALUES($1,$2,$3,'image',$4,$5,$6,$7,$8)
       RETURNING id,file_name,file_url AS url,alt_text,sort_order`,
      [req.params.id, `property-${req.params.id}-${crypto.randomUUID()}.${imageType.ext}`, objectKey, mimeType, Number(head.ContentLength), fileUrl, `${current.title} property photo`, Number(start.rows[0].n)]
    );
    await client.query('COMMIT'); transaction = false; keepObject = true;
    publicCache.clear();
    res.status(201).json({ image: inserted.rows[0] });
  } catch (e) {
    if (transaction) await client.query('ROLLBACK').catch(() => {});
    next(e);
  } finally {
    client?.release();
    if (cleanupObject && !keepObject) await deleteObjects([objectKey]);
  }
}

module.exports = { IMAGES, JOIN, PUBLIC_COLS, isId, bad, MAX_IMAGE_BYTES, MAX_IMAGES, IMAGE_TYPES, imageBody, text, intOrNull, parseProperty, canonicalCity, FIELDS, parsePlot, savePlot, deleteObjects, sceneKeys, panoramaAssetPath, panoramaAssetUrl, validPanoramaAssetToken, loadTour, handleImageUpload, presignImageUpload, commitImageUpload };
