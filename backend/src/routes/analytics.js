/*
 * Copyright (c) 2026 PropertyBricks. All Rights Reserved.
 * Proprietary software of Tanmay Nirgude and Sahil Somani. Copying, modification,
 * redistribution, sublicensing or commercial use without written permission is
 * prohibited. See the LICENSE file in the project root.
 */
const router = require('express').Router();
const db = require('../config/db');
const { requirePerm, scopeId } = require('../middleware/auth');
const { dashCache } = require('../lib/cache');

router.use(requirePerm('dashboard', 'view')); // administrators, and staff with the Dashboard permission

const pct = (a, b) => (b > 0 ? Math.round((a / b) * 1000) / 10 : 0);
const rows = async (sql, vals = []) => (await db.query(sql, vals)).rows;
const one = async (sql, vals = []) => (await db.query(sql, vals)).rows[0] || {};

// Start of the window: the first day of the month (months-1) months ago.
const SINCE = `(date_trunc('month', NOW()) - ($1::int - 1) * INTERVAL '1 month')`;
// Latest quotation per customer = the live state of each negotiation.
// Scoping: $2 is null for "everything" (administrators, "see all" staff) or a staff member's id for "their own work only".
const OWN_ROW = (a) => `($2::bigint IS NULL OR ${a}.assigned_to=$2)`;                                   // customers, prospects
const OWN_CUST = (a) => `($2::bigint IS NULL OR EXISTS (SELECT 1 FROM customers sc WHERE sc.id=${a}.customer_id AND sc.assigned_to=$2))`; // rows that hang off a customer
const OWN_ENQ = (a) => `($2::bigint IS NULL OR EXISTS (SELECT 1 FROM prospects sp WHERE sp.id=${a}.prospect_id AND sp.assigned_to=$2))`;
const LATEST_Q = `(SELECT DISTINCT ON (customer_id) * FROM quotations ORDER BY customer_id, version DESC)`;

