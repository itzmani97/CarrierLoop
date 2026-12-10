import { pool } from "../db/pool.js";

const accountingPerms = [
  { code: "accounting.view", label: "View Accounting", group: "Accounting", description: "View payments, payables, and financial summaries." },
  { code: "accounting.manage", label: "Manage Accounting", group: "Accounting", description: "Create and manage payments, payables, and bank accounts." },
  { code: "accounting.delete", label: "Delete Accounting Records", group: "Accounting", description: "Delete payment and payable records." }
];
const roles = ["admin", "accounting"];

try {
  // Step 1: Ensure permission rows exist in the permissions table
  for (const perm of accountingPerms) {
    await pool.query(
      `INSERT INTO permissions (code, label, group_name, description)
       VALUES ($1, $2, $3, $4)
       ON CONFLICT (code) DO UPDATE
       SET label = EXCLUDED.label, group_name = EXCLUDED.group_name, description = EXCLUDED.description`,
      [perm.code, perm.label, perm.group, perm.description]
    );
    console.log(`✓ Permission: ${perm.code}`);
  }

  // Step 2: Insert role_permissions mappings
  for (const role of roles) {
    for (const perm of accountingPerms) {
      await pool.query(
        "INSERT INTO role_permissions (role_code, permission_code) VALUES ($1, $2) ON CONFLICT (role_code, permission_code) DO NOTHING",
        [role, perm.code]
      );
      console.log(`✓ ${role} → ${perm.code}`);
    }
  }
  console.log("All accounting permissions seeded.");
} catch (err) {
  console.error("Error:", err.message);
} finally {
  await pool.end();
}
