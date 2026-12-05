/*
 * Copyright (c) 2026 PropertyBricks. All Rights Reserved.
 * Proprietary software of Tanmay Nirgude and Sahil Somani. Copying, modification,
 * redistribution, sublicensing or commercial use without written permission is
 * prohibited. See the LICENSE file in the project root.
 */
const router = require('express').Router();
const db = require('../config/db');
const { requireCrm, requirePerm, requireAdmin, scopeId } = require('../middleware/auth');
const { can } = require('../config/permissions');
const rateLimit = require('express-rate-limit');
const { quotePdf } = require('../services/quotePdf');
const { configured: mailReady, sendMail } = require('../services/mailer');
const templates = require('../services/emailTemplates');
const { audit } = require('../services/prospects');

router.use(requireCrm); // admins and staff only; each route below also needs its own module permission

/* ------------------------------- helpers ---------------------------------- */
class HttpError extends Error { constructor(status, message) { super(message); this.status = status; } }
const fail = (status, msg) => { throw new HttpError(status, msg); };
const h = (fn) => (req, res, next) => fn(req, res).catch((e) => (e.status ? res.status(e.status).json({ error: e.message }) : next(e)));
const isId = (v) => /^\d{1,15}$/.test(String(v));
const needId = (v, what = 'record') => { if (!isId(v)) fail(404, `${what} not found`); return v; };
const text = (v, max) => (v == null ? '' : String(v).trim());
const validDate = (s) => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s) && new Date(`${s}T00:00:00Z`).toISOString().slice(0, 10) === s;
const validTime = (s) => typeof s === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(s);
const r2 = (n) => Math.round(n * 100) / 100;
const like = (q) => `%${q.replace(/[\\%_]/g, '\\$&')}%`;
const actor = (req) => ({ id: req.user.id, name: req.user.name });
// Staff only see their own work. null = may see everything (administrators and "see all" staff).
const scope = (req) => scopeId(req.user);
const OWN = 'Record not found';
// A prospect is visible when it is assigned to you, or it is a brand-new lead nobody has claimed yet.
const prospectVisible = (u, p) => !u || String(p.assigned_to) === u || (p.assigned_to == null && p.status === 'new');
const ownsCustomer = async (c, req, customerId) => {
  const u = scope(req);
  if (u && !(await c.query('SELECT 1 FROM customers WHERE id=$1 AND assigned_to=$2', [customerId, u])).rowCount) fail(404, OWN);
};

async function tx(fn) {
  const c = await db.connect();
  try { await c.query('BEGIN'); const out = await fn(c); await c.query('COMMIT'); return out; }
  catch (e) { await c.query('ROLLBACK').catch(() => {}); throw e; }
  finally { c.release(); }
}
const pageOf = (q) => { const limit = Math.min(Math.max(parseInt(q.limit, 10) || 20, 1), 50); const page = Math.max(parseInt(q.page, 10) || 1, 1); return { limit, page, offset: (page - 1) * limit }; };

// Column lists: dates as plain strings and money as numbers, so nothing shifts with time zones or arrives as text.
const VISIT = `id, customer_id, property_id, property_title, site_location, to_char(visit_date,'YYYY-MM-DD') AS visit_date, to_char(visit_time,'HH24:MI') AS visit_time,
  to_char(actual_visit_date,'YYYY-MM-DD') AS actual_visit_date, status, feedback, notes, created_at, updated_at`;
const QUOTE = `id, customer_id, version, property_id, property_title, base_price::float8 AS base_price, additional_charges::float8 AS additional_charges, discount::float8 AS discount,
  final_quoted::float8 AS final_quoted, customer_offer::float8 AS customer_offer, negotiation_status, negotiation_notes, final_agreed_amount::float8 AS final_agreed_amount, created_at, updated_at`;
const CONV = `id, customer_id, comm_type, occurred_at, details, to_char(follow_up_date,'YYYY-MM-DD') AS follow_up_date, added_by_name, created_at`;
const NEGO = `id, quotation_id, event, negotiation_status, final_quoted::float8 AS final_quoted, customer_offer::float8 AS customer_offer, final_agreed_amount::float8 AS final_agreed_amount, notes, changed_by_name, created_at`;

const propertyTitle = async (c, id) => (id ? (await c.query('SELECT title FROM properties WHERE id=$1', [id])).rows[0]?.title ?? null : null);
const idOrNull = (v) => { if (v === '' || v == null) return null; if (!isId(v)) fail(400, 'Unknown property.'); return String(v); };

/* ------------------------- client listings (admin only) ------------------------- */

