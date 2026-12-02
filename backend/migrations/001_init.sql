-- Copyright (c) 2026 PropertyBricks. All Rights Reserved.
-- Proprietary software of Tanmay Nirgude and Sahil Somani. Copying, modification,
-- redistribution, sublicensing or commercial use without written permission is
-- prohibited. See the LICENSE file in the project root.

CREATE TABLE IF NOT EXISTS properties (
 id BIGSERIAL PRIMARY KEY,
 title TEXT NOT NULL,
 property_type TEXT NOT NULL,
 city TEXT NOT NULL,
 state TEXT NOT NULL DEFAULT 'Maharashtra',
 price_label TEXT NOT NULL,
 bedrooms INTEGER,
 bathrooms INTEGER,
 area_sqft INTEGER,
 status TEXT,
 description TEXT,
 featured BOOLEAN DEFAULT FALSE,
 is_demo BOOLEAN DEFAULT TRUE,
 created_at TIMESTAMPTZ DEFAULT NOW()
);
CREATE TABLE IF NOT EXISTS media_files (
 id BIGSERIAL PRIMARY KEY,
 property_id BIGINT REFERENCES properties(id) ON DELETE CASCADE,
 file_name TEXT NOT NULL,
 object_key TEXT UNIQUE,
 file_type TEXT NOT NULL,
 mime_type TEXT,
 file_size BIGINT,
 file_url TEXT NOT NULL,
 alt_text TEXT,
 sort_order INTEGER DEFAULT 0,
 created_at TIMESTAMPTZ DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_properties_city ON properties(city);
CREATE INDEX IF NOT EXISTS idx_properties_type ON properties(property_type);
CREATE INDEX IF NOT EXISTS idx_media_property ON media_files(property_id);