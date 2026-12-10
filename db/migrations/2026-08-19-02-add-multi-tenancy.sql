-- Create organizations table
CREATE TABLE IF NOT EXISTS organizations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  slug TEXT UNIQUE NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Insert default organization
INSERT INTO organizations (id, name, slug)
VALUES ('de305d54-75b4-431b-adb2-eb6b9e546013', 'Rohno Express Ltd.', 'rohno-express')
ON CONFLICT (id) DO NOTHING;

-- Create chat_channels table if missing to prevent migration crashes
CREATE TABLE IF NOT EXISTS chat_channels (
  id SERIAL PRIMARY KEY,
  name VARCHAR(255) NOT NULL,
  is_active BOOLEAN DEFAULT TRUE,
  created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP
);

-- Add organization_id column to tables
ALTER TABLE users ADD COLUMN IF NOT EXISTS organization_id UUID REFERENCES organizations(id);
ALTER TABLE trucks ADD COLUMN IF NOT EXISTS organization_id UUID REFERENCES organizations(id);
ALTER TABLE trailers ADD COLUMN IF NOT EXISTS organization_id UUID REFERENCES organizations(id);
ALTER TABLE drivers ADD COLUMN IF NOT EXISTS organization_id UUID REFERENCES organizations(id);
ALTER TABLE loads ADD COLUMN IF NOT EXISTS organization_id UUID REFERENCES organizations(id);
ALTER TABLE chat_channels ADD COLUMN IF NOT EXISTS organization_id UUID REFERENCES organizations(id);
ALTER TABLE maintenance_records ADD COLUMN IF NOT EXISTS organization_id UUID REFERENCES organizations(id);
ALTER TABLE maintenance_reminders ADD COLUMN IF NOT EXISTS organization_id UUID REFERENCES organizations(id);
ALTER TABLE customers ADD COLUMN IF NOT EXISTS organization_id UUID REFERENCES organizations(id);
ALTER TABLE invoices ADD COLUMN IF NOT EXISTS organization_id UUID REFERENCES organizations(id);
ALTER TABLE expenses ADD COLUMN IF NOT EXISTS organization_id UUID REFERENCES organizations(id);
ALTER TABLE payments ADD COLUMN IF NOT EXISTS organization_id UUID REFERENCES organizations(id);
ALTER TABLE accounts_payable ADD COLUMN IF NOT EXISTS organization_id UUID REFERENCES organizations(id);
ALTER TABLE vendor_payments ADD COLUMN IF NOT EXISTS organization_id UUID REFERENCES organizations(id);
ALTER TABLE bank_accounts ADD COLUMN IF NOT EXISTS organization_id UUID REFERENCES organizations(id);
ALTER TABLE trips ADD COLUMN IF NOT EXISTS organization_id UUID REFERENCES organizations(id);
ALTER TABLE frequent_addresses ADD COLUMN IF NOT EXISTS organization_id UUID REFERENCES organizations(id);
ALTER TABLE vendors ADD COLUMN IF NOT EXISTS organization_id UUID REFERENCES organizations(id);
ALTER TABLE activity_logs ADD COLUMN IF NOT EXISTS organization_id UUID REFERENCES organizations(id);
ALTER TABLE quote_requests ADD COLUMN IF NOT EXISTS organization_id UUID REFERENCES organizations(id);
ALTER TABLE driver_applications ADD COLUMN IF NOT EXISTS organization_id UUID REFERENCES organizations(id);

