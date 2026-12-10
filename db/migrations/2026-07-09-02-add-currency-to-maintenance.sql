-- Add currency column to maintenance_records to track whether the amount is USD or CAD
-- Default to 'USD' for backward compatibility with existing records
ALTER TABLE maintenance_records
  ADD COLUMN IF NOT EXISTS currency TEXT NOT NULL DEFAULT 'USD'
  CHECK (currency IN ('USD', 'CAD'));
