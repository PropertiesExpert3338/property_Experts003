/*
 * Copyright (c) 2026 PropertyBricks. All Rights Reserved.
 * Proprietary software of Tanmay Nirgude and Sahil Somani. Copying, modification,
 * redistribution, sublicensing or commercial use without written permission is
 * prohibited. See the LICENSE file in the project root.
 */
// Gets a 360° photo ready BEFORE it is uploaded, so uploads are small and the server never has to touch a picture:
//   1. reads the picture's size from the first bytes of the file (the browser decodes it only if that fails) and refuses anything that is not
//      a wide panorama (2:1 full 360° or a wider phone Panorama shot) with a clear message;
//   2. shrinks it to at most 3072 x 1536 (sharp on every phone and laptop, but a much faster download and GPU upload than 4096) and re-encodes it as WebP (~80%), plus a 512 x 256 preview, inside a Web Worker;
//   3. reports progress and can be cancelled; calling it again is the "retry".
// Limits match the server (routes/panoramas.js): 1024 to 4096 wide, 1.94:1 up to 12:1, 8 MB at most, preview 300 KB at most.
import { renderPanorama } from './panoramaCodec.js';

// A full 360° photo is 2:1. Phone "Panorama" shots (iPhone, Samsung...) are wider than that (about 2.5:1 to 10:1) because they
// cover less than 360°; those are accepted too and shown as a partial panorama (see lib/panoramaFov.js).
export const LIMITS = { maxWidth: 3072, maxWidthWide: 4096, maxHeight: 1536, minWidth: 1024, ratio: 2, minRatio: 1.94, maxRatio: 12, maxBytes: 8 * 1024 * 1024, maxInputBytes: 60 * 1024 * 1024, quality: 0.8, thumb: { width: 512, quality: 0.7 } };
export const RATIO_MESSAGE = 'This looks like a normal photo, not a wide panorama. Take it with your camera’s Panorama mode (or pick a 360° picture that is at least twice as wide as it is tall).';
const ACCEPT = ['image/jpeg', 'image/png', 'image/webp'];

// Pixel size from the file header: PNG, JPEG (any frame type) and WebP. Returns { width, height } or null.
export function readImageSize(bytes) {
  const b = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  const u16be = (i) => (b[i] << 8) | b[i + 1], u32be = (i) => ((b[i] << 24) | (b[i + 1] << 16) | (b[i + 2] << 8) | b[i + 3]) >>> 0;
  const ascii = (i, n) => String.fromCharCode(...b.subarray(i, i + n));
  if (b.length >= 24 && b[0] === 0x89 && ascii(1, 3) === 'PNG') return { width: u32be(16), height: u32be(20) };
  if (b.length >= 4 && b[0] === 0xff && b[1] === 0xd8) {
    let i = 2;
    while (i + 9 < b.length) {
      if (b[i] !== 0xff) return null;
      while (b[i + 1] === 0xff) i++;
      const m = b[i + 1];
      if (m === 0xd8 || m === 0x01 || (m >= 0xd0 && m <= 0xd7)) { i += 2; continue; }
      if (m === 0xd9 || m === 0xda) return null;
      if (m >= 0xc0 && m <= 0xcf && m !== 0xc4 && m !== 0xc8 && m !== 0xcc) return { height: u16be(i + 5), width: u16be(i + 7) };
      i += 2 + u16be(i + 2);
    }
    return null;
  }
  if (b.length >= 30 && ascii(0, 4) === 'RIFF' && ascii(8, 4) === 'WEBP') {
    const kind = ascii(12, 4);
    if (kind === 'VP8X') return { width: 1 + (b[24] | (b[25] << 8) | (b[26] << 16)), height: 1 + (b[27] | (b[28] << 8) | (b[29] << 16)) };
    if (kind === 'VP8 ') return { width: (b[26] | (b[27] << 8)) & 0x3fff, height: (b[28] | (b[29] << 8)) & 0x3fff };
    if (kind === 'VP8L') return { width: 1 + (b[21] | ((b[22] & 0x3f) << 8)), height: 1 + ((b[22] >> 6) | (b[23] << 2) | ((b[24] & 0x0f) << 10)) };
  }
  return null;
}

export const isPanoramaShape = (w, h) => w > 0 && h > 0 && w / h >= LIMITS.minRatio && w / h <= LIMITS.maxRatio;

// Target size: never enlarged, same shape as the original. Full 360° pictures stop at 3072 wide, wide phone panoramas at 4096.
export function fitSize(w, h) {
  const cap = w / h > LIMITS.ratio * 1.03 ? LIMITS.maxWidthWide : LIMITS.maxWidth;
  const s = Math.min(1, cap / w, LIMITS.maxHeight / h);
  return { width: Math.max(1, Math.round(w * s)), height: Math.max(1, Math.round(h * s)) };
}

