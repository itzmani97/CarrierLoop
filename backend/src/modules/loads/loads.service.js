import { query } from "../../db/pool.js";
import { recalculateTripMileage } from "../trips/trips.service.js";

/**
 * Check optimistic lock version against the database.
 * Throws 409 if version mismatch, returns null if not found, true otherwise.
 */
async function checkVersion(table, id, version) {
  if (version == null) return true; // skip check if null (backward compat)
  const ver = Number(version);
  if (Number.isNaN(ver)) return true;
  const result = await query(`SELECT version FROM ${table} WHERE id = $1`, [id]);
  if (result.rows.length === 0) return null;
  if (Number(result.rows[0].version) !== ver) {
    const err = new Error("This record has been modified by another user. Please reload.");
    err.status = 409;
    throw err;
  }
  return true;
}

// ponytail: explicit column lists cut Supabase egress ~60-70% vs SELECT *
// Optimized: removed LATERAL JOIN (6 extra joins per row) — uses load's own assignment fields
const listColumns = `
       l.id, l.load_id, l.internal_load_number, l.pu_number, l.broker_name,
       l.pickup_city, l.pickup_address, l.delivery_city, l.delivery_address,
       l.pickup_datetime, l.pickup_window_end,
       l.delivery_datetime, l.delivery_window_end,
       l.stage, l.rate, l.currency, l.miles, l.empty_miles,
       l.is_reefer, l.is_hazmat, l.is_team, l.is_high_priority, l.is_border_crossing,
       l.customer_id, l.created_at, l.updated_at, l.version, l.tracking_token,
       l.assigned_truck, l.assigned_trailer, l.assigned_driver,
       t.unit_number AS truck_unit,
       tr.trailer_number AS trailer_number,
       d.full_name AS driver_name`;

const detailColumns = `
       l.id, l.load_id, l.internal_load_number, l.pu_number, l.broker_name,
       l.pickup_city, l.pickup_address, l.pickup_datetime, l.pickup_window_end,
       l.delivery_city, l.delivery_address, l.delivery_datetime, l.delivery_window_end,
       l.stage, l.rate, l.currency, l.miles, l.empty_miles,
       l.pars_paps, l.customs_broker, l.border_eta, l.customs_cleared_at,
       l.invoice_submission_target, l.invoice_submitted_at, l.delivered_at,
       l.assigned_truck, l.assigned_trailer, l.assigned_driver,
       l.is_reefer, l.is_hazmat, l.is_team, l.is_high_priority, l.is_border_crossing,
       l.is_split, l.customer_id, l.created_at, l.updated_at, l.version, l.tracking_token,
       t.unit_number AS truck_unit,
       tr.trailer_number AS trailer_number,
       d.full_name AS driver_name`;

const baseJoin = `
FROM loads l
LEFT JOIN trucks t ON t.id = l.assigned_truck
LEFT JOIN trailers tr ON tr.id = l.assigned_trailer
LEFT JOIN drivers d ON d.id = l.assigned_driver`;

const baseSelect = `SELECT ${listColumns}${baseJoin}`;
const baseDetailSelect = `SELECT ${detailColumns}${baseJoin}`;

