export async function up(client) {
  const tableCheck = await client.query(`
    SELECT EXISTS (
      SELECT FROM pg_tables 
      WHERE schemaname = 'public' 
      AND tablename = 'chat_channels'
    )
  `);
  if (tableCheck.rows[0].exists) {
    await client.query(`
      INSERT INTO chat_channels (name)
      VALUES ('Dispatch'), ('Operations'), ('Maintenance')
      ON CONFLICT (name) DO NOTHING
    `);
  }
  await client.query(`
    ALTER TABLE public.loads DROP CONSTRAINT IF EXISTS loads_stage_check
  `);
  await client.query(`
    UPDATE loads
    SET stage = CASE
      WHEN stage = 'Quoted' THEN 'Booked'
      WHEN stage = 'Assigned' THEN 'Going to pickup'
      WHEN stage = 'Dispatched' THEN 'Going to pickup'
      WHEN stage = 'At Pickup' THEN 'at pickup'
      WHEN stage = 'Picked Up' THEN 'Manifest pending'
      WHEN stage = 'At Border' THEN 'Entry pending'
      WHEN stage = 'Custom Cleared' THEN 'Going to delivery'
      WHEN stage = 'In Transit' THEN 'Going to delivery'
      WHEN stage = 'In Yard' THEN 'in yard'
      WHEN stage = 'Invoiced' THEN 'invoiced'
      WHEN stage = 'Paid' THEN 'invoiced'
      WHEN stage = 'Cancelled' THEN 'Cancelled'
      WHEN stage = 'On Hold' THEN 'Manifest pending'
      ELSE stage
    END
    WHERE stage IN (
      'Quoted',
      'Assigned',
      'Dispatched',
      'At Pickup',
      'Picked Up',
      'At Border',
      'Custom Cleared',
      'In Transit',
      'In Yard',
      'Invoiced',
      'Paid',
      'Cancelled',
      'On Hold'
    )
  `);
  await client.query(`
    ALTER TABLE public.loads
      ADD CONSTRAINT loads_stage_check
      CHECK (
        stage IN (
          'Booked',
          'Going to pickup',
          'at pickup',
          'Manifest pending',
          'Entry pending',
          'in yard',
          'Going to delivery',
          'At Delivery',
          'Delivered',
          'invoiced',
          'Cancelled'
        )
      )
  `);
}
