import pg from "pg";
import { AsyncLocalStorage } from "async_hooks";
import { env } from "../config/env.js";
import { requestStore } from "../middleware/egress-tracker.js";
const { Pool } = pg;

let dbUrl = env.databaseUrl;
let sslConfig = false;

if (!dbUrl.includes("localhost") && !dbUrl.includes("127.0.0.1")) {
  sslConfig = {
    rejectUnauthorized: false
  };
  // Strip sslmode from connection string to prevent pg-connection-string overriding rejectUnauthorized
  dbUrl = dbUrl.replace(/([\?&])sslmode=[^&]+(&|$)/gi, "$1").replace(/[\?&]$/, "");
}

export const pool = new Pool({
  connectionString: dbUrl,
  options: `-c TimeZone=${env.timezone}`,
  ssl: sslConfig,
  max: Number(process.env.DB_POOL_MAX || 6),
  idleTimeoutMillis: 15000,
  connectionTimeoutMillis: 10000
});

// Storage context for multi-tenant isolation
export const tenantStorage = new AsyncLocalStorage();

export async function query(text, params = []) {
  // Capture request context reference before context gets lost in async execution
  const store = requestStore.getStore();
  const tenantId = tenantStorage.getStore();

  let result;

  if (tenantId) {
    const client = await pool.connect();
    try {
      // Switch to non-superuser role to strictly enforce RLS policies
      await client.query("SET ROLE tms_app_role");
      
      if (tenantId === "bypass") {
        await client.query("SELECT set_config('app.bypass_tenant', 'true', false)");
      } else {
        await client.query("SELECT set_config('app.current_tenant', $1, false)", [tenantId]);
      }
      result = await client.query(text, params);
    } finally {
      // Reset role and clean up session variables to prevent leaks
      await client.query("RESET ROLE; SELECT set_config('app.current_tenant', '', false); SELECT set_config('app.bypass_tenant', '', false);");
      client.release();
    }
  } else {
    result = await pool.query(text, params);
  }
  
  // Measure raw database egress size for tracking
  try {
    if (store && result && result.rows) {
      const sizeBytes = Buffer.byteLength(JSON.stringify(result.rows));
      store.dbBytes += sizeBytes;
      store.dbQueryCount += 1;
    }
  } catch (err) {
    // Fail-safe to prevent metrics errors from breaking query execution
  }
  
  return result;
}

export async function withTransaction(callback) {
  const tenantId = tenantStorage.getStore();
  const client = await pool.connect();
  try {
    if (tenantId) {
      await client.query("SET ROLE tms_app_role");
      if (tenantId === "bypass") {
        await client.query("SELECT set_config('app.bypass_tenant', 'true', false)");
      } else {
        await client.query("SELECT set_config('app.current_tenant', $1, false)", [tenantId]);
      }
    }
    
    await client.query("BEGIN");
    const result = await callback(client);
    await client.query("COMMIT");
    return result;
  } catch (error) {
    await client.query("ROLLBACK").catch(() => {});
    throw error;
  } finally {
    if (tenantId) {
      await client.query("RESET ROLE; SELECT set_config('app.current_tenant', '', false); SELECT set_config('app.bypass_tenant', '', false);").catch(() => {});
    }
    client.release();
  }
}