export async function listLoads({ limit = null, page = 1, search = "", sort = "created_desc", stages = [] } = {}) {
  let whereClauses = [];
  let params = [];
  let paramIdx = 1;

  if (search && search.trim()) {
    const searchVal = `%${search.trim().toLowerCase()}%`;
    whereClauses.push(
      `(LOWER(l.load_id) LIKE $${paramIdx} 
        OR LOWER(l.internal_load_number) LIKE $${paramIdx} 
        OR ('re' || LOWER(l.internal_load_number)) LIKE $${paramIdx}
        OR LOWER(l.broker_name) LIKE $${paramIdx} 
        OR LOWER(l.pickup_city) LIKE $${paramIdx} 
        OR LOWER(l.delivery_city) LIKE $${paramIdx}
        OR LOWER(d.full_name) LIKE $${paramIdx}
        OR LOWER(t.unit_number) LIKE $${paramIdx}
        OR LOWER(tr.trailer_number) LIKE $${paramIdx})`
    );
    params.push(searchVal);
    paramIdx++;
  }

  if (stages && stages.length > 0) {
    const stageParams = stages.map((s) => {
      params.push(s);
      const term = `$${paramIdx}`;
      paramIdx++;
      return term;
    }).join(", ");
    whereClauses.push(`l.stage IN (${stageParams})`);
  }

  const whereSql = whereClauses.length > 0 ? ` WHERE ${whereClauses.join(" AND ")}` : "";

  // Resolve sort order
  let sortSql = "ORDER BY l.created_at DESC";
  if (sort === "created_asc") sortSql = "ORDER BY l.created_at ASC";
  else if (sort === "pickup_asc") sortSql = "ORDER BY l.pickup_datetime ASC NULLS LAST";
  else if (sort === "pickup_desc") sortSql = "ORDER BY l.pickup_datetime DESC NULLS LAST";
  else if (sort === "delivery_asc") sortSql = "ORDER BY l.delivery_datetime ASC NULLS LAST";
  else if (sort === "delivery_desc") sortSql = "ORDER BY l.delivery_datetime DESC NULLS LAST";
  else if (sort === "stage_asc") sortSql = "ORDER BY l.stage ASC";
  else if (sort === "stage_desc") sortSql = "ORDER BY l.stage DESC";

  // Get total count matching criteria
  const countQuery = `
    SELECT COUNT(*)::int AS count 
    FROM loads l
    LEFT JOIN trailers tr ON tr.id = l.assigned_trailer
    LEFT JOIN trucks t ON t.id = l.assigned_truck
    LEFT JOIN drivers d ON d.id = l.assigned_driver
    ${whereSql}
  `;
  const countResult = await query(countQuery, params);
  const total = countResult.rows[0]?.count || 0;

  // Pagination
  let limitClause = "";
  if (limit && limit !== "all") {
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
  }

  const dataQuery = `${baseSelect} ${whereSql} ${sortSql} ${limitClause}`;
  const dataResult = await query(dataQuery, params);
  const rows = dataResult.rows;

  // Batch-fetch note counts to avoid N+1 correlated subqueries per row
  if (rows.length > 0) {
    const loadIds = rows.map(r => r.id);
    const placeholders = loadIds.map((_, i) => `$${i + 1}`).join(',');
    const [commsRes, relayRes, latestNotesRes] = await Promise.all([
      query(`SELECT load_id, COUNT(*)::int AS cnt FROM load_communications WHERE load_id IN (${placeholders}) GROUP BY load_id`, loadIds),
      query(`SELECT load_id, COUNT(*)::int AS cnt FROM load_assignment_history WHERE load_id IN (${placeholders}) AND reason LIKE 'Relay handoff at %' GROUP BY load_id`, loadIds),
      query(`
        SELECT DISTINCT ON (c.load_id)
          c.load_id,
          c.message,
          c.created_at,
          COALESCE(NULLIF(TRIM(u.name), ''), NULLIF(SPLIT_PART(COALESCE(u.email, ''), '@', 1), ''), 'User') AS created_by_name
        FROM load_communications c
        LEFT JOIN users u ON u.id = c.created_by
        WHERE c.load_id IN (${placeholders})
        ORDER BY c.load_id, c.created_at DESC
      `, loadIds)
    ]);
    const commsMap = new Map(commsRes.rows.map(r => [r.load_id, r.cnt]));
    const relayMap = new Map(relayRes.rows.map(r => [r.load_id, r.cnt]));
    const latestMap = new Map(latestNotesRes.rows.map(r => [r.load_id, {
      message: r.message,
      created_at: r.created_at,
      created_by_name: r.created_by_name || "User"
    }]));
    for (const row of rows) {
      row.note_count = (commsMap.get(row.id) || 0) + (relayMap.get(row.id) || 0);
      row.latest_note = latestMap.get(row.id) || null;
    }
  }

  const pages = limit && limit !== "all" ? Math.ceil(total / Number(limit)) : 1;

  return {
    rows,
    total,
    page: Number(page),
    pages: pages || 1
  };
}

export async function getLoad(id) {
  return query(`${baseDetailSelect} WHERE l.id = $1`, [id]);
}

