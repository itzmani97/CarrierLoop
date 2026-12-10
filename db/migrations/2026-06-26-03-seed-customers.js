export async function up(client) {
  const customerCountRes = await client.query("SELECT COUNT(*)::int as count FROM customers");
  if (customerCountRes.rows[0].count === 0) {
    const distinctBrokers = await client.query(`
      SELECT DISTINCT TRIM(broker_name) AS name 
      FROM (
        SELECT broker_name FROM loads WHERE broker_name IS NOT NULL AND TRIM(broker_name) <> ''
        UNION
        SELECT broker_name FROM invoices WHERE broker_name IS NOT NULL AND TRIM(broker_name) <> ''
      ) AS combined
    `);
    for (const row of distinctBrokers.rows) {
      await client.query(`
        INSERT INTO customers (name) 
        VALUES ($1) 
        ON CONFLICT (name) DO NOTHING
      `, [row.name]);
    }

    // Set customer_id on loads & invoices
    await client.query(`
      UPDATE loads l
      SET customer_id = c.id
      FROM customers c
      WHERE TRIM(l.broker_name) = c.name AND l.customer_id IS NULL
    `);
    await client.query(`
      UPDATE invoices i
      SET customer_id = c.id
      FROM customers c
      WHERE TRIM(i.broker_name) = c.name AND i.customer_id IS NULL
    `);
  }
}
