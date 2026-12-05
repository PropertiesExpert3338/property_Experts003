/*
 * Copyright (c) 2026 PropertyBricks. All Rights Reserved.
 * Proprietary software of Tanmay Nirgude and Sahil Somani. Copying, modification,
 * redistribution, sublicensing or commercial use without written permission is
 * prohibited. See the LICENSE file in the project root.
 */
const router = require('express').Router();
const rateLimit = require('express-rate-limit');
const db = require('../config/db');
const { optionalAuth, requirePerm, scopeId } = require('../middleware/auth');
const { notifyEnquiry } = require('../services/notify');
const { upsertProspect } = require('../services/prospects');

const limiter = rateLimit({ windowMs: 60 * 60 * 1000, limit: 15, standardHeaders: 'draft-7', legacyHeaders: false, message: { error: 'Too many requests from this connection. Please try again later.' } });
// Layered protection for the public forms: a short burst limit, an hourly limit, a hidden "website" field that only bots fill in,
// and a daily cap per phone number / email so one person cannot flood the inbox from many connections.
const burst = rateLimit({ windowMs: 60 * 1000, limit: 3, standardHeaders: 'draft-7', legacyHeaders: false, message: { error: 'You are sending messages too quickly. Please wait a minute and try again.' } });
const PER_CONTACT_PER_DAY = 5;
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const isId = (v) => /^\d{1,15}$/.test(String(v));

// Contact messages are open to everyone. A property enquiry needs a signed-in account, so its email address is always known and verified.
router.post('/', burst, limiter, optionalAuth, async (req, res, next) => {
  try {
    const b = req.body || {};
    if (String(b.website || '').trim()) return res.status(201).json({ ok: true, id: 0 }); // honeypot: pretend it worked, store nothing
    const source = b.source === 'contact' ? 'contact' : 'enquiry';
    const name = String(b.name || '').trim();
    const phone = String(b.phone || '').trim();
    const isEnquiry = source === 'enquiry';
    if (isEnquiry && !req.user) return res.status(401).json({ error: 'Please sign in to send an enquiry.' });
    // For enquiries the email is always the signed-in account's, never something typed into the request.
    const email = isEnquiry ? String(req.user.email || '').trim().toLowerCase() : String(b.email || '').trim().toLowerCase();
    const location = String(b.location || '').replace(/\s+/g, ' ').trim();
    const message = String(b.message || '').trim();
    const propertyId = b.propertyId == null || b.propertyId === '' ? null : b.propertyId;
    if (!name || name.length > 100) return res.status(400).json({ error: 'Enter your name.' });
    if (isEnquiry && !phone) return res.status(400).json({ error: 'Enter your 10-digit mobile number.' });
    if (location.length > 100) return res.status(400).json({ error: 'Location is too long (100 characters maximum).' });
    if (!phone && !email) return res.status(400).json({ error: 'Enter a mobile number or an email so we can reach you.' });
    if (phone && !/^[6-9]\d{9}$/.test(phone)) return res.status(400).json({ error: 'Enter a 10-digit mobile number.' });
    if (email && (!EMAIL.test(email) || email.length > 254)) return res.status(400).json({ error: 'Enter a valid email address.' });
    if (source === 'contact' && !message) return res.status(400).json({ error: 'Write a short message.' });
    if (message.length > 1000) return res.status(400).json({ error: 'Message is too long (1000 characters maximum).' });
    if (propertyId !== null && !isId(propertyId)) return res.status(400).json({ error: 'Unknown property.' });
    const recent = Number((await db.query(`SELECT COUNT(*) AS n FROM enquiries WHERE created_at > NOW() - INTERVAL '24 hours' AND (($1::text IS NOT NULL AND phone=$1::text) OR ($2::text IS NOT NULL AND lower(email)=$2::text))`, [phone || null, email || null])).rows[0].n);
    if (recent >= PER_CONTACT_PER_DAY) return res.status(429).json({ error: 'We already have several messages from you today. Our team will get back to you soon.' });
    // Save the enquiry and its CRM prospect together, so neither can exist without the other.
    const client = await db.connect();
    let id, prop = null;
    try {
      await client.query('BEGIN');
      await client.query("SET LOCAL statement_timeout = '20000ms'");
      if (propertyId !== null) {
        prop = (await client.query(`SELECT id,title,city,state,price_label,
          (SELECT file_url FROM media_files WHERE property_id=properties.id AND file_type='image' ORDER BY sort_order, id LIMIT 1) AS image_url
          FROM properties WHERE id=$1 AND listing_status='published'`, [propertyId])).rows[0];
        if (!prop) { await client.query('ROLLBACK'); return res.status(400).json({ error: 'That property no longer exists.' }); }
      }
      const pr = await upsertProspect(client, { name, phone, email, message, source, property: prop });
      const r = await client.query('INSERT INTO enquiries(property_id,user_id,source,name,phone,email,message,prospect_id,location) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9) RETURNING id',
        [propertyId, req.user?.id ?? null, source, name, phone || null, email || null, message || null, pr.id, location || null]);
      id = Number(r.rows[0].id);
      await client.query('COMMIT');
    } catch (e) { await client.query('ROLLBACK').catch(() => {}); throw e; } finally { client.release(); }
    // The visitor gets their answer right away. The email is sent in the background after the data is safely stored,
    // so a slow or broken mail server never makes the form hang or fail; the result is recorded on the enquiry.
    res.status(201).json({ ok: true, id });
    void (async () => {
      try {
        const email_status = await notifyEnquiry({ source, name, phone, email, location, message, property: prop });
        await db.query({
          text: 'UPDATE enquiries SET email_status=$1 WHERE id=$2',
          values: [email_status, id],
          query_timeout: 10000
        });
      } catch (e) {
        console.error('Could not update enquiry email status:', e.message);
      }
    })();
  } catch (e) {
    if (e.code === '23503') return res.status(400).json({ error: 'That property no longer exists.' });
    next(e);
  }
});

