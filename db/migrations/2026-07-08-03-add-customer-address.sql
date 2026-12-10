-- Add address field to customers
ALTER TABLE customers ADD COLUMN IF NOT EXISTS address TEXT;