export async function driverTrailerSuggestions(driverId, currentLoadId = null) {
  return query(
    `WITH driver_loads AS (
       SELECT l.id,
              l.load_id,
              l.broker_name,
              l.pickup_city,
              l.delivery_city,
              l.assigned_trailer AS trailer_id,
              COALESCE(l.delivered_at, l.delivery_datetime, l.updated_at, l.created_at) AS used_at
       FROM loads l
       WHERE l.assigned_driver = $1
         AND l.assigned_trailer IS NOT NULL
       UNION ALL
       SELECT l.id,
              l.load_id,
              l.broker_name,
              l.pickup_city,
              l.delivery_city,
              h.new_trailer_id AS trailer_id,
              COALESCE(h.changed_at, l.updated_at, l.created_at) AS used_at
       FROM load_assignment_history h
       JOIN loads l ON l.id = h.load_id
       WHERE h.new_driver_id = $1
         AND h.new_trailer_id IS NOT NULL
     ),
     grouped AS (
       SELECT trailer_id, MAX(used_at) AS last_used_at, COUNT(*)::int AS use_count
       FROM driver_loads
       GROUP BY trailer_id
     ),
     active_trailer_loads AS (
       SELECT DISTINCT ON (l.assigned_trailer)
              l.assigned_trailer AS trailer_id,
              l.id AS active_load_row_id,
              l.load_id AS active_load_id,
              l.stage AS active_stage
       FROM loads l
       WHERE l.assigned_trailer IS NOT NULL
         AND l.stage NOT IN ('Delivered', 'invoiced', 'Cancelled')
         AND ($2::int IS NULL OR l.id <> $2::int)
       ORDER BY l.assigned_trailer, l.updated_at DESC, l.created_at DESC
     )
     SELECT g.trailer_id,
            tr.trailer_number,
            g.last_used_at,
            g.use_count,
            dl.load_id AS last_load_id,
            dl.broker_name AS last_broker_name,
            dl.pickup_city AS last_pickup_city,
            dl.delivery_city AS last_delivery_city,
            atl.active_load_row_id,
            atl.active_load_id,
            atl.active_stage
     FROM grouped g
     JOIN trailers tr ON tr.id = g.trailer_id
     JOIN LATERAL (
       SELECT d.load_id, d.broker_name, d.pickup_city, d.delivery_city
       FROM driver_loads d
       WHERE d.trailer_id = g.trailer_id
       ORDER BY d.used_at DESC, d.id DESC
       LIMIT 1
     ) dl ON TRUE
     LEFT JOIN active_trailer_loads atl ON atl.trailer_id = g.trailer_id
     ORDER BY g.last_used_at DESC, g.use_count DESC
     LIMIT 3`,
    [driverId, currentLoadId]
  );
}

export async function createLoad(data, userId) {
  let internalLoadNumber = data.internal_load_number ? String(data.internal_load_number).trim() : null;
  if (internalLoadNumber && internalLoadNumber.toUpperCase().startsWith("RE")) {
    internalLoadNumber = internalLoadNumber.slice(2);
  }

  if (internalLoadNumber) {
    const existing = await query("SELECT id FROM loads WHERE internal_load_number = $1", [internalLoadNumber]);
    if (existing.rows.length > 0) {
      const error = new Error("This internal load number is already attached to another load.");
      error.status = 400;
      throw error;
    }
  }

  const result = await query(
    `INSERT INTO loads (
      load_id, internal_load_number, pu_number, broker_name, pickup_city, pickup_address, pickup_datetime, pickup_window_end, delivery_city, delivery_address, delivery_datetime, delivery_window_end,
      rate, currency, miles, empty_miles, pars_paps, customs_broker, assigned_truck, assigned_trailer, assigned_driver, stage,
      border_eta, customs_cleared_at, invoice_submission_target, invoice_submitted_at,
      is_reefer, is_hazmat, is_team, is_high_priority, is_border_crossing, customer_id
    ) VALUES (
      $1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21,$22,$23,$24,$25,$26,$27,$28,$29,$30,$31,$32
    ) RETURNING *`,
    [
      data.load_id,
      internalLoadNumber || null,
      data.pu_number || null,
      data.broker_name,
      data.pickup_city,
      data.pickup_address || data.pickup_city || null,
      data.pickup_datetime,
      data.pickup_window_end || null,
      data.delivery_city,
      data.delivery_address || data.delivery_city || null,
      data.delivery_datetime,
      data.delivery_window_end || null,
      data.rate,
      data.currency || "USD",
      data.miles,
      data.empty_miles || 0,
      data.pars_paps || null,
      data.customs_broker || null,
      data.assigned_truck || null,
      data.assigned_trailer || null,
      data.assigned_driver || null,
      data.stage,
      data.border_eta || null,
      data.customs_cleared_at || null,
      data.invoice_submission_target || null,
      data.invoice_submitted_at || null,
      data.is_reefer ?? false,
      data.is_hazmat ?? false,
      data.is_team ?? false,
      data.is_high_priority ?? false,
      data.is_border_crossing ?? false,
      data.customer_id || null
    ]
  );

  const load = result.rows[0];
  await query(
    `INSERT INTO load_assignment_history (load_id, old_trailer_id, new_trailer_id, old_truck_id, new_truck_id,
      old_driver_id, new_driver_id, reason, changed_by)
     VALUES ($1, NULL, $2, NULL, $3, NULL, $4, $5, $6)`,
    [load.id, load.assigned_trailer, load.assigned_truck, load.assigned_driver, "Initial assignment", userId]
  );

  // Recalculate trip mileage for newly generated Trip -1
  try {
    const tripRes = await query("SELECT id FROM trips WHERE load_id = $1", [load.id]);
    if (tripRes.rows.length > 0) {
      recalculateTripMileage(tripRes.rows[0].id).catch(err => 
        console.error("Failed to calculate miles for auto-generated trip:", err.message)
      );
    }
  } catch (err) {
    console.error("Failed to fetch auto-generated trip for mileage calculation:", err.message);
  }

  return load;
}

