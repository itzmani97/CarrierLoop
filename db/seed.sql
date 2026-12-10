TRUNCATE TABLE
  load_profitability,
  chat_reads,
  chat_messages,
  chat_channels,
  load_communications,
  driver_check_ins,
  load_assignment_history,
  loads,
  drivers,
  trailers,
  trucks,
  users
RESTART IDENTITY CASCADE;

INSERT INTO users (name, email, password_hash, role) VALUES
('Admin', 'admin@example.com', '$2a$10$HoXXLsEuc63Ieijlr5Sk7uwwiWXdZw8dS3sy79bqUP8/F9BE6EyMa', 'admin'),
('Dispatcher', 'dispatcher@example.com', '$2a$10$HoXXLsEuc63Ieijlr5Sk7uwwiWXdZw8dS3sy79bqUP8/F9BE6EyMa', 'dispatcher');

INSERT INTO chat_channels (name, is_active) VALUES
('Dispatch', true),
('Operations', true),
('Maintenance', true);

INSERT INTO trucks (unit_number, truck_type, status, tracker_available) VALUES
('RE-101', 'cross_border', 'assigned', true),
('RE-102', 'cross_border', 'assigned', true),
('RE-103', 'cross_border', 'in_transit', true),
('RE-104', 'cross_border', 'available', true),
('RE-105', 'cross_border', 'available', true),
('RE-106', 'cross_border', 'maintenance', false),
('RE-201', 'local_delivery', 'idle', true),
('RE-999', 'spare', 'available', true);

INSERT INTO trailers (trailer_number, status, trailer_year) VALUES
('TRL-5001', 'assigned', 2019),
('TRL-5002', 'assigned', 2020),
('TRL-5003', 'in_transit', 2018),
('TRL-5004', 'available', 2021),
('TRL-5005', 'available', 2017),
('TRL-5006', 'maintenance', 2016);

INSERT INTO drivers (full_name, phone, status, default_truck_id, pay_type, pay_value) VALUES
('John Petrov', '+1-313-555-0180', 'assigned', 1, 'per_mile', 0.72),
('Milan Kovac', '+1-313-555-0181', 'assigned', 2, 'per_mile', 0.70),
('Ivan Horvat', '+1-313-555-0182', 'assigned', 3, 'percentage', 0.22),
('Petar Jovan', '+1-313-555-0183', 'available', 4, 'per_mile', 0.68),
('Nikola Marin', '+1-313-555-0184', 'off_duty', 7, 'flat', 350);

INSERT INTO loads (
  load_id, internal_load_number, broker_name, pickup_city, pickup_datetime, delivery_city, delivery_datetime,
  delivered_at, rate, currency, miles, customs_broker, assigned_truck, assigned_trailer, assigned_driver, stage, border_eta, customs_cleared_at
) VALUES
('LD-2026-0001', '6222448', 'NorthLine Brokers', 'Detroit, MI', NOW() - INTERVAL '10 hours', 'Toronto, ON', NOW() + INTERVAL '3 hours', NULL, 4200, 'USD', 260, 'Maple Customs', 1, 1, 1, 'Manifest pending', NOW() + INTERVAL '2 hours', NULL),
('LD-2026-0002', '6222447', 'Silver Lane Logistics', 'Windsor, ON', NOW() - INTERVAL '16 hours', 'Chicago, IL', NOW() + INTERVAL '8 hours', NULL, 3600, 'CAD', 340, 'Great Lakes Brokerage', 2, 2, 2, 'Going to delivery', NOW() - INTERVAL '3 hours', NOW() - INTERVAL '2 hours'),
('LD-2026-0003', '6221717', 'Frontier Freight', 'Toledo, OH', NOW() - INTERVAL '2 days', 'Montreal, QC', NOW() - INTERVAL '1 day', NOW() - INTERVAL '22 hours', 5100, 'USD', 690, 'St. Lawrence Customs', 3, 3, 3, 'Delivered', NOW() - INTERVAL '1 day 10 hours', NOW() - INTERVAL '1 day 12 hours');

INSERT INTO load_assignment_history (
  load_id, old_trailer_id, new_trailer_id, old_truck_id, new_truck_id, old_driver_id, new_driver_id, reason, changed_by
)
SELECT
  l.id, NULL, l.assigned_trailer, NULL, l.assigned_truck, NULL, l.assigned_driver, 'Initial assignment', u.id
FROM loads l CROSS JOIN LATERAL (SELECT id FROM users WHERE role = 'dispatcher' LIMIT 1) u;

INSERT INTO driver_check_ins (load_id, driver_id, timestamp, location, notes)
SELECT id, assigned_driver, NOW() - INTERVAL '5 hours', '401 East near border', 'Traffic moving slowly'
FROM loads WHERE load_id = 'LD-2026-0001';

INSERT INTO driver_check_ins (load_id, driver_id, timestamp, location, notes)
SELECT id, assigned_driver, NOW() - INTERVAL '1 hour', 'I-94 mile marker 82', 'On schedule'
FROM loads WHERE load_id = 'LD-2026-0002';

INSERT INTO load_communications (load_id, note_type, message, created_by)
SELECT l.id, 'communication', 'Broker requested ETA update before noon.', u.id
FROM loads l
JOIN users u ON u.role = 'dispatcher'
WHERE l.load_id = 'LD-2026-0001';

INSERT INTO load_profitability (load_id, rate_per_mile, estimated_fuel_cost, driver_pay, detention, layover, net_profit_per_load)
SELECT
  l.id,
  ROUND((l.rate / NULLIF(l.miles, 0))::numeric, 4),
  ROUND((l.miles * 0.72)::numeric, 2),
  ROUND((l.miles * 0.72)::numeric, 2),
  0,
  0,
  ROUND((l.rate - (l.miles * 0.72) - (l.miles * 0.72))::numeric, 2)
FROM loads l
WHERE l.load_id IN ('LD-2026-0001', 'LD-2026-0002', 'LD-2026-0003');

INSERT INTO chat_messages (channel_id, user_id, message)
SELECT c.id, u.id, msg.message
FROM (
  VALUES
    ('Dispatch', 'dispatcher@example.com', 'Check the Detroit pickup board before 9 AM.'),
    ('Operations', 'admin@example.com', 'Upload customs confirmations here if the load note does not need an official record.'),
    ('Maintenance', 'dispatcher@example.com', 'Trailer TRL-5006 is still blocked for shop work.')
) AS msg(channel_name, email, message)
JOIN chat_channels c ON c.name = msg.channel_name
JOIN users u ON LOWER(u.email) = LOWER(msg.email);
