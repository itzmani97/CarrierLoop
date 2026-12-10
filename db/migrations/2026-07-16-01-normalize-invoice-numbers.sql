-- Strip leading 'RE' prefix from internal_load_number in invoices and loads tables to keep them consistent
UPDATE invoices i
SET internal_load_number = REGEXP_REPLACE(internal_load_number, '^RE', '', 'i')
WHERE internal_load_number ILIKE 'RE%'
  AND NOT EXISTS (
    SELECT 1 FROM invoices i2 
    WHERE i2.internal_load_number = REGEXP_REPLACE(i.internal_load_number, '^RE', '', 'i')
  );

-- Delete duplicates if both forms exist (should not happen normally)
DELETE FROM invoices i
WHERE internal_load_number ILIKE 'RE%'
  AND EXISTS (
    SELECT 1 FROM invoices i2 
    WHERE i2.internal_load_number = REGEXP_REPLACE(i.internal_load_number, '^RE', '', 'i')
  );

-- Normalize loads table internal_load_numbers
UPDATE loads 
SET internal_load_number = REGEXP_REPLACE(internal_load_number, '^RE', '', 'i')
WHERE internal_load_number ILIKE 'RE%';
