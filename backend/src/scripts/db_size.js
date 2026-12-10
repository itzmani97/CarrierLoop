import pg from "pg";
import { env } from "../config/env.js";

async function checkDatabaseSize() {
  const client = new pg.Client({
    connectionString: env.databaseUrl
  });

  try {
    await client.connect();
    console.log("Connected to database successfully. Querying sizes...");

    // Query size of user tables and their indexes
    const res = await client.query(`
      SELECT 
        schemaname AS schema,
        relname AS table_name,
        pg_size_pretty(pg_total_relation_size(relid)) AS total_size,
        pg_size_pretty(pg_relation_size(relid)) AS table_size,
        pg_size_pretty(pg_total_relation_size(relid) - pg_relation_size(relid)) AS index_size
      FROM pg_catalog.pg_statio_user_tables
      ORDER BY pg_total_relation_size(relid) DESC;
    `);

    console.log("\n=== User Table Sizes ===");
    console.table(res.rows);

    // Query size of database schemas (including system catalogs)
    const schemaSizes = await client.query(`
      SELECT 
        schema_name,
        pg_size_pretty(sum(pg_total_relation_size(quote_ident(schemaname) || '.' || quote_ident(relname)))::bigint) as total_size
      FROM information_schema.schemata
      JOIN pg_class ON pg_namespace.oid = relnamespace
      JOIN pg_namespace ON pg_namespace.nspname = schema_name
      WHERE relkind = 'r'
      GROUP BY schema_name
      ORDER BY sum(pg_total_relation_size(quote_ident(schemaname) || '.' || quote_ident(relname))) DESC;
    `);

    console.log("\n=== Schema Sizes (Including System Catalogs) ===");
    console.table(schemaSizes.rows);

  } catch (err) {
    console.error("Error checking database size:", err);
  } finally {
    await client.end();
  }
}

checkDatabaseSize();
