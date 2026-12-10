import { query } from "../../db/pool.js";
import { syncUnassignedTolls } from "../tolls/tolls.service.js";

const tables = {
  trucks: "trucks",
  trailers: "trailers",
  drivers: "drivers"
};

function getColumns(entity) {
  if (entity === "trucks") return ["unit_number", "vin", "plate", "tag_number", "truck_type", "status", "annual_inspection_expiry", "registration_expiry", "insurance_expiry", "service_due_date"];
  if (entity === "trailers") return ["trailer_number", "vin", "plate", "status", "trailer_year", "annual_inspection_expiry", "registration_expiry", "insurance_expiry", "service_due_date"];
  return ["full_name", "phone", "email", "status", "default_truck_id", "pay_type", "pay_value", "date_of_birth", "drivers_license", "license_expiry", "joining_date", "address", "corporation_name", "corporation_number", "tracker_id"];
}

// ponytail: explicit columns cut Supabase egress ~60-70% vs SELECT *
export async function list(entity) {
  const table = tables[entity];
  if (entity === "trucks") {
    return query(
      `SELECT t.id, t.unit_number, t.vin, t.plate, t.tag_number, t.truck_type, t.status,
              t.annual_inspection_expiry, t.registration_expiry, t.insurance_expiry, t.service_due_date,
              CASE
                WHEN t.status = 'maintenance' THEN 'maintenance'
                WHEN EXISTS (
                  SELECT 1
                  FROM loads l
                  WHERE l.assigned_truck = t.id
                    AND l.stage NOT IN ('Delivered', 'invoiced', 'Cancelled')
                ) THEN 'assigned'
                ELSE t.status
              END AS effective_status
       FROM trucks t
       ORDER BY (CASE WHEN t.status = 'maintenance' THEN 1 ELSE 0 END) ASC, t.id`
    );
  }

  if (entity === "trailers") {
    const res = await query(
      `SELECT tr.id, tr.trailer_number, tr.vin, tr.plate, tr.trailer_year, tr.status,
              tr.annual_inspection_expiry, tr.registration_expiry, tr.insurance_expiry, tr.service_due_date,
              EXISTS (
                SELECT 1 FROM loads l
                WHERE l.assigned_trailer = tr.id AND l.stage NOT IN ('Delivered', 'invoiced', 'Cancelled')
              ) AS is_assigned
       FROM trailers tr
       ORDER BY (CASE WHEN tr.status = 'maintenance' THEN 1 ELSE 0 END) ASC, tr.id`
    );
    // Compute tracking fields in JS to avoid heavy CTE that scans all loads
    const INACTIVE = new Set(['Delivered', 'invoiced', 'Cancelled']);
    const trailerIds = res.rows.map(r => r.id);
    if (trailerIds.length > 0) {
      const placeholders = trailerIds.map((_, i) => `$${i + 1}`).join(',');
      const lastLoadRes = await query(
        `SELECT DISTINCT ON (assigned_trailer)
           assigned_trailer AS trailer_id, load_id, stage, pickup_city, delivery_city, delivered_at
         FROM loads
         WHERE assigned_trailer IN (${placeholders}) AND stage != 'Cancelled'
         ORDER BY assigned_trailer, COALESCE(delivered_at, delivery_datetime, pickup_datetime) DESC`,
        trailerIds
      );
      const lastLoadMap = new Map(lastLoadRes.rows.map(r => [r.trailer_id, r]));
      for (const row of res.rows) {
        row.effective_status = row.status === 'maintenance' ? 'maintenance' : (row.is_assigned ? 'assigned' : row.status);
        const ll = lastLoadMap.get(row.id);
        if (ll) {
          const isActive = !INACTIVE.has(ll.stage);
          row.tracking_status = isActive ? 'Active' : 'Idle';
          row.last_known_location = isActive ? 'En route from ' + ll.pickup_city : ll.delivery_city;
          row.event_source = isActive ? 'Active on Load ' + ll.load_id : 'Delivered on Load ' + ll.load_id;
          row.last_seen_at = ll.delivered_at;
        } else {
          row.tracking_status = 'Idle';
          row.last_known_location = 'Main Yard';
          row.event_source = 'No history';
          row.last_seen_at = null;
        }
      }
    } else {
      for (const row of res.rows) {
        row.effective_status = row.status;
        row.tracking_status = 'Idle';
        row.last_known_location = 'Main Yard';
        row.event_source = 'No history';
        row.last_seen_at = null;
      }
    }
    for (const row of res.rows) delete row.is_assigned;
    return res;
  }

  if (entity === "drivers") {
    return query(
      `SELECT d.id, d.full_name, d.phone, d.email, d.status, d.default_truck_id,
              d.pay_type, d.pay_value, d.date_of_birth, d.drivers_license, d.license_expiry,
              d.joining_date, d.address, d.corporation_name, d.corporation_number, d.tracker_id,
              CASE
                WHEN d.status IN ('off_duty', 'resigned', 'left_company', 'terminated') THEN d.status
                WHEN EXISTS (
                  SELECT 1 FROM loads l
                  WHERE l.assigned_driver = d.id AND l.stage NOT IN ('Delivered', 'invoiced', 'Cancelled')
                ) THEN 'assigned'
                ELSE d.status
              END AS effective_status
       FROM drivers d
       ORDER BY (CASE WHEN d.status IN ('resigned', 'left_company', 'terminated') THEN 1 ELSE 0 END) ASC, d.id`
    );
  }

  return query(`SELECT id, unit_number, vin, plate, tag_number, truck_type, status, tracker_available, created_at, updated_at FROM ${table} ORDER BY id`);
}

