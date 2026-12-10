-- Allow 'suspended' status
ALTER TABLE organizations DROP CONSTRAINT IF EXISTS organizations_status_check;
ALTER TABLE organizations ADD CONSTRAINT organizations_status_check CHECK (status IN ('pending', 'active', 'rejected', 'suspended'));
