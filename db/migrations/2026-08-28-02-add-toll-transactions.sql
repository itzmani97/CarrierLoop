CREATE TABLE IF NOT EXISTS toll_transactions (
  id SERIAL PRIMARY KEY,
  lane_txn_id TEXT UNIQUE NOT NULL,
  tag_number TEXT NOT NULL,
  truck_id INT REFERENCES trucks(id) ON DELETE SET NULL,
  unit_number TEXT,
  agency TEXT,
  entry_plaza TEXT,
  exit_plaza TEXT,
  class_code TEXT,
  toll_date DATE NOT NULL,
  exit_time TIME,
  amount_usd NUMERIC(10, 2) NOT NULL,
  exchange_rate NUMERIC(6, 4) NOT NULL DEFAULT 1.4000,
  amount_cad NUMERIC(10, 2) NOT NULL,
  organization_id UUID DEFAULT COALESCE(NULLIF(current_setting('app.current_tenant', true), '')::UUID, 'de305d54-75b4-431b-adb2-eb6b9e546013'::UUID),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_toll_transactions_tag ON toll_transactions(tag_number);
CREATE INDEX IF NOT EXISTS idx_toll_transactions_unit ON toll_transactions(unit_number);
CREATE INDEX IF NOT EXISTS idx_toll_transactions_date ON toll_transactions(toll_date);
CREATE INDEX IF NOT EXISTS idx_toll_transactions_org_date ON toll_transactions(organization_id, toll_date);
