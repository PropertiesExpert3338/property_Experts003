-- Copyright (c) 2026 PropertyBricks. All Rights Reserved.
-- Proprietary software of Tanmay Nirgude and Sahil Somani. Copying, modification,
-- redistribution, sublicensing or commercial use without written permission is
-- prohibited. See the LICENSE file in the project root.

-- Authentication, enquiries and saved plot layouts.
-- Safe to run more than once.

ALTER TABLE properties ADD COLUMN IF NOT EXISTS tag TEXT;

CREATE TABLE IF NOT EXISTS users (
 id BIGSERIAL PRIMARY KEY,
 name TEXT NOT NULL,
 email TEXT NOT NULL,
 password_hash TEXT NOT NULL,
 role TEXT NOT NULL DEFAULT 'user' CHECK (role IN ('user','admin')),
 created_at TIMESTAMPTZ DEFAULT NOW()
);
CREATE UNIQUE INDEX IF NOT EXISTS idx_users_email ON users (lower(email));

CREATE TABLE IF NOT EXISTS enquiries (
 id BIGSERIAL PRIMARY KEY,
 property_id BIGINT REFERENCES properties(id) ON DELETE SET NULL,
 user_id BIGINT REFERENCES users(id) ON DELETE SET NULL,
 source TEXT NOT NULL DEFAULT 'enquiry' CHECK (source IN ('enquiry','contact')),
 name TEXT NOT NULL,
 phone TEXT,
 email TEXT,
 message TEXT,
 status TEXT NOT NULL DEFAULT 'new' CHECK (status IN ('new','contacted','closed')),
 created_at TIMESTAMPTZ DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_enquiries_created ON enquiries(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_enquiries_status ON enquiries(status);

CREATE TABLE IF NOT EXISTS property_plots (
 property_id BIGINT PRIMARY KEY REFERENCES properties(id) ON DELETE CASCADE,
 points JSONB NOT NULL,
 lengths JSONB NOT NULL,
 unit TEXT NOT NULL DEFAULT 'ft' CHECK (unit IN ('ft','m','yd')),
 updated_by BIGINT REFERENCES users(id) ON DELETE SET NULL,
 updated_at TIMESTAMPTZ DEFAULT NOW()
);
