import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import { pool } from "../db/pool.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const root = path.resolve(__dirname, "../../..");
const schemaPath = path.join(root, "db", "schema.sql");
const seedPath = path.join(root, "db", "seed.sql");

async function run() {
  try {
    const schemaSql = fs.readFileSync(schemaPath, "utf8");
    const seedSql = fs.readFileSync(seedPath, "utf8");
    await pool.query(schemaSql);
    await pool.query(seedSql);
    // eslint-disable-next-line no-console
    console.log("Schema and seed applied.");
    process.exit(0);
  } catch (error) {
    // eslint-disable-next-line no-console
    console.error(error);
    process.exit(1);
  }
}

run();
