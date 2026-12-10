-- Migration: Redesign Trips & Dispatch Module
-- 1. Drop old tables, trigger and function
DROP TRIGGER IF EXISTS sync_load_to_trip_trigger ON loads;
DROP FUNCTION IF EXISTS sync_load_to_trip_fn() CASCADE;
DROP FUNCTION IF EXISTS sync_load_to_trip() CASCADE;
DROP TABLE IF EXISTS trip_legs CASCADE;
DROP TABLE IF EXISTS stops CASCADE;
DROP TABLE IF EXISTS empty_miles CASCADE;
DROP TABLE IF EXISTS accessorials CASCADE;
DROP TABLE IF EXISTS deductions CASCADE;
DROP TABLE IF EXISTS driver_payroll CASCADE;
DROP TABLE IF EXISTS trip_timeline CASCADE;
DROP TABLE IF EXISTS trips CASCADE;

-- 2. Create trips table
CREATE TABLE trips (
  id SERIAL PRIMARY KEY,
  trip_number VARCHAR(100) UNIQUE NOT NULL,
  load_id INT NOT NULL REFERENCES loads(id) ON DELETE CASCADE,
  driver_id INT REFERENCES drivers(id) ON DELETE SET NULL,
  truck_id INT REFERENCES trucks(id) ON DELETE SET NULL,
  trailer_id INT REFERENCES trailers(id) ON DELETE SET NULL,
  status VARCHAR(50) NOT NULL DEFAULT 'Planning',
  loaded_miles NUMERIC(10, 2) NOT NULL DEFAULT 0,
  empty_miles NUMERIC(10, 2) NOT NULL DEFAULT 0,
  eta TIMESTAMPTZ,
  current_stop TEXT,
  dispatch_notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 3. Create stops table
CREATE TABLE stops (
  id SERIAL PRIMARY KEY,
  trip_id INT NOT NULL REFERENCES trips(id) ON DELETE CASCADE,
  type VARCHAR(50) NOT NULL, -- 'Pickup', 'Delivery', 'Relay'
  sequence INT NOT NULL DEFAULT 1,
  address TEXT,
  city TEXT NOT NULL,
  state TEXT,
  postal_code TEXT,
  country TEXT,
  appointment TIMESTAMPTZ,
  arrival TIMESTAMPTZ,
  departure TIMESTAMPTZ,
  waiting_time INT DEFAULT 0, -- in minutes
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 4. Create empty_miles table
CREATE TABLE empty_miles (
  id SERIAL PRIMARY KEY,
  trip_id INT NOT NULL REFERENCES trips(id) ON DELETE CASCADE,
  from_address TEXT,
  to_address TEXT,
  reason TEXT,
  miles NUMERIC(10, 2) NOT NULL DEFAULT 0,
  paid BOOLEAN NOT NULL DEFAULT TRUE,
  include_in_payroll BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 5. Create accessorials table
CREATE TABLE accessorials (
  id SERIAL PRIMARY KEY,
  trip_id INT NOT NULL REFERENCES trips(id) ON DELETE CASCADE,
  type VARCHAR(100) NOT NULL,
  description TEXT,
  amount NUMERIC(12, 2) NOT NULL DEFAULT 0,
  who_pays VARCHAR(100),
  include_in_payroll BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 6. Create deductions table
CREATE TABLE deductions (
  id SERIAL PRIMARY KEY,
  trip_id INT NOT NULL REFERENCES trips(id) ON DELETE CASCADE,
  type VARCHAR(100) NOT NULL,
  description TEXT,
  amount NUMERIC(12, 2) NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 7. Create driver_payroll table
CREATE TABLE driver_payroll (
  id SERIAL PRIMARY KEY,
  trip_id INT NOT NULL REFERENCES trips(id) ON DELETE CASCADE,
  driver_id INT NOT NULL REFERENCES drivers(id) ON DELETE CASCADE,
  trip_number VARCHAR(100) NOT NULL,
  load_number VARCHAR(100) NOT NULL,
  loaded_miles NUMERIC(10, 2) NOT NULL DEFAULT 0,
  empty_miles NUMERIC(10, 2) NOT NULL DEFAULT 0,
  mileage_rate NUMERIC(10, 2) NOT NULL DEFAULT 0,
  flat_rate NUMERIC(12, 2) DEFAULT 0,
  accessorials_pay NUMERIC(12, 2) NOT NULL DEFAULT 0,
  deductions_amount NUMERIC(12, 2) NOT NULL DEFAULT 0,
  net_pay NUMERIC(12, 2) NOT NULL DEFAULT 0,
  status VARCHAR(50) NOT NULL DEFAULT 'Pending',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 8. Create trip_timeline table
CREATE TABLE trip_timeline (
  id SERIAL PRIMARY KEY,
  trip_id INT NOT NULL REFERENCES trips(id) ON DELETE CASCADE,
  event_type VARCHAR(100) NOT NULL,
  description TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 9. Create auto-sync trigger function for new loads
CREATE OR REPLACE FUNCTION sync_load_to_trip_fn()
RETURNS TRIGGER AS $$
DECLARE
  v_trip_id INT;
  v_trip_num VARCHAR(100);
BEGIN
  IF TG_OP = 'INSERT' THEN
    v_trip_num := NEW.load_id || '-1';
    
    -- Insert Trip
    INSERT INTO trips (trip_number, load_id, driver_id, truck_id, trailer_id, status, loaded_miles, empty_miles)
    VALUES (v_trip_num, NEW.id, NEW.assigned_driver, NEW.assigned_truck, NEW.assigned_trailer, 'Planning', NEW.miles, 0)
    RETURNING id INTO v_trip_id;

    -- Insert Pickup Stop
    INSERT INTO stops (trip_id, type, sequence, address, city, appointment)
    VALUES (v_trip_id, 'Pickup', 1, NEW.pickup_address, NEW.pickup_city, NEW.pickup_datetime);

    -- Insert Delivery Stop
    INSERT INTO stops (trip_id, type, sequence, address, city, appointment)
    VALUES (v_trip_id, 'Delivery', 2, NEW.delivery_address, NEW.delivery_city, NEW.delivery_datetime);

    -- Timeline events
    INSERT INTO trip_timeline (trip_id, event_type, description)
    VALUES (v_trip_id, 'Load Created', 'Commercial load created in system.');

    INSERT INTO trip_timeline (trip_id, event_type, description)
    VALUES (v_trip_id, 'Trip Created', 'Operational Trip 1 automatically generated.');

    IF NEW.assigned_driver IS NOT NULL THEN
      INSERT INTO trip_timeline (trip_id, event_type, description)
      VALUES (v_trip_id, 'Driver Assigned', 'Driver assigned during initialization.');
    END IF;

    IF NEW.assigned_truck IS NOT NULL THEN
      INSERT INTO trip_timeline (trip_id, event_type, description)
      VALUES (v_trip_id, 'Truck Assigned', 'Truck assigned during initialization.');
    END IF;

  ELSIF TG_OP = 'UPDATE' THEN
    -- Update trip number if load_id changed
    IF OLD.load_id <> NEW.load_id THEN
      UPDATE trips SET trip_number = NEW.load_id || substring(trip_number, length(OLD.load_id) + 1)
      WHERE load_id = NEW.id;
    END IF;

    -- If not split, keep stops in sync with load pickup/delivery changes
    IF NEW.is_split = FALSE THEN
      SELECT id INTO v_trip_id FROM trips WHERE load_id = NEW.id LIMIT 1;
      
      IF v_trip_id IS NOT NULL THEN
        -- Sync stops
        UPDATE stops 
        SET address = NEW.pickup_address, city = NEW.pickup_city, appointment = NEW.pickup_datetime, updated_at = NOW()
        WHERE trip_id = v_trip_id AND sequence = 1;

        UPDATE stops 
        SET address = NEW.delivery_address, city = NEW.delivery_city, appointment = NEW.delivery_datetime, updated_at = NOW()
        WHERE trip_id = v_trip_id AND sequence = 2;
        
        -- Sync loaded miles
        UPDATE trips SET loaded_miles = NEW.miles, updated_at = NOW() WHERE id = v_trip_id;
      END IF;
    END IF;
  END IF;

  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- 10. Attach trigger
CREATE TRIGGER sync_load_to_trip_trigger
AFTER INSERT OR UPDATE ON loads
FOR EACH ROW
EXECUTE FUNCTION sync_load_to_trip_fn();

-- 11. Backfill existing loads
DO $$
DECLARE
  r RECORD;
  v_trip_id INT;
  v_trip_num VARCHAR(100);
BEGIN
  FOR r IN SELECT * FROM loads LOOP
    v_trip_num := r.load_id || '-1';
    
    -- Create Trip
    INSERT INTO trips (trip_number, load_id, driver_id, truck_id, trailer_id, status, loaded_miles, empty_miles)
    VALUES (v_trip_num, r.id, r.assigned_driver, r.assigned_truck, r.assigned_trailer, 'Planning', r.miles, 0)
    ON CONFLICT (trip_number) DO NOTHING
    RETURNING id INTO v_trip_id;

    IF v_trip_id IS NOT NULL THEN
      -- Create Stops
      INSERT INTO stops (trip_id, type, sequence, address, city, appointment)
      VALUES (v_trip_id, 'Pickup', 1, r.pickup_address, r.pickup_city, r.pickup_datetime);

      INSERT INTO stops (trip_id, type, sequence, address, city, appointment)
      VALUES (v_trip_id, 'Delivery', 2, r.delivery_address, r.delivery_city, r.delivery_datetime);

      -- Timeline
      INSERT INTO trip_timeline (trip_id, event_type, description)
      VALUES (v_trip_id, 'Load Created', 'Commercial load created in system.');

      INSERT INTO trip_timeline (trip_id, event_type, description)
      VALUES (v_trip_id, 'Trip Created', 'Operational Trip 1 automatically generated.');
    END IF;
  END LOOP;
END;
$$;