// Who listed this property, and which leads did it bring in? ADMINISTRATORS ONLY: requireAdmin is stricter than the module
// permissions, so staff get 403 even with every box ticked. The owner's private details are returned from here and nowhere
// else in the CRM, and each time they are opened a line is written to the audit log.
router.get('/client-listings/:propertyId', requireAdmin, h(async (req, res) => {
  needId(req.params.propertyId, 'Listing');
  const id = req.params.propertyId;
  const row = (await db.query(
    `SELECT p.id, p.title, p.city, p.state, p.price_label, p.property_address, p.listing_status, p.created_at,
            o.owner_name, o.owner_phone, o.owner_address, o.user_id, u.email AS account_email, (u.google_sub IS NOT NULL) AS google_account
       FROM properties p JOIN listing_owners o ON o.property_id = p.id LEFT JOIN users u ON u.id = o.user_id
      WHERE p.id = $1 AND p.listing_source = 'client'`, [id])).rows[0];
  if (!row) fail(404, 'Client listing not found');
  // One row per person who enquired about THIS property (an enquiry is the lead's own record, so this stays right even when
  // the prospect later asked about other properties). Converted = the prospect became a CRM customer.
  const leads = (await db.query(
    `SELECT pr.id AS prospect_id, pr.name, pr.phone, pr.email, pr.status, c.id AS customer_id, COUNT(e.id)::int AS enquiry_count, MAX(e.created_at) AS last_enquiry_at
       FROM enquiries e JOIN prospects pr ON pr.id = e.prospect_id LEFT JOIN customers c ON c.prospect_id = pr.id
      WHERE e.property_id = $1 GROUP BY pr.id, c.id ORDER BY MAX(e.created_at) DESC, pr.id DESC LIMIT 200`, [id])).rows;
  const counts = (await db.query(
    `SELECT COUNT(*)::int AS total, COUNT(*) FILTER (WHERE status = 'new')::int AS new, COUNT(*) FILTER (WHERE status = 'converted')::int AS converted
       FROM (SELECT pr.id, pr.status FROM enquiries e JOIN prospects pr ON pr.id = e.prospect_id WHERE e.property_id = $1 GROUP BY pr.id) t`, [id])).rows[0];
  await audit(db, actor(req), { entityType: 'client_listing', entityId: id, action: 'client_listing.owner_viewed', details: { property: row.title } });
  res.set('Cache-Control', 'private, no-store').json({
    listing: { id: row.id, title: row.title, city: row.city, state: row.state, price_label: row.price_label, property_address: row.property_address, listing_status: row.listing_status, listed_at: row.created_at },
    owner: { name: row.owner_name, phone: row.owner_phone, address: row.owner_address, account_email: row.account_email, google_account: row.google_account },
    leads, counts,
  });
}));

/* -------------------------------- prospects -------------------------------- */

router.get('/prospects', requirePerm('prospects', 'view'), h(async (req, res) => {
  const { limit, page, offset } = pageOf(req.query);
  const status = ['new', 'converted', 'all'].includes(req.query.status) ? req.query.status : 'new';
  const where = []; const vals = [];
  if (status !== 'all') { vals.push(status); where.push(`p.status=$${vals.length}`); }
  const q = text(req.query.q);
  if (q) { vals.push(like(q)); where.push(`(p.name ILIKE $${vals.length} OR p.phone ILIKE $${vals.length} OR p.email ILIKE $${vals.length})`); }
  const u = scope(req);
  if (u) { vals.push(u); where.push(`(p.assigned_to=$${vals.length} OR (p.assigned_to IS NULL AND p.status='new'))`); }
  vals.push(limit, offset);
  const r = await db.query(`SELECT p.id,p.name,p.phone,p.email,p.property_id,p.property_title,p.message,p.source,p.status,p.enquiry_count,p.last_enquiry_at,p.created_at,p.converted_at,c.id AS customer_id,au.name AS assigned_name,
      COUNT(*) OVER() AS total FROM prospects p LEFT JOIN customers c ON c.prospect_id=p.id LEFT JOIN users au ON au.id=p.assigned_to ${where.length ? 'WHERE ' + where.join(' AND ') : ''}
      ORDER BY p.last_enquiry_at DESC, p.id DESC LIMIT $${vals.length - 1} OFFSET $${vals.length}`, vals);
  const total = r.rows.length ? Number(r.rows[0].total) : 0;
  res.json({ data: r.rows.map(({ total: _t, ...row }) => row), total, page, pages: Math.max(Math.ceil(total / limit), 1) });
}));

