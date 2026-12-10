-- Drop the existing check constraint on category column
ALTER TABLE expenses DROP CONSTRAINT IF EXISTS expenses_category_check;

-- Add updated check constraint to allow 'Repairs', 'Permits', and 'Other'
ALTER TABLE expenses ADD CONSTRAINT expenses_category_check CHECK (category IN ('Fuel', 'Maintenance', 'Tolls', 'Scale Tickets', 'Parking', 'Truck Wash', 'Office Expenses', 'Insurance', 'Repairs', 'Permits', 'Other'));
