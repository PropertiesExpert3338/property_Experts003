/*
 * Copyright (c) 2026 PropertyBricks. All Rights Reserved.
 * Proprietary software of Tanmay Nirgude and Sahil Somani. Copying, modification,
 * redistribution, sublicensing or commercial use without written permission is
 * prohibited. See the LICENSE file in the project root.
 */
// `npm run jobs -- followups|visits|digest|all`: run the scheduled emails once (for an external cron such as Render Cron Jobs).
require('dotenv').config();
const db = require('../src/config/db');
const jobs = require('../src/services/jobs');
jobs.run(process.argv[2] || 'all')
  .then((r) => console.log(JSON.stringify(r, null, 2)))
  .catch((e) => { console.error(e.message); process.exitCode = 1; })
  .finally(() => db.end());
