-- 1. Add is_split column to loads table
ALTER TABLE loads ADD COLUMN IF NOT EXISTS is_split BOOLEAN NOT NULL DEFAULT FALSE;

-- 2. Create trips table
CREATE TABLE IF NOT EXISTS trips (
  id SERIAL PRIMARY KEY,
  trip_number VARCHAR(100) UNIQUE NOT NULL,
  status VARCHAR(50) NOT NULL DEFAULT 'Created',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 3. Create trip_legs table
CREATE TABLE IF NOT EXISTS trip_legs (
  id SERIAL PRIMARY KEY,
  trip_id INT NOT NULL REFERENCES trips(id) ON DELETE CASCADE,
  load_id INT NOT NULL REFERENCES loads(id) ON DELETE CASCADE,
  leg_sequence INT NOT NULL DEFAULT 1,
  driver_id INT REFERENCES drivers(id) ON DELETE SET NULL,
  truck_id INT REFERENCES trucks(id) ON DELETE SET NULL,
  trailer_id INT REFERENCES trailers(id) ON DELETE SET NULL,
  pickup_city TEXT NOT NULL,
  pickup_address TEXT,
  pickup_datetime TIMESTAMPTZ NOT NULL,
  delivery_city TEXT NOT NULL,
  delivery_address TEXT,
  delivery_datetime TIMESTAMPTZ NOT NULL,
  miles NUMERIC(10, 2) NOT NULL DEFAULT 0,
  driver_pay_rate NUMERIC(10, 2) DEFAULT 0,
  driver_pay_type VARCHAR(50) DEFAULT 'Per Mile',
  calculated_pay NUMERIC(12, 2) DEFAULT 0,
  status VARCHAR(50) NOT NULL DEFAULT 'Pending',
  completed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (load_id, leg_sequence)
);

-- 4. Create sync trigger function
CREATE OR REPLACE FUNCTION sync_load_to_trip_fn()
RETURNS TRIGGER AS $$
DECLARE
  v_trip_id INT;
BEGIN
  IF TG_OP = 'INSERT' THEN
    -- Create corresponding trip
    INSERT INTO trips (trip_number, status)
    VALUES (NEW.load_id, 'Created')
    ON CONFLICT (trip_number) DO UPDATE SET status = EXCLUDED.status
    RETURNING id INTO v_trip_id;

    -- Create single default leg
    INSERT INTO trip_legs (
      trip_id, load_id, leg_sequence, driver_id, truck_id, trailer_id,
      pickup_city, pickup_address, pickup_datetime,
      delivery_city, delivery_address, delivery_datetime,
      miles, status
    ) VALUES (
      v_trip_id, NEW.id, 1, NEW.assigned_driver, NEW.assigned_truck, NEW.assigned_trailer,
      NEW.pickup_city, NEW.pickup_address, NEW.pickup_datetime,
      NEW.delivery_city, NEW.delivery_address, NEW.delivery_datetime,
      NEW.miles, 'Pending'
    ) ON CONFLICT (load_id, leg_sequence) DO NOTHING;

  ELSIF TG_OP = 'UPDATE' THEN
    -- If load_id changed, update the trip_number
    IF OLD.load_id <> NEW.load_id THEN
      UPDATE trips SET trip_number = NEW.load_id WHERE trip_number = OLD.load_id;
    END IF;

    -- If is_split is FALSE, keep the single leg in sync
    IF NEW.is_split = FALSE THEN
      -- Get trip_id
      SELECT id INTO v_trip_id FROM trips WHERE trip_number = NEW.load_id;
      
      -- If trip doesn't exist for some reason, create it
      IF v_trip_id IS NULL THEN
        INSERT INTO trips (trip_number, status)
        VALUES (NEW.load_id, 'Created')
        RETURNING id INTO v_trip_id;
      END IF;

      -- Upsert the leg_sequence = 1
      INSERT INTO trip_legs (
        trip_id, load_id, leg_sequence, driver_id, truck_id, trailer_id,
        pickup_city, pickup_address, pickup_datetime,
        delivery_city, delivery_address, delivery_datetime,
        miles, status
      ) VALUES (
        v_trip_id, NEW.id, 1, NEW.assigned_driver, NEW.assigned_truck, NEW.assigned_trailer,
        NEW.pickup_city, NEW.pickup_address, NEW.pickup_datetime,
        NEW.delivery_city, NEW.delivery_address, NEW.delivery_datetime,
        NEW.miles, 'Pending'
      ) ON CONFLICT (load_id, leg_sequence) DO UPDATE
      SET trip_id = EXCLUDED.trip_id,
          driver_id = EXCLUDED.driver_id,
          truck_id = EXCLUDED.truck_id,
          trailer_id = EXCLUDED.trailer_id,
          pickup_city = EXCLUDED.pickup_city,
          pickup_address = EXCLUDED.pickup_address,
          pickup_datetime = EXCLUDED.pickup_datetime,
          delivery_city = EXCLUDED.delivery_city,
          delivery_address = EXCLUDED.delivery_address,
          delivery_datetime = EXCLUDED.delivery_datetime,
          miles = EXCLUDED.miles,
          updated_at = NOW();
    END IF;

  ELSIF TG_OP = 'DELETE' THEN
    -- Delete the corresponding trip and legs
    DELETE FROM trips WHERE trip_number = OLD.load_id;
  END IF;

  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- 5. Attach the trigger to loads table
DROP TRIGGER IF EXISTS sync_load_to_trip_trigger ON loads;
CREATE TRIGGER sync_load_to_trip_trigger
AFTER INSERT OR UPDATE OR DELETE ON loads
FOR EACH ROW
EXECUTE FUNCTION sync_load_to_trip_fn();

-- 6. Backfill existing loads into trips and trip_legs
DO $$
DECLARE
  r RECORD;
  v_trip_id INT;
BEGIN
  FOR r IN SELECT * FROM loads LOOP
    -- Create trip
    INSERT INTO trips (trip_number, status)
    VALUES (r.load_id, 'Created')
    ON CONFLICT (trip_number) DO UPDATE SET status = EXCLUDED.status
    RETURNING id INTO v_trip_id;

    -- Create single default leg
    INSERT INTO trip_legs (
      trip_id, load_id, leg_sequence, driver_id, truck_id, trailer_id,
      pickup_city, pickup_address, pickup_datetime,
      delivery_city, delivery_address, delivery_datetime,
      miles, status
    ) VALUES (
      v_trip_id, r.id, 1, r.assigned_driver, r.assigned_truck, r.assigned_trailer,
      r.pickup_city, r.pickup_address, r.pickup_datetime,
      r.delivery_city, r.delivery_address, r.delivery_datetime,
      r.miles, 'Pending'
    ) ON CONFLICT (load_id, leg_sequence) DO NOTHING;
  END LOOP;
END;
$$;
