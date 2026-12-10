import { pool, query } from "../db/pool.js";
import { register, login } from "../modules/auth/auth.service.js";
import { updateRegistrationStatus } from "../modules/users/users.service.js";

async function testApprovalWorkflow() {
  console.log("=== STARTING ONBOARDING APPROVAL WORKFLOW TESTS ===");

  const email = "owner@approvaltest.com";
  const companyName = "Approval Test Carrier";

  try {
    // 1. Cleanup leftovers
    await query("DELETE FROM users WHERE email = $1", [email]);
    await query("DELETE FROM organizations WHERE name = $1", [companyName]);

    // 2. Perform Registration
    console.log("1. Onboarding new carrier company...");
    const payload = await register({
      companyName,
      fullName: "Test Owner",
      email,
      password: "securepassword"
    });
    const orgId = payload.user.organization_id;
    console.log(` - Created Org ID: ${orgId}`);

    // 3. Verify Org Status defaults to pending
    const orgRes = await query("SELECT status FROM organizations WHERE id = $1", [orgId]);
    const status = orgRes.rows[0]?.status;
    console.log(` - Organization Status in DB: "${status}"`);
    if (status !== "pending") {
      throw new Error(`Expected default status to be 'pending', but got '${status}'`);
    }
    console.log("✅ Default 'pending' status verified.");

    // 4. Verify login is blocked
    console.log("\n2. Attempting login as pending carrier user...");
    try {
      await login(email, "securepassword");
      throw new Error("Allowed login for pending organization! Test failed.");
    } catch (loginErr) {
      if (loginErr.message.includes("pending administrator approval")) {
        console.log(`✅ Login blocked successfully with expected message: "${loginErr.message}"`);
      } else {
        throw loginErr;
      }
    }

    // 5. Approve organization
    console.log("\n3. Approving carrier organization status to 'active'...");
    await updateRegistrationStatus(orgId, "active");
    console.log("✅ Organization status set to 'active'.");

    // 6. Verify login now succeeds
    console.log("\n4. Attempting login as approved carrier user...");
    const successPayload = await login(email, "securepassword");
    console.log(" - JWT Token generated:", !!successPayload.token);
    console.log(" - User Role:", successPayload.user.role);
    console.log("✅ Login succeeded perfectly!");

    // 7. Reject organization
    console.log("\n5. Rejecting carrier organization status to 'rejected'...");
    await updateRegistrationStatus(orgId, "rejected");
    console.log("✅ Organization status set to 'rejected'.");

    // 8. Verify login is now blocked
    console.log("\n6. Attempting login as rejected carrier user...");
    try {
      await login(email, "securepassword");
      throw new Error("Allowed login for rejected organization! Test failed.");
    } catch (rejectErr) {
      if (rejectErr.message.includes("has been rejected")) {
        console.log(`✅ Login blocked successfully with expected message: "${rejectErr.message}"`);
      } else {
        throw rejectErr;
      }
    }

    console.log("\n=== ALL APPROVAL WORKFLOW TESTS PASSED SUCCESSFULLY ===");

  } catch (err) {
    console.error("\n❌ TEST WORKFLOW FAILURE:", err.message);
    process.exitCode = 1;
  } finally {
    // Wait for any async queries (like logActivity) to complete before deleting
    await new Promise((resolve) => setTimeout(resolve, 500));
    // Cleanup test data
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

testApprovalWorkflow();
