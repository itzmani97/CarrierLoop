-- Add quickpay fee columns to invoices table
-- This allows tracking broker quickpay/factoring fees (typically 3-5%)
-- When a broker pays $9,700 on a $10,000 invoice, the $300 fee is recorded here
-- The invoice is still considered "Paid" when paid_amount + quickpay_fee >= invoice_amount

ALTER TABLE invoices ADD COLUMN IF NOT EXISTS quickpay_fee_usd NUMERIC(12, 2) DEFAULT 0;
ALTER TABLE invoices ADD COLUMN IF NOT EXISTS quickpay_fee_cad NUMERIC(12, 2) DEFAULT 0;

-- Add index for reporting on quickpay fees
CREATE INDEX IF NOT EXISTS idx_invoices_quickpay_fee ON invoices(quickpay_fee_usd, quickpay_fee_cad) WHERE quickpay_fee_usd > 0 OR quickpay_fee_cad > 0;
