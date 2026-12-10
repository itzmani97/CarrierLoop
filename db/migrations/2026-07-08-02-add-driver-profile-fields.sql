-- Add comprehensive driver profile fields
ALTER TABLE drivers ADD COLUMN IF NOT EXISTS date_of_birth DATE;
ALTER TABLE drivers ADD COLUMN IF NOT EXISTS drivers_license TEXT;
ALTER TABLE drivers ADD COLUMN IF NOT EXISTS license_expiry DATE;
ALTER TABLE drivers ADD COLUMN IF NOT EXISTS joining_date DATE;
ALTER TABLE drivers ADD COLUMN IF NOT EXISTS address TEXT;
ALTER TABLE drivers ADD COLUMN IF NOT EXISTS corporation_name TEXT;
ALTER TABLE drivers ADD COLUMN IF NOT EXISTS corporation_number TEXT;
ALTER TABLE drivers ADD COLUMN IF NOT EXISTS email TEXT;
