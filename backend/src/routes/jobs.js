/*
 * Copyright (c) 2026 PropertyBricks. All Rights Reserved.
 * Proprietary software of Tanmay Nirgude and Sahil Somani. Copying, modification,
 * redistribution, sublicensing or commercial use without written permission is
 * prohibited. See the LICENSE file in the project root.
 */
const router = require('express').Router();
const crypto = require('crypto');
const { requireAdmin } = require('../middleware/auth');
const jobs = require('../services/jobs');

// Run a scheduled email job right now: `POST /api/jobs/run/followups|visits|digest|all`.
// Allowed for a signed-in administrator, or for an external scheduler / uptime pinger that sends the CRON_SECRET header.
const secretOk = (req) => {
  const want = process.env.CRON_SECRET; const got = String(req.headers['x-cron-secret'] || '');
  if (!want || want.length < 16 || got.length !== want.length) return false;
  return crypto.timingSafeEqual(Buffer.from(got), Buffer.from(want));
};

router.post('/run/:name', (req, res, next) => (secretOk(req) ? next() : requireAdmin(req, res, next)), async (req, res, next) => {
  try { res.json({ ok: true, result: await jobs.run(req.params.name) }); }
  catch (e) { if (e.status) return res.status(e.status).json({ error: e.message }); next(e); }
});

module.exports = router;
