/*
 * Copyright (c) 2026 PropertyBricks. All Rights Reserved.
 * Proprietary software of Tanmay Nirgude and Sahil Somani. Copying, modification,
 * redistribution, sublicensing or commercial use without written permission is
 * prohibited. See the LICENSE file in the project root.
 */
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// Core libraries that every visitor needs are split into their own files. Their names stay the same between deploys, so returning
// visitors keep them in the browser cache and only re-download the (small) app code that changed.
// MUI is deliberately NOT grouped into one chunk: that would force every MUI component used anywhere (tables, autocomplete, dialogs...)
// into the first download. Rollup instead keeps each MUI component with the lazy page that uses it.
const vendorChunk = (id) => {
  if (!id.includes('node_modules')) return undefined;
  if (/node_modules\/(react|react-dom|react-router|react-router-dom|@remix-run|scheduler)\//.test(id)) return 'vendor-react';
  if (/node_modules\/(axios|follow-redirects|form-data)\//.test(id)) return 'vendor-http';
  return undefined;
};

export default defineConfig(({ mode }) => ({
  plugins: [react()],
  build: {
    target: 'es2020',            // modern syntax: smaller output, no unneeded transpiling
    cssCodeSplit: true,          // each lazy page ships only its own CSS
    sourcemap: false,
    reportCompressedSize: true,
    chunkSizeWarningLimit: 600,
    rollupOptions: { output: { manualChunks: vendorChunk } },
  },
  // Production builds drop debugger statements and noisy console output (console.error / warn are kept).
  esbuild: mode === 'production' ? { drop: ['debugger'], pure: ['console.log', 'console.debug', 'console.info'], legalComments: 'none' } : {},
}));