async function recordStageChange(loadId, oldStage, newStage, userId) {
  if (!newStage || oldStage === newStage) return;
  await query(
    `INSERT INTO load_stage_history (load_id, old_stage, new_stage, changed_by)
     VALUES ($1, $2, $3, $4)`,
    [loadId, oldStage || null, newStage, userId || null]
  );
}

export async function updateLoad(id, data, userId) {
  const verCheck = await checkVersion("loads", id, data.version);
  if (verCheck === null) return null;
  const current = await query("SELECT stage FROM loads WHERE id = $1", [id]);
  if (!current.rows[0]) return null;
  const oldStage = current.rows[0].stage;

  let internalLoadNumber = data.internal_load_number ? String(data.internal_load_number).trim() : null;
  if (internalLoadNumber && internalLoadNumber.toUpperCase().startsWith("RE")) {
    internalLoadNumber = internalLoadNumber.slice(2);
  }

  if (internalLoadNumber) {
    const existing = await query("SELECT id FROM loads WHERE internal_load_number = $1 AND id != $2", [internalLoadNumber, id]);
    if (existing.rows.length > 0) {
      const error = new Error("This internal load number is already attached to another load.");
      error.status = 400;
      throw error;
    }
  }

  const result = await query(
    `UPDATE loads
     SET load_id = $1,
         internal_load_number = $2,
         pu_number = $3,
         broker_name = $4,
         pickup_city = $5,
         pickup_address = $6,
         pickup_datetime = $7,
         pickup_window_end = $8,
         delivery_city = $9,
         delivery_address = $10,
         delivery_datetime = $11,
         delivery_window_end = $12,
         rate = $13,
         currency = $14,
         miles = $15,
         empty_miles = $16,
         pars_paps = $17,
         customs_broker = $18,
         assigned_truck = $19,
         assigned_trailer = $20,
         assigned_driver = $21,
         stage = $22,
         border_eta = $23,
         customs_cleared_at = $24,
         invoice_submission_target = $25,
         invoice_submitted_at = $26,
         delivered_at = CASE WHEN $22 = 'Delivered' THEN COALESCE(delivered_at, NOW()) ELSE delivered_at END,
         is_reefer = $27,
         is_hazmat = $28,
         is_team = $29,
         is_high_priority = $30,
         is_border_crossing = $31,
         customer_id = $32,
         is_split = $33,
         version = version + 1,
         updated_at = NOW()
     WHERE id = $34
     RETURNING *`,
      [
        data.load_id,
        internalLoadNumber || null,
        data.pu_number || null,
        data.broker_name,
        data.pickup_city,
        data.pickup_address || data.pickup_city || null,
        data.pickup_datetime,
        data.pickup_window_end || null,
        data.delivery_city,
        data.delivery_address || data.delivery_city || null,
        data.delivery_datetime,
        data.delivery_window_end || null,
        data.rate,
        data.currency || "USD",
        data.miles,
        data.empty_miles || 0,
        data.pars_paps || null,
        data.customs_broker || null,
        data.assigned_truck || null,
        data.assigned_trailer || null,
        data.assigned_driver || null,
        data.stage,
        data.border_eta || null,
        data.customs_cleared_at || null,
        data.invoice_submission_target || null,
        data.invoice_submitted_at || null,
        data.is_reefer ?? false,
        data.is_hazmat ?? false,
        data.is_team ?? false,
        data.is_high_priority ?? false,
        data.is_border_crossing ?? false,
        data.customer_id || null,
        data.is_split ?? false,
        id
      ]
  );
  const load = result.rows[0];
  if (load) {
    await recordStageChange(id, oldStage, load.stage, userId);
    if (load.internal_load_number && load.customer_id) {
      await query(
        `UPDATE invoices 
         SET customer_id = $1, updated_at = NOW() 
         WHERE internal_load_number = $2`,
        [load.customer_id, load.internal_load_number]
      );
    }
    // Recalculate mileage for all trips associated with this load
    try {
      const tripsRes = await query("SELECT id FROM trips WHERE load_id = $1", [load.id]);
      for (const tRow of tripsRes.rows) {
        recalculateTripMileage(tRow.id).catch(err => 
          console.error(`Failed to recalculate mileage for trip ${tRow.id}:`, err.message)
        );
      }
    } catch (err) {
      console.error("Failed to fetch trips for mileage calculation on load update:", err.message);
    }
  }
  return load;
}

