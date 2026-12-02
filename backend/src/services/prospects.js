/*
 * Copyright (c) 2026 PropertyBricks. All Rights Reserved.
 * Proprietary software of Tanmay Nirgude and Sahil Somani. Copying, modification,
 * redistribution, sublicensing or commercial use without written permission is
 * prohibited. See the LICENSE file in the project root.
 */
// Prospect capture: every enquiry/contact submission lands here, inside the same transaction that saves the enquiry.

async function audit(c, actor, a) {
  await c.query('INSERT INTO crm_audit_log(customer_id,prospect_id,entity_type,entity_id,action,details,actor_id,actor_name) VALUES($1,$2,$3,$4,$5,$6,$7,$8)',
    [a.customerId ?? null, a.prospectId ?? null, a.entityType, a.entityId ?? null, a.action, JSON.stringify(a.details || {}), actor?.id ?? null, actor?.name ?? 'Website visitor']);
}

/**
 * Finds the open (not yet converted) prospect with the same phone or email and attaches this enquiry to it;
 * otherwise creates a new prospect. `c` must be a client inside a transaction.
 */
async function upsertProspect(c, d) {
  // Serialise concurrent submissions from the same person so they can't create two prospects.
  await c.query('SELECT pg_advisory_xact_lock(hashtext($1))', [`prospect:${d.phone || d.email}`]);
  const found = await c.query(
    `SELECT id FROM prospects WHERE status='new' AND (($1::text IS NOT NULL AND phone=$1::text) OR ($2::text IS NOT NULL AND lower(email)=$2::text))
     ORDER BY last_enquiry_at DESC LIMIT 1`, [d.phone || null, d.email || null]);
  const prop = d.property || null;
  if (found.rowCount) {
    const id = found.rows[0].id;
    await c.query(
      `UPDATE prospects SET phone=COALESCE(phone,$2), email=COALESCE(email,$3), property_id=COALESCE($4,property_id), property_title=COALESCE($5,property_title),
         message=COALESCE($6,message), source=$7, last_enquiry_at=NOW(), enquiry_count=enquiry_count+1 WHERE id=$1`,
      [id, d.phone || null, d.email || null, prop?.id ?? null, prop?.title ?? null, d.message || null, d.source]);
    await audit(c, null, { prospectId: id, entityType: 'prospect', entityId: id, action: 'prospect.enquiry_added', details: { source: d.source, property: prop?.title || null } });
    return { id: Number(id), created: false };
  }
  const ins = await c.query(
    `INSERT INTO prospects(name,phone,email,property_id,property_title,message,source) VALUES($1,$2,$3,$4,$5,$6,$7) RETURNING id`,
    [d.name, d.phone || null, d.email || null, prop?.id ?? null, prop?.title ?? null, d.message || null, d.source]);
  const id = ins.rows[0].id;
  await audit(c, null, { prospectId: id, entityType: 'prospect', entityId: id, action: 'prospect.created', details: { source: d.source, property: prop?.title || null } });
  return { id: Number(id), created: true };
}

module.exports = { upsertProspect, audit };