-- Backfill existing data with default organization
UPDATE users SET organization_id = 'de305d54-75b4-431b-adb2-eb6b9e546013' WHERE organization_id IS NULL;
UPDATE trucks SET organization_id = 'de305d54-75b4-431b-adb2-eb6b9e546013' WHERE organization_id IS NULL;
UPDATE trailers SET organization_id = 'de305d54-75b4-431b-adb2-eb6b9e546013' WHERE organization_id IS NULL;
UPDATE drivers SET organization_id = 'de305d54-75b4-431b-adb2-eb6b9e546013' WHERE organization_id IS NULL;
UPDATE loads SET organization_id = 'de305d54-75b4-431b-adb2-eb6b9e546013' WHERE organization_id IS NULL;
UPDATE chat_channels SET organization_id = 'de305d54-75b4-431b-adb2-eb6b9e546013' WHERE organization_id IS NULL;
UPDATE maintenance_records SET organization_id = 'de305d54-75b4-431b-adb2-eb6b9e546013' WHERE organization_id IS NULL;
UPDATE maintenance_reminders SET organization_id = 'de305d54-75b4-431b-adb2-eb6b9e546013' WHERE organization_id IS NULL;
UPDATE customers SET organization_id = 'de305d54-75b4-431b-adb2-eb6b9e546013' WHERE organization_id IS NULL;
UPDATE invoices SET organization_id = 'de305d54-75b4-431b-adb2-eb6b9e546013' WHERE organization_id IS NULL;
UPDATE expenses SET organization_id = 'de305d54-75b4-431b-adb2-eb6b9e546013' WHERE organization_id IS NULL;
UPDATE payments SET organization_id = 'de305d54-75b4-431b-adb2-eb6b9e546013' WHERE organization_id IS NULL;
UPDATE accounts_payable SET organization_id = 'de305d54-75b4-431b-adb2-eb6b9e546013' WHERE organization_id IS NULL;
UPDATE vendor_payments SET organization_id = 'de305d54-75b4-431b-adb2-eb6b9e546013' WHERE organization_id IS NULL;
UPDATE bank_accounts SET organization_id = 'de305d54-75b4-431b-adb2-eb6b9e546013' WHERE organization_id IS NULL;
UPDATE trips SET organization_id = 'de305d54-75b4-431b-adb2-eb6b9e546013' WHERE organization_id IS NULL;
UPDATE frequent_addresses SET organization_id = 'de305d54-75b4-431b-adb2-eb6b9e546013' WHERE organization_id IS NULL;
UPDATE vendors SET organization_id = 'de305d54-75b4-431b-adb2-eb6b9e546013' WHERE organization_id IS NULL;
UPDATE activity_logs SET organization_id = 'de305d54-75b4-431b-adb2-eb6b9e546013' WHERE organization_id IS NULL;
UPDATE quote_requests SET organization_id = 'de305d54-75b4-431b-adb2-eb6b9e546013' WHERE organization_id IS NULL;
UPDATE driver_applications SET organization_id = 'de305d54-75b4-431b-adb2-eb6b9e546013' WHERE organization_id IS NULL;

-- Set organization_id columns to NOT NULL
ALTER TABLE users ALTER COLUMN organization_id SET NOT NULL;
ALTER TABLE trucks ALTER COLUMN organization_id SET NOT NULL;
ALTER TABLE trailers ALTER COLUMN organization_id SET NOT NULL;
ALTER TABLE drivers ALTER COLUMN organization_id SET NOT NULL;
ALTER TABLE loads ALTER COLUMN organization_id SET NOT NULL;
ALTER TABLE chat_channels ALTER COLUMN organization_id SET NOT NULL;
ALTER TABLE maintenance_records ALTER COLUMN organization_id SET NOT NULL;
ALTER TABLE maintenance_reminders ALTER COLUMN organization_id SET NOT NULL;
ALTER TABLE customers ALTER COLUMN organization_id SET NOT NULL;
ALTER TABLE invoices ALTER COLUMN organization_id SET NOT NULL;
ALTER TABLE expenses ALTER COLUMN organization_id SET NOT NULL;
ALTER TABLE payments ALTER COLUMN organization_id SET NOT NULL;
ALTER TABLE accounts_payable ALTER COLUMN organization_id SET NOT NULL;
ALTER TABLE vendor_payments ALTER COLUMN organization_id SET NOT NULL;
ALTER TABLE bank_accounts ALTER COLUMN organization_id SET NOT NULL;
ALTER TABLE trips ALTER COLUMN organization_id SET NOT NULL;
ALTER TABLE frequent_addresses ALTER COLUMN organization_id SET NOT NULL;
ALTER TABLE vendors ALTER COLUMN organization_id SET NOT NULL;
ALTER TABLE activity_logs ALTER COLUMN organization_id SET NOT NULL;
ALTER TABLE quote_requests ALTER COLUMN organization_id SET NOT NULL;
ALTER TABLE driver_applications ALTER COLUMN organization_id SET NOT NULL;
