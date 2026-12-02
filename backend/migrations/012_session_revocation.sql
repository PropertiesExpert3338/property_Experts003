-- Copyright (c) 2026 PropertyBricks. All Rights Reserved.
-- Proprietary software of Tanmay Nirgude and Sahil Somani. Copying, modification,
-- redistribution, sublicensing or commercial use without written permission is
-- prohibited. See the LICENSE file in the project root.

-- Resetting a staff password now signs out every session that used the old one. Safe to run more than once.
ALTER TABLE users ADD COLUMN IF NOT EXISTS password_changed_at TIMESTAMPTZ;
