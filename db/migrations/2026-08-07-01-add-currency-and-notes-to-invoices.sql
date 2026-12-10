-- Add currency and notes columns to invoices table
ALTER TABLE invoices ADD COLUMN IF NOT EXISTS currency TEXT;
ALTER TABLE invoices ADD COLUMN IF NOT EXISTS notes TEXT;