router.get('/prospects/:id', requirePerm('prospects', 'view'), h(async (req, res) => {
  needId(req.params.id, 'Prospect');
  const p = await db.query('SELECT p.*, c.id AS customer_id FROM prospects p LEFT JOIN customers c ON c.prospect_id=p.id WHERE p.id=$1', [req.params.id]);
  if (!p.rowCount || !prospectVisible(scope(req), p.rows[0])) fail(404, 'Prospect not found');
  const e = await db.query(`SELECT e.id,e.source,e.message,e.created_at,e.property_id,pr.title AS property_title FROM enquiries e LEFT JOIN properties pr ON pr.id=e.property_id WHERE e.prospect_id=$1 ORDER BY e.created_at DESC, e.id DESC`, [req.params.id]);
  res.json({ prospect: p.rows[0], enquiries: e.rows });
}));

// Prospect -> customer. One transaction: lock the prospect, create the customer, mark the prospect converted, write the audit trail.
router.post('/prospects/:id/convert', requirePerm('prospects', 'edit'), h(async (req, res) => {
  needId(req.params.id, 'Prospect');
  const customerId = await tx(async (c) => {
    const p = (await c.query('SELECT * FROM prospects WHERE id=$1 FOR UPDATE', [req.params.id])).rows[0];
    if (!p || !prospectVisible(scope(req), p)) fail(404, 'Prospect not found');
    if (p.status === 'converted') fail(409, 'This prospect has already been converted to a customer.');
    let cust;
    try {
      cust = (await c.query(`INSERT INTO customers(prospect_id,name,phone,email,property_id,property_title,converted_by,assigned_to) VALUES($1,$2,$3,$4,$5,$6,$7,$7) RETURNING id`,
        [p.id, p.name, p.phone, p.email, p.property_id, p.property_title, req.user.id])).rows[0];
    } catch (e) { if (e.code === '23505') fail(409, 'This prospect has already been converted to a customer.'); throw e; }
    await c.query(`UPDATE prospects SET status='converted', converted_at=NOW(), assigned_to=$2 WHERE id=$1`, [p.id, req.user.id]);
    await audit(c, actor(req), { prospectId: p.id, customerId: cust.id, entityType: 'prospect', entityId: p.id, action: 'prospect.converted', details: { customer_id: Number(cust.id) } });
    await audit(c, actor(req), { prospectId: p.id, customerId: cust.id, entityType: 'customer', entityId: cust.id, action: 'customer.created', details: { stage: 'conversation' } });
    return Number(cust.id);
  });
  res.status(201).json({ ok: true, customer_id: customerId });
}));

/* -------------------------------- customers -------------------------------- */

router.get('/customers', requirePerm('customers', 'view'), h(async (req, res) => {
  const { limit, page, offset } = pageOf(req.query);
  const where = []; const vals = [];
  if (['conversation', 'visited', 'quotation'].includes(req.query.stage)) { vals.push(req.query.stage); where.push(`c.stage=$${vals.length}`); }
  const q = text(req.query.q);
  if (q) { vals.push(like(q)); where.push(`(c.name ILIKE $${vals.length} OR c.phone ILIKE $${vals.length} OR c.email ILIKE $${vals.length} OR c.property_title ILIKE $${vals.length})`); }
  const u = scope(req);
  if (u) { vals.push(u); where.push(`c.assigned_to=$${vals.length}`); }
  vals.push(limit, offset);
  const r = await db.query(`SELECT c.id,c.prospect_id,c.name,c.phone,c.email,c.property_id,c.property_title,c.stage,c.interest_level,c.converted_at,c.updated_at,c.assigned_to,au.name AS assigned_name,COUNT(*) OVER() AS total
      FROM customers c LEFT JOIN users au ON au.id=c.assigned_to ${where.length ? 'WHERE ' + where.join(' AND ') : ''} ORDER BY c.converted_at DESC, c.id DESC LIMIT $${vals.length - 1} OFFSET $${vals.length}`, vals);
  const total = r.rows.length ? Number(r.rows[0].total) : 0;
  res.json({ data: r.rows.map(({ total: _t, ...row }) => row), total, page, pages: Math.max(Math.ceil(total / limit), 1) });
}));

