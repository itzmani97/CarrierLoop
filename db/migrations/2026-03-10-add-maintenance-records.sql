CREATE TABLE IF NOT EXISTS maintenance_records (
  id SERIAL PRIMARY KEY,
  asset_type TEXT NOT NULL CHECK (asset_type IN ('truck', 'trailer')),
  asset_id INT NOT NULL,
  service_type TEXT NOT NULL,
  service_date DATE NOT NULL,
  next_due_date DATE,
  vendor TEXT,
  cost NUMERIC(12, 2),
  odometer INT,
  notes TEXT,
  status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'completed')),
  completed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
