-- 1. De-duplicate any existing duplicate internal_load_numbers by suffixing older records
UPDATE loads
SET internal_load_number = internal_load_number || '-DUP-' || id
WHERE id IN (
  SELECT id FROM (
    SELECT id, ROW_NUMBER() OVER (PARTITION BY internal_load_number ORDER BY id DESC) as rn
    FROM loads
    WHERE internal_load_number IS NOT NULL AND TRIM(internal_load_number) != ''
  ) t WHERE rn > 1
);

-- 2. Create a partial unique index to enforce uniqueness on future non-empty internal_load_numbers
CREATE UNIQUE INDEX IF NOT EXISTS idx_loads_unique_internal_load_number 
ON loads (internal_load_number) 
WHERE (internal_load_number IS NOT NULL AND TRIM(internal_load_number) != '');