// Everything the customer profile needs, in one round trip.
router.get('/customers/:id', requirePerm('customers', 'view'), h(async (req, res) => {
  needId(req.params.id, 'Customer');
  const id = req.params.id;
  const u = scope(req);
  const cust = await db.query('SELECT c.*, au.name AS assigned_name FROM customers c LEFT JOIN users au ON au.id=c.assigned_to WHERE c.id=$1 AND ($2::bigint IS NULL OR c.assigned_to=$2)', [id, u]);
  if (!cust.rowCount) fail(404, 'Customer not found');
  // Sections the staff member has no "view" permission for come back empty.
  const none = Promise.resolve({ rows: [] });
  const seeConv = can(req.user, 'conversations'), seeVisits = can(req.user, 'visits'), seeQuotes = can(req.user, 'quotations');
  const [conv, visits, quotes, nego, enq, act] = await Promise.all([
    seeConv ? db.query(`SELECT ${CONV} FROM conversations WHERE customer_id=$1 ORDER BY occurred_at ASC, id ASC`, [id]) : none,
    seeVisits ? db.query(`SELECT ${VISIT} FROM site_visits WHERE customer_id=$1 ORDER BY visit_date DESC, visit_time DESC, id DESC`, [id]) : none,
    seeQuotes ? db.query(`SELECT ${QUOTE} FROM quotations WHERE customer_id=$1 ORDER BY version DESC`, [id]) : none,
    seeQuotes ? db.query(`SELECT ${NEGO} FROM negotiation_history WHERE customer_id=$1 ORDER BY created_at DESC, id DESC`, [id]) : none,
    db.query(`SELECT e.id,e.source,e.message,e.created_at,pr.title AS property_title FROM enquiries e LEFT JOIN properties pr ON pr.id=e.property_id WHERE e.prospect_id=$1 ORDER BY e.created_at DESC, e.id DESC`, [cust.rows[0].prospect_id]),
    db.query(`SELECT id,entity_type,action,details,actor_name,created_at FROM crm_audit_log WHERE customer_id=$1 OR prospect_id=$2 ORDER BY created_at DESC, id DESC LIMIT 200`, [id, cust.rows[0].prospect_id]),
  ]);
  res.json({ customer: cust.rows[0], conversations: conv.rows, visits: visits.rows, quotations: quotes.rows, negotiation: nego.rows, enquiries: enq.rows, activity: act.rows });
}));

router.patch('/customers/:id', requirePerm('customers', 'edit'), h(async (req, res) => {
  needId(req.params.id, 'Customer');
  const level = req.body.interest_level === '' || req.body.interest_level == null ? null : req.body.interest_level;
  if (level !== null && !['low', 'medium', 'high'].includes(level)) fail(400, 'Interest level must be low, medium or high.');
  const requirements = text(req.body.requirements) || null;
  if ((requirements || '').length > 3000) fail(400, 'Requirements are too long (3000 characters maximum).');
  await tx(async (c) => {
    await ownsCustomer(c, req, req.params.id);
    const r = await c.query('UPDATE customers SET interest_level=$1, requirements=$2, updated_at=NOW() WHERE id=$3 RETURNING id', [level, requirements, req.params.id]);
    if (!r.rowCount) fail(404, 'Customer not found');
    await audit(c, actor(req), { customerId: req.params.id, entityType: 'customer', entityId: req.params.id, action: 'customer.updated', details: { interest_level: level } });
  });
  res.json({ ok: true });
}));

// Administrators hand a customer (and its prospect) to another staff member.
router.patch('/customers/:id/assign', requireAdmin, h(async (req, res) => {
  needId(req.params.id, 'Customer');
  const staffId = needId(req.body?.staff_id, 'Staff member');
  await tx(async (c) => {
    const to = (await c.query(`SELECT id,name FROM users WHERE id=$1 AND role IN ('admin','staff') AND active`, [staffId])).rows[0];
    if (!to) fail(404, 'Staff member not found');
    const r = await c.query('UPDATE customers SET assigned_to=$1, updated_at=NOW() WHERE id=$2 RETURNING prospect_id', [staffId, req.params.id]);
    if (!r.rowCount) fail(404, 'Customer not found');
    await c.query('UPDATE prospects SET assigned_to=$1 WHERE id=$2', [staffId, r.rows[0].prospect_id]);
    await audit(c, actor(req), { customerId: req.params.id, entityType: 'customer', entityId: req.params.id, action: 'customer.assigned', details: { to: to.name } });
  });
  res.json({ ok: true });
}));

/* ------------------------------ stage 1: conversations --------------------- */

function parseConversation(b) {
  const type = b.comm_type;
  if (!['Call', 'WhatsApp', 'Email', 'Meeting', 'Note', 'Other'].includes(type)) fail(400, 'Choose a communication type.');
  const details = text(b.details);
  if (!details) fail(400, 'Write what was discussed.');
  if (details.length > 5000) fail(400, 'Details are too long (5000 characters maximum).');
  const when = b.occurred_at ? new Date(b.occurred_at) : new Date();
  if (Number.isNaN(when.getTime())) fail(400, 'Enter a valid date and time.');
  const follow = b.follow_up_date || null;
  if (follow && !validDate(follow)) fail(400, 'Enter a valid follow-up date.');
  return { type, details, when: when.toISOString(), follow };
}

