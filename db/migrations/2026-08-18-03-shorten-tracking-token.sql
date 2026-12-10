-- Shorten all existing tracking tokens to 10 characters
UPDATE loads SET tracking_token = SUBSTRING(tracking_token FROM 1 FOR 10) WHERE tracking_token IS NOT NULL;

-- Set default value for tracking_token to auto-generate a random 10-character token on creation
ALTER TABLE loads ALTER COLUMN tracking_token SET DEFAULT SUBSTRING(MD5(RANDOM()::TEXT) FROM 1 FOR 10);
