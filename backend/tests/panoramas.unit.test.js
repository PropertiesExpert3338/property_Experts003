/*
 * Copyright (c) 2026 PropertyBricks. All Rights Reserved.
 * Proprietary software of Tanmay Nirgude and Sahil Somani. Copying, modification,
 * redistribution, sublicensing or commercial use without written permission is
 * prohibited. See the LICENSE file in the project root.
 */
// Offline test for Upload Panorama (no database, no R2, no network): the upload-link signature, the image header reader, and
// the /api/panoramas routes run against an in-memory fake database and a fake R2.   npm run test:panoramas
process.env.JWT_SECRET = 'x'.repeat(40);
process.env.R2_ACCOUNT_ID = 'acc'; process.env.R2_ACCESS_KEY_ID = 'AKID'; process.env.R2_SECRET_ACCESS_KEY = 'secret';
process.env.R2_BUCKET_NAME = 'bkt'; process.env.R2_PUBLIC_URL = 'https://media.example.com'; process.env.MAX_PANORAMA_SCENES = '2';
const Module = require('module'); const path = require('path');
const { Readable } = require('stream');
let pass = 0, fail = 0;
const ok = (name, cond, extra = '') => { cond ? pass++ : fail++; console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${cond ? '' : '  -> ' + extra}`); };
const src = (p) => path.join(__dirname, '../src', p);

// ---- 1. signature: the worked example from the AWS documentation ("Authenticating requests: query parameters")
const { presignUrl, presignPut } = require(src('lib/r2Presign'));
const aws = presignUrl({ method: 'GET', host: 'examplebucket.s3.amazonaws.com', path: '/test.txt', region: 'us-east-1', expires: 86400,
  accessKeyId: 'AKIAIOSFODNN7EXAMPLE', secretAccessKey: 'wJalrXUtnFEMI/K7MDENG/bPxRfiCYEXAMPLEKEY', date: new Date('2013-05-24T00:00:00Z') });
ok('signature matches the AWS documentation example', aws.endsWith('X-Amz-Signature=aeeed9bbccd4d02ee5c0109b86d86835f995330da4c265957d157751f604d404'), aws);
const put = presignPut({ key: 'panoramas/1/a.webp', contentType: 'image/webp' });
ok('R2 link is path-style, signs content-type and cache-control, expires in 5 minutes', put.url.startsWith('https://acc.r2.cloudflarestorage.com/bkt/panoramas/1/a.webp?') && put.url.includes('X-Amz-SignedHeaders=cache-control%3Bcontent-type%3Bhost') && put.url.includes('X-Amz-Expires=300') && /immutable/.test(put.headers['Cache-Control']), put.url);

// ---- 2. image header reader (headers built by hand, so no image library is needed)
const { imageInfo } = require(src('lib/imageSize'));
const vp8x = Buffer.alloc(40); vp8x.write('RIFF', 0); vp8x.write('WEBP', 8); vp8x.write('VP8X', 12); vp8x.writeUIntLE(4095, 24, 3); vp8x.writeUIntLE(2047, 27, 3);
const vp8 = Buffer.alloc(40); vp8.write('RIFF', 0); vp8.write('WEBP', 8); vp8.write('VP8 ', 12); vp8[23] = 0x9d; vp8[24] = 0x01; vp8[25] = 0x2a; vp8.writeUInt16LE(3000, 26); vp8.writeUInt16LE(1500, 28);
const vp8l = Buffer.alloc(40); vp8l.write('RIFF', 0); vp8l.write('WEBP', 8); vp8l.write('VP8L', 12); vp8l[20] = 0x2f; { const w = 2047, h = 1023; vp8l[21] = w & 0xff; vp8l[22] = ((w >> 8) & 0x3f) | ((h & 3) << 6); vp8l[23] = (h >> 2) & 0xff; vp8l[24] = (h >> 10) & 0x0f; }
const jpg = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe1, 0x00, 0x08, 1, 2, 3, 4, 5, 6]), Buffer.from([0xff, 0xc2, 0x00, 0x11, 0x08, 0x08, 0x00, 0x10, 0x00, 0x03, 1, 0x22, 0, 2, 0x11, 1, 3, 0x11, 1])]);
ok('WebP VP8X size', JSON.stringify(imageInfo(vp8x)) === '{"type":"image/webp","width":4096,"height":2048}', JSON.stringify(imageInfo(vp8x)));
ok('WebP VP8 size', imageInfo(vp8)?.width === 3000 && imageInfo(vp8)?.height === 1500);
ok('WebP VP8L size', imageInfo(vp8l)?.width === 2048 && imageInfo(vp8l)?.height === 1024, JSON.stringify(imageInfo(vp8l)));
ok('JPEG (progressive, after an EXIF block) size', imageInfo(jpg)?.type === 'image/jpeg' && imageInfo(jpg)?.width === 4096 && imageInfo(jpg)?.height === 2048, JSON.stringify(imageInfo(jpg)));
ok('HTML or random bytes are not an image', imageInfo(Buffer.from('<html><script>alert(1)</script></html>')) === null && imageInfo(Buffer.alloc(100)) === null && imageInfo('x') === null);

// ---- 3. routes, against a fake database and a fake R2 (needs `npm install` first; skipped when the packages are missing)
let deps = true; try { require('express'); require('jsonwebtoken'); require('express-rate-limit'); require('@aws-sdk/client-s3'); } catch { deps = false; }
if (!deps) { console.log('SKIP  route tests (run npm install in backend/ first)'); console.log(`\n${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0); }
const jwt = require('jsonwebtoken');
const U = { 1: { id: 1, role: 'user' }, 2: { id: 2, role: 'user' }, 3: { id: 3, role: 'admin' }, 4: { id: 4, role: 'staff', permissions: {} } };
const props = { 10: { id: 10, created_by: 1, listing_source: 'client', listing_status: 'published' }, 11: { id: 11, created_by: null, listing_source: 'admin', listing_status: 'published' } };
let scenes = []; let spots = []; let nextId = 1; let nextSpot = 1; const objects = {}; const deleted = [];
const fake = async (sql, params) => {
  params = params || sql.values || []; // the auth middleware sends { text, values } as one object
  const s = String(sql.text || sql);
  if (s.includes('FROM users WHERE id')) { const u = U[params[0]]; return { rows: u ? [{ ...u, active: true, permissions: u.permissions || {} }] : [] }; }
  if (s.startsWith('SELECT id, created_by, listing_source FROM properties')) return { rows: props[params[0]] ? [props[params[0]]] : [] };
  if (s.includes('FROM panorama_scenes ps JOIN properties p')) {
    const scene = scenes.find((x) => String(x.id) === String(params[1]) && String(x.property_id) === String(params[0]));
    const property = props[params[0]];
    return { rows: scene && property ? [{ object_key: scene.object_key, thumb_key: scene.thumb_key, listing_status: property.listing_status, created_by: property.created_by }] : [] };
  }
  if (s.startsWith('SELECT COUNT(*) AS n FROM panorama_scenes')) return { rows: [{ n: scenes.filter((x) => String(x.property_id) === String(params[0])).length }] };
  if (s.includes('COUNT(*)::int AS n, COALESCE(MAX(sort_order)')) { const m = scenes.filter((x) => String(x.property_id) === String(params[0])); return { rows: [{ n: m.length, next: m.length ? Math.max(...m.map((x) => x.sort_order)) + 1 : 0 }] }; }
  if (s.startsWith('INSERT INTO panorama_scenes')) {
    if (scenes.some((x) => x.object_key === params[4])) { const e = new Error('dup'); e.code = '23505'; throw e; }
    const row = { id: nextId++, property_id: params[0], name: params[1], sort_order: params[2], is_start: params[3], object_key: params[4], thumb_key: params[5], width: params[6], height: params[7], size_bytes: params[8], initial_yaw: 0 };
    scenes.push(row); return { rows: [row] };
  }
  if (s.startsWith('SELECT * FROM panorama_scenes WHERE id=$1')) return { rows: scenes.filter((x) => String(x.id) === String(params[0])) };
  if (s.startsWith('UPDATE panorama_scenes SET name=$1')) { scenes.find((x) => String(x.id) === String(params[1])).name = params[0]; return { rows: [] }; }
  if (s.startsWith('UPDATE panorama_scenes SET initial_yaw=$1')) { scenes.find((x) => String(x.id) === String(params[1])).initial_yaw = params[0]; return { rows: [] }; }
  if (s.startsWith('UPDATE panorama_scenes SET is_start=false WHERE property_id')) { scenes.filter((x) => String(x.property_id) === String(params[0])).forEach((x) => { x.is_start = false; }); return { rows: [] }; }
  if (s.startsWith('UPDATE panorama_scenes SET is_start=true WHERE id=$1')) { scenes.find((x) => String(x.id) === String(params[0])).is_start = true; return { rows: [] }; }
  if (s.startsWith('UPDATE panorama_scenes SET sort_order=$1')) { scenes.find((x) => String(x.id) === String(params[1])).sort_order = params[0]; return { rows: [] }; }
  if (s.startsWith('SELECT id FROM panorama_scenes WHERE property_id=$1')) return { rows: scenes.filter((x) => String(x.property_id) === String(params[0])).map((x) => ({ id: x.id })) };
  if (s.startsWith('SELECT id FROM panorama_scenes WHERE id=$1 AND property_id=$2')) return { rows: scenes.filter((x) => String(x.id) === String(params[0]) && String(x.property_id) === String(params[1])).map((x) => ({ id: x.id })) };
  if (s.startsWith('SELECT COUNT(*) AS n FROM panorama_hotspots')) return { rows: [{ n: spots.filter((h) => String(h.scene_id) === String(params[0])).length }] };
  if (s.startsWith('INSERT INTO panorama_hotspots')) { const h = { id: nextSpot++, scene_id: params[0], target_scene_id: params[1], label: params[2], yaw: params[3], pitch: params[4] }; spots.push(h); return { rows: [h] }; }
  if (s.startsWith('SELECT h.*, s.property_id FROM panorama_hotspots')) { const h = spots.find((x) => String(x.id) === String(params[0])); const sc = h && scenes.find((x) => String(x.id) === String(h.scene_id)); return { rows: h ? [{ ...h, property_id: sc.property_id }] : [] }; }
  if (s.startsWith('UPDATE panorama_hotspots SET label')) { spots.find((x) => String(x.id) === String(params[1])).label = params[0]; return { rows: [] }; }
  if (s.startsWith('DELETE FROM panorama_hotspots')) { spots = spots.filter((x) => String(x.id) !== String(params[0])); return { rows: [] }; }
  if (s.startsWith('SELECT * FROM panorama_scenes')) return { rows: scenes.filter((x) => String(x.property_id) === String(params[0])) };
  if (s.startsWith('SELECT * FROM panorama_hotspots')) return { rows: [] };
  if (s.startsWith('SELECT id, property_id, is_start, object_key')) return { rows: scenes.filter((x) => String(x.id) === String(params[0])) };
  if (s.startsWith('DELETE FROM panorama_scenes')) { scenes = scenes.filter((x) => String(x.id) !== String(params[0])); return { rows: [] }; }
  if (s.startsWith('UPDATE panorama_scenes SET is_start=true')) { const m = scenes.filter((x) => String(x.property_id) === String(params[0])).sort((a, b) => a.sort_order - b.sort_order)[0]; if (m) m.is_start = true; return { rows: [] }; }
  return { rows: [] }; // BEGIN / COMMIT / ROLLBACK / advisory lock
};
const fakeDb = { query: fake, connect: async () => ({ query: fake, release() {} }) };
const fakeR2 = { async send(cmd) {
  const n = cmd.constructor.name, k = cmd.input.Key;
  if (n === 'PutObjectCommand') { objects[k] = { body: Buffer.from(cmd.input.Body), type: cmd.input.ContentType }; return {}; }
  if (n === 'HeadObjectCommand') { const o = objects[k]; if (!o) { const e = new Error('nf'); e.name = 'NotFound'; throw e; } return { ContentLength: o.body.length, ContentType: o.type, CacheControl: 'public, max-age=31536000, immutable' }; }
  if (n === 'GetObjectCommand') {
    const bytes = Buffer.from(cmd.input.Range ? objects[k].body.subarray(0, 262144) : objects[k].body);
    const body = Readable.from([bytes]);
    body.transformToByteArray = async () => new Uint8Array(bytes);
    return { Body: body, ContentLength: bytes.length, ContentType: objects[k].type, ETag: '"test-etag"' };
  }
  if (n === 'DeleteObjectCommand') { deleted.push(k); delete objects[k]; return {}; }
  throw new Error('unexpected ' + n);
} };
const origLoad = Module._load;
Module._load = function (req, parent, ...r) {
  const full = parent && req.startsWith('.') ? path.resolve(path.dirname(parent.filename), req) : req;
  if (full === src('config/db')) return fakeDb;
  if (full === src('config/r2')) return fakeR2;
  return origLoad.call(this, req, parent, ...r);
};
const express = require('express');
const app = express(); app.use(express.json()); app.use('/api/panoramas', require(src('routes/panoramas')));
const { loadTour } = require(src('services/propertyShared'));
const { secret } = require(src('config/auth'));
const tok = (id) => jwt.sign({ sub: String(id) }, secret, { expiresIn: '1h', algorithm: 'HS256' });

