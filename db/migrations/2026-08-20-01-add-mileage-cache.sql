-- Create mileage_cache table to store calculated driving miles between stop pairs
CREATE TABLE IF NOT EXISTS mileage_cache (
    id SERIAL PRIMARY KEY,
    origin VARCHAR(255) NOT NULL,
    destination VARCHAR(255) NOT NULL,
    miles INTEGER NOT NULL,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Case-insensitive unique index on (origin, destination) to avoid duplicate lookups
CREATE UNIQUE INDEX IF NOT EXISTS idx_mileage_cache_uniq ON mileage_cache (LOWER(origin), LOWER(destination));