const addConversation = (c, req, customerId, v) => c.query(
  `INSERT INTO conversations(customer_id,comm_type,occurred_at,details,follow_up_date,added_by,added_by_name) VALUES($1,$2,$3,$4,$5,$6,$7) RETURNING id`,
  [customerId, v.type, v.when, v.details, v.follow, req.user.id, req.user.name]);

router.post('/customers/:id/conversations', requirePerm('conversations', 'create'), h(async (req, res) => {
  needId(req.params.id, 'Customer');
  const v = parseConversation(req.body || {});
  const id = await tx(async (c) => {
    if (!(await c.query('SELECT 1 FROM customers WHERE id=$1 AND ($2::bigint IS NULL OR assigned_to=$2) FOR SHARE', [req.params.id, scope(req)])).rowCount) fail(404, 'Customer not found');
    const r = await addConversation(c, req, req.params.id, v);
    await audit(c, actor(req), { customerId: req.params.id, entityType: 'conversation', entityId: r.rows[0].id, action: 'conversation.added', details: { type: v.type } });
    return Number(r.rows[0].id);
  });
  res.status(201).json({ ok: true, id });
}));

/* -------------------------------- stage 2: visits -------------------------- */

async function parseVisit(c, b) {
  const propertyId = idOrNull(b.property_id);
  const site = text(b.site_location);
  if (!site) fail(400, 'Enter the site location.');
  if (site.length > 200) fail(400, 'Site location is too long.');
  if (!validDate(b.visit_date)) fail(400, 'Choose a visit date.');
  if (!validTime(b.visit_time)) fail(400, 'Choose a visit time.');
  const status = b.status || 'Scheduled';
  if (!['Scheduled', 'Completed', 'Cancelled'].includes(status)) fail(400, 'Choose a visit status.');
  let actual = b.actual_visit_date || null;
  if (actual && !validDate(actual)) fail(400, 'Enter a valid actual visit date.');
  if (status === 'Completed' && !actual) actual = b.visit_date;
  const feedback = text(b.feedback) || null, notes = text(b.notes) || null;
  if ((feedback || '').length > 3000 || (notes || '').length > 3000) fail(400, 'Feedback and notes are limited to 3000 characters.');
  const title = propertyId ? await propertyTitle(c, propertyId) : null;
  if (propertyId && !title) fail(400, 'Unknown property.');
  return { propertyId, title, site, date: b.visit_date, time: b.visit_time, actual, status, feedback, notes };
}

const insertVisit = (c, req, customerId, v) => c.query(
  `INSERT INTO site_visits(customer_id,property_id,property_title,site_location,visit_date,visit_time,actual_visit_date,status,feedback,notes,created_by) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11) RETURNING id`,
  [customerId, v.propertyId, v.title, v.site, v.date, v.time, v.actual, v.status, v.feedback, v.notes, req.user.id]);

const lockCustomer = async (c, req, id) => { const r = await c.query('SELECT * FROM customers WHERE id=$1 AND ($2::bigint IS NULL OR assigned_to=$2) FOR UPDATE', [id, scope(req)]); if (!r.rowCount) fail(404, 'Customer not found'); return r.rows[0]; };

// Conversation -> Visited. Needs at least one recorded conversation and the visit details.
router.post('/customers/:id/move-to-visited', requirePerm('visits', 'create'), h(async (req, res) => {
  needId(req.params.id, 'Customer');
  await tx(async (c) => {
    const cust = await lockCustomer(c, req, req.params.id);
    if (cust.stage !== 'conversation') fail(409, 'This customer has already moved past the Conversation stage.');
    if (!Number((await c.query('SELECT COUNT(*) AS n FROM conversations WHERE customer_id=$1', [cust.id])).rows[0].n)) fail(400, 'Record at least one conversation before moving to Visited.');
    const v = await parseVisit(c, req.body || {});
    const ins = await insertVisit(c, req, cust.id, v);
    await c.query(`UPDATE customers SET stage='visited', updated_at=NOW() WHERE id=$1`, [cust.id]);
    await audit(c, actor(req), { customerId: cust.id, entityType: 'visit', entityId: ins.rows[0].id, action: 'visit.created', details: { date: v.date, time: v.time, status: v.status } });
    await audit(c, actor(req), { customerId: cust.id, entityType: 'customer', entityId: cust.id, action: 'stage.changed', details: { from: 'conversation', to: 'visited' } });
  });
  res.status(201).json({ ok: true });
}));