export async function updateAssignment(id, data, userId) {
  const verCheck = await checkVersion("loads", id, data.version);
  if (verCheck === null) return null;
  const current = await query("SELECT id, assigned_trailer, assigned_truck, assigned_driver, version FROM loads WHERE id = $1", [id]);
  if (!current.rows[0]) return null;
  const old = current.rows[0];

  const result = await query(
    `UPDATE loads
     SET assigned_truck = $1, assigned_trailer = $2, assigned_driver = $3, version = version + 1, updated_at = NOW()
     WHERE id = $4
     RETURNING *`,
    [data.assigned_truck || null, data.assigned_trailer || null, data.assigned_driver || null, id]
  );

  await query(
    `INSERT INTO load_assignment_history (load_id, old_trailer_id, new_trailer_id, old_truck_id, new_truck_id,
      old_driver_id, new_driver_id, reason, changed_by)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)`,
    [
      id,
      old.assigned_trailer,
      data.assigned_trailer || null,
      old.assigned_truck,
      data.assigned_truck || null,
      old.assigned_driver,
      data.assigned_driver || null,
      "Dispatcher assignment update",
      userId
    ]
  );

  return result.rows[0];
}

export async function relayHandoff(id, payload, userId) {
  const verCheck = await checkVersion("loads", id, payload.version);
  if (verCheck === null) return null;
  const current = await query("SELECT id, assigned_trailer, assigned_truck, assigned_driver FROM loads WHERE id = $1", [id]);
  if (!current.rows[0]) return null;
  const old = current.rows[0];

  const nextTruckId =
    payload.new_truck_id === undefined ? old.assigned_truck : payload.new_truck_id || null;

  const result = await query(
    `UPDATE loads
     SET assigned_driver = $1,
         assigned_truck = $2,
         version = version + 1,
         updated_at = NOW()
     WHERE id = $3
     RETURNING *`,
    [payload.new_driver_id, nextTruckId, id]
  );

  const reasonParts = [`Relay handoff at ${payload.location}`];
  if (payload.note) reasonParts.push(payload.note);
  const reason = reasonParts.join(" | ");

  await query(
    `INSERT INTO load_assignment_history (load_id, old_trailer_id, new_trailer_id, old_truck_id, new_truck_id,
      old_driver_id, new_driver_id, reason, changed_by)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)`,
    [
      id,
      old.assigned_trailer,
      old.assigned_trailer,
      old.assigned_truck,
      nextTruckId,
      old.assigned_driver,
      payload.new_driver_id,
      reason,
      userId
    ]
  );

  return result.rows[0];
}

