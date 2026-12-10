import pkg from "pg";
const { Pool } = pkg;

const sourceUrl = process.env.SOURCE_DATABASE_URL;
const targetUrl = process.env.TARGET_DATABASE_URL;

if (!sourceUrl || !targetUrl) {
  console.error("Error: SOURCE_DATABASE_URL and TARGET_DATABASE_URL environment variables must be set.");
  console.error("Usage: SOURCE_DATABASE_URL='...' TARGET_DATABASE_URL='...' node src/scripts/migrate-supabase-to-aiven.js");
  process.exit(1);
}

const sourcePool = new Pool({ connectionString: sourceUrl });
const targetPool = new Pool({ connectionString: targetUrl });

async function run() {
  console.log("Connecting to source (Supabase) and target (Aiven) databases...");
  const sourceClient = await sourcePool.connect();
  const targetClient = await targetPool.connect();

  try {
    // Disable triggers/foreign key checks temporarily in target
    console.log("Disabling target foreign key checks...");
    await targetClient.query("SET session_replication_role = 'replica';");

    // Get list of all public tables from the target database
    const tablesRes = await targetClient.query(`
      SELECT table_name 
      FROM information_schema.tables 
      WHERE table_schema = 'public' AND table_type = 'BASE TABLE'
    `);
    const tables = tablesRes.rows.map(r => r.table_name);
    console.log(`Found ${tables.length} tables to copy.`);

    // 1. Truncate all target tables in a single step to prevent CASCADE from clearing already-copied data
    console.log("Truncating all target tables...");
    const truncateQuery = `TRUNCATE TABLE ${tables.map(t => `"${t}"`).join(", ")} CASCADE;`;
    await targetClient.query(truncateQuery);

    for (const table of tables) {
      console.log(`\n--- Migrating table: ${table} ---`);

      // 2. Fetch all data from source
      const dataRes = await sourceClient.query(`SELECT * FROM "${table}"`);
      const rows = dataRes.rows;
      console.log(`Source table has ${rows.length} rows.`);

      if (rows.length === 0) {
        console.log(`Skipping copy for empty table ${table}.`);
        continue;
      }

      // 3. Get target table columns and filter source columns to match only what exists in target
      const targetColsRes = await targetClient.query(`
        SELECT column_name 
        FROM information_schema.columns 
        WHERE table_schema = 'public' AND table_name = $1
      `, [table]);
      const targetColumns = new Set(targetColsRes.rows.map(c => c.column_name));
      
      const columns = Object.keys(rows[0]).filter(c => targetColumns.has(c));
      if (columns.length === 0) {
        console.log(`Skipping copy for table ${table} because it has no matching columns.`);
        continue;
      }
      
      const columnsCsv = columns.map(c => `"${c}"`).join(", ");

      console.log(`Inserting ${rows.length} rows into target table ${table}...`);
      
      // Batch inserts to prevent query parameter limits (max 65535 parameters in PG)
      const batchSize = Math.floor(10000 / columns.length) || 1; 
      for (let i = 0; i < rows.length; i += batchSize) {
        const batch = rows.slice(i, i + batchSize);
        const placeholders = batch.map((row, rIdx) => {
          return "(" + columns.map((_, cIdx) => `$${rIdx * columns.length + cIdx + 1}`).join(", ") + ")";
        }).join(", ");
        const values = batch.flatMap(row => columns.map(c => row[c]));

        const insertQuery = `INSERT INTO "${table}" (${columnsCsv}) VALUES ${placeholders}`;
        await targetClient.query(insertQuery, values);
      }
      console.log(`Successfully migrated ${rows.length} rows for table ${table}.`);
    }

    // Reset sequences
    console.log("\nResetting database sequences in target database...");
    const seqResult = await targetClient.query(`
      SELECT table_name, column_name 
      FROM information_schema.columns 
      WHERE column_default LIKE 'nextval%' AND table_schema = 'public'
    `);
    for (const r of seqResult.rows) {
      try {
        const seqNameRes = await targetClient.query(`SELECT pg_get_serial_sequence('"${r.table_name}"', '${r.column_name}') as seq`);
        const seqName = seqNameRes.rows[0]?.seq;
        if (seqName) {
          await targetClient.query(`SELECT setval('${seqName}', COALESCE((SELECT MAX("${r.column_name}") FROM "${r.table_name}"), 1))`);
          console.log(`Reset sequence for ${r.table_name}.${r.column_name}`);
        }
      } catch (err) {
        console.warn(`Could not reset sequence for ${r.table_name}: ${err.message}`);
      }
    }

    // Re-enable triggers/foreign keys
    console.log("\nRe-enabling target foreign key checks...");
    await targetClient.query("SET session_replication_role = 'origin';");

    console.log("\nDatabase migration completed successfully!");
  } catch (err) {
    console.error("Migration failed with error:", err);
    try {
      await targetClient.query("SET session_replication_role = 'origin';");
    } catch (_) {}
    process.exit(1);
  } finally {
    sourceClient.release();
    targetClient.release();
    await sourcePool.end();
    await targetPool.end();
  }
}

run();
