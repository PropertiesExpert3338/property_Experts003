-- Copyright (c) 2026 PropertyBricks. All Rights Reserved.
-- Proprietary software of Tanmay Nirgude and Sahil Somani. Copying, modification,
-- redistribution, sublicensing or commercial use without written permission is
-- prohibited. See the LICENSE file in the project root.

-- Optional location (city/area) the enquirer enters on the property enquiry form. Shown as "NA" in the email when empty.
ALTER TABLE enquiries ADD COLUMN IF NOT EXISTS location TEXT;