export async function updateStage(id, payload, userId) {
  const verCheck = await checkVersion("loads", id, payload.version);
  if (verCheck === null) return null;
  const current = await query("SELECT stage FROM loads WHERE id = $1", [id]);
  if (!current.rows[0]) return null;
  const oldStage = current.rows[0].stage;
  const deliveredAt = payload.stage === "Delivered" ? new Date().toISOString() : null;

  const result = await query(
    `UPDATE loads
     SET stage = $1,
         customs_cleared_at = COALESCE($2, customs_cleared_at),
         delivered_at = COALESCE($3, delivered_at),
         version = version + 1,
         updated_at = NOW()
     WHERE id = $4
     RETURNING *`,
    [payload.stage, payload.customs_cleared_at || null, deliveredAt, id]
  );

  const load = result.rows[0];
  if (load) {
    await recordStageChange(id, oldStage, load.stage, userId);
  }
  return load;
}

export async function switchTrailer(id, newTrailerId, reason, userId) {
  const current = await query("SELECT assigned_trailer, version FROM loads WHERE id = $1", [id]);
  if (!current.rows[0]) return null;
  const oldTrailerId = current.rows[0].assigned_trailer;

  const result = await query(
    "UPDATE loads SET assigned_trailer = $1, version = version + 1, updated_at = NOW() WHERE id = $2 RETURNING *",
    [newTrailerId, id]
  );

  await query(
    `INSERT INTO load_assignment_history (load_id, old_trailer_id, new_trailer_id, reason, changed_by)
     VALUES ($1,$2,$3,$4,$5)`,
    [id, oldTrailerId, newTrailerId, reason, userId]
  );

  return result.rows[0];
}

export async function loadHistory(id) {
  return query(
    `SELECT
            'assignment' AS history_type,
            h.id,
            h.load_id,
            h.old_trailer_id,
            h.new_trailer_id,
            h.old_truck_id,
            h.new_truck_id,
            h.old_driver_id,
            h.new_driver_id,
            NULL::text AS old_stage,
            NULL::text AS new_stage,
            h.reason,
            h.changed_by,
            h.changed_at,
            COALESCE(NULLIF(TRIM(u.name), ''), NULLIF(SPLIT_PART(COALESCE(u.email, ''), '@', 1), ''), 'User') AS changed_by_name,
            od.full_name AS old_driver_name,
            nd.full_name AS new_driver_name,
            ot.unit_number AS old_truck_unit,
            nt.unit_number AS new_truck_unit,
            otr.trailer_number AS old_trailer_number,
            ntr.trailer_number AS new_trailer_number
     FROM load_assignment_history h
     LEFT JOIN users u ON u.id = h.changed_by
     LEFT JOIN drivers od ON od.id = h.old_driver_id
     LEFT JOIN drivers nd ON nd.id = h.new_driver_id
     LEFT JOIN trucks ot ON ot.id = h.old_truck_id
     LEFT JOIN trucks nt ON nt.id = h.new_truck_id
     LEFT JOIN trailers otr ON otr.id = h.old_trailer_id
     LEFT JOIN trailers ntr ON ntr.id = h.new_trailer_id
     WHERE load_id = $1
     UNION ALL
     SELECT
            'stage' AS history_type,
            h.id,
            h.load_id,
            NULL::int AS old_trailer_id,
            NULL::int AS new_trailer_id,
            NULL::int AS old_truck_id,
            NULL::int AS new_truck_id,
            NULL::int AS old_driver_id,
            NULL::int AS new_driver_id,
            h.old_stage,
            h.new_stage,
            'Stage changed' AS reason,
            h.changed_by,
            h.changed_at,
            COALESCE(NULLIF(TRIM(u.name), ''), NULLIF(SPLIT_PART(COALESCE(u.email, ''), '@', 1), ''), 'User') AS changed_by_name,
            NULL::text AS old_driver_name,
            NULL::text AS new_driver_name,
            NULL::text AS old_truck_unit,
            NULL::text AS new_truck_unit,
            NULL::text AS old_trailer_number,
            NULL::text AS new_trailer_number
     FROM load_stage_history h
     LEFT JOIN users u ON u.id = h.changed_by
     WHERE h.load_id = $1
     ORDER BY changed_at DESC`,
    [id]
  );
}

export async function removeLoad(id) {
  const result = await query("DELETE FROM loads WHERE id = $1 RETURNING id", [id]);
  return result.rows[0];
}


