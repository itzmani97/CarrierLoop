-- Create vendors table for managing vendor contacts
-- Seeds existing vendor names from accounts_payable

CREATE TABLE IF NOT EXISTS vendors (
  id SERIAL PRIMARY KEY,
  name TEXT NOT NULL UNIQUE,
  contact_info TEXT,
  phone TEXT,
  email TEXT,
  address TEXT,
  notes TEXT,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_vendors_name ON vendors(name);
CREATE INDEX IF NOT EXISTS idx_vendors_is_active ON vendors(is_active);

-- Seed existing vendor names from accounts_payable (if not already present)
INSERT INTO vendors (name)
  SELECT DISTINCT TRIM(vendor_name)
  FROM accounts_payable
  WHERE vendor_name IS NOT NULL AND TRIM(vendor_name) != ''
    AND NOT EXISTS (SELECT 1 FROM vendors v WHERE LOWER(v.name) = LOWER(TRIM(vendor_name)))
  ON CONFLICT (name) DO NOTHING;
