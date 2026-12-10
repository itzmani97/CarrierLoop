-- Synchronize invoices customer_id with their corresponding loads customer_id where they match on internal_load_number
UPDATE invoices i
SET customer_id = l.customer_id
FROM loads l
WHERE l.internal_load_number = i.internal_load_number
  AND i.customer_id <> l.customer_id;
