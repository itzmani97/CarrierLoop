-- Create a table for storing GPS location logs from driver pings
CREATE TABLE IF NOT EXISTS location_logs (
  id SERIAL PRIMARY KEY,
  load_id INT NOT NULL REFERENCES loads(id) ON DELETE CASCADE,
  latitude NUMERIC(9, 6) NOT NULL,
  longitude NUMERIC(9, 6) NOT NULL,
  speed_mph NUMERIC(5, 2),
  battery_level INT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Add index on load_id and created_at for fast retrieval of latest locations
CREATE INDEX IF NOT EXISTS idx_location_logs_load_id_created_at 
ON location_logs(load_id, created_at DESC);

-- Add tracking_token to loads for secure public tracking access
ALTER TABLE loads ADD COLUMN IF NOT EXISTS tracking_token TEXT UNIQUE;

-- Generate MD5 tracking tokens for all existing loads
UPDATE loads SET tracking_token = MD5(RANDOM()::TEXT || id::TEXT) WHERE tracking_token IS NULL;
