CREATE EXTENSION IF NOT EXISTS pgcrypto;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'user_role') THEN
    CREATE TYPE user_role AS ENUM ('admin', 'dispatcher');
  END IF;
END$$;

CREATE TABLE IF NOT EXISTS users (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  email TEXT UNIQUE NOT NULL,
  password_hash TEXT NOT NULL,
  role user_role NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS trucks (
  id SERIAL PRIMARY KEY,
  unit_number TEXT UNIQUE NOT NULL,
  vin TEXT UNIQUE,
  truck_type TEXT NOT NULL CHECK (truck_type IN ('cross_border', 'local_delivery', 'spare')),
  status TEXT NOT NULL CHECK (status IN ('available', 'assigned', 'maintenance', 'in_transit', 'idle')),
  tracker_available BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS trailers (
  id SERIAL PRIMARY KEY,
  trailer_number TEXT UNIQUE NOT NULL,
  vin TEXT UNIQUE,
  status TEXT NOT NULL CHECK (status IN ('available', 'assigned', 'maintenance', 'in_transit', 'idle')),
  trailer_year INT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS drivers (
  id SERIAL PRIMARY KEY,
  full_name TEXT NOT NULL,
  phone TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('available', 'assigned', 'off_duty', 'resigned', 'left_company', 'terminated')),
  default_truck_id INT REFERENCES trucks(id) ON DELETE SET NULL,
  pay_type TEXT NOT NULL DEFAULT 'per_mile' CHECK (pay_type IN ('per_mile', 'percentage', 'flat')),
  pay_value NUMERIC(12, 4) NOT NULL DEFAULT 0.65,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS maintenance_records (
  id SERIAL PRIMARY KEY,
  service_date DATE NOT NULL,
  unit_number TEXT NOT NULL,
  total_amount NUMERIC(12, 2) NOT NULL,
  description TEXT NOT NULL,
  odometer INT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS loads (
  id SERIAL PRIMARY KEY,
  load_id TEXT UNIQUE NOT NULL,
  internal_load_number TEXT,
  broker_name TEXT NOT NULL,
  pickup_city TEXT NOT NULL,
  pickup_datetime TIMESTAMPTZ NOT NULL,
  pickup_window_end TIMESTAMPTZ,
  delivery_city TEXT NOT NULL,
  delivery_datetime TIMESTAMPTZ NOT NULL,
  delivery_window_end TIMESTAMPTZ,
  delivered_at TIMESTAMPTZ,
  rate NUMERIC(12, 2) NOT NULL,
  currency TEXT NOT NULL DEFAULT 'USD' CHECK (currency IN ('USD', 'CAD')),
  miles NUMERIC(10, 2) NOT NULL,
  empty_miles NUMERIC(10, 2) NOT NULL DEFAULT 0,
  pars_paps TEXT CONSTRAINT loads_pars_paps_key UNIQUE,
  customs_broker TEXT,
  assigned_truck INT REFERENCES trucks(id) ON DELETE SET NULL,
  assigned_trailer INT REFERENCES trailers(id) ON DELETE SET NULL,
  assigned_driver INT REFERENCES drivers(id) ON DELETE SET NULL,
  stage TEXT NOT NULL CHECK (stage IN ('Booked', 'Going to pickup', 'at pickup', 'Manifest pending', 'Entry pending', 'in yard', 'Going to delivery', 'Delivered', 'invoiced', 'Cancelled')),
  border_eta TIMESTAMPTZ,
  customs_cleared_at TIMESTAMPTZ,
  invoice_submission_target TEXT CHECK (invoice_submission_target IN ('broker', 'factoring')),
  invoice_submitted_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS load_assignment_history (
  id SERIAL PRIMARY KEY,
  load_id INT NOT NULL REFERENCES loads(id) ON DELETE CASCADE,
  old_trailer_id INT REFERENCES trailers(id) ON DELETE SET NULL,
  new_trailer_id INT REFERENCES trailers(id) ON DELETE SET NULL,
  old_truck_id INT REFERENCES trucks(id) ON DELETE SET NULL,
  new_truck_id INT REFERENCES trucks(id) ON DELETE SET NULL,
  old_driver_id INT REFERENCES drivers(id) ON DELETE SET NULL,
  new_driver_id INT REFERENCES drivers(id) ON DELETE SET NULL,
  reason TEXT NOT NULL,
  changed_by UUID REFERENCES users(id) ON DELETE SET NULL,
  changed_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS load_stage_history (
  id SERIAL PRIMARY KEY,
  load_id INT NOT NULL REFERENCES loads(id) ON DELETE CASCADE,
  old_stage TEXT,
  new_stage TEXT NOT NULL,
  changed_by UUID REFERENCES users(id) ON DELETE SET NULL,
  changed_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS driver_check_ins (
  id SERIAL PRIMARY KEY,
  load_id INT NOT NULL REFERENCES loads(id) ON DELETE CASCADE,
  driver_id INT NOT NULL REFERENCES drivers(id) ON DELETE CASCADE,
  timestamp TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  location TEXT NOT NULL,
  notes TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS load_communications (
  id SERIAL PRIMARY KEY,
  load_id INT NOT NULL REFERENCES loads(id) ON DELETE CASCADE,
  note_type TEXT NOT NULL CHECK (note_type IN ('note', 'communication')),
  message TEXT NOT NULL,
  created_by UUID REFERENCES users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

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

CREATE TABLE IF NOT EXISTS load_profitability (
  id SERIAL PRIMARY KEY,
  load_id INT UNIQUE NOT NULL REFERENCES loads(id) ON DELETE CASCADE,
  rate_per_mile NUMERIC(12, 4) NOT NULL DEFAULT 0,
  estimated_fuel_cost NUMERIC(12, 2) NOT NULL DEFAULT 0,
  driver_pay NUMERIC(12, 2) NOT NULL DEFAULT 0,
  detention NUMERIC(12, 2) NOT NULL DEFAULT 0,
  layover NUMERIC(12, 2) NOT NULL DEFAULT 0,
  net_profit_per_load NUMERIC(12, 2) NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);



CREATE TABLE IF NOT EXISTS maintenance_reminders (
  id SERIAL PRIMARY KEY,
  unit_number TEXT NOT NULL,
  service_type TEXT NOT NULL,
  due_date DATE,
  due_odometer INT,
  notes TEXT,
  is_completed BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
