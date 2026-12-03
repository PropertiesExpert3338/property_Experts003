/*
 * Copyright (c) 2026 PropertyBricks. All Rights Reserved.
 * Proprietary software of Tanmay Nirgude and Sahil Somani. Copying, modification,
 * redistribution, sublicensing or commercial use without written permission is
 * prohibited. See the LICENSE file in the project root.
 */
const jwt = require('jsonwebtoken');
const db = require('../config/db');
const { secret, expiresIn } = require('../config/auth');
const { can } = require('../config/permissions');

const sign = (user) => jwt.sign({ sub: String(user.id) }, secret, { expiresIn, algorithm: 'HS256' });

const bearer = (req) => {
  const [scheme, token] = (req.headers.authorization || '').split(' ');
  return scheme === 'Bearer' && token ? token : null;
};

const isDatabaseUnavailable = (e) => /timeout|ECONNREFUSED|ENOTFOUND|ECONNRESET|57P0[123]/i.test(
  `${e?.code || ''} ${e?.message || ''} ${e?.cause?.code || ''} ${e?.cause?.message || ''}`
);

const databaseUnavailable = (res) => res.status(503).json({
  error: 'Database temporarily unavailable. Please try again shortly.'
});

// Always re-reads the user from the database, so a deleted account or a changed role
// takes effect immediately instead of waiting for the token to expire.
async function load(req) {
  const token = bearer(req);
  if (!token) return null;
  let payload;
  try { payload = jwt.verify(token, secret, { algorithms: ['HS256'] }); } catch { return null; }
  if (!/^\d+$/.test(String(payload.sub))) return null;
  const r = await db.query({
    text: 'SELECT id, name, email, role, phone, permissions, see_all, active, password_changed_at FROM users WHERE id = $1',
    values: [payload.sub],
    query_timeout: 20000
  });
  const u = r.rows[0];
  if (!u || u.active === false) return null; // deactivated accounts are signed out immediately
  // A token issued before the last password reset is no longer valid (so resetting a password also signs out whoever held the old one).
  if (u.password_changed_at && payload.iat && payload.iat < Math.floor(new Date(u.password_changed_at).getTime() / 1000)) return null;
  return u;
}

// Attaches req.user when a valid token is present; never rejects.
const optionalAuth = async (req, _res, next) => {
  try {
    req.user = await load(req);
    next();
  } catch (e) {
    if (isDatabaseUnavailable(e)) {
      req.user = null;
      return next();
    }
    next(e);
  }
};

const requireAuth = async (req, res, next) => {
  try {
    const u = await load(req);
    if (!u) return res.status(401).json({ error: 'Please sign in to continue.' });
    req.user = u; next();
  } catch (e) {
    if (isDatabaseUnavailable(e)) return databaseUnavailable(res);
    next(e);
  }
};

const requireAdmin = async (req, res, next) => {
  try {
    const u = await load(req);
    if (!u) return res.status(401).json({ error: 'Please sign in to continue.' });
    if (u.role !== 'admin') return res.status(403).json({ error: 'Only an administrator can do this.' });
    req.user = u; next();
  } catch (e) {
    if (isDatabaseUnavailable(e)) return databaseUnavailable(res);
    next(e);
  }
};

// Admins and CRM staff. Staff can work the CRM but nothing else in the admin area.
const requireCrm = async (req, res, next) => {
  try {
    const u = await load(req);
    if (!u) return res.status(401).json({ error: 'Please sign in to continue.' });
    if (u.role !== 'admin' && u.role !== 'staff') return res.status(403).json({ error: 'You do not have access to the CRM.' });
    req.user = u; next();
  } catch (e) {
    if (isDatabaseUnavailable(e)) return databaseUnavailable(res);
    next(e);
  }
};

// Staff need the specific checkbox ticked for this module and action. Administrators always pass.
const requirePerm = (module, action = 'view') => async (req, res, next) => {
  try {
    const u = await load(req);
    if (!u) return res.status(401).json({ error: 'Please sign in to continue.' });
    if (!can(u, module, action)) return res.status(403).json({ error: 'You do not have permission to do this.' });
    req.user = u; next();
  } catch (e) {
    if (isDatabaseUnavailable(e)) return databaseUnavailable(res);
    next(e);
  }
};

const requireAnyPerm = (permissions) => async (req, res, next) => {
  try {
    const u = await load(req);
    if (!u) return res.status(401).json({ error: 'Please sign in to continue.' });
    if (!permissions.some(([module, action]) => can(u, module, action))) return res.status(403).json({ error: 'You do not have permission to do this.' });
    req.user = u; next();
  } catch (e) {
    if (isDatabaseUnavailable(e)) return databaseUnavailable(res);
    next(e);
  }
};

// null = may see every record (administrators and "see all" staff); otherwise the staff member's own id.
const scopeId = (user) => (user.role === 'admin' || user.see_all ? null : String(user.id));

module.exports = { sign, optionalAuth, requireAuth, requireAdmin, requireCrm, requirePerm, requireAnyPerm, scopeId };
