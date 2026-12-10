-- Shorten all existing tracking tokens to unique 6-digit numeric strings (e.g. 100000 + id)
-- Using modulo to ensure they fit in 6 digits (100000 to 999999)
UPDATE loads SET tracking_token = (100000 + (id % 900000))::text WHERE tracking_token IS NOT NULL;

-- Set default value for tracking_token to auto-generate a random 6-digit numeric token on creation
ALTER TABLE loads ALTER COLUMN tracking_token SET DEFAULT (floor(random() * 900000 + 100000)::text);
