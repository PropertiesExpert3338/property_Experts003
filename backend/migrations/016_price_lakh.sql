-- Performance: store each listing's price as a number (in lakh) once, instead of working it out from the price text on every
-- search. "₹2.85 Cr" -> 285, "₹48 Lac" -> 48, anything unreadable -> 0 (the same rule the API used before).
-- It is a GENERATED column, so it always follows price_label by itself: no code has to remember to update it.
-- Safe to run more than once. Adding it rewrites the table once, which is instant for thousands of listings.
ALTER TABLE properties ADD COLUMN IF NOT EXISTS price_lakh NUMERIC GENERATED ALWAYS AS (
  CASE WHEN regexp_replace(price_label, '[^0-9.]', '', 'g') ~ '^[0-9]+(\.[0-9]+)?$'
       THEN regexp_replace(price_label, '[^0-9.]', '', 'g')::numeric ELSE 0 END
  * CASE WHEN price_label ~* 'cr' THEN 100 ELSE 1 END
) STORED;
-- Budget filters and "price low to high / high to low" can read this index instead of scanning and recalculating every row.
CREATE INDEX IF NOT EXISTS idx_properties_price_lakh ON properties (price_lakh, id DESC) WHERE listing_status = 'published';
