-- Convert all existing maintenance records to CAD
-- This moves any amounts currently in amount_usd on linked accounts_payable to amount_cad

-- Step 1: Update all maintenance_records to CAD currency
UPDATE maintenance_records SET currency = 'CAD';

-- Step 2: For linked AP entries, move amount_usd to amount_cad if the AP entry was created from maintenance
UPDATE accounts_payable ap
SET amount_cad = ap.amount_usd,
    amount_usd = 0,
    updated_at = NOW()
FROM maintenance_records mr
WHERE mr.payable_id = ap.id
  AND ap.category = 'Maintenance'
  AND ap.amount_usd > 0;
