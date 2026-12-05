-- Copyright (c) 2026 PropertyBricks. All Rights Reserved.
-- Proprietary software of Tanmay Nirgude and Sahil Somani. Copying, modification,
-- redistribution, sublicensing or commercial use without written permission is
-- prohibited. See the LICENSE file in the project root.

-- Upload Panorama (360° virtual tour): one row per room photo, plus clickable hotspots that jump to another room.
-- The image files live in Cloudflare R2 (uploaded straight from the browser); only their keys are stored here.
-- Safe to run more than once. Deleting a property removes its rooms and hotspots (ON DELETE CASCADE).

CREATE TABLE IF NOT EXISTS panorama_scenes (
  id          BIGSERIAL PRIMARY KEY,
  property_id BIGINT NOT NULL REFERENCES properties(id) ON DELETE CASCADE,
  name        TEXT NOT NULL CHECK (char_length(name) BETWEEN 1 AND 60),
  sort_order  INT NOT NULL DEFAULT 0,
  is_start    BOOLEAN NOT NULL DEFAULT false,
  object_key  TEXT NOT NULL UNIQUE,
  thumb_key   TEXT,
  width       INT NOT NULL CHECK (width > 0),
  height      INT NOT NULL CHECK (height > 0),
  size_bytes  BIGINT NOT NULL CHECK (size_bytes > 0),
  initial_yaw REAL NOT NULL DEFAULT 0,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS panorama_hotspots (
  id              BIGSERIAL PRIMARY KEY,
  scene_id        BIGINT NOT NULL REFERENCES panorama_scenes(id) ON DELETE CASCADE,
  target_scene_id BIGINT NOT NULL REFERENCES panorama_scenes(id) ON DELETE CASCADE,
  label           TEXT NOT NULL CHECK (char_length(label) BETWEEN 1 AND 60),
  yaw             REAL NOT NULL CHECK (yaw BETWEEN -180 AND 180),
  pitch           REAL NOT NULL CHECK (pitch BETWEEN -90 AND 90),
  CHECK (scene_id <> target_scene_id)
);

CREATE INDEX IF NOT EXISTS idx_panorama_scenes_property ON panorama_scenes (property_id, sort_order);
CREATE INDEX IF NOT EXISTS idx_panorama_hotspots_scene ON panorama_hotspots (scene_id);
CREATE INDEX IF NOT EXISTS idx_panorama_hotspots_target ON panorama_hotspots (target_scene_id);
-- At most one start room per property.
CREATE UNIQUE INDEX IF NOT EXISTS uq_panorama_one_start ON panorama_scenes (property_id) WHERE is_start;
