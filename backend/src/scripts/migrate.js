import fs from "fs";
import path from "path";
import { fileURLToPath, pathToFileURL } from "url";
import { pool } from "../db/pool.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const root = path.resolve(__dirname, "../../..");
const migrationsDir = path.join(root, "db", "migrations");

export async function runMigrations(dbPool) {
  const client = await dbPool.connect();
  try {
    // 1. Ensure schema_migrations table exists
    await client.query(`
      CREATE TABLE IF NOT EXISTS schema_migrations (
        id SERIAL PRIMARY KEY,
        name VARCHAR(255) UNIQUE NOT NULL,
        run_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `);

    // 2. Read migration files
    if (!fs.existsSync(migrationsDir)) {
      console.log(`Migrations directory not found at ${migrationsDir}`);
      return;
    }

    const files = fs.readdirSync(migrationsDir)
      .filter(file => file.endsWith(".sql") || file.endsWith(".js"));

    files.sort((a, b) => {
      const getWeight = (name) => {
        if (name.includes("bootstrap-schema")) return 1;
        return 100;
      };
      const wA = getWeight(a);
      const wB = getWeight(b);
      if (wA !== wB) return wA - wB;
      return a.localeCompare(b);
    });

    console.log(`Found ${files.length} migration files in folder.`);

    // 3. Check if we need to bootstrap/baseline an existing database.
    // If the 'users' table exists, but 'schema_migrations' has no rows,
    // it means this database was already running and is up to date with the baseline.
    // We should register all existing migrations as completed to avoid duplicate execution.
    const migrationsCountRes = await client.query("SELECT COUNT(*)::int as count FROM schema_migrations");
    const schemaMigrationsCount = migrationsCountRes.rows[0].count;

    if (schemaMigrationsCount === 0) {
      const usersTableCheck = await client.query(`
        SELECT EXISTS (
          SELECT FROM pg_tables 
          WHERE schemaname = 'public' 
          AND tablename = 'users'
        )
      `);
      const usersTableExists = usersTableCheck.rows[0].exists;

      if (usersTableExists) {
        console.log("Existing database detected. Pre-populating schema_migrations to prevent re-running legacy migrations...");
        for (const file of files) {
          await client.query(
            "INSERT INTO schema_migrations (name) VALUES ($1) ON CONFLICT (name) DO NOTHING",
            [file]
          );
        }
        console.log("Baseline migrations successfully registered.");
        return;
      } else {
        console.log("Empty database detected. Bootstrapping base schema from schema.sql...");
        const schemaPath = path.join(root, "db", "schema.sql");
        if (fs.existsSync(schemaPath)) {
          const sql = fs.readFileSync(schemaPath, "utf8");
          await client.query("BEGIN");
          await client.query(sql);
          await client.query("COMMIT");
          console.log("Base schema successfully bootstrapped.");
        } else {
          console.warn("Base schema file schema.sql not found!");
        }
      }
    }

    // 4. Fetch already applied migrations
    const appliedRes = await client.query("SELECT name FROM schema_migrations");
    const appliedSet = new Set(appliedRes.rows.map(row => row.name));

    // 5. Execute pending migrations
    for (const file of files) {
      if (appliedSet.has(file)) {
        continue;
      }

      console.log(`Applying migration: ${file}...`);
      const filePath = path.join(migrationsDir, file);

      try {
        await client.query("BEGIN");

        if (file.endsWith(".sql")) {
          const sql = fs.readFileSync(filePath, "utf8");
          await client.query(sql);
        } else if (file.endsWith(".js")) {
          const migration = await import(pathToFileURL(filePath).href);
          if (typeof migration.up === "function") {
            await migration.up(client);
          } else if (typeof migration.default === "function") {
            await migration.default(client);
          } else {
            throw new Error(`Migration ${file} must export an 'up' or 'default' function.`);
          }
        }

        await client.query(
          "INSERT INTO schema_migrations (name) VALUES ($1)",
          [file]
        );
        await client.query("COMMIT");
        console.log(`Successfully applied ${file}.`);
      } catch (err) {
        await client.query("ROLLBACK");
        console.error(`Error applying migration ${file}:`, err.message);
        throw err;
      }
    }

    console.log("Database migrations check completed.");
  } finally {
    client.release();
  }
}

// Run immediately if this script is run directly
const runAsMain = () => {
  const argv1 = process.argv[1];
  if (!argv1) return false;
  const scriptPath = fileURLToPath(import.meta.url);
  return path.resolve(argv1) === path.resolve(scriptPath);
};

if (runAsMain()) {
  console.log("Running migrations script directly...");
  runMigrations(pool)
    .then(() => {
      console.log("Migrations run successfully.");
      process.exit(0);
    })
    .catch((err) => {
      console.error("Migrations failed to run:", err);
      process.exit(1);
    });
}
