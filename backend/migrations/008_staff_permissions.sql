-- Copyright (c) 2026 PropertyBricks. All Rights Reserved.
-- Proprietary software of Tanmay Nirgude and Sahil Somani. Copying, modification,
-- redistribution, sublicensing or commercial use without written permission is
-- prohibited. See the LICENSE file in the project root.

-- Staff accounts with per-module permissions, and "own work only" ownership. Safe to run more than once.

ALTER TABLE users ADD COLUMN IF NOT EXISTS phone TEXT;
ALTER TABLE users ADD COLUMN IF NOT EXISTS permissions JSONB NOT NULL DEFAULT '{}';
ALTER TABLE users ADD COLUMN IF NOT EXISTS see_all BOOLEAN NOT NULL DEFAULT FALSE;   -- staff who may see every record, not just their own
ALTER TABLE users ADD COLUMN IF NOT EXISTS active BOOLEAN NOT NULL DEFAULT TRUE;     -- deactivated staff cannot sign in

-- Who owns a record. Staff see only what is assigned to them; administrators see everything.
ALTER TABLE prospects ADD COLUMN IF NOT EXISTS assigned_to BIGINT REFERENCES users(id) ON DELETE SET NULL;
ALTER TABLE customers ADD COLUMN IF NOT EXISTS assigned_to BIGINT REFERENCES users(id) ON DELETE SET NULL;
CREATE INDEX IF NOT EXISTS idx_prospects_assigned ON prospects(assigned_to);
CREATE INDEX IF NOT EXISTS idx_customers_assigned ON customers(assigned_to);
CREATE INDEX IF NOT EXISTS idx_audit_actor ON crm_audit_log(actor_id, created_at DESC);

-- Existing customers belong to whoever converted them.
UPDATE customers SET assigned_to = converted_by WHERE assigned_to IS NULL AND converted_by IS NOT NULL;
UPDATE prospects p SET assigned_to = c.assigned_to FROM customers c WHERE c.prospect_id = p.id AND p.assigned_to IS NULL AND c.assigned_to IS NOT NULL;

-- Staff created before this migration keep exactly what they could do before (all CRM modules, every record).
UPDATE users SET see_all = TRUE,
  permissions = '{"dashboard":["view"],"prospects":["view","edit"],"customers":["view","edit"],"conversations":["view","create"],"visits":["view","create","edit"],"quotations":["view","create","edit"]}'::jsonb
WHERE role = 'staff' AND permissions = '{}'::jsonb AND see_all = FALSE;
