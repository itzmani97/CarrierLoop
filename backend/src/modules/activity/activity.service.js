import { query } from "../../db/pool.js";

/**
 * Inserts a new activity log entry into the database.
 */
export async function logActivity(userId, userName, action, entityType = null, entityId = null, details = null) {
  try {
    // If details is an object, stringify it
    const detailsStr = typeof details === "object" && details !== null 
      ? JSON.stringify(details) 
      : details;

    await query(
      `INSERT INTO activity_logs (user_id, user_name, action, entity_type, entity_id, details)
       VALUES ($1, $2, $3, $4, $5, $6)`,
      [userId, userName, action, entityType, entityId, detailsStr]
    );
  } catch (error) {
    console.error("Failed to log activity:", error);
  }
}

/**
 * Returns a paginated list of activity logs, supporting search filtering.
 */
export async function listActivityLogs({ limit = 50, page = 1, search = "" } = {}) {
  let whereClauses = [];
  let params = [];
  let paramIdx = 1;

  if (search && search.trim()) {
    const searchVal = `%${search.trim().toLowerCase()}%`;
    whereClauses.push(
      `(LOWER(user_name) LIKE $${paramIdx} OR LOWER(action) LIKE $${paramIdx} OR LOWER(COALESCE(entity_type, '')) LIKE $${paramIdx} OR LOWER(COALESCE(entity_id, '')) LIKE $${paramIdx} OR LOWER(COALESCE(details, '')) LIKE $${paramIdx})`
    );
    params.push(searchVal);
    paramIdx++;
  }

  const whereSql = whereClauses.length > 0 ? ` WHERE ${whereClauses.join(" AND ")}` : "";

  const countResult = await query(
    `SELECT COUNT(*)::int AS count FROM activity_logs${whereSql}`,
    params
  );
  const total = countResult.rows[0]?.count || 0;

  let limitClause = "";
  const numLimit = Number(limit);
  if (Number.isInteger(numLimit) && numLimit > 0) {
    limitClause = ` LIMIT $${paramIdx}`;
    params.push(numLimit);
    paramIdx++;
    const offset = (Number(page) - 1) * numLimit;
    limitClause += ` OFFSET $${paramIdx}`;
    params.push(offset);
    paramIdx++;
  }

  const dataResult = await query(
    `SELECT id, user_id, user_name, action, entity_type, entity_id, details, created_at
     FROM activity_logs
     ${whereSql}
     ORDER BY created_at DESC, id DESC
     ${limitClause}`,
    params
  );

  return {
    rows: dataResult.rows,
    total,
    page: Number(page),
    pages: Math.ceil(total / Number(limit)) || 1
  };
}

/**
 * Logs a user action with client metadata (IP, Device, Old/New values).
 */
export async function logUserAction(req, action, entityType = null, entityId = null, { oldValue = null, newValue = null, details = null } = {}) {
  const userId = req?.user?.id || null;
  const userName = req?.user?.name || "System";

  const ip = req ? (req.headers["x-forwarded-for"] || req.socket?.remoteAddress || req.ip || null) : null;
  const device = req ? (req.headers["user-agent"] || null) : null;

  const packagedDetails = {
    ip,
    device,
    old_value: oldValue,
    new_value: newValue
  };

  if (details) {
    if (typeof details === "object") {
      Object.assign(packagedDetails, details);
    } else {
      packagedDetails.message = details;
    }
  }

  return logActivity(userId, userName, action, entityType, entityId, packagedDetails);
}
