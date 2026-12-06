/*
 * Copyright (c) 2026 PropertyBricks. All Rights Reserved. Proprietary software.
 */
process.env.R2_ACCOUNT_ID = 'account';
process.env.R2_ACCESS_KEY_ID = 'test-key';
process.env.R2_SECRET_ACCESS_KEY = 'test-secret';
process.env.R2_BUCKET_NAME = 'test-bucket';
process.env.R2_PUBLIC_URL = 'https://images.example.test';

const Module = require('module');
const path = require('path');
const src = (p) => path.join(__dirname, '../src', p);
const properties = new Map([
  ['10', { id: 10, title: 'Client home', created_by: 1, listing_source: 'client' }],
  ['11', { id: 11, title: 'Team home', created_by: 3, listing_source: 'admin' }],
]);
const images = [];
const objects = new Map();
const deleted = [];
let nextId = 1;

const query = async (sql, params = []) => {
  const text = String(sql.text || sql);
  if (text.startsWith('SELECT p.id,p.created_by,p.listing_source')) {
    const p = properties.get(String(params[0]));
    return { rows: p ? [{ ...p, image_count: images.filter((i) => String(i.property_id) === String(p.id)).length }] : [] };
  }
  if (text.startsWith('SELECT id,title,created_by,listing_source FROM properties')) {
    const p = properties.get(String(params[0]));
    return { rows: p ? [p] : [] };
  }
  if (text.startsWith('SELECT id FROM media_files WHERE object_key=$1')) {
    return { rows: images.filter((i) => i.object_key === params[0]).map((i) => ({ id: i.id })), rowCount: images.filter((i) => i.object_key === params[0]).length };
  }
  if (text.startsWith('SELECT COUNT(*)::int AS n FROM media_files')) {
    return { rows: [{ n: images.filter((i) => String(i.property_id) === String(params[0])).length }] };
  }
  if (text.startsWith('SELECT COUNT(*)::int AS n, COALESCE(MAX(sort_order)+1,0) AS next FROM media_files')) {
    const current = images.filter((i) => String(i.property_id) === String(params[0]));
    return { rows: [{ n: current.length, next: current.length ? Math.max(...current.map((i) => i.sort_order)) + 1 : 0 }] };
  }
  if (text.startsWith('SELECT COALESCE(MAX(sort_order)+1,0) AS n FROM media_files')) {
    const current = images.filter((i) => String(i.property_id) === String(params[0]));
    return { rows: [{ n: current.length ? Math.max(...current.map((i) => i.sort_order)) + 1 : 0 }] };
  }
  if (text.startsWith('INSERT INTO media_files')) {
    const row = { id: nextId++, property_id: params[0], file_name: params[1], object_key: params[2], mime_type: params[3], file_size: params[4], url: params[5], alt_text: params[6], sort_order: params[7] };
    images.push(row);
    return { rows: [row] };
  }
  return { rows: [], rowCount: 0 };
};
const fakeDb = { query, connect: async () => ({ query, release() {} }) };
const fakeR2 = { async send(command) {
  const { Key } = command.input;
  switch (command.constructor.name) {
    case 'HeadObjectCommand': {
      const object = objects.get(Key);
      if (!object) { const error = new Error('missing'); error.name = 'NotFound'; throw error; }
      return { ContentLength: object.bytes.length, ContentType: object.type };
    }
    case 'GetObjectCommand': {
      const object = objects.get(Key);
      return { Body: { transformToByteArray: async () => new Uint8Array(object.bytes.subarray(0, 12)) } };
    }
    case 'DeleteObjectCommand':
      deleted.push(Key); objects.delete(Key); return {};
    case 'PutObjectCommand':
      objects.set(Key, { bytes: Buffer.from(command.input.Body), type: command.input.ContentType }); return {};
    default: throw new Error(`Unexpected R2 command ${command.constructor.name}`);
  }
} };

const originalLoad = Module._load;
Module._load = function (request, parent, ...args) {
  const full = parent && request.startsWith('.') ? path.resolve(path.dirname(parent.filename), request) : request;
  if (full === src('config/db')) return fakeDb;
  if (full === src('config/r2')) return fakeR2;
  return originalLoad.call(this, request, parent, ...args);
};

