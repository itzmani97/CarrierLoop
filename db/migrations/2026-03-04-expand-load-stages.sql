DO $$
DECLARE
  constraint_name TEXT;
BEGIN
  SELECT c.conname
    INTO constraint_name
  FROM pg_constraint c
  JOIN pg_class t ON t.oid = c.conrelid
  JOIN pg_namespace n ON n.oid = t.relnamespace
  WHERE t.relname = 'loads'
    AND n.nspname = 'public'
    AND c.contype = 'c'
    AND pg_get_constraintdef(c.oid) ILIKE '%stage%';

  IF constraint_name IS NOT NULL THEN
    EXECUTE format('ALTER TABLE public.loads DROP CONSTRAINT %I', constraint_name);
  END IF;

  ALTER TABLE public.loads
    ADD CONSTRAINT loads_stage_check
    CHECK (
      stage IN (
        'Booked',
        'Going to pickup',
        'at pickup',
        'Manifest pending',
        'Entry pending',
        'in yard',
        'Going to delivery',
        'Delivered',
        'invoiced'
      )
    );
END $$;

