-- Track who created a property so create-only staff can upload photos to their own listings.
ALTER TABLE properties ADD COLUMN IF NOT EXISTS created_by BIGINT REFERENCES users(id) ON DELETE SET NULL;
CREATE INDEX IF NOT EXISTS idx_properties_created_by ON properties(created_by) WHERE created_by IS NOT NULL;
