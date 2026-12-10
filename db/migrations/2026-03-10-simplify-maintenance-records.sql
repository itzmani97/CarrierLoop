DROP TABLE IF EXISTS maintenance_records;

CREATE TABLE maintenance_records (
  id SERIAL PRIMARY KEY,
  service_date DATE NOT NULL,
  unit_number TEXT NOT NULL,
  total_amount NUMERIC(12, 2) NOT NULL,
  description TEXT NOT NULL,
  odometer INT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
