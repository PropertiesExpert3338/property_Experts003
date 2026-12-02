/*
 * Copyright (c) 2026 PropertyBricks. All Rights Reserved.
 * Proprietary software of Tanmay Nirgude and Sahil Somani. Copying, modification,
 * redistribution, sublicensing or commercial use without written permission is
 * prohibited. See the LICENSE file in the project root.
 */
const router = require('express').Router();
const bcrypt = require('bcryptjs');
const db = require('../config/db');
const { requireAdmin } = require('../middleware/auth');
const { MODULES, sanitize } = require('../config/permissions');
const { suggestEmail } = require('../lib/emailCheck');

router.use(requireAdmin); // only administrators manage staff

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const PHONE = /^\+?[0-9][0-9\s-]{6,17}$/;
const isId = (v) => /^\d{1,15}$/.test(String(v));
const COLS = 'id,name,email,phone,role,permissions,see_all,active,created_at';
const row = (u) => ({ ...u, id: Number(u.id) });

function cleanProfile(b, { partial = false } = {}) {
  const out = {};
  if (!partial || b.name !== undefined) {
    out.name = String(b.name || '').trim();
    if (!out.name || out.name.length > 100) throw Object.assign(new Error('Enter the staff member’s name (up to 100 characters).'), { status: 400 });
  }
  if (!partial || b.phone !== undefined) {
    const phone = String(b.phone || '').trim();
    if (phone && !PHONE.test(phone)) throw Object.assign(new Error('Enter a valid phone number.'), { status: 400 });
    out.phone = phone || null;
  }
  return out;
}
const h = (fn) => (req, res, next) => fn(req, res).catch((e) => (e.status ? res.status(e.status).json({ error: e.message }) : next(e)));
const bad = (status, message) => { throw Object.assign(new Error(message), { status }); };
const checkPassword = (p) => {
  if (String(p || '').length < 8) bad(400, 'Password must be at least 8 characters.');
  if (Buffer.byteLength(String(p)) > 72) bad(400, 'Password is too long (72 characters maximum).');
};

// Module list for the permissions table.
router.get('/catalog', (_req, res) => res.json({ modules: MODULES }));

// Staff and administrators (customers who merely registered on the website are not listed).
router.get('/', h(async (_req, res) => {
  const r = await db.query(`SELECT ${COLS} FROM users WHERE role IN ('admin','staff') ORDER BY (role='admin') DESC, active DESC, created_at DESC LIMIT 500`);
  res.json({ data: r.rows.map(row) });
}));

// People a customer can be assigned to.
router.get('/assignable', h(async (_req, res) => {
  const r = await db.query(`SELECT id,name,role FROM users WHERE role IN ('admin','staff') AND active ORDER BY name`);
  res.json({ data: r.rows.map(row) });
}));

// Add staff manually. If the email already has a website account it is upgraded to staff (its password stays).
router.post('/', h(async (req, res) => {
  const b = req.body || {};
  const p = cleanProfile(b);
  const email = String(b.email || '').trim().toLowerCase();
  if (!EMAIL.test(email) || email.length > 254) bad(400, 'Enter a valid email address.');
  const fix = suggestEmail(email);
  if (fix) bad(400, `That email looks mistyped. Did you mean ${fix}?`);
  const permissions = sanitize(b.permissions);
  const seeAll = b.see_all === true;
  const existing = (await db.query('SELECT id,role FROM users WHERE lower(email)=$1', [email])).rows[0];
  if (existing) {
    if (existing.role !== 'user') bad(409, 'A staff or administrator account with this email already exists.');
    let sql = `UPDATE users SET role='staff', name=$1, phone=$2, permissions=$3, see_all=$4, active=TRUE`; const v = [p.name, p.phone, JSON.stringify(permissions), seeAll];
    if (b.password) { checkPassword(b.password); v.push(await bcrypt.hash(String(b.password), 12)); sql += `, password_hash=$${v.length}, password_changed_at=NOW()`; }
    v.push(existing.id);
    const r = await db.query(`${sql} WHERE id=$${v.length} RETURNING ${COLS}`, v);
    return res.status(200).json({ ...row(r.rows[0]), promoted: true });
  }
  checkPassword(b.password);
  const hash = await bcrypt.hash(String(b.password), 12);
  const r = await db.query(`INSERT INTO users(name,email,phone,password_hash,role,permissions,see_all) VALUES($1,$2,$3,$4,'staff',$5,$6) RETURNING ${COLS}`,
    [p.name, email, p.phone, hash, JSON.stringify(permissions), seeAll]);
  res.status(201).json(row(r.rows[0]));
}));

// Edit a staff member: details, module permissions, "see all records", active/deactivated.
router.patch('/:id', h(async (req, res) => {
  if (!isId(req.params.id)) bad(404, 'User not found');
  if (String(req.user.id) === req.params.id) bad(400, 'You cannot change your own account here.');
  const b = req.body || {};
  const sets = []; const v = [];
  const add = (col, val) => { v.push(val); sets.push(`${col}=$${v.length}`); };
  if (b.name !== undefined || b.phone !== undefined) { const p = cleanProfile(b, { partial: true }); if (p.name !== undefined) add('name', p.name); if (p.phone !== undefined) add('phone', p.phone); }
  if (b.permissions !== undefined) add('permissions', JSON.stringify(sanitize(b.permissions)));
  if (b.see_all !== undefined) add('see_all', b.see_all === true);
  if (b.active !== undefined) add('active', b.active === true);
  if (!sets.length) bad(400, 'Nothing to update.');
  v.push(req.params.id);
  const r = await db.query(`UPDATE users SET ${sets.join(',')} WHERE id=$${v.length} AND role='staff' RETURNING ${COLS}`, v);
  if (!r.rowCount) bad(404, 'Staff member not found.');
  res.json(row(r.rows[0]));
}));

router.post('/:id/reset-password', h(async (req, res) => {
  if (!isId(req.params.id)) bad(404, 'User not found');
  checkPassword(req.body?.password);
  const r = await db.query(`UPDATE users SET password_hash=$1, password_changed_at=NOW() WHERE id=$2 AND role='staff' RETURNING id`, [await bcrypt.hash(String(req.body.password), 12), req.params.id]);
  if (!r.rowCount) bad(404, 'Staff member not found.');
  res.json({ ok: true });
}));

// Remove staff access (the account becomes an ordinary customer account; their records stay assigned to them until reassigned).
router.delete('/:id', h(async (req, res) => {
  if (!isId(req.params.id)) bad(404, 'User not found');
  if (String(req.user.id) === req.params.id) bad(400, 'You cannot remove your own access.');
  const r = await db.query(`UPDATE users SET role='user', permissions='{}', see_all=FALSE WHERE id=$1 AND role='staff' RETURNING id`, [req.params.id]);
  if (!r.rowCount) bad(404, 'Staff member not found.');
  res.json({ ok: true });
}));

// What this staff member has done, newest first.
router.get('/:id/activity', h(async (req, res) => {
  if (!isId(req.params.id)) bad(404, 'User not found');
  const r = await db.query(`SELECT a.id,a.action,a.entity_type,a.details,a.created_at,a.customer_id,c.name AS customer_name
    FROM crm_audit_log a LEFT JOIN customers c ON c.id=a.customer_id WHERE a.actor_id=$1 ORDER BY a.created_at DESC, a.id DESC LIMIT 100`, [req.params.id]);
  res.json({ data: r.rows });
}));

module.exports = router;
