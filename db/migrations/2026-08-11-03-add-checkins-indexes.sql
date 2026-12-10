CREATE INDEX IF NOT EXISTS idx_driver_check_ins_timestamp ON driver_check_ins (timestamp DESC);
CREATE INDEX IF NOT EXISTS idx_driver_check_ins_load_id ON driver_check_ins (load_id);