router.post('/customers/:id/visits', requirePerm('visits', 'create'), h(async (req, res) => {
  needId(req.params.id, 'Customer');
  await tx(async (c) => {
    const cust = await lockCustomer(c, req, req.params.id);
    const auto = cust.stage === 'conversation';
    if (auto && !Number((await c.query('SELECT COUNT(*) AS n FROM conversations WHERE customer_id=$1', [cust.id])).rows[0].n)) fail(400, 'Record at least one conversation before scheduling a visit.');
    const v = await parseVisit(c, req.body || {});
    const ins = await insertVisit(c, req, cust.id, v);
    await audit(c, actor(req), { customerId: cust.id, entityType: 'visit', entityId: ins.rows[0].id, action: 'visit.created', details: { date: v.date, time: v.time, status: v.status } });
    // Automation: scheduling the first visit moves the customer on to Visited by itself.
    if (auto) {
      await c.query(`UPDATE customers SET stage='visited', updated_at=NOW() WHERE id=$1`, [cust.id]);
      await audit(c, actor(req), { customerId: cust.id, entityType: 'customer', entityId: cust.id, action: 'stage.changed', details: { from: 'conversation', to: 'visited', automatic: true } });
    }
  });
  res.status(201).json({ ok: true });
}));

router.patch('/visits/:id', requirePerm('visits', 'edit'), h(async (req, res) => {
  needId(req.params.id, 'Visit');
  await tx(async (c) => {
    const old = (await c.query(`SELECT ${VISIT} FROM site_visits WHERE id=$1 FOR UPDATE`, [req.params.id])).rows[0];
    if (!old) fail(404, 'Visit not found');
    await ownsCustomer(c, req, old.customer_id);
    const v = await parseVisit(c, req.body || {});
    await c.query(`UPDATE site_visits SET property_id=$1,property_title=$2,site_location=$3,visit_date=$4,visit_time=$5,actual_visit_date=$6,status=$7,feedback=$8,notes=$9,updated_at=NOW() WHERE id=$10`,
      [v.propertyId, v.title, v.site, v.date, v.time, v.actual, v.status, v.feedback, v.notes, old.id]);
    const moved = old.visit_date !== v.date || old.visit_time !== v.time;
    await audit(c, actor(req), { customerId: old.customer_id, entityType: 'visit', entityId: old.id, action: moved ? 'visit.rescheduled' : 'visit.updated',
      details: moved ? { from: `${old.visit_date} ${old.visit_time}`, to: `${v.date} ${v.time}`, status: v.status } : { status: v.status } });
  });
  res.json({ ok: true });
}));

/* ------------------------------ stage 3: quotations ------------------------ */

async function parseQuotation(c, b, fallbackTitle) {
  const money = (v, label, { required = false, positive = false } = {}) => {
    if (v === '' || v == null) { if (required) fail(400, `Enter ${label}.`); return null; }
    const n = Number(v);
    if (!Number.isFinite(n) || n < 0 || n > 1e11) fail(400, `${label[0].toUpperCase() + label.slice(1)} must be a valid amount.`);
    if (positive && n <= 0) fail(400, `${label[0].toUpperCase() + label.slice(1)} must be greater than 0.`);
    return r2(n);
  };
  const base = money(b.base_price, 'the base property value', { required: true, positive: true });
  const extra = money(b.additional_charges, 'additional charges') ?? 0;
  const disc = money(b.discount, 'the discount') ?? 0;
  const final = r2(base + extra - disc);                       // Final Quoted = Base + Additional - Discount
  if (final < 0) fail(400, 'The discount cannot be more than the base value plus additional charges.');
  const offer = money(b.customer_offer, 'the customer’s offered price');
  const status = b.negotiation_status || 'Pending';
  if (!['Pending', 'Negotiating', 'Accepted', 'Rejected'].includes(status)) fail(400, 'Choose a negotiation status.');
  let agreed = money(b.final_agreed_amount, 'the final agreed amount');
  if (status === 'Accepted' && agreed == null) fail(400, 'Enter the final agreed amount to mark this quotation as Accepted.');
  if (status !== 'Accepted') agreed = null;
  const notes = text(b.negotiation_notes) || null;
  if ((notes || '').length > 3000) fail(400, 'Negotiation notes are too long (3000 characters maximum).');
  const propertyId = idOrNull(b.property_id);
  let title = propertyId ? await propertyTitle(c, propertyId) : text(b.property_title) || fallbackTitle || '';
  if (propertyId && !title) fail(400, 'Unknown property.');
  if (!title) fail(400, 'Choose or enter the property.');
  return { propertyId, title: title.slice(0, 150), base, extra, disc, final, offer, status, agreed, notes };
}

