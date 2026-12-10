ALTER TABLE fuel_transactions ADD COLUMN IF NOT EXISTS total_amount NUMERIC(10, 2);

-- Update existing rows if any
UPDATE fuel_transactions SET total_amount = COALESCE(amount, 0) + COALESCE(fee, 0) WHERE total_amount IS NULL;
