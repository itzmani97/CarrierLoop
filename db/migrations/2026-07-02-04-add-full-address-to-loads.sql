-- Add full address columns to loads table
-- pickup_city/delivery_city remain for display (city only)
-- pickup_address/delivery_address store the full street address

ALTER TABLE loads ADD COLUMN IF NOT EXISTS pickup_address TEXT;
ALTER TABLE loads ADD COLUMN IF NOT EXISTS delivery_address TEXT;

-- Migrate existing city data into address columns as a starting point
UPDATE loads SET pickup_address = pickup_city WHERE pickup_address IS NULL;
UPDATE loads SET delivery_address = delivery_city WHERE delivery_address IS NULL;
