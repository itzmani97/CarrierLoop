-- Migration: Add Quick Tracking Links (Trucker Tools-style standalone live tracking)
CREATE TABLE IF NOT EXISTS quick_tracking_links (
  id SERIAL PRIMARY KEY,
  tracking_token TEXT UNIQUE NOT NULL,
  reference_number TEXT,
  driver_id INT NOT NULL REFERENCES drivers(id) ON DELETE CASCADE,
  pickup_address TEXT NOT NULL,
  pickup_city TEXT,
  pickup_datetime TIMESTAMPTZ,
  delivery_address TEXT NOT NULL,
  delivery_city TEXT,
  delivery_datetime TIMESTAMPTZ,
  commodity TEXT,
  notes TEXT,
  status TEXT NOT NULL DEFAULT 'Active',
  organization_id UUID NOT NULL REFERENCES organizations(id) DEFAULT COALESCE(NULLIF(current_setting('app.current_tenant', true), '')::UUID, 'de305d54-75b4-431b-adb2-eb6b9e546013'::UUID),
  created_by UUID REFERENCES users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Indexes for performance
CREATE INDEX IF NOT EXISTS idx_quick_tracking_links_token ON quick_tracking_links(tracking_token);
CREATE INDEX IF NOT EXISTS idx_quick_tracking_links_driver ON quick_tracking_links(driver_id);
CREATE INDEX IF NOT EXISTS idx_quick_tracking_links_org ON quick_tracking_links(organization_id);
CREATE INDEX IF NOT EXISTS idx_quick_tracking_links_status ON quick_tracking_links(status);

-- Enable Row Level Security (RLS) for tenant isolation
ALTER TABLE quick_tracking_links ENABLE ROW LEVEL SECURITY;
ALTER TABLE quick_tracking_links FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS tenant_isolation_policy ON quick_tracking_links;
CREATE POLICY tenant_isolation_policy ON quick_tracking_links
  FOR ALL
  USING (
    organization_id = NULLIF(current_setting('app.current_tenant', true), '')::UUID 
    OR current_setting('app.bypass_tenant', true) = 'true' 
    OR organization_id = 'de305d54-75b4-431b-adb2-eb6b9e546013'::UUID
  )
  WITH CHECK (
    organization_id = NULLIF(current_setting('app.current_tenant', true), '')::UUID 
    OR current_setting('app.bypass_tenant', true) = 'true' 
    OR organization_id = 'de305d54-75b4-431b-adb2-eb6b9e546013'::UUID
  );
