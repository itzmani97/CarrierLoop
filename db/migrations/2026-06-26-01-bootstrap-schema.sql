ALTER TABLE users ADD COLUMN IF NOT EXISTS is_active BOOLEAN NOT NULL DEFAULT TRUE;
ALTER TABLE users ADD COLUMN IF NOT EXISTS whatsapp_number TEXT;
ALTER TABLE users ALTER COLUMN role TYPE TEXT USING role::text;
DROP TYPE IF EXISTS user_role;

CREATE TABLE IF NOT EXISTS roles (
  code TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  description TEXT,
  is_system BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS permissions (
  code TEXT PRIMARY KEY,
  label TEXT NOT NULL,
  group_name TEXT NOT NULL,
  description TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS role_permissions (
  role_code TEXT NOT NULL REFERENCES roles(code) ON DELETE CASCADE,
  permission_code TEXT NOT NULL REFERENCES permissions(code) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (role_code, permission_code)
);

CREATE TABLE IF NOT EXISTS load_whatsapp_reminders (
  id SERIAL PRIMARY KEY,
  load_id INT NOT NULL REFERENCES loads(id) ON DELETE CASCADE,
  recipient_user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  reminder_type TEXT NOT NULL CHECK (reminder_type IN ('customs', 'pickup_tracking', 'delivery_tracking')),
  reminder_label TEXT NOT NULL,
  message_text TEXT NOT NULL,
  next_due_at TIMESTAMPTZ NOT NULL,
  repeat_minutes INT,
  last_sent_at TIMESTAMPTZ,
  resolved_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (load_id, recipient_user_id, reminder_type)
);

CREATE TABLE IF NOT EXISTS load_stage_history (
  id SERIAL PRIMARY KEY,
  load_id INT NOT NULL REFERENCES loads(id) ON DELETE CASCADE,
  old_stage TEXT,
  new_stage TEXT NOT NULL,
  changed_by UUID REFERENCES users(id) ON DELETE SET NULL,
  changed_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE loads ADD COLUMN IF NOT EXISTS internal_load_number TEXT;
ALTER TABLE trailers ADD COLUMN IF NOT EXISTS trailer_year INT;
ALTER TABLE trucks ADD COLUMN IF NOT EXISTS plate TEXT;
ALTER TABLE trailers ADD COLUMN IF NOT EXISTS plate TEXT;
ALTER TABLE loads ADD COLUMN IF NOT EXISTS invoice_submission_target TEXT;
ALTER TABLE loads ADD COLUMN IF NOT EXISTS invoice_submitted_at TIMESTAMPTZ;
ALTER TABLE loads ADD COLUMN IF NOT EXISTS is_reefer BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE loads ADD COLUMN IF NOT EXISTS is_hazmat BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE loads ADD COLUMN IF NOT EXISTS is_team BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE loads ADD COLUMN IF NOT EXISTS is_high_priority BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE loads ADD COLUMN IF NOT EXISTS is_border_crossing BOOLEAN NOT NULL DEFAULT FALSE;

CREATE TABLE IF NOT EXISTS customers (
  id SERIAL PRIMARY KEY,
  name TEXT NOT NULL UNIQUE,
  contact_info TEXT,
  payment_terms INT NOT NULL DEFAULT 30,
  credit_limit NUMERIC(12, 2) NOT NULL DEFAULT 0,
  insurance_requirements TEXT,
  claims_history TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS invoices (
  id SERIAL PRIMARY KEY,
  internal_load_number TEXT NOT NULL UNIQUE,
  broker_name TEXT,
  amount_usd NUMERIC(12, 2),
  amount_cad NUMERIC(12, 2),
  submitted_to_name TEXT,
  submission_target TEXT,
  source TEXT NOT NULL DEFAULT 'manual',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE invoices ADD COLUMN IF NOT EXISTS status TEXT NOT NULL DEFAULT 'Draft';
ALTER TABLE invoices ADD COLUMN IF NOT EXISTS submitted_at TIMESTAMPTZ;
ALTER TABLE invoices ADD COLUMN IF NOT EXISTS due_date DATE;
ALTER TABLE invoices ADD COLUMN IF NOT EXISTS customer_id INT REFERENCES customers(id) ON DELETE SET NULL;

ALTER TABLE invoices DROP CONSTRAINT IF EXISTS invoices_status_check;
ALTER TABLE invoices
  ADD CONSTRAINT invoices_status_check
  CHECK (status IN ('Draft', 'Submitted', 'Acknowledged', 'Paid', 'Overdue'));

ALTER TABLE loads ADD COLUMN IF NOT EXISTS customer_id INT REFERENCES customers(id) ON DELETE SET NULL;

CREATE TABLE IF NOT EXISTS expenses (
  id SERIAL PRIMARY KEY,
  category TEXT NOT NULL CHECK (category IN ('Fuel', 'Maintenance', 'Tolls', 'Scale Tickets', 'Parking', 'Truck Wash', 'Office Expenses', 'Insurance')),
  amount NUMERIC(12, 2) NOT NULL,
  date DATE NOT NULL,
  unit_number TEXT NOT NULL,
  description TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_loads_customer_id ON loads(customer_id);
CREATE INDEX IF NOT EXISTS idx_invoices_customer_id ON invoices(customer_id);
CREATE INDEX IF NOT EXISTS idx_loads_internal_load_number ON loads(internal_load_number);
CREATE INDEX IF NOT EXISTS idx_loads_stage ON loads(stage);

ALTER TABLE invoices ADD COLUMN IF NOT EXISTS source TEXT NOT NULL DEFAULT 'manual';
ALTER TABLE invoices DROP CONSTRAINT IF EXISTS invoices_submission_target_check;
ALTER TABLE invoices
  ADD CONSTRAINT invoices_submission_target_check
  CHECK (submission_target IS NULL OR submission_target IN ('broker', 'factoring'));

ALTER TABLE public.loads DROP CONSTRAINT IF EXISTS loads_invoice_submission_target_check;
ALTER TABLE public.loads
  ADD CONSTRAINT loads_invoice_submission_target_check
  CHECK (invoice_submission_target IS NULL OR invoice_submission_target IN ('broker', 'factoring'));

CREATE TABLE IF NOT EXISTS chat_channels (
  id SERIAL PRIMARY KEY,
  name TEXT NOT NULL UNIQUE,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS chat_messages (
  id SERIAL PRIMARY KEY,
  channel_id INT NOT NULL REFERENCES chat_channels(id) ON DELETE CASCADE,
  user_id UUID REFERENCES users(id) ON DELETE SET NULL,
  message TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS chat_reads (
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  channel_id INT NOT NULL REFERENCES chat_channels(id) ON DELETE CASCADE,
  last_read_message_id INT REFERENCES chat_messages(id) ON DELETE SET NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (user_id, channel_id)
);
