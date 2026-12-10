import { query } from "../../db/pool.js";

export async function addLog(payload, userId) {
  const result = await query(
    `INSERT INTO load_communications (load_id, note_type, message, created_by)
     VALUES ($1,$2,$3,$4)
     RETURNING *`,
    [payload.load_id, payload.note_type, payload.message, userId]
  );
  return result.rows[0];
}

export async function listLogs(loadId) {
  return query(
    `SELECT c.*,
            COALESCE(NULLIF(TRIM(u.name), ''), NULLIF(SPLIT_PART(COALESCE(u.email, ''), '@', 1), ''), 'User') AS created_by_name
     FROM load_communications c
     LEFT JOIN users u ON u.id = c.created_by
     WHERE c.load_id = $1
     ORDER BY c.created_at DESC`,
    [loadId]
  );
}

export async function updateLog(id, message) {
  const result = await query(
    `UPDATE load_communications
     SET message = $1
     WHERE id = $2
     RETURNING *`,
    [message, id]
  );
  return result.rows[0];
}

export async function removeLog(id) {
  const result = await query("DELETE FROM load_communications WHERE id = $1 RETURNING id", [id]);
  return result.rows[0];
}
