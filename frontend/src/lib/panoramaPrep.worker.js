/*
 * Copyright (c) 2026 PropertyBricks. All Rights Reserved.
 * Proprietary software of Tanmay Nirgude and Sahil Somani. Copying, modification,
 * redistribution, sublicensing or commercial use without written permission is
 * prohibited. See the LICENSE file in the project root.
 */
import { renderPanorama } from './panoramaCodec.js';

self.onmessage = async ({ data }) => {
  try {
    const out = await renderPanorama(data.file, data.plan, (step) => self.postMessage({ step }));
    self.postMessage({ done: out });
  } catch (e) { self.postMessage({ error: e?.message || 'Could not prepare the picture.' }); }
};
