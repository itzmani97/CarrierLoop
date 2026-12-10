import { pool, query } from "../db/pool.js";
import { register } from "../modules/auth/auth.service.js";

async function testRegistration() {
  console.log("=== STARTING SELF-ONBOARDING REGISTRATION TESTS ===");

  const email = "owner@newcarrier.com";
  const companyName = "New Carrier Logistics";

  try {
    // 1. Cleanup leftovers
    await query("DELETE FROM users WHERE email = $1", [email]);
    await query("DELETE FROM organizations WHERE name = $1", [companyName]);

    // 2. Perform Registration
    console.log("Registering new carrier company and admin user...");
    const payload = await register({
      companyName,
      fullName: "Carrier Owner",
      email,
      password: "securepassword"
    });

    console.log("Registration API Payload Response:");
    console.log(" - Token received:", !!payload.token);
    console.log(" - User ID:", payload.user.id);
    console.log(" - User Name:", payload.user.name);
    console.log(" - User Role:", payload.user.role);
    console.log(" - Organization ID:", payload.user.organization_id);

    // 3. Verify Database Records
    console.log("\nVerifying database records...");
    const orgRes = await query("SELECT * FROM organizations WHERE id = $1", [payload.user.organization_id]);
    if (orgRes.rows.length === 0) {
      throw new Error("Organization record not found in database!");
    }
    const org = orgRes.rows[0];
    console.log(`✅ Organization created: ${org.name} (Slug: ${org.slug})`);

    const userRes = await query("SELECT * FROM users WHERE email = $1", [email]);
    if (userRes.rows.length === 0) {
      throw new Error("User record not found in database!");
    }
    const user = userRes.rows[0];
    console.log(`✅ User created and linked: ${user.name} (${user.email}, Role: ${user.role})`);

    if (user.organization_id !== org.id) {
      throw new Error("User is not correctly linked to the new organization!");
    }
    console.log("✅ User-organization linking verified.");

    // 4. Verify Duplicate Email Prevention
    console.log("\nVerifying duplicate email registration prevention...");
    try {
      await register({
        companyName: "Another Company",
        fullName: "Another Owner",
        email,
        password: "password123"
      });
      throw new Error("Allowed duplicate email registration! Test failed.");
    } catch (err) {
      if (err.message.includes("already registered")) {
        console.log("✅ Duplicate email registration correctly blocked.");
      } else {
        throw err;
      }
    }

    console.log("\n=== ALL REGISTRATION TESTS PASSED SUCCESSFULLY ===");

  } catch (err) {
    console.error("\n❌ REGISTRATION TEST FAILURE:", err.message);
    process.exitCode = 1;
  } finally {
    // Wait for any async queries (like logActivity) to complete before deleting
    await new Promise((resolve) => setTimeout(resolve, 500));
    // 5. Cleanup test data
    console.log("\nCleaning up test data...");
    try {
      await query("DELETE FROM activity_logs WHERE user_id IN (SELECT id FROM users WHERE email = $1)", [email]);
      await query("DELETE FROM users WHERE email = $1", [email]);
      await query("DELETE FROM organizations WHERE name = $1", [companyName]);
      console.log("Cleanup completed.");
    } catch (cleanErr) {
      console.error("Cleanup error:", cleanErr.message);
    }
    pool.end();
  }
}

testRegistration();
