-- Allow 'resigned', 'left_company', and 'terminated' statuses for drivers
ALTER TABLE drivers DROP CONSTRAINT IF EXISTS drivers_status_check;
ALTER TABLE drivers ADD CONSTRAINT drivers_status_check CHECK (status IN ('available', 'assigned', 'off_duty', 'resigned', 'left_company', 'terminated'));
