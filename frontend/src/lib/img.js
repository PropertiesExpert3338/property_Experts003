/*
 * Copyright (c) 2026 PropertyBricks. All Rights Reserved.
 * Proprietary software of Tanmay Nirgude and Sahil Somani. Copying, modification,
 * redistribution, sublicensing or commercial use without written permission is
 * prohibited. See the LICENSE file in the project root.
 */
// Responsive images. Unsplash links can be resized on the fly, so a phone downloads a 480 px photo instead of a 1200 px one.
// Pexels links resize the same way. Any other host (for example your own storage) is returned unchanged, because it cannot be resized by changing the link.
const UNSPLASH = 'images.unsplash.com';
const PEXELS = 'images.pexels.com'; // also resizes from the link (?w=)

function resized(url, w, q = 70) {
  try {
    const u = new URL(url);
    if (u.hostname === PEXELS) { u.searchParams.set('auto', 'compress'); u.searchParams.set('cs', 'tinysrgb'); u.searchParams.set('w', String(w)); return u.toString(); }
    if (u.hostname !== UNSPLASH) return url;
    u.searchParams.set('w', String(w)); u.searchParams.set('q', String(q));
    u.searchParams.set('auto', 'format'); u.searchParams.set('fit', 'crop'); // auto=format serves WebP/AVIF when the browser supports it
    return u.toString();
  } catch { return url; }
}

export const imgSrc = (url, w = 800) => resized(url, w);
export function imgSrcSet(url, widths = [480, 800, 1200]) {
  try { const h = new URL(url).hostname; if (h !== UNSPLASH && h !== PEXELS) return undefined; } catch { return undefined; }
  return widths.map((w) => `${resized(url, w)} ${w}w`).join(', ');
}
