-- Migration: Delete all historical trip data from production
-- This deletes ONLY trips-related tables. Loads are NOT affected.
-- Trips will be recreated automatically when loads get dispatched.
--
-- Tables deleted (in FK-safe order):
--   trip_timeline, driver_payroll, deductions, accessorials,
--   empty_miles, stops, trips
--
-- Table NOT touched:
--   loads (and all related assignment/stage history remains intact)

BEGIN;

DELETE FROM trip_timeline;
DELETE FROM driver_payroll;
DELETE FROM deductions;
DELETE FROM accessorials;
DELETE FROM empty_miles;
DELETE FROM stops;
DELETE FROM trips;

COMMIT;
