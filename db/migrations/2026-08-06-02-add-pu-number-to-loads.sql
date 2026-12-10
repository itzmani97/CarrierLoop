-- Migration: Add pu_number column to loads table
ALTER TABLE loads ADD COLUMN IF NOT EXISTS pu_number TEXT;