const { commitImageUpload, handleImageUpload, presignImageUpload } = require(src('services/propertyShared'));
let passed = 0, failed = 0;
const ok = (name, condition, detail = '') => {
  condition ? passed++ : failed++;
  console.log(`${condition ? 'PASS' : 'FAIL'}  ${name}${condition ? '' : ` -> ${detail}`}`);
};
const invoke = async (handler, id, body, mayUpload, extra = {}) => {
  const res = {
    statusCode: 200, body: null,
    status(code) { this.statusCode = code; return this; },
    set() { return this; },
    json(value) { this.body = value; return this; },
  };
  let error;
  await handler({ params: { id }, body, ...extra }, res, (e) => { error = e; }, mayUpload);
  if (error) throw error;
  return res;
};
const jpeg = Buffer.from([0xff, 0xd8, 0xff, 0x00]);
const mayClientUpload = (p) => (p.listing_source === 'client' && String(p.created_by) === '1' ? true : 'hidden');

(async () => {
  const forbidden = await invoke(presignImageUpload, '11', { content_type: 'image/jpeg', size_bytes: jpeg.length }, mayClientUpload);
  ok('other listing is hidden from the client', forbidden.statusCode === 404);
  const tooLarge = await invoke(presignImageUpload, '10', { content_type: 'image/jpeg', size_bytes: 4 * 1024 * 1024 + 1 }, mayClientUpload);
  ok('oversized image is rejected before signing', tooLarge.statusCode === 400);
  const created = await invoke(presignImageUpload, '10', { content_type: 'image/jpeg', size_bytes: jpeg.length }, mayClientUpload);
  const upload = created.body?.upload;
  ok('owner gets a short-lived, size-bound R2 PUT URL', created.statusCode === 200 && upload?.url?.includes('X-Amz-Signature=') && upload?.url?.includes('content-length%3B') && upload?.headers?.['Content-Type'] === 'image/jpeg' && !upload?.headers?.['Content-Length']);

  objects.set(upload.key, { bytes: jpeg, type: 'image/jpeg' });
  const saved = await invoke(commitImageUpload, '10', { key: upload.key }, mayClientUpload);
  ok('valid image is verified in R2 and saved to the listing', saved.statusCode === 201 && saved.body?.image?.url === `https://images.example.test/${upload.key}` && images.length === 1);
  const duplicate = await invoke(commitImageUpload, '10', { key: upload.key }, mayClientUpload);
  ok('a committed upload cannot be registered twice', duplicate.statusCode === 400 && objects.has(upload.key));

  const invalidUpload = await invoke(presignImageUpload, '10', { content_type: 'image/webp', size_bytes: 4 }, mayClientUpload);
  objects.set(invalidUpload.body.upload.key, { bytes: Buffer.from('<bad'), type: 'image/webp' });
  const invalid = await invoke(commitImageUpload, '10', { key: invalidUpload.body.upload.key }, mayClientUpload);
  ok('bad image bytes are rejected and removed from R2', invalid.statusCode === 400 && deleted.includes(invalidUpload.body.upload.key) && !objects.has(invalidUpload.body.upload.key));

  const proxied = await invoke(handleImageUpload, '10', jpeg, mayClientUpload, { headers: { 'content-type': 'image/jpeg' } });
  ok('API image upload stores and registers a photo without browser-to-R2 CORS', proxied.statusCode === 201 && proxied.body?.image?.url?.startsWith('https://images.example.test/properties/10/') && images.length === 2);

  const pending = await invoke(presignImageUpload, '10', { content_type: 'image/jpeg', size_bytes: jpeg.length }, mayClientUpload);
  objects.set(pending.body.upload.key, { bytes: jpeg, type: 'image/jpeg' });
  while (images.filter((i) => String(i.property_id) === '10').length < 12) {
    images.push({ id: nextId++, property_id: '10', object_key: `existing-${nextId}`, sort_order: nextId });
  }
  const full = await invoke(commitImageUpload, '10', { key: pending.body.upload.key }, mayClientUpload);
  ok('concurrent uploads cannot exceed the 12-image limit', full.statusCode === 400 && deleted.includes(pending.body.upload.key) && !objects.has(pending.body.upload.key));

  console.log(`\n${passed} passed, ${failed} failed`);
  process.exit(failed ? 1 : 0);
})().catch((error) => { console.error(error); process.exit(1); });
