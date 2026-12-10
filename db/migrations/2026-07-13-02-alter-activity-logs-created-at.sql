-- Alter activity_logs created_at to use TIMESTAMPTZ to support timezones correctly
ALTER TABLE activity_logs ALTER COLUMN created_at TYPE TIMESTAMPTZ;
