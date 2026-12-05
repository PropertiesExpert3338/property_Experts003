/*
 * Copyright (c) 2026 PropertyBricks. All Rights Reserved.
 * Proprietary software of Tanmay Nirgude and Sahil Somani. Copying, modification,
 * redistribution, sublicensing or commercial use without written permission is
 * prohibited. See the LICENSE file in the project root.
 */
// Task 13 helper: EXPLAIN (ANALYZE) of the queries behind the PUBLIC listing pages, so the cost of the `listing_status` filter
// and of the new `has_tour` check can be compared before and after migrations 014 / 015.   npm run explain
// It only READS (EXPLAIN ANALYZE of SELECTs). Run it against a Neon branch or a copy of production, never needs write access.
require('dotenv').config();
const db = require('../src/config/db');
const { PUBLIC_COLS, IMAGES, JOIN } = require('../src/services/propertyShared');

const num = (plan, re) => Number((plan.match(re) || [])[1]);
async function explain(name, sql, params = []) {
  const rows = (await db.query(`EXPLAIN (ANALYZE, BUFFERS) ${sql}`, params)).rows.map((r) => r['QUERY PLAN']);
  const plan = rows.join('\n');
  const uses = /Index (Only )?Scan|Bitmap Index Scan/.test(plan) ? 'index' : 'seq scan';
  console.log(`\n=== ${name}\n${plan}`);
  return { name, planning_ms: num(plan, /Planning Time: ([\d.]+) ms/), execution_ms: num(plan, /Execution Time: ([\d.]+) ms/), access: uses };
}

(async () => {
  const id = (await db.query("SELECT id FROM properties WHERE listing_status='published' ORDER BY id DESC LIMIT 1")).rows[0]?.id;
  const out = [];
  // 1. the public list (what GET /properties runs): count + one page of ids, then the rows of that page
  out.push(await explain('GET /properties : count', "SELECT COUNT(*)::int AS n FROM properties p WHERE p.listing_status = 'published'"));
  out.push(await explain('GET /properties : page of ids', "SELECT p.id FROM properties p WHERE p.listing_status = 'published' ORDER BY p.featured DESC, p.created_at DESC, p.id DESC LIMIT 12 OFFSET 0"));
  if (id) {
    // 2. the public detail page, including the `has_tour` flag added for the 360° button
    out.push(await explain('GET /properties/:id (with has_tour)', `SELECT ${PUBLIC_COLS}, p.listing_status AS _status, p.created_by AS _by, EXISTS (SELECT 1 FROM panorama_scenes ps WHERE ps.property_id = p.id) AS has_tour, ${IMAGES} FROM properties p ${JOIN} WHERE p.id=$1 GROUP BY p.id`, [id]));
    out.push(await explain('GET /properties/:id (without has_tour, old shape)', `SELECT ${PUBLIC_COLS}, p.listing_status AS _status, p.created_by AS _by, ${IMAGES} FROM properties p ${JOIN} WHERE p.id=$1 GROUP BY p.id`, [id]));
    out.push(await explain('GET /properties/:id/tour (only runs after the visitor opens a tour)', 'SELECT id, name, sort_order, is_start, object_key, thumb_key, width, height, initial_yaw FROM panorama_scenes WHERE property_id=$1 ORDER BY sort_order, id', [id]));
  }
  console.log('\nSummary (copy into OPTIMIZATIONS.md):');
  console.table(out);
})().catch((e) => { console.error(e.message); process.exitCode = 1; }).finally(() => db.end());
