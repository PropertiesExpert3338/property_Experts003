-- Copyright (c) 2026 PropertyBricks. All Rights Reserved.
-- Proprietary software of Tanmay Nirgude and Sahil Somani. Copying, modification,
-- redistribution, sublicensing or commercial use without written permission is
-- prohibited. See the LICENSE file in the project root.

-- City filter clean-up. Safe to run more than once.
-- 1) trim and collapse repeated spaces: "Nashik " / "Navi  Mumbai" -> "Nashik" / "Navi Mumbai"
UPDATE properties SET city = regexp_replace(btrim(city), '\s+', ' ', 'g') WHERE city <> regexp_replace(btrim(city), '\s+', ' ', 'g');
-- 2) one spelling per city: "nashik" / "NASHIK" become the spelling used most often ("Nashik")
WITH counts AS (SELECT city, lower(city) AS k, COUNT(*) AS n FROM properties GROUP BY city),
     best AS (SELECT DISTINCT ON (k) k, city AS canon FROM counts ORDER BY k, n DESC, city)
UPDATE properties p SET city = b.canon FROM best b WHERE lower(p.city) = b.k AND p.city <> b.canon;
-- 3) the city filter compares case-insensitively; this index keeps that fast
CREATE INDEX IF NOT EXISTS idx_properties_city_ci ON properties (lower(btrim(city)));
