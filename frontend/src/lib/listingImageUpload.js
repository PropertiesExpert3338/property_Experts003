/*
 * Copyright (c) 2026 PropertyBricks. All Rights Reserved.
 * Proprietary software of Tanmay Nirgude and Sahil Somani. Copying, modification,
 * redistribution, sublicensing or commercial use without written permission is
 * prohibited. See the LICENSE file in the project root.
 */
const MAX_UPLOAD_BYTES = 4 * 1024 * 1024;
const MAX_EDGE = 1920;
const CONCURRENCY = 2;

const canvasBlob = (canvas, type, quality) => new Promise((resolve) => canvas.toBlob(resolve, type, quality));

export async function prepareListingImage(file) {
  if (file.size <= 500 * 1024) return file;
  if (typeof createImageBitmap !== 'function') {
    if (file.size > MAX_UPLOAD_BYTES) throw new Error('This browser cannot optimize large photos. Please use a recent browser or choose a smaller image.');
    return file;
  }
  let bitmap;
  try { bitmap = await createImageBitmap(file); }
  catch {
    if (file.size > MAX_UPLOAD_BYTES) throw new Error('Could not optimize this large photo. Please choose another image.');
    return file;
  }
  try {
    const scale = Math.min(1, MAX_EDGE / Math.max(bitmap.width, bitmap.height));
    if (scale === 1 && file.size <= 900 * 1024) return file;

    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(bitmap.width * scale));
    canvas.height = Math.max(1, Math.round(bitmap.height * scale));
    const context = canvas.getContext('2d');
    if (!context) throw new Error('Could not prepare this image. Please try another photo.');
    context.fillStyle = '#fff';
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.imageSmoothingQuality = 'high';
    context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);

    let quality = 0.82;
    let blob = await canvasBlob(canvas, 'image/webp', quality);
    if (!blob) throw new Error('Could not prepare this image. Please try another photo.');
    if (blob.type !== 'image/webp') blob = await canvasBlob(canvas, 'image/jpeg', quality);
    if (!blob) throw new Error('Could not prepare this image. Please try another photo.');
    while (blob.size > MAX_UPLOAD_BYTES && quality > 0.52) {
      quality -= 0.1;
      blob = await canvasBlob(canvas, blob.type, quality);
      if (!blob) throw new Error('Could not prepare this image. Please try another photo.');
    }
    if (blob.size > MAX_UPLOAD_BYTES) throw new Error('This photo is still too large after compression. Please choose another image.');
    if (blob.size >= file.size && scale === 1) return file;

    const extension = blob.type === 'image/webp' ? 'webp' : 'jpg';
    const baseName = file.name.replace(/\.[^.]+$/, '');
    return new File([blob], `${baseName}.${extension}`, { type: blob.type, lastModified: Date.now() });
  } finally {
    bitmap.close?.();
  }
}

export async function uploadWithConcurrency(files, upload, limit = CONCURRENCY) {
  let next = 0;
  const errors = [];
  const worker = async () => {
    while (next < files.length) {
      const file = files[next++];
      try { await upload(file); } catch (error) { errors.push(error); }
    }
  };
  await Promise.all(Array.from({ length: Math.min(limit, files.length) }, worker));
  if (errors.length) throw errors[0];
}
