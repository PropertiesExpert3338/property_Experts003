/*
 * Copyright (c) 2026 PropertyBricks. All Rights Reserved.
 * Proprietary software of Tanmay Nirgude and Sahil Somani. Copying, modification,
 * redistribution, sublicensing or commercial use without written permission is
 * prohibited. See the LICENSE file in the project root.
 */
const db = require('../config/db');
const { configured, sendMail } = require('./mailer');
const T = require('./emailTemplates');

const TODAY = `(NOW() AT TIME ZONE 'Asia/Kolkata')::date`;

// Run a send at most once per (kind, key): claim the key first, give it back if the send fails so a later run retries.
async function once(kind, key, recipient, send) {
  const claim = await db.query('INSERT INTO email_log(kind, dedupe_key, recipient) VALUES($1,$2,$3) ON CONFLICT DO NOTHING RETURNING id', [kind, key, recipient]);
  if (!claim.rowCount) return false;
  try { await send(); return true; }
  catch (e) { await db.query('DELETE FROM email_log WHERE id=$1', [claim.rows[0].id]).catch(() => {}); console.error(`[jobs] ${kind} email to ${recipient} failed:`, e.message); return false; }
}

const people = async () => (await db.query(`SELECT id,name,email,phone,role FROM users WHERE role IN ('admin','staff') AND active AND email IS NOT NULL`)).rows;
const todayIst = async () => (await db.query(`SELECT to_char(${TODAY},'YYYY-MM-DD') AS d`)).rows[0].d;

/** Daily: each staff member gets the customers whose latest follow-up date is today or earlier. Unassigned ones go to the admins. */
async function followUps() {
  if (!configured()) return { skipped: 'email not configured' };
  const today = await todayIst();
  const items = (await db.query(`SELECT c.id, c.name, c.phone, c.stage, c.assigned_to, to_char(lc.follow_up_date,'YYYY-MM-DD') AS follow_up, lc.details
    FROM customers c JOIN LATERAL (SELECT follow_up_date, details FROM conversations cv WHERE cv.customer_id=c.id ORDER BY occurred_at DESC, id DESC LIMIT 1) lc ON TRUE
    WHERE lc.follow_up_date IS NOT NULL AND lc.follow_up_date <= ${TODAY} ORDER BY lc.follow_up_date`)).rows;
  const users = await people(); const admins = users.filter((u) => u.role === 'admin');
  const by = new Map();
  for (const i of items) {
    const owner = users.find((u) => String(u.id) === String(i.assigned_to));
    for (const u of owner ? [owner] : admins) by.set(u.id, [...(by.get(u.id) || []), i]);
  }
  let sent = 0;
  for (const [uid, list] of by) {
    const u = users.find((x) => x.id === uid);
    const m = T.followUps({ name: u.name, items: list, today });
    if (await once('followup', `${uid}:${today}`, u.email, () => sendMail({ to: u.email, ...m }))) sent += 1;
  }
  return { due: items.length, emails: sent };
}

/** Daily: customers with a Scheduled visit tomorrow (India time) get a reminder. */
async function visitReminders() {
  if (!configured()) return { skipped: 'email not configured' };
  const rows = (await db.query(`SELECT s.id, c.name AS customer_name, c.email, to_char(s.visit_date,'YYYY-MM-DD') AS visit_date, to_char(s.visit_time,'HH24:MI') AS visit_time, s.site_location, s.property_title,
      u.name AS staff_name, u.phone AS staff_phone
    FROM site_visits s JOIN customers c ON c.id=s.customer_id LEFT JOIN users u ON u.id=c.assigned_to
    WHERE s.status='Scheduled' AND s.visit_date = ${TODAY} + 1 AND c.email IS NOT NULL AND c.email <> ''`)).rows;
  let sent = 0;
  for (const r of rows) {
    const m = T.visitReminder({ customerName: r.customer_name, visit: r, staff: r.staff_name ? { name: r.staff_name, phone: r.staff_phone } : null });
    if (await once('visit', `${r.id}:${r.visit_date}:${r.visit_time}`, r.email, () => sendMail({ to: r.email, ...m }))) sent += 1;
  }
  return { visits: rows.length, emails: sent };
}

