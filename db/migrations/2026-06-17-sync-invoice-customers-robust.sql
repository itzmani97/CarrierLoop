-- Synchronize invoices customer_id with loads customer_id robustly
UPDATE invoices i
SET customer_id = l.customer_id
FROM loads l
WHERE i.internal_load_number = NULLIF(TRIM(l.internal_load_number), '')
  AND (i.customer_id IS DISTINCT FROM l.customer_id);
