-- Migration: Add empty_miles to loads
ALTER TABLE loads ADD COLUMN IF NOT EXISTS empty_miles NUMERIC(10, 2) NOT NULL DEFAULT 0;
