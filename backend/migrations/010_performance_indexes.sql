-- Copyright (c) 2026 PropertyBricks. All Rights Reserved.
-- Proprietary software of Tanmay Nirgude and Sahil Somani. Copying, modification,
-- redistribution, sublicensing or commercial use without written permission is
-- prohibited. See the LICENSE file in the project root.

-- Indexes that match the exact ORDER BY of the public listing, plus the photo lookup. Safe to run more than once.

-- Default "Featured first" sort: lets Postgres read the first page straight from the index instead of sorting every row.
CREATE INDEX IF NOT EXISTS idx_properties_featured_created ON properties (featured DESC, created_at DESC, id DESC);

-- "Largest area" sort.
CREATE INDEX IF NOT EXISTS idx_properties_area ON properties (area_sqft DESC NULLS LAST, id DESC);

-- Photos for a page of listings: found and already in display order, only for images.
CREATE INDEX IF NOT EXISTS idx_media_property_images ON media_files (property_id, sort_order, id) WHERE file_type = 'image';

-- City filter + sort together (the most common filter on the home page).
CREATE INDEX IF NOT EXISTS idx_properties_city_featured ON properties (city, featured DESC, created_at DESC);
