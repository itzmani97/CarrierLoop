import { pool, tenantStorage } from "../db/pool.js";
import { env } from "../config/env.js";
import pg from "pg";

async function testTenantIsolation() {
  console.log("=== STARTING MULTI-TENANT ISOLATION TESTS ===");

  const client = await pool.connect();

  const orgAId = "aaaaa111-1111-1111-1111-111111111111";
  const orgBId = "bbbbb222-2222-2222-2222-222222222222";
  let testPool = null;

  try {
    // 1. Setup test organizations and role
    console.log("Setting up test organizations and non-superuser role...");
    await client.query("BEGIN");
    
    await client.query(
      `INSERT INTO organizations (id, name, slug) VALUES ($1, $2, $3) ON CONFLICT (id) DO NOTHING`,
      [orgAId, "Test Carrier A", "carrier-a"]
    );
    await client.query(
      `INSERT INTO organizations (id, name, slug) VALUES ($1, $2, $3) ON CONFLICT (id) DO NOTHING`,
      [orgBId, "Test Carrier B", "carrier-b"]
    );

    // Create a non-superuser role to trigger RLS (superusers bypass RLS by default)
    await client.query(`
      DO $$
      BEGIN
        IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'tms_test_role') THEN
          EXECUTE 'DROP OWNED BY tms_test_role';
          EXECUTE 'DROP ROLE tms_test_role';
        END IF;
      END
      $$;
    `);
    await client.query("CREATE ROLE tms_test_role WITH LOGIN PASSWORD 'TestPass123!'");
    await client.query("GRANT USAGE ON SCHEMA public TO tms_test_role");
    await client.query("GRANT ALL PRIVILEGES ON ALL TABLES IN SCHEMA public TO tms_test_role");
    await client.query("GRANT ALL PRIVILEGES ON ALL SEQUENCES IN SCHEMA public TO tms_test_role");

    // 2. Setup test loads under those organizations
    console.log("Creating test loads for each organization...");
    
    // Cleanup any leftovers
    await client.query("DELETE FROM loads WHERE load_id IN ('LOAD-AAA', 'LOAD-BBB')");

    // Insert load A explicitly setting organization_id
    await client.query(
      `INSERT INTO loads (load_id, broker_name, pickup_city, pickup_datetime, delivery_city, delivery_datetime, rate, miles, stage, organization_id)
       VALUES ($1, $2, $3, NOW(), $4, NOW(), 1000, 100, 'Booked', $5)`,
      ['LOAD-AAA', 'Broker A', 'Blandon, PA', 'Wheatley, ON', orgAId]
    );

    // Insert load B explicitly setting organization_id
    await client.query(
      `INSERT INTO loads (load_id, broker_name, pickup_city, pickup_datetime, delivery_city, delivery_datetime, rate, miles, stage, organization_id)
       VALUES ($1, $2, $3, NOW(), $4, NOW(), 2000, 200, 'Booked', $5)`,
      ['LOAD-BBB', 'Broker B', 'Blandon, PA', 'Wheatley, ON', orgBId]
    );

    await client.query("COMMIT");
    console.log("Setup completed successfully.");

    // 3. Connect to the pool as the non-superuser role
    const urlObj = new URL(env.databaseUrl);
    urlObj.username = "tms_test_role";
    urlObj.password = "TestPass123!";
    
    testPool = new pg.Pool({
      connectionString: urlObj.toString(),
      ssl: env.databaseUrl.includes("localhost") || env.databaseUrl.includes("127.0.0.1") ? false : {
        rejectUnauthorized: false
      }
    });

    async function testQuery(text, params = []) {
      const tenantId = tenantStorage.getStore();
      const testClient = await testPool.connect();
      try {
        if (tenantId) {
          if (tenantId === "bypass") {
            await testClient.query("SELECT set_config('app.bypass_tenant', 'true', false)");
          } else {
            await testClient.query("SELECT set_config('app.current_tenant', $1, false)", [tenantId]);
          }
        }
        return await testClient.query(text, params);
      } finally {
        await testClient.query("SELECT set_config('app.current_tenant', '', false); SELECT set_config('app.bypass_tenant', '', false);");
        testClient.release();
      }
    }

    // 4. Verify Isolation for Carrier A
    console.log("\nTesting query execution inside Carrier A's tenant context...");
    await tenantStorage.run(orgAId, async () => {
      const res = await testQuery("SELECT id, load_id, rate FROM loads WHERE load_id IN ('LOAD-AAA', 'LOAD-BBB')");
      console.log(`Carrier A query result rows: ${res.rows.length}`);
      res.rows.forEach(r => console.log(` - Found: ${r.load_id} (Rate: $${r.rate})`));
      
      if (res.rows.length !== 1 || res.rows[0].load_id !== 'LOAD-AAA') {
        throw new Error("Carrier A is seeing incorrect data! Isolation failed.");
      }
      console.log("✅ Carrier A isolation verified (Carrier B's load is invisible).");
    });

    // 5. Verify Isolation for Carrier B
    console.log("\nTesting query execution inside Carrier B's tenant context...");
    await tenantStorage.run(orgBId, async () => {
      const res = await testQuery("SELECT id, load_id, rate FROM loads WHERE load_id IN ('LOAD-AAA', 'LOAD-BBB')");
      console.log(`Carrier B query result rows: ${res.rows.length}`);
      res.rows.forEach(r => console.log(` - Found: ${r.load_id} (Rate: $${r.rate})`));
      
      if (res.rows.length !== 1 || res.rows[0].load_id !== 'LOAD-BBB') {
        throw new Error("Carrier B is seeing incorrect data! Isolation failed.");
      }
      console.log("✅ Carrier B isolation verified (Carrier A's load is invisible).");
    });

    // 6. Verify Default Insert Fallback (Dynamic column default)
    console.log("\nTesting dynamic default organization_id insert fallback...");
    await tenantStorage.run(orgAId, async () => {
      // Cleanup previous run
      await testQuery("DELETE FROM loads WHERE load_id = 'LOAD-DEFAULT-TEST'");

      // Insert without specifying organization_id column
      await testQuery(
        `INSERT INTO loads (load_id, broker_name, pickup_city, pickup_datetime, delivery_city, delivery_datetime, rate, miles, stage)
         VALUES ($1, $2, $3, NOW(), $4, NOW(), 1500, 150, 'Booked')`,
        ['LOAD-DEFAULT-TEST', 'Broker Default', 'Blandon, PA', 'Wheatley, ON']
      );

      // Verify the organization_id was set dynamically to Carrier A's ID
      const checkRes = await testQuery("SELECT organization_id FROM loads WHERE load_id = 'LOAD-DEFAULT-TEST'");
      const resolvedOrgId = checkRes.rows[0].organization_id;
      console.log(`Inserted load organization_id: ${resolvedOrgId}`);
      if (resolvedOrgId !== orgAId) {
        throw new Error("Dynamic default fallback failed! organization_id was not set to Carrier A.");
      }
      console.log("✅ Dynamic default organization_id fallback verified.");
      
      // Cleanup
      await testQuery("DELETE FROM loads WHERE load_id = 'LOAD-DEFAULT-TEST'");
    });

    // 7. Verify Bypass Context
    console.log("\nTesting query execution inside Bypass context...");
    await tenantStorage.run("bypass", async () => {
      const res = await testQuery("SELECT id, load_id, rate FROM loads WHERE load_id IN ('LOAD-AAA', 'LOAD-BBB') ORDER BY load_id");
      console.log(`Bypass query result rows: ${res.rows.length}`);
      res.rows.forEach(r => console.log(` - Found: ${r.load_id} (Rate: $${r.rate})`));
      
      if (res.rows.length !== 2) {
        throw new Error("Bypass query failed to retrieve all records!");
      }
      console.log("✅ Bypass context verified (All loads are visible).");
    });

    console.log("\n=== ALL MULTI-TENANT ISOLATION TESTS PASSED SUCCESSFULLY ===");

  } catch (err) {
    console.error("\n❌ TEST FAILURE:", err.message);
    process.exitCode = 1;
  } finally {
    // 8. Cleanup test data
    console.log("\nCleaning up test data and role...");
    try {
      if (testPool) {
        await testPool.end();
      }
      await client.query("BEGIN");
      await client.query("DELETE FROM loads WHERE load_id IN ('LOAD-AAA', 'LOAD-BBB', 'LOAD-DEFAULT-TEST')");
      await client.query("DELETE FROM organizations WHERE id IN ($1, $2)", [orgAId, orgBId]);
      await client.query(`
        DO $$
        BEGIN
          IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'tms_test_role') THEN
            EXECUTE 'DROP OWNED BY tms_test_role';
            EXECUTE 'DROP ROLE tms_test_role';
          END IF;
        END
        $$;
      `);
      await client.query("COMMIT");
      console.log("Cleanup completed.");
    } catch (cleanErr) {
      await client.query("ROLLBACK").catch(() => {});
      console.error("Cleanup error:", cleanErr.message);
    }
    client.release();
    pool.end();
  }
}

testTenantIsolation();
