/*
 * Copyright (c) 2026 PropertyBricks. All Rights Reserved.
 * Proprietary software of Tanmay Nirgude and Sahil Somani. Copying, modification,
 * redistribution, sublicensing or commercial use without written permission is
 * prohibited. See the LICENSE file in the project root.
 */
// Task 13 helper: what does a first-time visitor download, and is the 360° code kept out of it?
//   npm run build && npm run bundle-report
// Reads dist/index.html, adds up the files the page loads up front (entry script, preloaded chunks, stylesheets), and FAILS (exit 1)
// if any of them contains Pannellum or the tour components. Also lists the lazy chunks that do, so you can see they are separate.
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const dist = join(dirname(fileURLToPath(import.meta.url)), '..', 'dist');
if (!existsSync(join(dist, 'index.html'))) { console.error('dist/index.html not found. Run "npm run build" first.'); process.exit(2); }
const html = readFileSync(join(dist, 'index.html'), 'utf8');
const initial = [...new Set([...html.matchAll(/(?:src|href)="\/(assets\/[^"]+\.(?:js|css))"/g)].map((m) => m[1]))];
const size = (f) => { const b = readFileSync(join(dist, f)); return { raw: b.length, gz: gzipSync(b, { level: 9 }).length, text: f.endsWith('.js') ? b.toString('utf8') : '' }; };
const MARK = /pannellum|pnlm-/i; // the viewer library and its CSS class prefix (component names get minified, the library does not)
const kb = (n) => (n / 1024).toFixed(1).padStart(8) + ' kB';

let totalRaw = 0, totalGz = 0, leaked = [];
console.log('Loaded up front (every visitor):');
for (const f of initial) { const s = size(f); totalRaw += s.raw; totalGz += s.gz; if (MARK.test(s.text)) leaked.push(f); console.log(`  ${f.padEnd(46)} ${kb(s.raw)} raw ${kb(s.gz)} gzip`); }
console.log(`  ${'TOTAL'.padEnd(46)} ${kb(totalRaw)} raw ${kb(totalGz)} gzip   (${totalRaw} / ${totalGz} bytes)`);

const lazy = readdirSync(join(dist, 'assets')).map((f) => `assets/${f}`).filter((f) => !initial.includes(f) && /\.(js|css)$/.test(f));
console.log('\nLazy chunks that hold the 360° code (downloaded only when a tour is opened or edited):');
let found = 0;
for (const f of lazy) { const s = size(f); if (f.endsWith('.js') ? MARK.test(s.text) : MARK.test(readFileSync(join(dist, f), 'utf8'))) { found++; console.log(`  ${f.padEnd(46)} ${kb(s.raw)} raw ${kb(s.gz)} gzip`); } }
if (!found) console.log('  (none found, is the tour code part of this build?)');

if (leaked.length) { console.error(`\nFAIL: 360° code is inside the up-front bundle: ${leaked.join(', ')}`); process.exit(1); }
console.log('\nOK: no Pannellum / tour code in the up-front bundle.');