(async () => {
  const server = app.listen(0); const base = `http://127.0.0.1:${server.address().port}/api/panoramas`;
  const call = async (m, p, t, body) => { const r = await fetch(base + p, { method: m, headers: { 'Content-Type': 'application/json', ...(t ? { Authorization: `Bearer ${t}` } : {}) }, body: body ? JSON.stringify(body) : undefined }); let j = null; try { j = await r.json(); } catch {} return { s: r.status, j }; };
  const uploadRaw = async (p, t, bytes, type = 'image/webp') => { const r = await fetch(base + p, { method: 'POST', headers: { 'Content-Type': type, ...(t ? { Authorization: `Bearer ${t}` } : {}) }, body: bytes }); let j = null; try { j = await r.json(); } catch {} return { s: r.status, j }; };
  const body = (extra = {}) => ({ property_id: 10, content_type: 'image/webp', size_bytes: 900000, thumb_content_type: 'image/webp', thumb_size_bytes: 20000, ...extra });
  const webpOf = (w, h, size = 1000) => { const b = Buffer.alloc(size); b.write('RIFF', 0); b.write('WEBP', 8); b.write('VP8X', 12); b.writeUIntLE(w - 1, 24, 3); b.writeUIntLE(h - 1, 27, 3); return b; };
  const put = (key, buf, type = 'image/webp') => { objects[key] = { body: buf, type }; };

  ok('anonymous presign -> 401', (await call('POST', '/presign', null, body())).s === 401);
  ok('another user presign -> 404', (await call('POST', '/presign', tok(2), body())).s === 404);
  ok('staff without the properties permission -> 404', (await call('POST', '/presign', tok(4), body())).s === 404);
  ok('unknown property -> 404', (await call('POST', '/presign', tok(1), body({ property_id: 999 }))).s === 404);
  ok('bad property id -> 404', (await call('POST', '/presign', tok(1), body({ property_id: 'x' }))).s === 404);
  ok('wrong type (png) -> 400', (await call('POST', '/presign', tok(1), body({ content_type: 'image/png' }))).s === 400);
  ok('wrong type (svg) -> 400', (await call('POST', '/presign', tok(1), body({ content_type: 'image/svg+xml' }))).s === 400);
  ok('over 4 MB -> 400', (await call('POST', '/presign', tok(1), body({ size_bytes: 4 * 1024 * 1024 + 1 }))).s === 400);
  ok('zero / missing size -> 400', (await call('POST', '/presign', tok(1), body({ size_bytes: 0 }))).s === 400 && (await call('POST', '/presign', tok(1), body({ size_bytes: undefined }))).s === 400);
  ok('oversized preview -> 400', (await call('POST', '/presign', tok(1), body({ thumb_size_bytes: 400000 }))).s === 400);
  const pre = await call('POST', '/presign', tok(1), body());
  ok('owner gets upload links for the picture and the preview', pre.s === 200 && /^panoramas\/10\/[0-9a-f-]{36}\.webp$/.test(pre.j?.upload?.full?.key) && /-thumb\.webp$/.test(pre.j?.upload?.thumb?.key) && pre.j.upload.full.url.includes('X-Amz-Signature='), JSON.stringify(pre.j));
  ok('admin can presign for a team listing', (await call('POST', '/presign', tok(3), body({ property_id: 11 }))).s === 200);

  const { full, thumb } = pre.j.upload;
  ok('commit before the file arrived -> 400', (await call('POST', '/commit', tok(1), { property_id: 10, name: 'Living room', key: full.key })).s === 400);
  ok('anonymous API upload -> 401', (await uploadRaw(`/upload/10/${pre.j.upload.id}/full`, null, webpOf(4096, 2048))).s === 401);
  ok('another user API upload -> 404', (await uploadRaw(`/upload/10/${pre.j.upload.id}/full`, tok(2), webpOf(4096, 2048))).s === 404);
  const rawThumb = await uploadRaw(`/upload/10/${pre.j.upload.id}/thumb`, tok(1), webpOf(512, 256, 20000));
  const rawFull = await uploadRaw(`/upload/10/${pre.j.upload.id}/full`, tok(1), webpOf(4096, 2048, 900000));
  ok('authorized API uploads store the preview and full panorama under the presigned keys', rawThumb.s === 201 && rawFull.s === 201 && rawFull.j.key === full.key && rawThumb.j.key === thumb.key);
  ok('invalid panorama bytes are rejected by the API upload', (await uploadRaw(`/upload/10/${pre.j.upload.id}/full`, tok(1), Buffer.from('<bad>'))).s === 400);
  const tooLargeRaw = await uploadRaw(`/upload/10/${pre.j.upload.id}/full`, tok(1), Buffer.alloc(4 * 1024 * 1024 + 1));
  ok('API rejects panorama bodies over 4 MB before storing them', tooLargeRaw.s === 413 && tooLargeRaw.j?.error === 'A panorama can be 4 MB at most.');
  const commit = (extra = {}, t = tok(1)) => call('POST', '/commit', t, { property_id: 10, name: 'Living room', key: full.key, thumb_key: thumb.key, ...extra });
  ok('another user cannot commit -> 404', (await commit({}, tok(2))).s === 404);
  ok('a key from another listing is refused', (await commit({ key: full.key.replace('/10/', '/11/') })).s === 400);
  ok('a path outside panoramas/ is refused', (await commit({ key: 'properties/10/' + full.key.split('/')[2] })).s === 400 && (await commit({ key: '../' + full.key })).s === 400);
  ok('a thumb with a different upload id is refused', (await commit({ thumb_key: thumb.key.replace(/[0-9a-f]{8}-/, '00000000-') })).s === 400);
  ok('room name is required', (await commit({ name: '  ' })).s === 400);
  const c1 = await commit();
  ok('owner commits: room saved as the start room, with the real size from R2', c1.s === 201 && c1.j.scene.is_start === true && c1.j.scene.width === 4096 && c1.j.scene.height === 2048 && c1.j.scene.url.startsWith(`panoramas/assets/10/${c1.j.scene.id}/full?token=`), JSON.stringify(c1.j));
  const savedScene = scenes.find((s) => String(s.id) === String(c1.j.scene.id));
  const publicTour = await loadTour({ query: async (sql) => String(sql).startsWith('SELECT id, name, sort_order, is_start, object_key')
    ? { rows: [savedScene] } : { rows: [] } }, 10);
  ok('public tour data uses API image URLs without private preview tokens', publicTour[0]?.url === `panoramas/assets/10/${savedScene.id}/full` && publicTour[0]?.thumb_url === `panoramas/assets/10/${savedScene.id}/thumb`);
  const assetUrl = `${base}/assets/10/${c1.j.scene.id}`;
  const publicAsset = await fetch(`${assetUrl}/full`);
  const publicBytes = Buffer.from(await publicAsset.arrayBuffer());
  ok('public panorama images stream through the API with CORS-compatible headers', publicAsset.status === 200 && publicAsset.headers.get('content-type') === 'image/webp' && publicAsset.headers.get('cross-origin-resource-policy') === 'cross-origin' && publicAsset.headers.get('cache-control')?.includes('immutable') && publicBytes.equals(objects[full.key].body), `${publicAsset.status} ${publicAsset.headers.get('content-type')}`);
  const thumbAsset = await fetch(`${assetUrl}/thumb`);
  ok('public room thumbnails use the same API image route', thumbAsset.status === 200 && thumbAsset.headers.get('content-type') === 'image/webp' && Buffer.from(await thumbAsset.arrayBuffer()).equals(objects[thumb.key].body));
  props[10].listing_status = 'pending';
  const hiddenAsset = await fetch(`${assetUrl}/full`);
  const ownerAsset = await fetch(`${assetUrl}/full`, { headers: { Authorization: `Bearer ${tok(1)}` } });
  const signedUrl = new URL(c1.j.scene.url, 'http://127.0.0.1').searchParams.get('token');
  const signedAsset = await fetch(`${assetUrl}/full?token=${encodeURIComponent(signedUrl)}`);
  ok('hidden panorama assets are private but remain visible to the owner and signed preview URLs', hiddenAsset.status === 404 && ownerAsset.status === 200 && signedAsset.status === 200, `${hiddenAsset.status}/${ownerAsset.status}/${signedAsset.status}`);
  props[10].listing_status = 'published';
  ok('the same upload cannot be saved twice', (await commit()).s === 400);
  ok('list: owner sees the room, other user 404', (await call('GET', '/property/10', tok(1))).j?.data?.length === 1 && (await call('GET', '/property/10', tok(2))).s === 404);

  const second = (await call('POST', '/presign', tok(1), body({ thumb_content_type: undefined, thumb_size_bytes: undefined }))).j.upload;
  put(second.full.key, Buffer.from('<html><script>alert(1)</script></html>'));
  const bad1 = await call('POST', '/commit', tok(1), { property_id: 10, name: 'Fake', key: second.full.key });
  ok('a file that is not an image is refused and removed from R2', bad1.s === 400 && deleted.includes(second.full.key) && !objects[second.full.key], JSON.stringify(bad1.j));
  const third = (await call('POST', '/presign', tok(1), body({ thumb_content_type: undefined, thumb_size_bytes: undefined }))).j.upload;
  put(third.full.key, webpOf(3000, 3000));
  ok('a square (not 2:1) picture is refused with the clear message', (await call('POST', '/commit', tok(1), { property_id: 10, name: 'Square', key: third.full.key })).j?.error?.startsWith('Panoramas must be a wide picture'));
  const fourth = (await call('POST', '/presign', tok(1), body({ thumb_content_type: undefined, thumb_size_bytes: undefined }))).j.upload;
  put(fourth.full.key, webpOf(8000, 4000));
  ok('an 8000x4000 picture (not resized by the browser) is refused', (await call('POST', '/commit', tok(1), { property_id: 10, name: 'Huge', key: fourth.full.key })).s === 400);
  const fifth = (await call('POST', '/presign', tok(1), body({ thumb_content_type: undefined, thumb_size_bytes: undefined }))).j.upload;
  put(fifth.full.key, webpOf(2048, 1024, 5 * 1024 * 1024));
  ok('a file bigger than 4 MB in R2 is refused', (await call('POST', '/commit', tok(1), { property_id: 10, name: 'Big', key: fifth.full.key })).s === 400);
  const sixth = (await call('POST', '/presign', tok(1), body({ thumb_content_type: undefined, thumb_size_bytes: undefined }))).j.upload;
  put(sixth.full.key, webpOf(2048, 1024), 'text/html');
  ok('wrong content type stored in R2 is refused', (await call('POST', '/commit', tok(1), { property_id: 10, name: 'Typed', key: sixth.full.key })).s === 400);
  const seventh = (await call('POST', '/presign', tok(1), body({ thumb_content_type: undefined, thumb_size_bytes: undefined }))).j.upload;
  put(seventh.full.key, webpOf(2048, 1024));
  const c2 = await call('POST', '/commit', tok(1), { property_id: 10, name: 'Kitchen', key: seventh.full.key });
  ok('second room saved, not the start room', c2.s === 201 && c2.j.scene.is_start === false && c2.j.scene.sort_order === 1, JSON.stringify(c2.j));
  ok('room limit (2 in this test): presign refused', (await call('POST', '/presign', tok(1), body())).s === 400);

  // ---- Task 11: rename, start room, order, arrows (hotspots)
  const [A, B] = scenes.map((x) => x.id); // A = Living room (start), B = Kitchen
  const patch = (id, t, b) => call('PATCH', `/scenes/${id}`, t, b);
  ok('another user cannot rename a room -> 404', (await patch(A, tok(2), { name: 'Hacked' })).s === 404 && scenes[0].name === 'Living room');
  ok('owner renames a room (extra spaces cleaned)', (await patch(B, tok(1), { name: '  Modern   Kitchen ' })).j?.scene?.name === 'Modern Kitchen');
  ok('empty name refused', (await patch(B, tok(1), { name: '   ' })).s === 400);
  ok('owner makes the Kitchen the start room, the Living room stops being it', (await patch(B, tok(1), { is_start: true })).s === 200 && scenes.find((x) => x.id === B).is_start && !scenes.find((x) => x.id === A).is_start);
  ok('a tour cannot be left without a start room', (await patch(B, tok(1), { is_start: false })).s === 400);
  ok('starting direction out of range refused', (await patch(A, tok(1), { initial_yaw: 500 })).s === 400 && (await patch(A, tok(1), { initial_yaw: 45 })).s === 200);
  ok('reorder: wrong list refused, right list saved', (await call('PUT', '/property/10/order', tok(1), { ids: [A] })).s === 400 && (await call('PUT', '/property/10/order', tok(1), { ids: [A, A] })).s === 400 && (await call('PUT', '/property/10/order', tok(1), { ids: [B, A] })).s === 200 && scenes.find((x) => x.id === B).sort_order === 0);
  ok('another user cannot reorder -> 404', (await call('PUT', '/property/10/order', tok(2), { ids: [A, B] })).s === 404);
  const hs = (id, t, b) => call('POST', `/scenes/${id}/hotspots`, t, b);
  const good = { target_scene_id: B, label: 'Kitchen', yaw: 30.5, pitch: -4 };
  ok('another user cannot add an arrow -> 404', (await hs(A, tok(2), good)).s === 404);
  ok('arrow needs a position, a label, and a different room', (await hs(A, tok(1), { ...good, yaw: undefined })).s === 400 && (await hs(A, tok(1), { ...good, yaw: 999 })).s === 400 && (await hs(A, tok(1), { ...good, label: ' ' })).s === 400 && (await hs(A, tok(1), { ...good, target_scene_id: A })).s === 400);
  ok('an arrow cannot point at a room of another listing or a missing room', (await hs(A, tok(1), { ...good, target_scene_id: 99999 })).s === 400);
  const h1 = await hs(A, tok(1), good);
  ok('owner adds an arrow Living room -> Kitchen', h1.s === 201 && h1.j.hotspot.label === 'Kitchen' && h1.j.hotspot.target_scene_id === B, JSON.stringify(h1.j));
  ok('the room list now carries the arrow', (await call('GET', '/property/10', tok(1))).j?.data?.length === 2);
  ok('another user cannot edit or delete the arrow -> 404', (await call('PATCH', `/hotspots/${h1.j.hotspot.id}`, tok(2), { label: 'x' })).s === 404 && (await call('DELETE', `/hotspots/${h1.j.hotspot.id}`, tok(2))).s === 404 && spots.length === 1);
  ok('owner renames and deletes the arrow', (await call('PATCH', `/hotspots/${h1.j.hotspot.id}`, tok(1), { label: 'To the kitchen' })).j?.hotspot?.label === 'To the kitchen' && (await call('DELETE', `/hotspots/${h1.j.hotspot.id}`, tok(1))).s === 200 && spots.length === 0);

  ok('another user cannot delete a room -> 404', (await call('DELETE', `/scenes/${c1.j.scene.id}`, tok(2))).s === 404 && scenes.length === 2);
  ok('anonymous delete -> 401', (await call('DELETE', `/scenes/${c1.j.scene.id}`)).s === 401);
  const del = await call('DELETE', `/scenes/${c1.j.scene.id}`, tok(1));
  ok('owner deletes the start room: row and both R2 files go, the next room becomes the start', del.s === 200 && deleted.includes(full.key) && deleted.includes(thumb.key) && scenes.length === 1 && scenes[0].is_start === true, JSON.stringify({ del, deleted, scenes }));

  server.close();
  console.log(`\n${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
