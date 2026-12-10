-- Migration: Add stage column to quick_tracking_links
ALTER TABLE quick_tracking_links ADD COLUMN IF NOT EXISTS stage TEXT DEFAULT 'Going to pickup';
UPDATE quick_tracking_links SET stage = 'Going to pickup' WHERE stage IS NULL;
