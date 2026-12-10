-- Add status column to organizations table
ALTER TABLE organizations ADD COLUMN IF NOT EXISTS status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'active', 'rejected'));

-- Update default organization to active
UPDATE organizations SET status = 'active' WHERE id = 'de305d54-75b4-431b-adb2-eb6b9e546013';

-- Update seeded Carrier B to active (for testing purposes)
UPDATE organizations SET status = 'active' WHERE id = 'b2b2b2b2-b2b2-b2b2-b2b2-b2b2b2b2b2b2';