export async function get(entity, id) {
  const table = tables[entity];
  const columns = entity === "trucks"
    ? "id, unit_number, vin, plate, tag_number, truck_type, status, annual_inspection_expiry, registration_expiry, insurance_expiry, service_due_date, tracker_available, created_at, updated_at"
    : entity === "trailers"
    ? "id, trailer_number, vin, plate, status, trailer_year, annual_inspection_expiry, registration_expiry, insurance_expiry, service_due_date, created_at, updated_at"
    : "id, full_name, phone, email, status, default_truck_id, pay_type, pay_value, date_of_birth, drivers_license, license_expiry, joining_date, address, corporation_name, corporation_number, tracker_id, created_at, updated_at";
  return query(`SELECT ${columns} FROM ${table} WHERE id = $1`, [id]);
}

export async function create(entity, data) {
  const table = tables[entity];
  const columns = getColumns(entity);

  // Duplicate prevention
  if (entity === "trucks") {
    const dupUnit = await query(`SELECT id FROM trucks WHERE unit_number = $1`, [data.unit_number]);
    if (dupUnit.rows.length > 0) throw new Error(`Truck with unit number "${data.unit_number}" already exists.`);
    if (data.vin) {
      const dupVin = await query(`SELECT id FROM trucks WHERE vin = $1`, [data.vin]);
      if (dupVin.rows.length > 0) throw new Error(`Truck with VIN "${data.vin}" already exists.`);
    }
  }
  if (entity === "trailers") {
    const dupNum = await query(`SELECT id FROM trailers WHERE trailer_number = $1`, [data.trailer_number]);
    if (dupNum.rows.length > 0) throw new Error(`Trailer "${data.trailer_number}" already exists.`);
    if (data.vin) {
      const dupVin = await query(`SELECT id FROM trailers WHERE vin = $1`, [data.vin]);
      if (dupVin.rows.length > 0) throw new Error(`Trailer with VIN "${data.vin}" already exists.`);
    }
  }
  if (entity === "drivers") {
    const dupName = await query(`SELECT id FROM drivers WHERE LOWER(full_name) = LOWER($1)`, [data.full_name]);
    if (dupName.rows.length > 0) throw new Error(`Driver "${data.full_name}" already exists.`);
    if (data.phone) {
      const dupPhone = await query(`SELECT id FROM drivers WHERE phone = $1`, [data.phone]);
      if (dupPhone.rows.length > 0) throw new Error(`A driver with phone "${data.phone}" already exists.`);
    }
  }

  const values = columns.map((_, idx) => `$${idx + 1}`).join(", ");
  const result = await query(
    `INSERT INTO ${table} (${columns.join(", ")}) VALUES (${values}) RETURNING *`,
    columns.map((c) => data[c] ?? null)
  );
  const created = result.rows[0];
  if (entity === "trucks") {
    if (created?.tag_number) {
      syncUnassignedTolls(created.tag_number, created.id, created.unit_number).catch(e => console.warn("Auto-sync tag error:", e));
    }
    if (created?.plate) {
      syncUnassignedTolls(created.plate, created.id, created.unit_number).catch(e => console.warn("Auto-sync plate error:", e));
    }
  }
  return created;
}

