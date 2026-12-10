import bcrypt from "bcryptjs";
import { pool, query } from "../../db/pool.js";
import { permissionCatalog } from "../../config/permissions.js";
import { clearUserCache } from "../auth/auth.service.js";
import { sendCarrierApprovalNotification, sendCarrierRejectionNotification } from "../../utils/email.js";

async function ensureRoleExists(roleCode) {
  const result = await query("SELECT code FROM roles WHERE code = $1", [roleCode]);
  if (!result.rows[0]) {
    const error = new Error("Unknown role");
    error.status = 400;
    throw error;
  }
}

function mapUserMutationError(error) {
  if (error?.code === "23505") {
    const wrapped = new Error("A user with that email already exists");
    wrapped.status = 409;
    return wrapped;
  }
  return error;
}

export async function listUsers() {
  const result = await query(
    `SELECT id, name, email, role, is_active, whatsapp_number, created_at
     FROM users
     ORDER BY created_at ASC, name ASC`
  );
  return result.rows;
}

export async function listRoleMetadata() {
  const result = await query(
    `SELECT r.code,
            r.name,
            r.description,
            COALESCE(
              ARRAY_AGG(DISTINCT rp.permission_code ORDER BY rp.permission_code)
              FILTER (WHERE rp.permission_code IS NOT NULL),
              ARRAY[]::TEXT[]
            ) AS permissions
     FROM roles r
     LEFT JOIN role_permissions rp ON rp.role_code = r.code
     GROUP BY r.code, r.name, r.description
     ORDER BY r.code ASC`
  );
  return {
    roles: result.rows,
    permission_catalog: permissionCatalog
  };
}

export async function createUser(input) {
  await ensureRoleExists(input.role);
  const passwordHash = await bcrypt.hash(input.password, 10);
  try {
    const result = await query(
      `INSERT INTO users (name, email, password_hash, role, whatsapp_number, is_active)
       VALUES ($1, $2, $3, $4, $5, $6)
       RETURNING id, name, email, role, whatsapp_number, is_active, created_at`,
      [input.name, input.email.toLowerCase(), passwordHash, input.role, input.whatsapp_number || null, input.is_active]
    );
    return result.rows[0];
  } catch (error) {
    throw mapUserMutationError(error);
  }
}

export async function updateUser(userId, input) {
  await ensureRoleExists(input.role);
  let result;
  try {
    result = await query(
      `UPDATE users
       SET name = $2,
           email = $3,
           role = $4,
           whatsapp_number = $5,
           is_active = $6
       WHERE id = $1
       RETURNING id, name, email, role, whatsapp_number, is_active, created_at`,
      [userId, input.name, input.email.toLowerCase(), input.role, input.whatsapp_number || null, input.is_active]
    );
  } catch (error) {
    throw mapUserMutationError(error);
  }
  if (!result.rows[0]) {
    const error = new Error("User not found");
    error.status = 404;
    throw error;
  }
  clearUserCache(userId);
  return result.rows[0];
}

export async function resetUserPassword(userId, password) {
  const passwordHash = await bcrypt.hash(password, 10);
  const result = await query(
    `UPDATE users
     SET password_hash = $2
     WHERE id = $1
     RETURNING id, name`,
    [userId, passwordHash]
  );
  if (!result.rows[0]) {
    const error = new Error("User not found");
    error.status = 404;
    throw error;
  }
  clearUserCache(userId);
  return result.rows[0];
}

export async function updateRolePermissions(roleCode, permissions) {
  await ensureRoleExists(roleCode);
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    await client.query("DELETE FROM role_permissions WHERE role_code = $1", [roleCode]);
    for (const permission of permissions) {
      await client.query(
        `INSERT INTO role_permissions (role_code, permission_code)
         VALUES ($1, $2)
         ON CONFLICT (role_code, permission_code) DO NOTHING`,
        [roleCode, permission]
      );
    }
    await client.query("COMMIT");
    clearUserCache();
  } catch (error) {
    await client.query("ROLLBACK").catch(() => {});
    throw error;
  } finally {
    client.release();
  }
}

export async function getSignature(userId) {
  const result = await query("SELECT signature_data FROM users WHERE id = $1", [userId]);
  if (!result.rows[0]) {
    const error = new Error("User not found");
    error.status = 404;
    throw error;
  }
  return result.rows[0].signature_data;
}

export async function updateSignature(userId, signatureData) {
  const result = await query(
    `UPDATE users
     SET signature_data = $2
     WHERE id = $1
     RETURNING id, signature_data`,
    [userId, signatureData]
  );
  if (!result.rows[0]) {
    const error = new Error("User not found");
    error.status = 404;
    throw error;
  }
  clearUserCache(userId);
  return result.rows[0].signature_data;
}

export async function listRegistrations() {
  const result = await query(
    `SELECT o.id AS org_id, o.name AS company_name, o.slug, o.status, o.created_at,
            u.id AS admin_id, u.name AS admin_name, u.email AS admin_email
     FROM organizations o
     LEFT JOIN users u ON u.organization_id = o.id AND u.role = 'admin'
     WHERE o.id != 'de305d54-75b4-431b-adb2-eb6b9e546013'
     ORDER BY o.created_at DESC`
  );
  return result.rows;
}

export async function updateRegistrationStatus(orgId, status) {
  if (!["active", "rejected"].includes(status)) {
    const error = new Error("Invalid status update");
    error.status = 400;
    throw error;
  }
  const result = await query(
    `UPDATE organizations
     SET status = $2
     WHERE id = $1
     RETURNING id, name, slug, status`,
    [orgId, status]
  );
  if (result.rows.length === 0) {
    const error = new Error("Organization not found");
    error.status = 404;
    throw error;
  }
  
  const org = result.rows[0];
  
  // Find the administrator's email for this organization to notify them
  query("SELECT email FROM users WHERE organization_id = $1 AND role = 'admin' LIMIT 1", [orgId])
    .then((userRes) => {
      const userEmail = userRes.rows[0]?.email;
      if (userEmail) {
        if (status === "active") {
          sendCarrierApprovalNotification(userEmail, org.name).catch((err) => {
            console.error("[Email Error] Failed to send carrier approval email:", err.message);
          });
        } else if (status === "rejected") {
          sendCarrierRejectionNotification(userEmail, org.name).catch((err) => {
            console.error("[Email Error] Failed to send carrier rejection email:", err.message);
          });
        }
      }
    })
    .catch((err) => {
      console.error("[Email Error] Failed to query user for notification:", err.message);
    });

  return org;
}
