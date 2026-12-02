/*
 * Copyright (c) 2026 PropertyBricks. All Rights Reserved.
 * Proprietary software of Tanmay Nirgude and Sahil Somani. Copying, modification,
 * redistribution, sublicensing or commercial use without written permission is
 * prohibited. See the LICENSE file in the project root.
 */
// Creates (or promotes) the administrator account. Admins can't be created through the website.
// Put ADMIN_EMAIL, ADMIN_PASSWORD (and optionally ADMIN_NAME) in backend/.env, run `npm run create-admin`,
// then delete ADMIN_PASSWORD from .env.
require('dotenv').config();
const bcrypt = require('bcryptjs');
const db = require('../src/config/db');
(async () => {
  try {
    const email = String(process.env.ADMIN_EMAIL || '').trim().toLowerCase();
    const password = String(process.env.ADMIN_PASSWORD || '');
    const name = String(process.env.ADMIN_NAME || 'Administrator').trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) throw new Error('Set ADMIN_EMAIL in backend/.env to a valid email.');
    if (password.length < 10) throw new Error('Set ADMIN_PASSWORD in backend/.env (at least 10 characters).');
    if (Buffer.byteLength(password) > 72) throw new Error('ADMIN_PASSWORD must be 72 bytes or fewer.');
    const hash = await bcrypt.hash(password, 12);
    const r = await db.query(`INSERT INTO users(name,email,password_hash,role) VALUES($1,$2,$3,'admin')
      ON CONFLICT (lower(email)) DO UPDATE SET role='admin', password_hash=EXCLUDED.password_hash RETURNING id, (xmax = 0) AS created`, [name, email, hash]);
    console.log(`${r.rows[0].created ? 'Created' : 'Updated'} admin account for ${email}.`);
    console.log('Now remove ADMIN_PASSWORD from backend/.env.');
  } catch (e) { console.error(e.message); process.exitCode = 1; } finally { await db.end(); }
})();
