-- Migration: Decouple GPS Tracking
-- Add permanent tracker identifier to drivers
ALTER TABLE drivers ADD COLUMN IF NOT EXISTS tracker_id TEXT UNIQUE;

-- Create gps_pings table for decoupled driver/unit tracking
CREATE TABLE IF NOT EXISTS gps_pings (
  id SERIAL PRIMARY KEY,
  driver_id INT REFERENCES drivers(id) ON DELETE SET NULL,
  latitude NUMERIC(9, 6) NOT NULL,
  longitude NUMERIC(9, 6) NOT NULL,
  speed_mph NUMERIC(5, 2),
  battery_level INT,
  location_city TEXT,
  organization_id UUID NOT NULL REFERENCES organizations(id) DEFAULT 'de305d54-75b4-431b-adb2-eb6b9e546013',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Add index on driver_id and created_at for fast retrieval of latest locations
CREATE INDEX IF NOT EXISTS idx_gps_pings_driver_id_created_at 
ON gps_pings(driver_id, created_at DESC);

-- Enable Row Level Security (RLS) for tenant isolation
ALTER TABLE gps_pings ENABLE ROW LEVEL SECURITY;
ALTER TABLE gps_pings FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS tenant_isolation_policy ON gps_pings;
CREATE POLICY tenant_isolation_policy ON gps_pings
  FOR ALL
  USING (organization_id = COALESCE(NULLIF(current_setting('app.current_tenant', true), '')::UUID, 'de305d54-75b4-431b-adb2-eb6b9e546013'::UUID))
  WITH CHECK (organization_id = COALESCE(NULLIF(current_setting('app.current_tenant', true), '')::UUID, 'de305d54-75b4-431b-adb2-eb6b9e546013'::UUID));
