import { createServer } from "http";
import { app } from "./app.js";
import { env } from "./config/env.js";
import { pool } from "./db/pool.js";
import { runMigrations } from "./scripts/migrate.js";
import { initSocket } from "./socket.js";
import { defaultRolePermissions, defaultRoles, permissionCatalog } from "./config/permissions.js";
import { startEldSyncCron, stopEldSyncCron } from "./modules/eld/eld.service.js";

async function syncRolesAndPermissions(dbPool) {
  const client = await dbPool.connect();
  try {
    await client.query("BEGIN");
    
    for (const role of defaultRoles) {
      await client.query(
        `INSERT INTO roles (code, name, description, is_system)
         VALUES ($1, $2, $3, true)
         ON CONFLICT (code) DO UPDATE
         SET name = EXCLUDED.name,
             description = EXCLUDED.description`,
        [role.code, role.name, role.description]
      );
    }

    for (const group of permissionCatalog) {
      for (const permission of group.permissions) {
        await client.query(
          `INSERT INTO permissions (code, label, group_name, description)
           VALUES ($1, $2, $3, $4)
           ON CONFLICT (code) DO UPDATE
           SET label = EXCLUDED.label,
               group_name = EXCLUDED.group_name,
               description = EXCLUDED.description`,
          [permission.code, permission.label, group.group, permission.description]
        );
      }
    }

    for (const [roleCode, permissions] of Object.entries(defaultRolePermissions)) {
      for (const permissionCode of permissions) {
        await client.query(
          `INSERT INTO role_permissions (role_code, permission_code)
           VALUES ($1, $2)
           ON CONFLICT (role_code, permission_code) DO NOTHING`,
          [roleCode, permissionCode]
        );
      }
    }

    await client.query("COMMIT");
    console.log("Roles and permissions synchronized with database successfully.");
  } catch (error) {
    await client.query("ROLLBACK").catch(() => {});
    console.error("Failed to synchronize roles and permissions:", error);
    throw error;
  } finally {
    client.release();
  }
}

let httpServer;

async function start() {
  console.log("Checking database migrations on startup...");
  await runMigrations(pool);
  
  console.log("Synchronizing roles and permissions...");
  await syncRolesAndPermissions(pool);

  httpServer = createServer(app);
  initSocket(httpServer);

  httpServer.listen(env.port, () => {
    // eslint-disable-next-line no-console
    console.log(`CarrierLoop TMS backend listening on port ${env.port}`);
    // Start automated ELD telematics synchronization
    startEldSyncCron();
  });
}

const gracefulShutdown = (signal) => {
  console.log(`Received ${signal}. Shutting down gracefully...`);
  stopEldSyncCron();
  if (httpServer) {
    httpServer.close(async () => {
      console.log("HTTP server closed.");
      try {
        await pool.end();
        console.log("Database connection pool ended.");
        process.exit(0);
      } catch (err) {
        console.error("Error closing database connection pool:", err);
        process.exit(1);
      }
    });

    // Force exit after 10s if connections or sockets hang
    setTimeout(() => {
      console.error("Force exiting due to shutdown timeout.");
      process.exit(1);
    }, 10000);
  } else {
    process.exit(0);
  }
};

process.on("SIGTERM", () => gracefulShutdown("SIGTERM"));
process.on("SIGINT", () => gracefulShutdown("SIGINT"));

start().catch((error) => {
  // eslint-disable-next-line no-console
  console.error("Failed to start backend:", error);
  process.exit(1);
});


