-- Add indexes for load_communications and load_assignment_history load_id columns to optimize load list queries
CREATE INDEX IF NOT EXISTS idx_load_communications_load_id ON load_communications(load_id);
CREATE INDEX IF NOT EXISTS idx_load_assignment_history_load_id ON load_assignment_history(load_id);

-- Add indexes on loads foreign keys for truck, trailer, and driver
CREATE INDEX IF NOT EXISTS idx_loads_assigned_truck ON loads(assigned_truck);
CREATE INDEX IF NOT EXISTS idx_loads_assigned_trailer ON loads(assigned_trailer);
CREATE INDEX IF NOT EXISTS idx_loads_assigned_driver ON loads(assigned_driver);
