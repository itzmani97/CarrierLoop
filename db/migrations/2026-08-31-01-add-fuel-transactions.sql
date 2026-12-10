CREATE TABLE IF NOT EXISTS fuel_transactions (
  id SERIAL PRIMARY KEY,
  card_number TEXT NOT NULL,
  transaction_date DATE NOT NULL,
  invoice_number TEXT NOT NULL,
  truck_id INT REFERENCES trucks(id) ON DELETE SET NULL,
  unit_number TEXT NOT NULL,
  driver_name TEXT,
  odometer NUMERIC,
  location_name TEXT,
  city TEXT,
  state_province TEXT,
  fee NUMERIC(10, 2) NOT NULL DEFAULT 0,
  item_type TEXT NOT NULL, -- ULSD, DEFD, ULSR, etc.
  unit_price NUMERIC(10, 4),
  quantity NUMERIC(10, 2) NOT NULL DEFAULT 0,
  amount NUMERIC(10, 2) NOT NULL,
  currency TEXT NOT NULL DEFAULT 'CAD',
  unit_of_measure TEXT NOT NULL DEFAULT 'Liters',
  organization_id UUID DEFAULT COALESCE(NULLIF(current_setting('app.current_tenant', true), '')::UUID, 'de305d54-75b4-431b-adb2-eb6b9e546013'::UUID),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Unique constraint to prevent duplicate imports
CREATE UNIQUE INDEX IF NOT EXISTS uq_fuel_transactions_record 
ON fuel_transactions (card_number, invoice_number, item_type, transaction_date, amount);

CREATE INDEX IF NOT EXISTS idx_fuel_transactions_unit ON fuel_transactions(unit_number);
CREATE INDEX IF NOT EXISTS idx_fuel_transactions_truck_id ON fuel_transactions(truck_id);
CREATE INDEX IF NOT EXISTS idx_fuel_transactions_card ON fuel_transactions(card_number);
CREATE INDEX IF NOT EXISTS idx_fuel_transactions_date ON fuel_transactions(transaction_date);
CREATE INDEX IF NOT EXISTS idx_fuel_transactions_org_date ON fuel_transactions(organization_id, transaction_date);

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'tms_app_role') THEN
    GRANT ALL PRIVILEGES ON TABLE fuel_transactions TO tms_app_role;
    GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO tms_app_role;
  END IF;
END
$$;
