import pg from "pg";

async function ping() {
  const connectionString = process.env.SUPABASE_DATABASE_URL;
  if (!connectionString) {
    console.error("Error: SUPABASE_DATABASE_URL environment variable is not set.");
    process.exit(1);
  }

  const client = new pg.Client({
    connectionString,
    ssl: { rejectUnauthorized: false }
  });

  try {
    await client.connect();
    console.log("Successfully connected to Supabase!");
    const res = await client.query("SELECT 1");
    console.log("Database ping successful:", res.rows);
  } catch (err) {
    console.error("Failed to connect or query Supabase:", err.message);
    process.exit(1);
  } finally {
    await client.end();
  }
}

ping();
