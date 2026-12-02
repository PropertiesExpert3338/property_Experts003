/*
 * Copyright (c) 2026 PropertyBricks. All Rights Reserved.
 * Proprietary software of Tanmay Nirgude and Sahil Somani. Copying, modification,
 * redistribution, sublicensing or commercial use without written permission is
 * prohibited. See the LICENSE file in the project root.
 */
require('dotenv').config();
const fs = require('fs'); const path = require('path'); const db = require('../src/config/db');
(async () => {
  try {
    const dir = path.join(__dirname, '../migrations');
    const files = fs.readdirSync(dir).filter((f) => f.endsWith('.sql')).sort();
    for (const f of files) {
      await db.query(fs.readFileSync(path.join(dir, f), 'utf8'));
      console.log('Applied', f);
    }
    console.log('Migration complete');
  } catch (e) { console.error(e); process.exitCode = 1; } finally { await db.end(); }
})();
