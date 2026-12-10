-- Add plate column to trucks (replaces tracker_available)
ALTER TABLE trucks ADD COLUMN IF NOT EXISTS plate TEXT;

-- Add plate column to trailers
ALTER TABLE trailers ADD COLUMN IF NOT EXISTS plate TEXT;

-- Drop tracker_available from trucks (optional, can leave for safety)
-- ALTER TABLE trucks DROP COLUMN IF EXISTS tracker_available;