router.get('/', async (req, res, next) => {
  try {
    const months = [3, 6, 12].includes(Number(req.query.months)) ? Number(req.query.months) : 6;
    const isAdmin = req.user.role === 'admin';
    // Staff are always limited to their own work (unless "see all"); an administrator may look at one staff member.
    let uid = scopeId(req.user);
    if (isAdmin && /^\d{1,15}$/.test(String(req.query.staff || ''))) uid = String(req.query.staff);
    const v = [months, uid];
    // Sections load separately as they scroll into view: summary | breakdown | performance | activity (default: all).
    const section = ['summary', 'breakdown', 'performance', 'activity'].includes(req.query.section) ? req.query.section : 'all';
    const G = (names, fn) => (section === 'all' || names.includes(section) ? fn() : Promise.resolve(null));
    const restricted = uid !== null;
    // The same numbers are not recalculated for 30 s. The key includes the role and whose data it is (uid), so staff never see each other's figures or an administrator's team table.
    const cacheKey = `${isAdmin ? 'admin' : 'staff'}|${uid ?? 'all'}|${months}|${section}`;
    const cached = dashCache.get(cacheKey);
    if (cached) return res.json(cached);

    const [kpi, monthly, propertyTypes, stages, negotiation, sources, interest, topProperties, funnel, perf, cat, recent, team] = await Promise.all([
      G(['summary','performance'], () => one(`SELECT
        (SELECT COUNT(*) FROM properties)::int AS properties,
        (SELECT COUNT(*) FROM properties WHERE featured)::int AS featured,
        (SELECT COUNT(*) FROM prospects p WHERE p.status='new' AND ($2::bigint IS NULL OR p.assigned_to IS NULL OR p.assigned_to=$2))::int AS open_prospects,
        (SELECT COUNT(*) FROM prospects p WHERE p.created_at >= ${SINCE} AND ${OWN_ROW('p')})::int AS prospects_period,
        (SELECT COUNT(*) FROM prospects p WHERE p.created_at >= ${SINCE} AND p.status='converted' AND ${OWN_ROW('p')})::int AS converted_period,
        (SELECT COUNT(*) FROM customers c WHERE ${OWN_ROW('c')})::int AS customers,
        (SELECT COUNT(*) FROM customers c WHERE c.converted_at >= ${SINCE} AND ${OWN_ROW('c')})::int AS customers_period,
        (SELECT COUNT(*) FROM enquiries e WHERE e.created_at >= ${SINCE} AND ${OWN_ENQ('e')})::int AS enquiries_period,
        (SELECT COUNT(*) FROM site_visits s WHERE s.status='Scheduled' AND s.visit_date >= CURRENT_DATE AND ${OWN_CUST('s')})::int AS upcoming_visits,
        (SELECT COALESCE(SUM(final_quoted),0) FROM ${LATEST_Q} q WHERE negotiation_status IN ('Pending','Negotiating') AND ${OWN_CUST('q')})::float8 AS pipeline_value,
        (SELECT COALESCE(SUM(final_agreed_amount),0) FROM ${LATEST_Q} q WHERE negotiation_status='Accepted' AND updated_at >= ${SINCE} AND ${OWN_CUST('q')})::float8 AS won_value,
        (SELECT COUNT(*) FROM ${LATEST_Q} q WHERE negotiation_status='Accepted' AND updated_at >= ${SINCE} AND ${OWN_CUST('q')})::int AS deals_won,
        (SELECT COUNT(*) FROM customers c WHERE ${OWN_ROW('c')} AND (SELECT follow_up_date FROM conversations cv WHERE cv.customer_id=c.id ORDER BY occurred_at DESC, id DESC LIMIT 1) < CURRENT_DATE)::int AS overdue_followups`, v)),

      G(['summary'], () => rows(`WITH m AS (SELECT generate_series(date_trunc('month', NOW()) - ($1::int - 1) * INTERVAL '1 month', date_trunc('month', NOW()), INTERVAL '1 month') AS mon)
        SELECT to_char(m.mon,'Mon YY') AS label,
          (SELECT COUNT(*) FROM enquiries e WHERE date_trunc('month', e.created_at)=m.mon AND ${OWN_ENQ('e')})::int AS enquiries,
          (SELECT COUNT(*) FROM prospects p WHERE date_trunc('month', p.created_at)=m.mon AND ${OWN_ROW('p')})::int AS prospects,
          (SELECT COUNT(*) FROM customers c WHERE date_trunc('month', c.converted_at)=m.mon AND ${OWN_ROW('c')})::int AS customers,
          (SELECT COUNT(*) FROM site_visits s WHERE date_trunc('month', s.visit_date::timestamp)=m.mon::timestamp AND ${OWN_CUST('s')})::int AS visits,
          (SELECT COALESCE(SUM(q.final_agreed_amount),0) FROM ${LATEST_Q} q WHERE q.negotiation_status='Accepted' AND date_trunc('month', q.updated_at)=m.mon AND ${OWN_CUST('q')})::float8 AS revenue
        FROM m ORDER BY m.mon`, v)),

      G(['breakdown'], () => rows(`SELECT property_main_type AS name, COUNT(*)::int AS value FROM properties GROUP BY 1 ORDER BY 2 DESC`)),
      G(['breakdown'], () => rows(`SELECT c.stage AS name, COUNT(*)::int AS value FROM customers c WHERE $1::int IS NOT NULL AND ${OWN_ROW('c')} GROUP BY 1`, v)),
      G(['breakdown'], () => rows(`SELECT negotiation_status AS name, COUNT(*)::int AS value FROM ${LATEST_Q} q WHERE $1::int IS NOT NULL AND ${OWN_CUST('q')} GROUP BY 1`, v)),
      G(['breakdown'], () => rows(`SELECT p.source AS name, COUNT(*)::int AS value FROM prospects p WHERE p.created_at >= ${SINCE} AND ${OWN_ROW('p')} GROUP BY 1`, v)),
      G(['breakdown'], () => rows(`SELECT COALESCE(c.interest_level,'not set') AS name, COUNT(*)::int AS value FROM customers c WHERE $1::int IS NOT NULL AND ${OWN_ROW('c')} GROUP BY 1`, v)),

      G(['breakdown'], () => rows(`SELECT p.title AS name, COUNT(e.id)::int AS enquiries,
          (SELECT COUNT(*) FROM customers c WHERE c.property_id=p.id AND ${OWN_ROW('c')})::int AS customers
        FROM enquiries e JOIN properties p ON p.id=e.property_id
        WHERE e.created_at >= ${SINCE} AND ${OWN_ENQ('e')} GROUP BY p.id ORDER BY 2 DESC, p.id LIMIT 6`, v)),

      G(['breakdown'], () => one(`SELECT
        (SELECT COUNT(*) FROM prospects p WHERE p.created_at >= ${SINCE} AND ${OWN_ROW('p')})::int AS prospects,
        (SELECT COUNT(*) FROM customers c WHERE converted_at >= ${SINCE} AND ${OWN_ROW('c')})::int AS customers,
        (SELECT COUNT(*) FROM customers c WHERE converted_at >= ${SINCE} AND ${OWN_ROW('c')} AND EXISTS (SELECT 1 FROM site_visits s WHERE s.customer_id=c.id AND s.status='Completed'))::int AS visited,
        (SELECT COUNT(*) FROM customers c WHERE converted_at >= ${SINCE} AND ${OWN_ROW('c')} AND EXISTS (SELECT 1 FROM quotations q WHERE q.customer_id=c.id))::int AS quoted,
        (SELECT COUNT(*) FROM customers c WHERE converted_at >= ${SINCE} AND ${OWN_ROW('c')} AND EXISTS (SELECT 1 FROM quotations q WHERE q.customer_id=c.id AND q.negotiation_status='Accepted'))::int AS won`, v)),

      G(['performance'], () => one(`SELECT
        (SELECT COUNT(*) FROM site_visits s WHERE s.created_at >= ${SINCE} AND s.visit_date <= CURRENT_DATE AND ${OWN_CUST('s')})::int AS visits_due,
        (SELECT COUNT(*) FROM site_visits s WHERE s.created_at >= ${SINCE} AND s.status='Completed' AND ${OWN_CUST('s')})::int AS visits_done,
        (SELECT COUNT(*) FROM customers c WHERE converted_at >= ${SINCE} AND ${OWN_ROW('c')})::int AS cust,
        (SELECT COUNT(*) FROM customers c WHERE converted_at >= ${SINCE} AND ${OWN_ROW('c')} AND EXISTS (SELECT 1 FROM quotations q WHERE q.customer_id=c.id))::int AS cust_quoted,
        (SELECT COUNT(*) FROM ${LATEST_Q} q WHERE created_at >= ${SINCE} AND ${OWN_CUST('q')})::int AS quotes,
        (SELECT COUNT(*) FROM ${LATEST_Q} q WHERE created_at >= ${SINCE} AND negotiation_status='Accepted' AND ${OWN_CUST('q')})::int AS quotes_won,
        (SELECT COUNT(*) FROM customers c WHERE interest_level IS NOT NULL AND ${OWN_ROW('c')})::int AS interest_set,
        (SELECT COUNT(*) FROM customers c WHERE interest_level='high' AND ${OWN_ROW('c')})::int AS interest_high,
        (SELECT COUNT(*) FROM customers c WHERE ${OWN_ROW('c')})::int AS cust_all,
        (SELECT COUNT(*) FROM customers c WHERE ${OWN_ROW('c')} AND (SELECT follow_up_date FROM conversations cv WHERE cv.customer_id=c.id ORDER BY occurred_at DESC, id DESC LIMIT 1) < CURRENT_DATE)::int AS overdue,
        (SELECT COUNT(*) FROM enquiries e WHERE e.created_at >= ${SINCE} AND e.status IN ('contacted','closed') AND ${OWN_ENQ('e')})::int AS enq_handled,
        (SELECT COUNT(*) FROM enquiries e WHERE e.created_at >= ${SINCE} AND ${OWN_ENQ('e')})::int AS enq_total`, v)),

      // Share of each activity by property category (Properties / Plots / Rentals).
      G(['performance'], () => Promise.all([
        rows(`SELECT p.property_main_type AS k, COUNT(*)::int AS n FROM enquiries x JOIN properties p ON p.id=x.property_id WHERE x.created_at >= ${SINCE} AND ${OWN_ENQ('x')} GROUP BY 1`, v),
        rows(`SELECT p.property_main_type AS k, COUNT(*)::int AS n FROM customers x JOIN properties p ON p.id=x.property_id WHERE x.converted_at >= ${SINCE} AND ${OWN_ROW('x')} GROUP BY 1`, v),
        rows(`SELECT p.property_main_type AS k, COUNT(*)::int AS n FROM site_visits x JOIN properties p ON p.id=x.property_id WHERE x.created_at >= ${SINCE} AND ${OWN_CUST('x')} GROUP BY 1`, v),
        rows(`SELECT p.property_main_type AS k, COUNT(*)::int AS n FROM quotations x JOIN properties p ON p.id=x.property_id WHERE x.created_at >= ${SINCE} AND ${OWN_CUST('x')} GROUP BY 1`, v),
        rows(`SELECT p.property_main_type AS k, COUNT(*)::int AS n FROM ${LATEST_Q} x JOIN properties p ON p.id=x.property_id WHERE x.negotiation_status='Accepted' AND x.updated_at >= ${SINCE} AND ${OWN_CUST('x')} GROUP BY 1`, v),
      ])),

      // Recent activity: staff only see what they did themselves.
      G(['activity'], () => rows(`SELECT action, actor_name, details, created_at FROM crm_audit_log WHERE action IN ('prospect.created','prospect.converted','stage.changed','visit.created','quotation.created','quotation.updated','conversation.added','customer.assigned')
        AND ($1::bigint IS NULL OR actor_id=$1) ORDER BY created_at DESC, id DESC LIMIT 8`, [uid])),

      // Administrators comparing the whole team.
      G(['activity'], () => isAdmin && !restricted ? rows(`SELECT u.id, u.name, u.active,
          (SELECT COUNT(*) FROM customers c WHERE c.assigned_to=u.id)::int AS customers,
          (SELECT COUNT(*) FROM customers c WHERE c.assigned_to=u.id AND c.converted_at >= ${SINCE})::int AS converted,
          (SELECT COUNT(*) FROM site_visits s JOIN customers c ON c.id=s.customer_id WHERE c.assigned_to=u.id AND s.status='Completed' AND s.created_at >= ${SINCE})::int AS visits_done,
          (SELECT COUNT(*) FROM ${LATEST_Q} q JOIN customers c ON c.id=q.customer_id WHERE c.assigned_to=u.id AND q.negotiation_status='Accepted' AND q.updated_at >= ${SINCE})::int AS deals_won,
          (SELECT COALESCE(SUM(q.final_agreed_amount),0) FROM ${LATEST_Q} q JOIN customers c ON c.id=q.customer_id WHERE c.assigned_to=u.id AND q.negotiation_status='Accepted' AND q.updated_at >= ${SINCE})::float8 AS won_value,
          (SELECT MAX(created_at) FROM crm_audit_log a WHERE a.actor_id=u.id) AS last_active
        FROM users u WHERE u.role='staff' ORDER BY won_value DESC, converted DESC, u.name`, [months]) : Promise.resolve([])),
    ]);

    const res_ = { months, scope: null };
    let staffName = null;
    if (isAdmin && restricted) staffName = (await db.query('SELECT name FROM users WHERE id=$1', [uid])).rows[0]?.name || null;
    res_.scope = { restricted, own: restricted && !isAdmin, staffId: restricted ? Number(uid) : null, staffName };
    const has = (n) => section === 'all' || section === n;

    if (has('summary')) { res_.kpi = { ...kpi, conversion_rate: pct(kpi.converted_period, kpi.prospects_period) }; res_.monthly = monthly; }
    if (has('breakdown')) {
      Object.assign(res_, { propertyTypes, stages, negotiation, sources, interest, topProperties });
      res_.funnel = [
        { name: 'Prospects', value: funnel.prospects },
        { name: 'Customers', value: funnel.customers },
        { name: 'Visited', value: funnel.visited },
        { name: 'Quoted', value: funnel.quoted },
        { name: 'Deal won', value: funnel.won },
      ];
    }
    if (has('performance')) {
      res_.performance = [
        { metric: 'Lead conversion', value: pct(kpi.converted_period, kpi.prospects_period) },
        { metric: 'Enquiry follow-up', value: pct(perf.enq_handled, perf.enq_total) },
        { metric: 'Visit completion', value: pct(perf.visits_done, perf.visits_due) },
        { metric: 'Quote rate', value: pct(perf.cust_quoted, perf.cust) },
        { metric: 'Deal closure', value: pct(perf.quotes_won, perf.quotes) },
        { metric: 'High interest', value: pct(perf.interest_high, perf.interest_set) },
        { metric: 'Follow-up on time', value: perf.cust_all ? pct(perf.cust_all - perf.overdue, perf.cust_all) : 0 },
      ];
      const catNames = [...new Set(cat.flat().map((r) => r.k))].sort();
      const labels = ['Enquiries', 'Customers', 'Site visits', 'Quotations', 'Deals won'];
      const totals = cat.map((list) => list.reduce((s2, r) => s2 + r.n, 0));
      res_.categoryMix = {
        categories: catNames,
        data: labels.map((metric, i) => {
          const row = { metric };
          catNames.forEach((c) => { row[c] = pct(cat[i].find((r) => r.k === c)?.n || 0, totals[i]); });
          return row;
        }),
      };
    }
    if (has('activity')) { res_.recent = recent; res_.team = team; }
    dashCache.set(cacheKey, res_);
    res.json(res_);
  } catch (e) { next(e); }
});

module.exports = router;
