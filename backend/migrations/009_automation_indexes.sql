-- Copyright (c) 2026 PropertyBricks. All Rights Reserved.
-- Proprietary software of Tanmay Nirgude and Sahil Somani. Copying, modification,
-- redistribution, sublicensing or commercial use without written permission is
-- prohibited. See the LICENSE file in the project root.

-- Scheduled emails (sent once each) and indexes for the dashboard, reminders and enquiry limits. Safe to run more than once.

-- One row per email already sent by a scheduled job; the UNIQUE key is what stops a reminder going out twice.
CREATE TABLE IF NOT EXISTS email_log (
 id BIGSERIAL PRIMARY KEY,
 kind TEXT NOT NULL,
 dedupe_key TEXT NOT NULL,
 recipient TEXT,
 sent_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
 UNIQUE (kind, dedupe_key)
);

CREATE INDEX IF NOT EXISTS idx_customers_converted ON customers(converted_at);
CREATE INDEX IF NOT EXISTS idx_customers_property ON customers(property_id);
CREATE INDEX IF NOT EXISTS idx_prospects_created ON prospects(created_at);
CREATE INDEX IF NOT EXISTS idx_prospects_property ON prospects(property_id);
CREATE INDEX IF NOT EXISTS idx_visits_status_date ON site_visits(status, visit_date);
CREATE INDEX IF NOT EXISTS idx_visits_created ON site_visits(created_at);
CREATE INDEX IF NOT EXISTS idx_visits_property ON site_visits(property_id);
CREATE INDEX IF NOT EXISTS idx_quotes_customer_version ON quotations(customer_id, version DESC);
CREATE INDEX IF NOT EXISTS idx_quotes_status_updated ON quotations(negotiation_status, updated_at);
CREATE INDEX IF NOT EXISTS idx_quotes_property ON quotations(property_id);
CREATE INDEX IF NOT EXISTS idx_conversations_latest ON conversations(customer_id, occurred_at DESC, id DESC);
CREATE INDEX IF NOT EXISTS idx_conversations_followup ON conversations(follow_up_date) WHERE follow_up_date IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_enquiries_property_created ON enquiries(property_id, created_at);
CREATE INDEX IF NOT EXISTS idx_enquiries_phone_created ON enquiries(phone, created_at);
CREATE INDEX IF NOT EXISTS idx_enquiries_email_created ON enquiries(lower(email), created_at);
CREATE INDEX IF NOT EXISTS idx_users_staff ON users(role) WHERE role IN ('admin','staff');
CREATE INDEX IF NOT EXISTS idx_properties_main_type ON properties(property_main_type);
