-- Migration to add location city and ETA fields to location_logs
ALTER TABLE location_logs ADD COLUMN IF NOT EXISTS location_city TEXT;
ALTER TABLE location_logs ADD COLUMN IF NOT EXISTS next_stop_name VARCHAR(100);
ALTER TABLE location_logs ADD COLUMN IF NOT EXISTS next_stop_eta TIMESTAMPTZ;