export async function update(entity, id, data) {
  const table = tables[entity];
  const columns = getColumns(entity);

  // Duplicate prevention on update (exclude self)
  if (entity === "trucks") {
    const dupUnit = await query(`SELECT id FROM trucks WHERE unit_number = $1 AND id != $2`, [data.unit_number, id]);
    if (dupUnit.rows.length > 0) throw new Error(`Truck with unit number "${data.unit_number}" already exists.`);
    if (data.vin) {
      const dupVin = await query(`SELECT id FROM trucks WHERE vin = $1 AND id != $2`, [data.vin, id]);
      if (dupVin.rows.length > 0) throw new Error(`Truck with VIN "${data.vin}" already exists.`);
    }
  }
  if (entity === "trailers") {
    const dupNum = await query(`SELECT id FROM trailers WHERE trailer_number = $1 AND id != $2`, [data.trailer_number, id]);
    if (dupNum.rows.length > 0) throw new Error(`Trailer "${data.trailer_number}" already exists.`);
    if (data.vin) {
      const dupVin = await query(`SELECT id FROM trailers WHERE vin = $1 AND id != $2`, [data.vin, id]);
      if (dupVin.rows.length > 0) throw new Error(`Trailer with VIN "${data.vin}" already exists.`);
    }
  }
  if (entity === "drivers") {
    const dupName = await query(`SELECT id FROM drivers WHERE LOWER(full_name) = LOWER($1) AND id != $2`, [data.full_name, id]);
    if (dupName.rows.length > 0) throw new Error(`Driver "${data.full_name}" already exists.`);
    if (data.phone) {
      const dupPhone = await query(`SELECT id FROM drivers WHERE phone = $1 AND id != $2`, [data.phone, id]);
      if (dupPhone.rows.length > 0) throw new Error(`A driver with phone "${data.phone}" already exists.`);
    }
  }

  const assignments = columns.map((c, idx) => `${c} = $${idx + 1}`).join(", ");
  const result = await query(
    `UPDATE ${table} SET ${assignments}, updated_at = NOW() WHERE id = $${columns.length + 1} RETURNING *`,
    [...columns.map((c) => data[c] ?? null), id]
  );
  const updated = result.rows[0];
  if (entity === "trucks") {
    if (updated?.tag_number) {
      syncUnassignedTolls(updated.tag_number, updated.id, updated.unit_number).catch(e => console.warn("Auto-sync tag error:", e));
    }
    if (updated?.plate) {
      syncUnassignedTolls(updated.plate, updated.id, updated.unit_number).catch(e => console.warn("Auto-sync plate error:", e));
    }
  }
  return updated;
}

export async function remove(entity, id) {
  const table = tables[entity];
  await query(`DELETE FROM ${table} WHERE id = $1`, [id]);
}

export async function getFleetLocations() {
  const result = await query(`
    SELECT DISTINCT ON (d.id)
           d.id AS driver_id,
           d.full_name AS driver_name,
           d.status AS driver_status,
           COALESCE(al.assigned_truck_unit, t.unit_number) AS truck_number,
           g.latitude,
           g.longitude,
           g.speed_mph,
           g.battery_level,
           g.location_city,
           g.created_at AS last_ping_time,
           al.id AS active_load_id,
           al.load_id AS active_load_number,
           al.stage AS active_load_stage,
           al.pickup_city,
           al.delivery_city,
           al.delivery_datetime AS planned_delivery_time
    FROM drivers d
    LEFT JOIN LATERAL (
      SELECT latitude, longitude, speed_mph, battery_level, location_city, created_at
      FROM gps_pings
      WHERE driver_id = d.id
      ORDER BY created_at DESC
      LIMIT 1
    ) g ON TRUE
    LEFT JOIN trucks t ON t.id = d.default_truck_id
    LEFT JOIN LATERAL (
      SELECT l.id, l.load_id, l.stage, l.pickup_city, l.delivery_city, l.delivery_datetime, tr.unit_number AS assigned_truck_unit
      FROM loads l
      LEFT JOIN trucks tr ON tr.id = l.assigned_truck
      WHERE l.assigned_driver = d.id 
        AND l.stage IN ('Going to pickup', 'at pickup', 'Manifest pending', 'Entry pending', 'in yard', 'Going to delivery', 'At Delivery')
      LIMIT 1
    ) al ON TRUE
    ORDER BY d.id
  `);

  try {
    const { getEldSyncStatus } = await import("../eld/eld.service.js");
    const eldStatus = getEldSyncStatus();
    const eldMap = new Map((eldStatus?.drivers || []).map(ed => [ed.matchedDriverId, ed]));

    const enrichedRows = result.rows.map(row => {
      const ed = eldMap.get(row.driver_id);
      if (ed) {
        return {
          ...row,
          eld_duty_status: ed.dutyStatus,
          eld_driving_hours: ed.drivingHours,
          eld_onduty_hours: ed.onDutyHours,
          eld_week_hours: ed.weekHours,
          eld_connected: ed.isConnected,
          eld_gps_enabled: ed.isGpsEnabled
        };
      }
      return row;
    });

    return { ...result, rows: enrichedRows };
  } catch {
    return result;
  }
}


