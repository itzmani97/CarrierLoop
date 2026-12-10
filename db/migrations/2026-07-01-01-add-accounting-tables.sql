-- Accounting Module Tables
-- Created: 2026-07-01

-- ============================================
-- 1. PAYMENTS (Accounts Receivable - money received from customers)
-- ============================================
CREATE TABLE IF NOT EXISTS payments (
  id SERIAL PRIMARY KEY,
  invoice_id INT NOT NULL REFERENCES invoices(id) ON DELETE CASCADE,
  amount_usd NUMERIC(12, 2) NOT NULL DEFAULT 0,
  amount_cad NUMERIC(12, 2) NOT NULL DEFAULT 0,
  payment_date DATE NOT NULL,
  method TEXT NOT NULL CHECK (method IN ('bank_transfer', 'cheque', 'cash', 'credit_card', 'wire', 'other')),
  reference TEXT,
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_payments_invoice_id ON payments(invoice_id);
CREATE INDEX IF NOT EXISTS idx_payments_payment_date ON payments(payment_date);

-- ============================================
-- 2. ACCOUNTS PAYABLE (money owed to vendors/suppliers)
-- ============================================
CREATE TABLE IF NOT EXISTS accounts_payable (
  id SERIAL PRIMARY KEY,
  vendor_name TEXT NOT NULL,
  description TEXT,
  category TEXT NOT NULL CHECK (category IN ('Fuel', 'Maintenance', 'Insurance', 'Office Expenses', 'Tolls', 'Parking', 'Truck Wash', 'Scale Tickets', 'Rent', 'Utilities', 'Other')),
  amount_usd NUMERIC(12, 2) NOT NULL DEFAULT 0,
  amount_cad NUMERIC(12, 2) NOT NULL DEFAULT 0,
  reference_number TEXT,
  invoice_date DATE,
  due_date DATE NOT NULL,
  status TEXT NOT NULL DEFAULT 'Pending' CHECK (status IN ('Pending', 'Paid', 'Overdue', 'Cancelled')),
  unit_number TEXT,
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_accounts_payable_status ON accounts_payable(status);
CREATE INDEX IF NOT EXISTS idx_accounts_payable_due_date ON accounts_payable(due_date);
CREATE INDEX IF NOT EXISTS idx_accounts_payable_vendor ON accounts_payable(vendor_name);

-- ============================================
-- 3. VENDOR PAYMENTS (money paid out to vendors)
-- ============================================
CREATE TABLE IF NOT EXISTS vendor_payments (
  id SERIAL PRIMARY KEY,
  payable_id INT NOT NULL REFERENCES accounts_payable(id) ON DELETE CASCADE,
  amount_usd NUMERIC(12, 2) NOT NULL DEFAULT 0,
  amount_cad NUMERIC(12, 2) NOT NULL DEFAULT 0,
  payment_date DATE NOT NULL,
  method TEXT NOT NULL CHECK (method IN ('bank_transfer', 'cheque', 'cash', 'credit_card', 'wire', 'eft', 'other')),
  reference TEXT,
  bank_account_id INT,
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_vendor_payments_payable_id ON vendor_payments(payable_id);
CREATE INDEX IF NOT EXISTS idx_vendor_payments_payment_date ON vendor_payments(payment_date);

-- ============================================
-- 4. BANK ACCOUNTS
-- ============================================
CREATE TABLE IF NOT EXISTS bank_accounts (
  id SERIAL PRIMARY KEY,
  name TEXT NOT NULL,
  account_type TEXT NOT NULL CHECK (account_type IN ('chequing', 'savings', 'credit_card', 'cash', 'other')),
  currency TEXT NOT NULL DEFAULT 'USD' CHECK (currency IN ('USD', 'CAD')),
  opening_balance NUMERIC(12, 2) NOT NULL DEFAULT 0,
  current_balance NUMERIC(12, 2) NOT NULL DEFAULT 0,
  institution TEXT,
  account_number_last4 TEXT,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ============================================
-- 5. Add bank_account_id FK to vendor_payments (deferred)
-- ============================================
DO $$ BEGIN
  ALTER TABLE vendor_payments
    ADD CONSTRAINT fk_vendor_payments_bank_account
    FOREIGN KEY (bank_account_id) REFERENCES bank_accounts(id) ON DELETE SET NULL;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

-- ============================================
-- 6. Add paid_amount to invoices for partial payment tracking
-- ============================================
ALTER TABLE invoices ADD COLUMN IF NOT EXISTS paid_amount_usd NUMERIC(12, 2) NOT NULL DEFAULT 0;
ALTER TABLE invoices ADD COLUMN IF NOT EXISTS paid_amount_cad NUMERIC(12, 2) NOT NULL DEFAULT 0;
