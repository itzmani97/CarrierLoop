import { defaultRolePermissions, defaultRoles, permissionCatalog } from "../../backend/src/config/permissions.js";

export async function up(client) {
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

  await client.query(`UPDATE users SET role = 'dispatcher' WHERE role IS NULL OR role = ''`);
  await client.query(
    `UPDATE users
     SET role = 'viewer'
     WHERE role NOT IN (${defaultRoles.map((_, index) => `$${index + 1}`).join(",")})`,
    defaultRoles.map((role) => role.code)
  );
}
