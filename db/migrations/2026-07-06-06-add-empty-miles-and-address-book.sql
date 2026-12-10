-- Database Migration: Add empty miles, empty pay rates, and frequent addresses table

-- 1. Add empty_miles column to trip_legs
ALTER TABLE trip_legs ADD COLUMN IF NOT EXISTS empty_miles NUMERIC DEFAULT 0;

-- 2. Add empty_pay_rate column to drivers
ALTER TABLE drivers ADD COLUMN IF NOT EXISTS empty_pay_rate NUMERIC DEFAULT 0.50;

-- 3. Create frequent_addresses table
CREATE TABLE IF NOT EXISTS frequent_addresses (
  id SERIAL PRIMARY KEY,
  name VARCHAR(255) NOT NULL,
  address VARCHAR(255) NOT NULL,
  city VARCHAR(255) NOT NULL,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- 4. Update the sync_load_to_trip trigger function to set empty_miles default to 0 on auto-sync
CREATE OR REPLACE FUNCTION sync_load_to_trip()
RETURNS TRIGGER AS $$
DECLARE
    v_trip_id INT;
BEGIN
    IF NEW.is_split = FALSE THEN
        -- Check if trip exists
        SELECT id INTO v_trip_id FROM trips WHERE trip_number = NEW.load_id;
        
        IF NOT FOUND THEN
            -- Insert trip
            INSERT INTO trips (trip_number, load_id, status, created_at, updated_at)
            VALUES (NEW.load_id, NEW.id, NEW.stage, NEW.created_at, NEW.updated_at)
            RETURNING id INTO v_trip_id;
            
            -- Insert default single leg
            INSERT INTO trip_legs (
                trip_id, leg_sequence, pickup_city, pickup_address, pickup_datetime,
                delivery_city, delivery_address, delivery_datetime, miles, empty_miles,
                driver_id, truck_id, trailer_id, status, driver_pay_type, driver_pay_rate, calculated_pay
            )
            VALUES (
                v_trip_id, 1, NEW.pickup_city, NEW.pickup_address, NEW.pickup_datetime,
                NEW.delivery_city, NEW.delivery_address, NEW.delivery_datetime, NEW.miles, 0,
                NEW.assigned_driver, NEW.assigned_truck, NEW.assigned_trailer, NEW.stage,
                'Per Mile', 0.65, 0.00
            );
        ELSE
            -- Update trip status
            UPDATE trips 
            SET status = NEW.stage,
                updated_at = NOW()
            WHERE id = v_trip_id;
            
            -- Update default leg (sequence 1)
            UPDATE trip_legs
            SET pickup_city = NEW.pickup_city,
                pickup_address = NEW.pickup_address,
                pickup_datetime = NEW.pickup_datetime,
                delivery_city = NEW.delivery_city,
                delivery_address = NEW.delivery_address,
                delivery_datetime = NEW.delivery_datetime,
                miles = NEW.miles,
                driver_id = NEW.assigned_driver,
                truck_id = NEW.assigned_truck,
                trailer_id = NEW.assigned_trailer,
                status = NEW.stage,
                updated_at = NOW()
            WHERE trip_id = v_trip_id AND leg_sequence = 1;
        END IF;
    END IF;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;
