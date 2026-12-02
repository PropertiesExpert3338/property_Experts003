/*
 * Copyright (c) 2026 PropertyBricks. All Rights Reserved.
 * Proprietary software of Tanmay Nirgude and Sahil Somani. Copying, modification,
 * redistribution, sublicensing or commercial use without written permission is
 * prohibited. See the LICENSE file in the project root.
 */
import { useEffect, useState } from 'react';

// Tells you when an element has scrolled near the viewport. `once` (default) stays true after the first time, which is what
// lazy sections want; `once: false` follows the element in and out of view, which is what infinite scroll wants.
// The returned ref is a callback ref, so it also works for elements that only appear later (after data has loaded);
// a plain useRef would have missed them and the observer would never have started.
export function useInView(rootMargin = '300px', { once = true } = {}) {
  const [el, setEl] = useState(null);
  const [inView, setInView] = useState(false);
  useEffect(() => {
    if (!el || (once && inView)) return undefined;
    if (typeof IntersectionObserver === 'undefined') { setInView(true); return undefined; } // very old browsers: just load
    const io = new IntersectionObserver(([e]) => { setInView(e.isIntersecting); if (e.isIntersecting && once) io.disconnect(); }, { rootMargin });
    io.observe(el);
    return () => io.disconnect();
  }, [el, rootMargin, once, inView]);
  return [setEl, inView];
}
