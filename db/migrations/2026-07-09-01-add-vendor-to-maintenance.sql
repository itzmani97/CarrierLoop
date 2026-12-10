-- Add vendor_name and payable_id to maintenance_records
-- Enables linking maintenance transactions to Accounts Payable for auto-sync

ALTER TABLE maintenance_records ADD COLUMN IF NOT EXISTS vendor_name TEXT;
ALTER TABLE maintenance_records ADD COLUMN IF NOT EXISTS payable_id INT;

DO $$ BEGIN
  ALTER TABLE maintenance_records
    ADD CONSTRAINT fk_maintenance_payable
    FOREIGN KEY (payable_id) REFERENCES accounts_payable(id) ON DELETE SET NULL;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

CREATE INDEX IF NOT EXISTS idx_maintenance_records_vendor ON maintenance_records(vendor_name);
CREATE INDEX IF NOT EXISTS idx_maintenance_records_payable_id ON maintenance_records(payable_id);
