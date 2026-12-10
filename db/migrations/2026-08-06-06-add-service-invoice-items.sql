-- Add invoice_type to distinguish broker invoices from service invoices
ALTER TABLE invoices ADD COLUMN IF NOT EXISTS invoice_type TEXT NOT NULL DEFAULT 'broker';

-- Service-specific fields on the invoice itself
ALTER TABLE invoices ADD COLUMN IF NOT EXISTS service_type TEXT;          -- e.g. Repair, Maintenance, Towing, Storage
ALTER TABLE invoices ADD COLUMN IF NOT EXISTS service_description TEXT;  -- overall job description / notes
ALTER TABLE invoices ADD COLUMN IF NOT EXISTS vehicle_unit TEXT;         -- unit number of vehicle serviced
ALTER TABLE invoices ADD COLUMN IF NOT EXISTS vehicle_vin TEXT;          -- VIN if needed
ALTER TABLE invoices ADD COLUMN IF NOT EXISTS tax_rate NUMERIC(5,2) DEFAULT 0;  -- tax percentage
ALTER TABLE invoices ADD COLUMN IF NOT EXISTS discount_amount NUMERIC(12,2) DEFAULT 0;

-- Line items table for parts and labour
CREATE TABLE IF NOT EXISTS service_invoice_items (
  id SERIAL PRIMARY KEY,
  invoice_id INT NOT NULL REFERENCES invoices(id) ON DELETE CASCADE,
  category TEXT NOT NULL DEFAULT 'labour',    -- 'parts', 'labour', 'other'
  description TEXT NOT NULL,
  quantity NUMERIC(10,2) NOT NULL DEFAULT 1,
  unit_price NUMERIC(12,2) NOT NULL DEFAULT 0,
  amount NUMERIC(12,2) GENERATED ALWAYS AS (quantity * unit_price) STORED,
  sort_order INT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_service_invoice_items_invoice_id ON service_invoice_items(invoice_id);
