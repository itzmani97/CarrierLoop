-- Enable Row Level Security on all tenant tables
ALTER TABLE users ENABLE ROW LEVEL SECURITY;
ALTER TABLE trucks ENABLE ROW LEVEL SECURITY;
ALTER TABLE trailers ENABLE ROW LEVEL SECURITY;
ALTER TABLE drivers ENABLE ROW LEVEL SECURITY;
ALTER TABLE loads ENABLE ROW LEVEL SECURITY;
ALTER TABLE chat_channels ENABLE ROW LEVEL SECURITY;
ALTER TABLE maintenance_records ENABLE ROW LEVEL SECURITY;
ALTER TABLE maintenance_reminders ENABLE ROW LEVEL SECURITY;
ALTER TABLE customers ENABLE ROW LEVEL SECURITY;
ALTER TABLE invoices ENABLE ROW LEVEL SECURITY;
ALTER TABLE expenses ENABLE ROW LEVEL SECURITY;
ALTER TABLE payments ENABLE ROW LEVEL SECURITY;
ALTER TABLE accounts_payable ENABLE ROW LEVEL SECURITY;
ALTER TABLE vendor_payments ENABLE ROW LEVEL SECURITY;
ALTER TABLE bank_accounts ENABLE ROW LEVEL SECURITY;
ALTER TABLE trips ENABLE ROW LEVEL SECURITY;
ALTER TABLE frequent_addresses ENABLE ROW LEVEL SECURITY;
ALTER TABLE vendors ENABLE ROW LEVEL SECURITY;
ALTER TABLE activity_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE quote_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE driver_applications ENABLE ROW LEVEL SECURITY;

-- Recreate policies (drop first to prevent duplicate errors)
DROP POLICY IF EXISTS tenant_isolation_policy ON users;
DROP POLICY IF EXISTS tenant_isolation_policy ON trucks;
DROP POLICY IF EXISTS tenant_isolation_policy ON trailers;
DROP POLICY IF EXISTS tenant_isolation_policy ON drivers;
DROP POLICY IF EXISTS tenant_isolation_policy ON loads;
DROP POLICY IF EXISTS tenant_isolation_policy ON chat_channels;
DROP POLICY IF EXISTS tenant_isolation_policy ON maintenance_records;
DROP POLICY IF EXISTS tenant_isolation_policy ON maintenance_reminders;
DROP POLICY IF EXISTS tenant_isolation_policy ON customers;
DROP POLICY IF EXISTS tenant_isolation_policy ON invoices;
DROP POLICY IF EXISTS tenant_isolation_policy ON expenses;
DROP POLICY IF EXISTS tenant_isolation_policy ON payments;
DROP POLICY IF EXISTS tenant_isolation_policy ON accounts_payable;
DROP POLICY IF EXISTS tenant_isolation_policy ON vendor_payments;
DROP POLICY IF EXISTS tenant_isolation_policy ON bank_accounts;
DROP POLICY IF EXISTS tenant_isolation_policy ON trips;
DROP POLICY IF EXISTS tenant_isolation_policy ON frequent_addresses;
DROP POLICY IF EXISTS tenant_isolation_policy ON vendors;
DROP POLICY IF EXISTS tenant_isolation_policy ON activity_logs;
DROP POLICY IF EXISTS tenant_isolation_policy ON quote_requests;
DROP POLICY IF EXISTS tenant_isolation_policy ON driver_applications;

-- Create policies for normal tenant isolation or bypass settings
CREATE POLICY tenant_isolation_policy ON users
  USING (organization_id = NULLIF(current_setting('app.current_tenant', true), '')::UUID OR current_setting('app.bypass_tenant', true) = 'true');

CREATE POLICY tenant_isolation_policy ON trucks
  USING (organization_id = NULLIF(current_setting('app.current_tenant', true), '')::UUID OR current_setting('app.bypass_tenant', true) = 'true');

CREATE POLICY tenant_isolation_policy ON trailers
  USING (organization_id = NULLIF(current_setting('app.current_tenant', true), '')::UUID OR current_setting('app.bypass_tenant', true) = 'true');

