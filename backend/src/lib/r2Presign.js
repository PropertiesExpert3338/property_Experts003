/*
 * Copyright (c) 2026 PropertyBricks. All Rights Reserved.
 * Proprietary software of Tanmay Nirgude and Sahil Somani. Copying, modification,
 * redistribution, sublicensing or commercial use without written permission is
 * prohibited. See the LICENSE file in the project root.
 */
// Short-lived "upload here" links for Cloudflare R2 (AWS Signature V4, query-string form). The browser PUTs the file straight
// to R2, so the picture never passes through this server. Written with Node's crypto only (no extra dependency); the signing
// core is checked against the worked example in the AWS documentation in tests/panoramas.unit.test.js.
const crypto = require('crypto');

const hmac = (key, data) => crypto.createHmac('sha256', key).update(data).digest();
const sha256 = (data) => crypto.createHash('sha256').update(data).digest('hex');
const enc = (s) => encodeURIComponent(s).replace(/[!'()*]/g, (c) => '%' + c.charCodeAt(0).toString(16).toUpperCase());
const stamp = (d) => d.toISOString().replace(/[:-]|\.\d{3}/g, ''); // 20260105T101500Z

// `headers` are the extra headers the browser MUST send with the PUT (they are part of the signature).
function presignUrl({ method = 'PUT', host, path, region = 'auto', service = 's3', headers = {}, expires = 300, accessKeyId, secretAccessKey, date = new Date() }) {
  const amz = stamp(date), day = amz.slice(0, 8), scope = `${day}/${region}/${service}/aws4_request`;
  const all = { host, ...Object.fromEntries(Object.entries(headers).map(([k, v]) => [k.toLowerCase(), String(v).trim()])) };
  const names = Object.keys(all).sort();
  const query = {
    'X-Amz-Algorithm': 'AWS4-HMAC-SHA256',
    'X-Amz-Credential': `${accessKeyId}/${scope}`,
    'X-Amz-Date': amz,
    'X-Amz-Expires': String(expires),
    'X-Amz-SignedHeaders': names.join(';'),
  };
  const canonicalQuery = Object.keys(query).sort().map((k) => `${enc(k)}=${enc(query[k])}`).join('&');
  const canonicalPath = path.split('/').map(enc).join('/');
  const canonical = [method, canonicalPath, canonicalQuery, names.map((n) => `${n}:${all[n]}\n`).join(''), names.join(';'), 'UNSIGNED-PAYLOAD'].join('\n');
  const toSign = ['AWS4-HMAC-SHA256', amz, scope, sha256(canonical)].join('\n');
  const key = hmac(hmac(hmac(hmac(`AWS4${secretAccessKey}`, day), region), service), 'aws4_request');
  const signature = crypto.createHmac('sha256', key).update(toSign).digest('hex');
  return `https://${host}${canonicalPath}?${canonicalQuery}&X-Amz-Signature=${signature}`;
}

const CACHE_CONTROL = 'public, max-age=31536000, immutable'; // keys are random and never reused, so browsers and the CDN may keep them forever

// Upload link for one object in the configured R2 bucket. Returns { url, headers } or null when R2 is not configured.
function presignPut({ key, contentType, contentLength, expires = 300, date }) {
  const { R2_ACCOUNT_ID: account, R2_ACCESS_KEY_ID: accessKeyId, R2_SECRET_ACCESS_KEY: secretAccessKey, R2_BUCKET_NAME: bucket } = process.env;
  if (!account || !accessKeyId || !secretAccessKey || !bucket) return null;
  const headers = { 'Content-Type': contentType, 'Cache-Control': CACHE_CONTROL };
  if (Number.isInteger(contentLength) && contentLength > 0) headers['Content-Length'] = String(contentLength);
  const url = presignUrl({ method: 'PUT', host: `${account}.r2.cloudflarestorage.com`, path: `/${bucket}/${key}`, headers, expires, accessKeyId, secretAccessKey, date });
  const requestHeaders = { ...headers };
  delete requestHeaders['Content-Length']; // the browser supplies this forbidden header from the actual Blob size
  return { url, headers: requestHeaders };
}

module.exports = { presignUrl, presignPut, CACHE_CONTROL };
