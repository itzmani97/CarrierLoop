-- Deduplicate fuel_transactions where imports before and after leading-zero normalization created double entries
-- (e.g., '25300' vs '025300' for the same card, date, item, and amount)

WITH ranked_dupes AS (
  SELECT 
    id,
    ROW_NUMBER() OVER (
      PARTITION BY 
        card_number,
        transaction_date,
        item_type,
        amount,
        CASE 
          WHEN invoice_number ~ '^\d{1,6}$' THEN LPAD(TRIM(invoice_number), 6, '0')
          ELSE TRIM(invoice_number)
        END
      ORDER BY 
        -- Prefer the row with 6-digit padded invoice
        CASE WHEN invoice_number ~ '^\d{6}$' THEN 0 ELSE 1 END,
        -- Prefer the row with truck_id mapped
        CASE WHEN truck_id IS NOT NULL THEN 0 ELSE 1 END,
        -- Prefer higher id
        id DESC
    ) AS rnk
  FROM fuel_transactions
)
DELETE FROM fuel_transactions
WHERE id IN (SELECT id FROM ranked_dupes WHERE rnk > 1);

-- Standardize all remaining 1-5 digit numeric invoices to 6-digit leading zeros
UPDATE fuel_transactions
SET invoice_number = LPAD(TRIM(invoice_number), 6, '0')
WHERE invoice_number ~ '^\d{1,5}$';

-- Re-create unique index on fuel_transactions to prevent future duplicate imports
DROP INDEX IF EXISTS uq_fuel_transactions_record;
CREATE UNIQUE INDEX IF NOT EXISTS uq_fuel_transactions_record 
ON fuel_transactions (card_number, invoice_number, item_type, transaction_date, amount);