/* Everything below needs the Enquiries permission: enquiries contain visitors' phone numbers and emails. Staff without "see all" only see enquiries of their own prospects or unclaimed new leads. */
const VISIBLE = `($1::bigint IS NULL OR e.prospect_id IS NULL OR EXISTS (SELECT 1 FROM prospects sp WHERE sp.id=e.prospect_id AND (sp.assigned_to=$1 OR (sp.assigned_to IS NULL AND sp.status='new'))))`;
router.get('/', requirePerm('enquiries', 'view'), async (req, res, next) => {
  try {
    const status = ['new', 'contacted', 'closed'].includes(req.query.status) ? req.query.status : null;
    const limit = Math.min(Math.max(Number(req.query.limit) || 25, 1), 100);
    const offset = Math.max(Number(req.query.offset) || 0, 0);
    const vals = [scopeId(req.user)]; if (status) vals.push(status);
    const cond = `WHERE ${VISIBLE} ${status ? 'AND e.status=$2' : ''}`;
    const total = (await db.query(`SELECT COUNT(*)::int AS n FROM enquiries e ${cond}`, vals)).rows[0].n;
    vals.push(limit, offset);
    const r = await db.query(`SELECT e.id,e.property_id,p.title AS property_title,e.source,e.name,e.phone,e.email,e.location,e.message,e.status,e.email_status,e.created_at,e.user_id
      FROM enquiries e LEFT JOIN properties p ON p.id=e.property_id ${cond} ORDER BY e.created_at DESC, e.id DESC LIMIT $${vals.length - 1} OFFSET $${vals.length}`, vals);
    res.json({ data: r.rows, total, limit, offset });
  } catch (e) { next(e); }
});

router.patch('/:id', requirePerm('enquiries', 'edit'), async (req, res, next) => {
  try {
    if (!isId(req.params.id)) return res.status(404).json({ error: 'Enquiry not found' });
    if (!['new', 'contacted', 'closed'].includes(req.body?.status)) return res.status(400).json({ error: 'Status must be new, contacted or closed.' });
    const r = await db.query(`UPDATE enquiries e SET status=$2 WHERE e.id=$3 AND ${VISIBLE} RETURNING e.id,e.status`, [scopeId(req.user), req.body.status, req.params.id]);
    if (!r.rowCount) return res.status(404).json({ error: 'Enquiry not found' });
    res.json(r.rows[0]);
  } catch (e) { next(e); }
});

router.delete('/:id', requirePerm('enquiries', 'delete'), async (req, res, next) => {
  try {
    if (!isId(req.params.id)) return res.status(404).json({ error: 'Enquiry not found' });
    const r = await db.query('DELETE FROM enquiries e WHERE e.id=$2 AND ' + VISIBLE, [scopeId(req.user), req.params.id]);
    if (!r.rowCount) return res.status(404).json({ error: 'Enquiry not found' });
    res.json({ ok: true });
  } catch (e) { next(e); }
});

module.exports = router;
