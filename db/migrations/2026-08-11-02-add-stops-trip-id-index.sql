CREATE INDEX IF NOT EXISTS idx_stops_trip_id ON stops (trip_id);
CREATE INDEX IF NOT EXISTS idx_stops_type_appointment ON stops (type, appointment);
