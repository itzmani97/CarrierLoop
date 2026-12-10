-- Add important compliance & expiration dates to trucks
ALTER TABLE trucks ADD COLUMN IF NOT EXISTS annual_inspection_expiry DATE;
ALTER TABLE trucks ADD COLUMN IF NOT EXISTS registration_expiry DATE;
ALTER TABLE trucks ADD COLUMN IF NOT EXISTS insurance_expiry DATE;
ALTER TABLE trucks ADD COLUMN IF NOT EXISTS service_due_date DATE;

-- Add important compliance & expiration dates to trailers
ALTER TABLE trailers ADD COLUMN IF NOT EXISTS annual_inspection_expiry DATE;
ALTER TABLE trailers ADD COLUMN IF NOT EXISTS registration_expiry DATE;
ALTER TABLE trailers ADD COLUMN IF NOT EXISTS insurance_expiry DATE;
ALTER TABLE trailers ADD COLUMN IF NOT EXISTS service_due_date DATE;
