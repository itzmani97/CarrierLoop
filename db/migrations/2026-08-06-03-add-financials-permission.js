export async function up(client) {
  // Insert the new permission
  await client.query(
    `INSERT INTO permissions (code, label, group_name, description)
     VALUES ($1, $2, $3, $4)
     ON CONFLICT (code) DO UPDATE
     SET label = EXCLUDED.label,
         group_name = EXCLUDED.group_name,
         description = EXCLUDED.description`,
    [
      "loads.view-financials",
      "View Load Financials",
      "Loads",
      "View broker rates, revenues, and currencies of loads."
    ]
  );

  // Link the permission to the default roles
  const roles = ["admin", "dispatcher", "accounting"];
  for (const roleCode of roles) {
    await client.query(
      `INSERT INTO role_permissions (role_code, permission_code)
       VALUES ($1, $2)
       ON CONFLICT (role_code, permission_code) DO NOTHING`,
      [roleCode, "loads.view-financials"]
    );
  }
}
