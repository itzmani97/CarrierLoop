import pg from "pg";
import dotenv from "dotenv";
dotenv.config();
const databaseUrl = process.env.DATABASE_URL || "postgres://postgres:postgres@localhost:5432/carrierloop";

async function run() {
  const pool = new pg.Pool({ connectionString: databaseUrl });
  try {
    const res = await pool.query(
      "SELECT id, load_id, tracking_token FROM loads WHERE load_id = $1 OR tracking_token = $2",
      ["765048", "daa2cabedb"]
    );
    console.log("Matching loads in DB:", res.rows);
  } catch (err) {
    console.error(err);
  } finally {
    await pool.end();
  }
}
run();
