/*
 * Copyright (c) 2026 PropertyBricks. All Rights Reserved.
 * Proprietary software of Tanmay Nirgude and Sahil Somani. Copying, modification,
 * redistribution, sublicensing or commercial use without written permission is
 * prohibited. See the LICENSE file in the project root.
 */
const router = require('express').Router();
const db = require('../config/db');
const { requirePerm } = require('../middleware/auth');
// Only used by the admin area; the public site reads photos together with each property. It used to be open to everyone.
router.get('/', requirePerm('properties', 'view'), async (req, res, next) => {
  try {
    const r = await db.query('SELECT id,property_id,file_name,file_type,mime_type,file_size,file_url,alt_text FROM media_files ORDER BY created_at DESC LIMIT 200');
    res.json({ data: r.rows });
  } catch (e) { next(e); }
});
module.exports = router;
