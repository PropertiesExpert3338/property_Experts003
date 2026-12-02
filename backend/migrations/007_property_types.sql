-- Copyright (c) 2026 PropertyBricks. All Rights Reserved.
-- Proprietary software of Tanmay Nirgude and Sahil Somani. Copying, modification,
-- redistribution, sublicensing or commercial use without written permission is
-- prohibited. See the LICENSE file in the project root.

ALTER TABLE properties ADD COLUMN IF NOT EXISTS property_main_type TEXT;
ALTER TABLE properties ADD COLUMN IF NOT EXISTS property_subtype TEXT;

UPDATE properties
SET property_main_type = CASE
  WHEN lower(COALESCE(property_type, '')) LIKE '%rent%' THEN 'Rentals'
  WHEN lower(COALESCE(property_type, '')) LIKE '%plot%'
    OR lower(COALESCE(property_type, '')) LIKE '%land%'
    OR lower(COALESCE(property_type, '')) LIKE '%agricultural%'
    OR lower(COALESCE(property_type, '')) LIKE '%farm land%' THEN 'Plots / Lands'
  ELSE 'Properties / Commercial Properties'
END,
property_subtype = CASE
  WHEN lower(COALESCE(property_type, '')) LIKE '%rent%' THEN 'Apartment for Rent'
  WHEN lower(COALESCE(property_type, '')) LIKE '%plot%' THEN 'Residential Plot'
  WHEN lower(COALESCE(property_type, '')) LIKE '%land%' THEN 'Agricultural Land'
  ELSE COALESCE(property_type, 'Residential Flat')
END
WHERE property_main_type IS NULL OR property_subtype IS NULL;

ALTER TABLE properties ALTER COLUMN property_main_type SET NOT NULL;
ALTER TABLE properties ALTER COLUMN property_subtype SET NOT NULL;

CREATE INDEX IF NOT EXISTS idx_properties_main_type ON properties(property_main_type);
CREATE INDEX IF NOT EXISTS idx_properties_subtype ON properties(property_subtype);
