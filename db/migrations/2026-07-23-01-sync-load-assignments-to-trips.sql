-- Migration: Sync Load Assignments to Trips on Update
-- Redefine trigger function to sync driver, truck, and trailer assignments on UPDATE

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
    VALUES (v_trip_id, 'Commercial load created in system.', 'Commercial load created in system.');

    INSERT INTO trip_timeline (trip_id, event_type, description)
    VALUES (v_trip_id, 'Operational Trip 1 automatically generated.', 'Operational Trip 1 automatically generated.');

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

    -- If not split, keep stops and assignments in sync with load changes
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
        
        -- Sync loaded miles and assignments (driver, truck, trailer)
        UPDATE trips 
        SET loaded_miles = NEW.miles, 
            driver_id = NEW.assigned_driver, 
            truck_id = NEW.assigned_truck, 
            trailer_id = NEW.assigned_trailer, 
            updated_at = NOW() 
        WHERE id = v_trip_id;
      END IF;
    END IF;
  END IF;

  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Backfill/sync assignments for all existing non-split loads/trips that got out of sync
UPDATE trips t
SET driver_id = l.assigned_driver,
    truck_id = l.assigned_truck,
    trailer_id = l.assigned_trailer,
    updated_at = NOW()
FROM loads l
WHERE t.load_id = l.id
  AND l.is_split = FALSE;