/** Weekly (Monday): the last 7 days at a glance, to every active administrator. */
async function weeklyDigest() {
  if (!configured()) return { skipped: 'email not configured' };
  const today = await todayIst();
  const W = `NOW() - INTERVAL '7 days'`;
  const Q = `(SELECT DISTINCT ON (customer_id) * FROM quotations ORDER BY customer_id, version DESC)`;
  const s = (await db.query(`SELECT
    (SELECT COUNT(*) FROM enquiries WHERE created_at >= ${W})::int AS enquiries,
    (SELECT COUNT(*) FROM prospects WHERE created_at >= ${W})::int AS prospects,
    (SELECT COUNT(*) FROM customers WHERE converted_at >= ${W})::int AS converted,
    (SELECT COUNT(*) FROM site_visits WHERE status='Completed' AND updated_at >= ${W})::int AS visits_done,
    (SELECT COUNT(*) FROM quotations WHERE created_at >= ${W})::int AS quotes,
    (SELECT COUNT(*) FROM ${Q} q WHERE negotiation_status='Accepted' AND updated_at >= ${W})::int AS deals_won,
    (SELECT COALESCE(SUM(final_agreed_amount),0) FROM ${Q} q WHERE negotiation_status='Accepted' AND updated_at >= ${W})::float8 AS won_value,
    (SELECT COALESCE(SUM(final_quoted),0) FROM ${Q} q WHERE negotiation_status IN ('Pending','Negotiating'))::float8 AS pipeline_value,
    (SELECT COUNT(*) FROM customers c WHERE (SELECT follow_up_date FROM conversations cv WHERE cv.customer_id=c.id ORDER BY occurred_at DESC, id DESC LIMIT 1) < ${TODAY})::int AS overdue`)).rows[0];
  const team = (await db.query(`SELECT u.name,
      (SELECT COUNT(*) FROM customers c WHERE c.assigned_to=u.id AND c.converted_at >= ${W})::int AS converted,
      (SELECT COUNT(*) FROM ${Q} q JOIN customers c ON c.id=q.customer_id WHERE c.assigned_to=u.id AND q.negotiation_status='Accepted' AND q.updated_at >= ${W})::int AS deals_won,
      (SELECT COALESCE(SUM(q.final_agreed_amount),0) FROM ${Q} q JOIN customers c ON c.id=q.customer_id WHERE c.assigned_to=u.id AND q.negotiation_status='Accepted' AND q.updated_at >= ${W})::float8 AS won_value
    FROM users u WHERE u.role='staff' AND u.active ORDER BY won_value DESC, converted DESC, u.name LIMIT 10`)).rows;
  const range = (await db.query(`SELECT to_char(${TODAY} - 7,'DD Mon') AS a, to_char(${TODAY} - 1,'DD Mon') AS b`)).rows[0];
  let sent = 0;
  for (const u of (await people()).filter((x) => x.role === 'admin')) {
    const m = T.weeklyDigest({ name: u.name, s, team, from: range.a, to: range.b });
    if (await once('digest', `${u.id}:${today}`, u.email, () => sendMail({ to: u.email, ...m }))) sent += 1;
  }
  return { emails: sent };
}

const JOBS = { followups: followUps, visits: visitReminders, digest: weeklyDigest };
async function run(name) {
  const names = name === 'all' ? Object.keys(JOBS) : [name];
  const out = {};
  for (const n of names) { if (!JOBS[n]) throw Object.assign(new Error('Unknown job.'), { status: 404 }); out[n] = await JOBS[n](); }
  return out;
}

/* ------------------------------ in-process scheduler (India time) ------------------------------ */
// Reminders go out at 09:00 (follow-ups), 10:00 (visit reminders) and Monday 08:00 (digest). If the server was asleep at that
// moment it catches up later the same day, and the email_log key guarantees nobody gets the same email twice.
function startScheduler() {
  if (process.env.JOBS_ENABLED === 'false') return console.log('Scheduled emails are turned off (JOBS_ENABLED=false).');
  if (!configured()) return console.warn('Scheduled emails are OFF: SMTP is not configured.');
  const tick = async () => {
    const p = Object.fromEntries(new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Kolkata', hour: '2-digit', weekday: 'short', hourCycle: 'h23' }).formatToParts(new Date()).map((x) => [x.type, x.value]));
    const hour = Number(p.hour);
    try {
      if (hour >= 9) await followUps();
      if (hour >= 10) await visitReminders();
      if (hour >= 8 && p.weekday === 'Mon') await weeklyDigest();
    } catch (e) { console.error('[jobs] tick failed:', e.message); }
  };
  setTimeout(tick, 30000); setInterval(tick, 15 * 60 * 1000).unref?.();
  console.log('Scheduled emails are on (follow-ups 09:00, visit reminders 10:00, weekly digest Monday 08:00 IST).');
}

module.exports = { run, startScheduler, followUps, visitReminders, weeklyDigest };
