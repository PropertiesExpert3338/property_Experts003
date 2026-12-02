-- Copyright (c) 2026 PropertyBricks. All Rights Reserved.
-- Proprietary software of Tanmay Nirgude and Sahil Somani. Copying, modification,
-- redistribution, sublicensing or commercial use without written permission is
-- prohibited. See the LICENSE file in the project root.

-- CRM: prospects -> customers -> conversations / site visits / quotations. Safe to run more than once.

-- CRM staff role: can use the CRM but not manage listings, plots or the raw enquiry inbox.
ALTER TABLE users DROP CONSTRAINT IF EXISTS users_role_check;
ALTER TABLE users ADD CONSTRAINT users_role_check CHECK (role IN ('user','staff','admin'));

-- A prospect is one person who enquired. Several enquiries from the same person are attached to one prospect.
CREATE TABLE IF NOT EXISTS prospects (
 id BIGSERIAL PRIMARY KEY,
 name TEXT NOT NULL,
 phone TEXT,
 email TEXT,
 property_id BIGINT REFERENCES properties(id) ON DELETE SET NULL,
 property_title TEXT,                       -- snapshot, survives the property being deleted
 message TEXT,
 source TEXT NOT NULL DEFAULT 'enquiry' CHECK (source IN ('enquiry','contact')),
 status TEXT NOT NULL DEFAULT 'new' CHECK (status IN ('new','converted')),
 enquiry_count INT NOT NULL DEFAULT 1,
 first_enquiry_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
 last_enquiry_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
 converted_at TIMESTAMPTZ,
 created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_prospects_status_last ON prospects(status, last_enquiry_at DESC);
CREATE INDEX IF NOT EXISTS idx_prospects_phone ON prospects(phone);
CREATE INDEX IF NOT EXISTS idx_prospects_email ON prospects(lower(email));

ALTER TABLE enquiries ADD COLUMN IF NOT EXISTS prospect_id BIGINT REFERENCES prospects(id) ON DELETE SET NULL;
CREATE INDEX IF NOT EXISTS idx_enquiries_prospect ON enquiries(prospect_id);

-- Turn enquiries that already exist into prospects (only rows not yet linked).
DO $$
DECLARE e RECORD; pid BIGINT;
BEGIN
 FOR e IN SELECT * FROM enquiries WHERE prospect_id IS NULL ORDER BY id LOOP
  SELECT p.id INTO pid FROM prospects p WHERE p.status='new'
    AND ((e.phone IS NOT NULL AND p.phone=e.phone) OR (e.email IS NOT NULL AND lower(p.email)=lower(e.email)))
    ORDER BY p.last_enquiry_at DESC LIMIT 1;
  IF pid IS NULL THEN
    INSERT INTO prospects(name,phone,email,property_id,property_title,message,source,first_enquiry_at,last_enquiry_at,created_at)
    VALUES(e.name,e.phone,e.email,e.property_id,(SELECT title FROM properties WHERE id=e.property_id),e.message,e.source,e.created_at,e.created_at,e.created_at)
    RETURNING id INTO pid;
  ELSE
    UPDATE prospects SET phone=COALESCE(prospects.phone,e.phone), email=COALESCE(prospects.email,e.email),
      property_id=COALESCE(e.property_id,prospects.property_id),
      property_title=COALESCE((SELECT title FROM properties WHERE id=e.property_id),prospects.property_title),
      message=COALESCE(e.message,prospects.message), source=e.source,
      last_enquiry_at=GREATEST(prospects.last_enquiry_at,e.created_at), enquiry_count=prospects.enquiry_count+1
    WHERE prospects.id=pid;
  END IF;
  UPDATE enquiries SET prospect_id=pid WHERE id=e.id;
 END LOOP;
END $$;

-- One prospect converts to at most one customer (enforced by the UNIQUE constraint).
CREATE TABLE IF NOT EXISTS customers (
 id BIGSERIAL PRIMARY KEY,
 prospect_id BIGINT NOT NULL UNIQUE REFERENCES prospects(id),
 name TEXT NOT NULL,
 phone TEXT,
 email TEXT,
 property_id BIGINT REFERENCES properties(id) ON DELETE SET NULL,
 property_title TEXT,
 stage TEXT NOT NULL DEFAULT 'conversation' CHECK (stage IN ('conversation','visited','quotation')),
 interest_level TEXT CHECK (interest_level IN ('low','medium','high')),
 requirements TEXT,
 converted_by BIGINT REFERENCES users(id) ON DELETE SET NULL,
 converted_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
 created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
 updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_customers_stage ON customers(stage, converted_at DESC);

CREATE TABLE IF NOT EXISTS conversations (
 id BIGSERIAL PRIMARY KEY,
 customer_id BIGINT NOT NULL REFERENCES customers(id) ON DELETE CASCADE,
 comm_type TEXT NOT NULL CHECK (comm_type IN ('Call','WhatsApp','Email','Meeting','Note','Other')),
 occurred_at TIMESTAMPTZ NOT NULL,
 details TEXT NOT NULL,
 follow_up_date DATE,
 added_by BIGINT REFERENCES users(id) ON DELETE SET NULL,
 added_by_name TEXT,
 created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_conversations_customer ON conversations(customer_id, occurred_at);

CREATE TABLE IF NOT EXISTS site_visits (
 id BIGSERIAL PRIMARY KEY,
 customer_id BIGINT NOT NULL REFERENCES customers(id) ON DELETE CASCADE,
 property_id BIGINT REFERENCES properties(id) ON DELETE SET NULL,
 property_title TEXT,
 site_location TEXT NOT NULL,
 visit_date DATE NOT NULL,
 visit_time TIME NOT NULL,
 actual_visit_date DATE,
 status TEXT NOT NULL DEFAULT 'Scheduled' CHECK (status IN ('Scheduled','Completed','Cancelled')),
 feedback TEXT,
 notes TEXT,
 created_by BIGINT REFERENCES users(id) ON DELETE SET NULL,
 created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
 updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_site_visits_customer ON site_visits(customer_id, visit_date);

CREATE TABLE IF NOT EXISTS quotations (
 id BIGSERIAL PRIMARY KEY,
 customer_id BIGINT NOT NULL REFERENCES customers(id) ON DELETE CASCADE,
 version INT NOT NULL,
 property_id BIGINT REFERENCES properties(id) ON DELETE SET NULL,
 property_title TEXT NOT NULL,
 base_price NUMERIC(15,2) NOT NULL CHECK (base_price > 0),
 additional_charges NUMERIC(15,2) NOT NULL DEFAULT 0 CHECK (additional_charges >= 0),
 discount NUMERIC(15,2) NOT NULL DEFAULT 0 CHECK (discount >= 0),
 final_quoted NUMERIC(15,2) NOT NULL CHECK (final_quoted >= 0),   -- base + additional - discount, computed by the server
 customer_offer NUMERIC(15,2) CHECK (customer_offer >= 0),
 negotiation_status TEXT NOT NULL DEFAULT 'Pending' CHECK (negotiation_status IN ('Pending','Negotiating','Accepted','Rejected')),
 negotiation_notes TEXT,
 final_agreed_amount NUMERIC(15,2) CHECK (final_agreed_amount >= 0),
 created_by BIGINT REFERENCES users(id) ON DELETE SET NULL,
 created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
 updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
 UNIQUE (customer_id, version)
);

-- One row per save of a quotation, so every change in the negotiation is kept.
CREATE TABLE IF NOT EXISTS negotiation_history (
 id BIGSERIAL PRIMARY KEY,
 customer_id BIGINT NOT NULL REFERENCES customers(id) ON DELETE CASCADE,
 quotation_id BIGINT NOT NULL REFERENCES quotations(id) ON DELETE CASCADE,
 event TEXT NOT NULL CHECK (event IN ('created','updated')),
 negotiation_status TEXT NOT NULL,
 final_quoted NUMERIC(15,2) NOT NULL,
 customer_offer NUMERIC(15,2),
 final_agreed_amount NUMERIC(15,2),
 notes TEXT,
 changed_by BIGINT REFERENCES users(id) ON DELETE SET NULL,
 changed_by_name TEXT,
 created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_negotiation_customer ON negotiation_history(customer_id, created_at);

CREATE TABLE IF NOT EXISTS crm_audit_log (
 id BIGSERIAL PRIMARY KEY,
 customer_id BIGINT REFERENCES customers(id) ON DELETE SET NULL,
 prospect_id BIGINT REFERENCES prospects(id) ON DELETE SET NULL,
 entity_type TEXT NOT NULL,
 entity_id BIGINT,
 action TEXT NOT NULL,
 details JSONB NOT NULL DEFAULT '{}',
 actor_id BIGINT REFERENCES users(id) ON DELETE SET NULL,
 actor_name TEXT,
 created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_audit_customer ON crm_audit_log(customer_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_audit_prospect ON crm_audit_log(prospect_id, created_at DESC);