// Size of a picture whose header could not be read (unusual JPEG, HEIC on Safari...): let the browser decode it once.
async function decodeSize(file) {
  if (typeof createImageBitmap === 'undefined') return null;
  try { const b = await createImageBitmap(file); const size = { width: b.width, height: b.height }; b.close?.(); return size; } catch { return null; }
}

// Everything that can be checked cheaply. Returns { ok:true, width, height } or { ok:false, message }.
export async function inspectFile(file) {
  if (!file) return { ok: false, message: 'Choose a JPEG, PNG or WebP picture.' };
  const typeOk = ACCEPT.includes(file.type) || /^image\/(heic|heif)$/i.test(file.type) || (!file.type && /\.(jpe?g|png|webp|heic|heif)$/i.test(file.name || ''));
  if (!typeOk) return { ok: false, message: 'Choose a JPEG, PNG or WebP picture.' };
  if (file.size > LIMITS.maxInputBytes) return { ok: false, message: `This file is ${(file.size / 1048576).toFixed(0)} MB. Please choose a picture under ${LIMITS.maxInputBytes / 1048576} MB.` };
  let size = readImageSize(new Uint8Array(await file.slice(0, 262144).arrayBuffer()));
  // The header can say "tall" while the phone shows it wide (EXIF rotation), or it may not be readable at all: ask the browser.
  if (!size || !isPanoramaShape(size.width, size.height)) size = (await decodeSize(file)) || size;
  if (!size) return { ok: false, message: 'Could not read this picture. Try exporting it again as a JPEG.' };
  if (!isPanoramaShape(size.width, size.height)) return { ok: false, message: `${RATIO_MESSAGE} This one is ${size.width} × ${size.height}.` };
  if (size.width < LIMITS.minWidth) return { ok: false, message: `This picture is only ${size.width} pixels wide. Use one at least ${LIMITS.minWidth} wide so the room looks sharp.` };
  return { ok: true, ...size };
}

const workerOk = () => typeof Worker !== 'undefined' && typeof OffscreenCanvas !== 'undefined' && typeof createImageBitmap !== 'undefined';
const STEPS = { check: 5, decode: 20, resize: 45, encode: 70, thumb: 90 };

// file -> { full: Blob, thumb: Blob, width, height, original: { width, height, size } }. Throws Error(message) for the user.
// onProgress(0..100, label); signal (AbortSignal) cancels. Call again with the same file to retry.
export async function preparePanorama(file, { onProgress = () => {}, signal } = {}) {
  const aborted = () => new DOMException('Cancelled', 'AbortError');
  if (signal?.aborted) throw aborted();
  onProgress(STEPS.check, 'Checking the picture');
  const info = await inspectFile(file);
  if (!info.ok) throw new Error(info.message);
  if (signal?.aborted) throw aborted();
  const target = fitSize(info.width, info.height);
  const plan = { full: { ...target, quality: LIMITS.quality, maxBytes: LIMITS.maxBytes }, thumb: { width: LIMITS.thumb.width, height: Math.max(32, Math.round(LIMITS.thumb.width * target.height / target.width)), quality: LIMITS.thumb.quality } };
  const label = { decode: 'Opening the picture', resize: 'Shrinking it', encode: 'Compressing', thumb: 'Making the preview' };
  const step = (s) => onProgress(STEPS[s] ?? 50, label[s] || 'Working');

  let out;
  if (workerOk()) {
    out = await new Promise((resolve, reject) => {
      let worker;
      try { worker = new Worker(new URL('./panoramaPrep.worker.js', import.meta.url), { type: 'module' }); } catch (e) { return reject(e); }
      const finish = (fn, v) => { signal?.removeEventListener('abort', onAbort); worker.terminate(); fn(v); };
      const onAbort = () => finish(reject, aborted());
      signal?.addEventListener('abort', onAbort);
      worker.onmessage = ({ data }) => (data.step ? step(data.step) : data.error ? finish(reject, new Error(data.error)) : finish(resolve, data.done));
      worker.onerror = (e) => finish(reject, new Error(e.message || 'Could not prepare the picture.'));
      worker.postMessage({ file, plan });
    }).catch(async (e) => {
      if (e?.name === 'AbortError') throw e;
      return renderPanorama(file, plan, (s) => step(s)); // worker could not start: do it on the page instead
    });
  } else {
    out = await renderPanorama(file, plan, async (s) => { step(s); await new Promise((r) => setTimeout(r, 0)); }); // let the page paint between steps
  }
  if (signal?.aborted) throw aborted();
  onProgress(100, 'Ready to upload');
  return { full: out.full, thumb: out.thumb, width: target.width, height: target.height, original: { width: info.width, height: info.height, size: file.size } };
}
