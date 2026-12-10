CREATE TABLE IF NOT EXISTS quote_requests (
  id SERIAL PRIMARY KEY,
  company_name TEXT NOT NULL,
  contact_name TEXT NOT NULL,
  contact_email TEXT NOT NULL,
  contact_phone TEXT NOT NULL,
  pickup_city TEXT NOT NULL,
  pickup_state_country TEXT NOT NULL,
  delivery_city TEXT NOT NULL,
  delivery_state_country TEXT NOT NULL,
  pickup_date DATE NOT NULL,
  delivery_date DATE NOT NULL,
  equipment_type TEXT NOT NULL,
  weight_lbs NUMERIC(10, 2) NOT NULL,
  commodity TEXT NOT NULL,
  is_hazmat BOOLEAN NOT NULL DEFAULT FALSE,
  is_reefer BOOLEAN NOT NULL DEFAULT FALSE,
  notes TEXT,
  status TEXT NOT NULL DEFAULT 'Pending' CHECK (status IN ('Pending', 'Approved', 'Rejected')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS driver_applications (
  id SERIAL PRIMARY KEY,
  full_name TEXT NOT NULL,
  phone TEXT NOT NULL,
  email TEXT NOT NULL,
  experience_years INT NOT NULL,
  license_class TEXT NOT NULL,
  hazmat_certified BOOLEAN NOT NULL DEFAULT FALSE,
  clean_abstract BOOLEAN NOT NULL DEFAULT FALSE,
  status TEXT NOT NULL DEFAULT 'Pending' CHECK (status IN ('Pending', 'Reviewed', 'Archived')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
