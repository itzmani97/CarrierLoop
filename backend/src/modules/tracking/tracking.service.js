import { query } from "../../db/pool.js";

export async function addCheckIn(payload) {
  const result = await query(
    `INSERT INTO driver_check_ins (load_id, driver_id, location, notes)
     VALUES ($1,$2,$3,$4)
     RETURNING *`,
    [payload.load_id, payload.driver_id, payload.location, payload.notes]
  );
  return result.rows[0];
}

export async function listCheckIns(loadId) {
  const params = [];
  let where = "";
  if (loadId) {
    where = "WHERE c.load_id = $1";
    params.push(loadId);
  }

  return query(
    `SELECT c.*, d.full_name AS driver_name
     FROM driver_check_ins c
     LEFT JOIN drivers d ON d.id = c.driver_id
     ${where}
     ORDER BY c.timestamp DESC`,
    params
  );
}

export async function followUpFlags() {
  return query(
     `SELECT l.id, l.load_id, l.delivery_city, l.stage, MAX(c.timestamp) AS last_check_in,
             CASE
              WHEN MAX(c.timestamp) < NOW() - INTERVAL '4 hours' THEN true
              WHEN MAX(c.timestamp) IS NULL AND l.pickup_datetime <= NOW() - INTERVAL '4 hours' THEN true
              ELSE false
             END AS needs_follow_up
      FROM loads l
      LEFT JOIN driver_check_ins c ON c.load_id = l.id
      WHERE l.stage NOT IN ('Delivered', 'invoiced', 'Cancelled')
      GROUP BY l.id
      HAVING MAX(c.timestamp) < NOW() - INTERVAL '4 hours'
         OR (MAX(c.timestamp) IS NULL AND l.pickup_datetime <= NOW() - INTERVAL '4 hours')
      ORDER BY last_check_in NULLS FIRST`
  );
}