// Automation: accepting a quotation means the customer is clearly interested.
async function markInterestIfAccepted(c, req, customerId, status) {
  if (status !== 'Accepted') return;
  const r = await c.query(`UPDATE customers SET interest_level='high', updated_at=NOW() WHERE id=$1 AND interest_level IS DISTINCT FROM 'high' RETURNING id`, [customerId]);
  if (r.rowCount) await audit(c, actor(req), { customerId, entityType: 'customer', entityId: customerId, action: 'customer.updated', details: { interest_level: 'high', automatic: true } });
}

async function logNegotiation(c, req, customerId, quotationId, event, q) {
  await c.query(`INSERT INTO negotiation_history(customer_id,quotation_id,event,negotiation_status,final_quoted,customer_offer,final_agreed_amount,notes,changed_by,changed_by_name) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)`,
    [customerId, quotationId, event, q.status, q.final, q.offer, q.agreed, q.notes, req.user.id, req.user.name]);
}

async function createQuotation(c, req, cust, body) {
  const q = await parseQuotation(c, body, cust.property_title);
  const ver = (await c.query('SELECT COALESCE(MAX(version),0)+1 AS v FROM quotations WHERE customer_id=$1', [cust.id])).rows[0].v;
  const ins = await c.query(`INSERT INTO quotations(customer_id,version,property_id,property_title,base_price,additional_charges,discount,final_quoted,customer_offer,negotiation_status,negotiation_notes,final_agreed_amount,created_by)
    VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13) RETURNING id`, [cust.id, ver, q.propertyId, q.title, q.base, q.extra, q.disc, q.final, q.offer, q.status, q.notes, q.agreed, req.user.id]);
  await logNegotiation(c, req, cust.id, ins.rows[0].id, 'created', q);
  await markInterestIfAccepted(c, req, cust.id, q.status);
  await audit(c, actor(req), { customerId: cust.id, entityType: 'quotation', entityId: ins.rows[0].id, action: 'quotation.created', details: { version: ver, final_quoted: q.final, status: q.status } });
}

// Visited -> Quotation. Needs at least one completed site visit and the quotation details.
router.post('/customers/:id/move-to-quotation', requirePerm('quotations', 'create'), h(async (req, res) => {
  needId(req.params.id, 'Customer');
  await tx(async (c) => {
    const cust = await lockCustomer(c, req, req.params.id);
    if (cust.stage === 'quotation') fail(409, 'This customer is already in the Quotation stage.');
    if (cust.stage !== 'visited') fail(409, 'Move the customer to Visited first.');
    if (!Number((await c.query(`SELECT COUNT(*) AS n FROM site_visits WHERE customer_id=$1 AND status='Completed'`, [cust.id])).rows[0].n)) fail(400, 'Mark at least one site visit as Completed before moving to Quotation.');
    await createQuotation(c, req, cust, req.body || {});
    await c.query(`UPDATE customers SET stage='quotation', updated_at=NOW() WHERE id=$1`, [cust.id]);
    await audit(c, actor(req), { customerId: cust.id, entityType: 'customer', entityId: cust.id, action: 'stage.changed', details: { from: 'visited', to: 'quotation' } });
  });
  res.status(201).json({ ok: true });
}));

// A new revision of the quotation. Earlier ones are kept untouched.
router.post('/customers/:id/quotations', requirePerm('quotations', 'create'), h(async (req, res) => {
  needId(req.params.id, 'Customer');
  await tx(async (c) => {
    const cust = await lockCustomer(c, req, req.params.id);
    if (cust.stage === 'conversation') fail(409, 'Schedule and complete a site visit before creating a quotation.');
    const auto = cust.stage === 'visited';
    if (auto && !Number((await c.query(`SELECT COUNT(*) AS n FROM site_visits WHERE customer_id=$1 AND status='Completed'`, [cust.id])).rows[0].n)) fail(400, 'Mark at least one site visit as Completed before creating a quotation.');
    await createQuotation(c, req, cust, req.body || {});
    // Automation: the first quotation moves the customer on to the Quotation stage by itself.
    if (auto) {
      await c.query(`UPDATE customers SET stage='quotation', updated_at=NOW() WHERE id=$1`, [cust.id]);
      await audit(c, actor(req), { customerId: cust.id, entityType: 'customer', entityId: cust.id, action: 'stage.changed', details: { from: 'visited', to: 'quotation', automatic: true } });
    }
  });
  res.status(201).json({ ok: true });
}));

