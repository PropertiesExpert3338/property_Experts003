-- Copyright (c) 2026 PropertyBricks. All Rights Reserved.
-- Proprietary software of Tanmay Nirgude and Sahil Somani. Copying, modification,
-- redistribution, sublicensing or commercial use without written permission is
-- prohibited. See the LICENSE file in the project root.

-- Client listings: signed-in visitors list their own property.
--  * properties gets three columns (where the listing came from, whether it is visible, its street address);
--  * the owner's private details live in their OWN table, so a "SELECT * FROM properties" can never leak them.
-- Safe to run more than once. Existing listings stay exactly as they are (source 'admin', status 'published').

ALTER TABLE properties ADD COLUMN IF NOT EXISTS listing_source TEXT NOT NULL DEFAULT 'admin';
ALTER TABLE properties ADD COLUMN IF NOT EXISTS listing_status TEXT NOT NULL DEFAULT 'published';
ALTER TABLE properties ADD COLUMN IF NOT EXISTS property_address TEXT;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'properties_listing_source_check') THEN
    ALTER TABLE properties ADD CONSTRAINT properties_listing_source_check CHECK (listing_source IN ('admin','client'));
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'properties_listing_status_check') THEN
    ALTER TABLE properties ADD CONSTRAINT properties_listing_status_check CHECK (listing_status IN ('pending','published','unpublished'));
  END IF;
END $$;

-- Private details of the person who listed the property. Only administrators ever read this table.
CREATE TABLE IF NOT EXISTS listing_owners (
  property_id BIGINT PRIMARY KEY REFERENCES properties(id) ON DELETE CASCADE,
  user_id     BIGINT REFERENCES users(id) ON DELETE SET NULL,
  owner_name  TEXT NOT NULL CHECK (char_length(owner_name) BETWEEN 2 AND 80),
  owner_phone TEXT NOT NULL CHECK (char_length(owner_phone) BETWEEN 10 AND 16),
  owner_address TEXT NOT NULL CHECK (char_length(owner_address) BETWEEN 5 AND 300),
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Small partial indexes: the public listing query only has to skip the few rows that are not published,
-- and "client listings" lookups stay fast without slowing down inserts of normal listings.
CREATE INDEX IF NOT EXISTS idx_properties_client ON properties (id DESC) WHERE listing_source = 'client';
CREATE INDEX IF NOT EXISTS idx_properties_not_published ON properties (id) WHERE listing_status <> 'published';
CREATE INDEX IF NOT EXISTS idx_listing_owners_user ON listing_owners (user_id);
