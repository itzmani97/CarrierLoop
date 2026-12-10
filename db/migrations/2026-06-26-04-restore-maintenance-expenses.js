export async function up(client) {
  // Restore mistakenly migrated maintenance records from expenses table back to maintenance_records
  const restoredRecords = await client.query(`
    SELECT * FROM expenses
    WHERE category = 'Maintenance'
       OR (category = 'Fuel' AND (
            LOWER(description) LIKE '%gasket%' OR
            LOWER(description) LIKE '%gaskit%' OR
            LOWER(description) LIKE '%tank%' OR
            LOWER(description) LIKE '%valve%' OR
            LOWER(description) LIKE '%injector%' OR
            LOWER(description) LIKE '%line%' OR
            LOWER(description) LIKE '%clamp%' OR
            LOWER(description) LIKE '%flexpipe%' OR
            LOWER(description) LIKE '%plug%' OR
            LOWER(description) LIKE '%belt%' OR
            LOWER(description) LIKE '%filter%' OR
            LOWER(description) LIKE '%radiator%' OR
            LOWER(description) LIKE '%tire%' OR
            LOWER(description) LIKE '%compressor%' OR
            LOWER(description) LIKE '%condens%' OR
            LOWER(description) LIKE '%camcase%' OR
            LOWER(description) LIKE '%topset%' OR
            LOWER(description) LIKE '%muffler%' OR
            LOWER(description) LIKE '%elbow%'
          ))
  `);
  for (const row of restoredRecords.rows) {
    const checkMR = await client.query(`
      SELECT id FROM maintenance_records 
      WHERE service_date = $1 AND unit_number = $2 AND total_amount = $3 AND description = $4
    `, [row.date, row.unit_number, row.amount, row.description]);
    
    if (checkMR.rows.length === 0) {
      await client.query(`
        INSERT INTO maintenance_records (service_date, unit_number, total_amount, description, odometer, created_at, updated_at)
        VALUES ($1, $2, $3, $4, NULL, $5, $6)
      `, [
        row.date,
        row.unit_number,
        row.amount,
        row.description,
        row.created_at,
        row.updated_at
      ]);
    }
    
    await client.query(`DELETE FROM expenses WHERE id = $1`, [row.id]);
  }
}