router.patch('/quotations/:id', requirePerm('quotations', 'edit'), h(async (req, res) => {
  needId(req.params.id, 'Quotation');
  await tx(async (c) => {
    const old = (await c.query('SELECT id,customer_id,version FROM quotations WHERE id=$1 FOR UPDATE', [req.params.id])).rows[0];
    if (!old) fail(404, 'Quotation not found');
    await ownsCustomer(c, req, old.customer_id);
    const q = await parseQuotation(c, req.body || {});
    await c.query(`UPDATE quotations SET property_id=$1,property_title=$2,base_price=$3,additional_charges=$4,discount=$5,final_quoted=$6,customer_offer=$7,negotiation_status=$8,negotiation_notes=$9,final_agreed_amount=$10,updated_at=NOW() WHERE id=$11`,
      [q.propertyId, q.title, q.base, q.extra, q.disc, q.final, q.offer, q.status, q.notes, q.agreed, old.id]);
    await logNegotiation(c, req, old.customer_id, old.id, 'updated', q);
    await markInterestIfAccepted(c, req, old.customer_id, q.status);
    await audit(c, actor(req), { customerId: old.customer_id, entityType: 'quotation', entityId: old.id, action: 'quotation.updated', details: { version: old.version, final_quoted: q.final, status: q.status } });
  });
  res.json({ ok: true });
}));

/* ------------------------------ quotation PDF and email -------------------------- */

// The quotation, its customer and (for staff without "see all") a check that the customer is theirs.
async function loadQuote(req, id) {
  needId(id, 'Quotation');
  const q = (await db.query(`SELECT ${QUOTE} FROM quotations WHERE id=$1`, [id])).rows[0];
  if (!q) fail(404, 'Quotation not found');
  const c = (await db.query('SELECT id,name,phone,email FROM customers WHERE id=$1 AND ($2::bigint IS NULL OR assigned_to=$2)', [q.customer_id, scope(req)])).rows[0];
  if (!c) fail(404, 'Quotation not found');
  const by = (await db.query('SELECT name,phone FROM users WHERE id=$1', [req.user.id])).rows[0];
  return { q, c, by, pdf: () => quotePdf({ q, c, by, company: templates.company() }) };
}
const pdfName = (q) => `Quotation-Q-${q.customer_id}-${q.version}.pdf`;

router.get('/quotations/:id/pdf', requirePerm('quotations', 'view'), h(async (req, res) => {
  const { q, pdf } = await loadQuote(req, req.params.id);
  res.set({ 'Content-Type': 'application/pdf', 'Content-Disposition': `attachment; filename="${pdfName(q)}"`, 'Cache-Control': 'no-store' }).send(await pdf());
}));

const sendLimiter = rateLimit({ windowMs: 60 * 60 * 1000, limit: 30, standardHeaders: 'draft-7', legacyHeaders: false, keyGenerator: (req) => `u${req.user?.id || 'x'}`, message: { error: 'You have sent a lot of quotations in the last hour. Please try again later.' } });

router.post('/quotations/:id/send', requirePerm('quotations', 'edit'), sendLimiter, h(async (req, res) => {
  if (!mailReady()) fail(503, 'Email is not set up on this server yet (SMTP settings are missing).');
  const { q, c, by, pdf } = await loadQuote(req, req.params.id);
  const to = text(req.body?.to || c.email).toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(to) || to.length > 254) fail(400, 'Enter a valid email address to send the quotation to.');
  const note = text(req.body?.note) || null;
  if ((note || '').length > 1000) fail(400, 'The message is too long (1000 characters maximum).');
  const mail = templates.quoteEmail({ customerName: c.name, quote: q, senderName: by?.name, note });
  try { await sendMail({ to, ...mail, attachments: [{ filename: pdfName(q), content: await pdf(), contentType: 'application/pdf' }] }); }
  catch (e) { console.error('Quotation email failed:', e.message); fail(502, 'The email could not be sent. Check the address and try again.'); }
  await db.query('INSERT INTO crm_audit_log(customer_id,entity_type,entity_id,action,details,actor_id,actor_name) VALUES($1,$2,$3,$4,$5,$6,$7)',
    [c.id, 'quotation', q.id, 'quotation.emailed', JSON.stringify({ version: q.version, to }), req.user.id, req.user.name]);
  res.json({ ok: true, to });
}));

module.exports = router;