CREATE POLICY tenant_isolation_policy ON drivers
  USING (organization_id = NULLIF(current_setting('app.current_tenant', true), '')::UUID OR current_setting('app.bypass_tenant', true) = 'true');

CREATE POLICY tenant_isolation_policy ON loads
  USING (organization_id = NULLIF(current_setting('app.current_tenant', true), '')::UUID OR current_setting('app.bypass_tenant', true) = 'true');

CREATE POLICY tenant_isolation_policy ON chat_channels
  USING (organization_id = NULLIF(current_setting('app.current_tenant', true), '')::UUID OR current_setting('app.bypass_tenant', true) = 'true');

CREATE POLICY tenant_isolation_policy ON maintenance_records
  USING (organization_id = NULLIF(current_setting('app.current_tenant', true), '')::UUID OR current_setting('app.bypass_tenant', true) = 'true');

CREATE POLICY tenant_isolation_policy ON maintenance_reminders
  USING (organization_id = NULLIF(current_setting('app.current_tenant', true), '')::UUID OR current_setting('app.bypass_tenant', true) = 'true');

CREATE POLICY tenant_isolation_policy ON customers
  USING (organization_id = NULLIF(current_setting('app.current_tenant', true), '')::UUID OR current_setting('app.bypass_tenant', true) = 'true');

CREATE POLICY tenant_isolation_policy ON invoices
  USING (organization_id = NULLIF(current_setting('app.current_tenant', true), '')::UUID OR current_setting('app.bypass_tenant', true) = 'true');

CREATE POLICY tenant_isolation_policy ON expenses
  USING (organization_id = NULLIF(current_setting('app.current_tenant', true), '')::UUID OR current_setting('app.bypass_tenant', true) = 'true');

CREATE POLICY tenant_isolation_policy ON payments
  USING (organization_id = NULLIF(current_setting('app.current_tenant', true), '')::UUID OR current_setting('app.bypass_tenant', true) = 'true');

CREATE POLICY tenant_isolation_policy ON accounts_payable
  USING (organization_id = NULLIF(current_setting('app.current_tenant', true), '')::UUID OR current_setting('app.bypass_tenant', true) = 'true');

CREATE POLICY tenant_isolation_policy ON vendor_payments
  USING (organization_id = NULLIF(current_setting('app.current_tenant', true), '')::UUID OR current_setting('app.bypass_tenant', true) = 'true');

CREATE POLICY tenant_isolation_policy ON bank_accounts
  USING (organization_id = NULLIF(current_setting('app.current_tenant', true), '')::UUID OR current_setting('app.bypass_tenant', true) = 'true');

CREATE POLICY tenant_isolation_policy ON trips
  USING (organization_id = NULLIF(current_setting('app.current_tenant', true), '')::UUID OR current_setting('app.bypass_tenant', true) = 'true');

CREATE POLICY tenant_isolation_policy ON frequent_addresses
  USING (organization_id = NULLIF(current_setting('app.current_tenant', true), '')::UUID OR current_setting('app.bypass_tenant', true) = 'true');

CREATE POLICY tenant_isolation_policy ON vendors
  USING (organization_id = NULLIF(current_setting('app.current_tenant', true), '')::UUID OR current_setting('app.bypass_tenant', true) = 'true');

CREATE POLICY tenant_isolation_policy ON activity_logs
  USING (organization_id = NULLIF(current_setting('app.current_tenant', true), '')::UUID OR current_setting('app.bypass_tenant', true) = 'true');

CREATE POLICY tenant_isolation_policy ON quote_requests
  USING (organization_id = NULLIF(current_setting('app.current_tenant', true), '')::UUID OR current_setting('app.bypass_tenant', true) = 'true');

CREATE POLICY tenant_isolation_policy ON driver_applications
  USING (organization_id = NULLIF(current_setting('app.current_tenant', true), '')::UUID OR current_setting('app.bypass_tenant', true) = 'true');
