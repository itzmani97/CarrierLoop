CREATE TABLE IF NOT EXISTS owner_op_statements (
  id SERIAL PRIMARY KEY,
  organization_id UUID REFERENCES organizations(id),
  statement_number VARCHAR(100) UNIQUE NOT NULL,
  pay_to TEXT NOT NULL DEFAULT '',
  address TEXT NOT NULL DEFAULT '',
  email TEXT NOT NULL DEFAULT '',
  phone TEXT NOT NULL DEFAULT '',
  truck_number TEXT NOT NULL DEFAULT '',
  start_date DATE NOT NULL,
  end_date DATE NOT NULL,
  usd_rate NUMERIC(12, 4) NOT NULL DEFAULT 1.35,
  dispatch_rate NUMERIC(5, 2) NOT NULL DEFAULT 0,
  loads JSONB NOT NULL DEFAULT '[]'::jsonb,
  additions JSONB NOT NULL DEFAULT '[]'::jsonb,
  deductions JSONB NOT NULL DEFAULT '[]'::jsonb,
  gross_cad NUMERIC(12, 2) NOT NULL DEFAULT 0,
  additions_total NUMERIC(12, 2) NOT NULL DEFAULT 0,
  deductions_total NUMERIC(12, 2) NOT NULL DEFAULT 0,
  dispatch_fee NUMERIC(12, 2) NOT NULL DEFAULT 0,
  net_pay NUMERIC(12, 2) NOT NULL DEFAULT 0,
  status VARCHAR(50) NOT NULL DEFAULT 'Draft',
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

UPDATE owner_op_statements
SET organization_id = 'de305d54-75b4-431b-adb2-eb6b9e546013'
WHERE organization_id IS NULL;

ALTER TABLE owner_op_statements
  ALTER COLUMN organization_id SET NOT NULL;

CREATE INDEX IF NOT EXISTS idx_owner_op_statements_period
  ON owner_op_statements (start_date, end_date);
