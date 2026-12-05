/*
 * Copyright (c) 2026 PropertyBricks. All Rights Reserved.
 * Proprietary software of Tanmay Nirgude and Sahil Somani. Copying, modification,
 * redistribution, sublicensing or commercial use without written permission is
 * prohibited. See the LICENSE file in the project root.
 */
// The heavy part of panorama preparation (decode, shrink, re-encode). It runs inside a Web Worker (panoramaPrep.worker.js),
// so the page never freezes; panoramaPrep.js falls back to running it on the page only where workers cannot do it.
// Safari cannot encode WebP from a canvas (it silently returns PNG), so the result is checked and JPEG is used instead.
const canvasFor = (w, h) => (typeof OffscreenCanvas !== 'undefined' ? new OffscreenCanvas(w, h) : Object.assign(document.createElement('canvas'), { width: w, height: h }));
const toBlob = (canvas, type, quality) => (canvas.convertToBlob ? canvas.convertToBlob({ type, quality }) : new Promise((res) => canvas.toBlob(res, type, quality)));

// Encodes as WebP; when the browser cannot, as JPEG. Returns a Blob whose .type is what was really produced.
async function encode(canvas, quality) {
  let blob = await toBlob(canvas, 'image/webp', quality);
  if (!blob || blob.type !== 'image/webp') blob = await toBlob(canvas, 'image/jpeg', Math.min(quality + 0.05, 0.9));
  if (!blob) throw new Error('This browser could not prepare the picture. Try a recent Chrome, Edge, Firefox or Safari.');
  return blob;
}

// plan = { full: {width, height, quality, maxBytes}, thumb: {width, height, quality} }
export async function renderPanorama(file, plan, onStep = () => {}) {
  onStep('decode');
  // Asking the browser to decode straight to the smaller size keeps memory low (an 8000x4000 photo is 128 MB when fully decoded).
  let bitmap;
  try { bitmap = await createImageBitmap(file, { resizeWidth: plan.full.width, resizeHeight: plan.full.height, resizeQuality: 'high' }); }
  catch { bitmap = await createImageBitmap(file); }
  try {
    onStep('resize');
    const draw = (w, h) => { const c = canvasFor(w, h); const g = c.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(bitmap, 0, 0, w, h); return c; };
    const fullCanvas = draw(plan.full.width, plan.full.height);
    onStep('encode');
    let quality = plan.full.quality, full = await encode(fullCanvas, quality);
    while (full.size > plan.full.maxBytes && quality > 0.5) { quality -= 0.1; full = await encode(fullCanvas, quality); } // only for unusually detailed photos
    if (full.size > plan.full.maxBytes) throw new Error('This picture is still too large after shrinking. Please use a smaller photo.');
    onStep('thumb');
    const thumb = await encode(draw(plan.thumb.width, plan.thumb.height), plan.thumb.quality);
    return { full, thumb };
  } finally { bitmap.close?.(); }
}
