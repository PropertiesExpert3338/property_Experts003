-- Copyright (c) 2026 PropertyBricks. All Rights Reserved.
-- Proprietary software of Tanmay Nirgude and Sahil Somani. Copying, modification,
-- redistribution, sublicensing or commercial use without written permission is
-- prohibited. See the LICENSE file in the project root.

-- Tracks whether the email notification for an enquiry went out.
-- Existing rows were never emailed, so they default to 'skipped'.
ALTER TABLE enquiries ADD COLUMN IF NOT EXISTS email_status TEXT NOT NULL DEFAULT 'skipped' CHECK (email_status IN ('sent','failed','skipped'));
