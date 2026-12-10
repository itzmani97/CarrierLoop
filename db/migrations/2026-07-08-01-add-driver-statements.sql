-- Migration: Add Driver Statements and alter driver_payroll
CREATE TABLE driver_statements (
  id SERIAL PRIMARY KEY,
  driver_id INT NOT NULL REFERENCES drivers(id) ON DELETE CASCADE,
  statement_number VARCHAR(100) UNIQUE NOT NULL,
  start_date DATE NOT NULL,
  end_date DATE NOT NULL,
  additions JSONB DEFAULT '[]'::jsonb,
  deductions JSONB DEFAULT '[]'::jsonb,
  hst_rate NUMERIC(5, 2) NOT NULL DEFAULT 0,
  hst_amount NUMERIC(12, 2) NOT NULL DEFAULT 0,
  gross_pay NUMERIC(12, 2) NOT NULL DEFAULT 0,
  deductions_total NUMERIC(12, 2) NOT NULL DEFAULT 0,
  net_pay NUMERIC(12, 2) NOT NULL DEFAULT 0,
  status VARCHAR(50) NOT NULL DEFAULT 'Draft',
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Alter driver_payroll to allow linking to statements and track adjustments
ALTER TABLE driver_payroll 
  ADD COLUMN statement_id INT REFERENCES driver_statements(id) ON DELETE SET NULL,
  ADD COLUMN sequence INT NOT NULL DEFAULT 0,
  ADD COLUMN adjusted_loaded_miles NUMERIC(10, 2),
  ADD COLUMN adjusted_empty_miles NUMERIC(10, 2),
  ADD COLUMN adjusted_mileage_rate NUMERIC(10, 2),
  ADD COLUMN adjusted_flat_rate NUMERIC(12, 2),
  ADD COLUMN adjusted_accessorials NUMERIC(12, 2),
  ADD COLUMN adjusted_deductions NUMERIC(12, 2);
