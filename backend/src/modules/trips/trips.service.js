import { query, withTransaction } from "../../db/pool.js";
import { calculateOSRMiles } from "../../utils/mileage.js";

// Helper to log operational events in the trip timeline
export async function logTripEvent(tripId, eventType, description, client = null) {
  try {
    const q = client ? client.query.bind(client) : query;
    await q(
      "INSERT INTO trip_timeline (trip_id, event_type, description) VALUES ($1, $2, $3)",
      [tripId, eventType, description]
    );
  } catch (err) {
    console.error("Failed to log trip timeline event:", err.message);
  }
}

// Manually create an operational trip for a load
export async function createTripForLoad(loadId) {
  // 1. Check if a trip already exists for this load
  const existing = await query("SELECT id, trip_number FROM trips WHERE load_id = $1", [loadId]);
  if (existing.rows.length > 0) {
    throw new Error(`A trip already exists for this load: #${existing.rows[0].trip_number}`);
  }

  // 2. Fetch the load details
  const loadRes = await query("SELECT * FROM loads WHERE id = $1", [loadId]);
  const load = loadRes.rows[0];
  if (!load) {
    throw new Error("Load not found");
  }

  // 3. Generate trip number: load_id + '-1'
  const tripNum = `${load.load_id}-1`;

  // 4. Create the trip
  const tripInsert = await query(
    `INSERT INTO trips (trip_number, load_id, driver_id, truck_id, trailer_id, status, loaded_miles, empty_miles)
     VALUES ($1, $2, $3, $4, $5, 'Planning', $6, 0)
     RETURNING *`,
    [tripNum, load.id, load.assigned_driver, load.assigned_truck, load.assigned_trailer, load.miles]
  );
  const trip = tripInsert.rows[0];

  // 5. Create stops
  await query(
    `INSERT INTO stops (trip_id, type, sequence, address, city, appointment)
     VALUES ($1, 'Pickup', 1, $2, $3, $4)`,
    [trip.id, load.pickup_address, load.pickup_city, load.pickup_datetime]
  );

  await query(
    `INSERT INTO stops (trip_id, type, sequence, address, city, appointment)
     VALUES ($1, 'Delivery', 2, $2, $3, $4)`,
    [trip.id, load.delivery_address, load.delivery_city, load.delivery_datetime]
  );

  // 6. Timeline events
  await logTripEvent(trip.id, "Load Created", "Commercial load created in system.");
  await logTripEvent(trip.id, "Trip Created", "Operational Trip 1 manually dispatched.");

  if (load.assigned_driver) {
    await logTripEvent(trip.id, "Driver Assigned", "Driver assigned during dispatch initialization.");
  }
  if (load.assigned_truck) {
    await logTripEvent(trip.id, "Truck Assigned", "Truck assigned during dispatch initialization.");
  }

  // 7. Calculate mileage
  recalculateTripMileage(trip.id).catch(err =>
    console.error("Mileage recalculation failed during manual trip creation:", err.message)
  );

  return trip;
}

// Get driver pay config from driver profile
async function getDriverPayConfig(driverId) {
  if (!driverId) return { mode: "per_mile", value: 0.65, empty_value: 0.50 };
  const result = await query(
    "SELECT pay_type AS mode, pay_value AS value, empty_pay_rate AS empty_value FROM drivers WHERE id = $1",
    [driverId]
  );
  if (!result.rows[0]) return { mode: "per_mile", value: 0.65, empty_value: 0.50 };
  return {
    mode: result.rows[0].mode || "per_mile",
    value: Number(result.rows[0].value || 0.65),
    empty_value: Number(result.rows[0].empty_value || 0.50)
  };
}

// Calculate driver pay for a trip/leg
function calculateLegDriverPay(miles, emptyMiles, rate, config, override) {
  if (override !== null && override !== undefined && override !== "") return Number(override);
  if (config.mode === "percentage") {
    return Number(rate) * Number(config.value);
  }
  if (config.mode === "flat") return Number(config.value);
  
  const loadedPay = Number(miles) * Number(config.value);
  const emptyPay = Number(emptyMiles) * Number(config.empty_value);
  return loadedPay + emptyPay;
}

// Recalculate Loaded and Empty Miles for a Trip
export async function recalculateTripMileage(tripId) {
  // 1. Fetch stops ordered by sequence
  const stopsResult = await query(
    "SELECT city FROM stops WHERE trip_id = $1 ORDER BY sequence ASC",
    [tripId]
  );
  const stops = stopsResult.rows;
  
  let loadedMiles = 0;
  if (stops.length >= 2) {
    for (let i = 0; i < stops.length - 1; i++) {
      const origin = stops[i].city;
      const destination = stops[i + 1].city;
      try {
        const miles = await calculateOSRMiles(origin, destination);
        loadedMiles += miles;
      } catch (err) {
        console.error(`OSRM error between ${origin} and ${destination}:`, err.message);
      }
    }
  }

  // 2. Fetch empty miles
  const emptyResult = await query(
    "SELECT COALESCE(SUM(miles), 0)::numeric AS total_empty FROM empty_miles WHERE trip_id = $1",
    [tripId]
  );
  const emptyMiles = Number(emptyResult.rows[0]?.total_empty || 0);

  // 3. Update Trip
  await query(
    "UPDATE trips SET loaded_miles = $1, empty_miles = $2, updated_at = NOW() WHERE id = $3",
    [loadedMiles, emptyMiles, tripId]
  );

  // 4. Update Driver Payroll if it was already generated
  await syncPayrollIfGenerated(tripId);

  return { loadedMiles, emptyMiles };
}

// Automatically sync payroll details if a trip's driver, mileage or accessorials/deductions change
async function syncPayrollIfGenerated(tripId) {
  const tripRes = await query("SELECT driver_id FROM trips WHERE id = $1", [tripId]);
  const driverId = tripRes.rows[0]?.driver_id;
  if (driverId) {
    await generatePayroll(tripId);
  } else {
    await query("DELETE FROM driver_payroll WHERE trip_id = $1", [tripId]);
  }
}

// Expose Trips listing with filters, pagination, sorting and searching
export async function getTrips({
  limit = 50,
  page = 1,
  search = "",
  sort = "trip_number_desc",
  status = "all",
  driver_id = "all",
  truck_id = "all",
  customer_id = "all",
  broker_name = "all"
} = {}) {
  let whereClauses = [];
  let params = [];
  let paramIdx = 1;

  if (search && search.trim()) {
    const searchVal = `%${search.trim().toLowerCase()}%`;
    whereClauses.push(
      `(LOWER(t.trip_number) LIKE $${paramIdx} 
        OR LOWER(l.load_id) LIKE $${paramIdx} 
        OR LOWER(l.internal_load_number) LIKE $${paramIdx} 
        OR LOWER(l.broker_name) LIKE $${paramIdx}
        OR LOWER(d.full_name) LIKE $${paramIdx}
        OR LOWER(tr.unit_number) LIKE $${paramIdx}
        OR LOWER(trl.trailer_number) LIKE $${paramIdx}
        OR EXISTS (
          SELECT 1 FROM stops s 
          WHERE s.trip_id = t.id AND (LOWER(s.city) LIKE $${paramIdx} OR LOWER(s.address) LIKE $${paramIdx})
        ))`
    );
    params.push(searchVal);
    paramIdx++;
  }

  if (status && status !== "all") {
    whereClauses.push(`t.status = $${paramIdx}`);
    params.push(status);
    paramIdx++;
  }

  if (driver_id && driver_id !== "all") {
    whereClauses.push(`t.driver_id = $${paramIdx}::integer`);
    params.push(Number(driver_id));
    paramIdx++;
  }

  if (truck_id && truck_id !== "all") {
    whereClauses.push(`t.truck_id = $${paramIdx}::integer`);
    params.push(Number(truck_id));
    paramIdx++;
  }

  if (customer_id && customer_id !== "all") {
    whereClauses.push(`l.customer_id = $${paramIdx}::integer`);
    params.push(Number(customer_id));
    paramIdx++;
  }

  if (broker_name && broker_name !== "all") {
    whereClauses.push(`LOWER(l.broker_name) LIKE $${paramIdx}`);
    params.push(`%${broker_name.trim().toLowerCase()}%`);
    paramIdx++;
  }

  const whereSql = whereClauses.length > 0 ? ` WHERE ${whereClauses.join(" AND ")}` : "";

  let sortSql = "ORDER BY t.created_at DESC, t.id DESC";
  if (sort === "trip_number_asc") sortSql = "ORDER BY t.created_at ASC, t.id ASC";
  else if (sort === "trip_number_desc") sortSql = "ORDER BY t.created_at DESC, t.id DESC";
  else if (sort === "status_asc") sortSql = "ORDER BY t.status ASC, t.created_at DESC";
  else if (sort === "status_desc") sortSql = "ORDER BY t.status DESC, t.created_at DESC";

  // Get total count
  const countQuery = `
    SELECT COUNT(*)::int AS count 
    FROM trips t
    LEFT JOIN loads l ON l.id = t.load_id
    LEFT JOIN drivers d ON d.id = t.driver_id
    LEFT JOIN trucks tr ON tr.id = t.truck_id
    LEFT JOIN trailers trl ON trl.id = t.trailer_id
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

  const dataQuery = `
    SELECT t.*, 
           l.load_id AS load_number,
           l.internal_load_number,
           l.broker_name,
           l.customer_id,
           l.rate AS load_rate,
           l.currency AS load_currency,
           d.full_name AS driver_name,
           tr.unit_number AS truck_unit,
           trl.trailer_number,
           (
             SELECT json_agg(s.* ORDER BY s.sequence) 
             FROM stops s 
             WHERE s.trip_id = t.id
           ) AS stops,
           (SELECT status FROM driver_payroll WHERE trip_id = t.id) AS payroll_status
    FROM trips t
    LEFT JOIN loads l ON l.id = t.load_id
    LEFT JOIN drivers d ON d.id = t.driver_id
    LEFT JOIN trucks tr ON tr.id = t.truck_id
    LEFT JOIN trailers trl ON trl.id = t.trailer_id
    ${whereSql}
    ${sortSql}
    ${limitClause}
  `;
  
  const dataResult = await query(dataQuery, params);
  const pages = limit && limit !== "all" ? Math.ceil(total / Number(limit)) : 1;

  return {
    rows: dataResult.rows,
    total,
    page: Number(page),
    pages: pages || 1
  };
}

// Fetch single trip with full operations details
export async function getTripById(id) {
  const tripResult = await query(
    `SELECT t.*, 
            l.load_id AS load_number,
            l.internal_load_number,
            l.broker_name,
            l.customer_id,
            l.rate AS load_rate,
            l.currency AS load_currency,
            (SELECT message FROM load_communications WHERE load_id = l.id ORDER BY created_at DESC LIMIT 1) AS load_notes,
            d.full_name AS driver_name,
            tr.unit_number AS truck_unit,
            trl.trailer_number
     FROM trips t
     LEFT JOIN loads l ON l.id = t.load_id
     LEFT JOIN drivers d ON d.id = t.driver_id
     LEFT JOIN trucks tr ON tr.id = t.truck_id
     LEFT JOIN trailers trl ON trl.id = t.trailer_id
     WHERE t.id = $1`,
    [id]
  );
  
  const trip = tripResult.rows[0];
  if (!trip) return null;

  // Fetch stops
  const stops = await query("SELECT * FROM stops WHERE trip_id = $1 ORDER BY sequence ASC", [id]);
  
  // Fetch empty miles
  const emptyMiles = await query("SELECT * FROM empty_miles WHERE trip_id = $1 ORDER BY id ASC", [id]);
  
  // Fetch accessorials
  const accessorials = await query("SELECT * FROM accessorials WHERE trip_id = $1 ORDER BY id ASC", [id]);
  
  // Fetch deductions
  const deductions = await query("SELECT * FROM deductions WHERE trip_id = $1 ORDER BY id ASC", [id]);
  
  // Fetch payroll record if any
  let payrollRow = (await query("SELECT * FROM driver_payroll WHERE trip_id = $1", [id])).rows[0] || null;

  // Auto-generate payroll if driver is assigned but no payroll record exists yet
  // (covers existing trips created before the unique constraint was added, or failed syncs)
  if (trip.driver_id && !payrollRow) {
    try {
      payrollRow = await generatePayroll(id);
    } catch (err) {
      console.error(`[getTripById] Auto-payroll generation failed for trip ${id}:`, err.message);
    }
  }

  // Fetch timeline events
  const timeline = await query("SELECT * FROM trip_timeline WHERE trip_id = $1 ORDER BY created_at ASC", [id]);

  return {
    ...trip,
    stops: stops.rows,
    empty_miles_list: emptyMiles.rows,
    accessorials: accessorials.rows,
    deductions: deductions.rows,
    payroll: payrollRow,
    timeline: timeline.rows
  };
}

// Update Trip fields and handle timeline logging/payroll triggers
export async function updateTrip(id, fields, userId) {
  const currentRes = await query("SELECT * FROM trips WHERE id = $1", [id]);
  const current = currentRes.rows[0];
  if (!current) throw new Error("Trip not found");

  // Optimistic lock check
  if (fields.version != null) {
    const ver = Number(fields.version);
    if (!Number.isNaN(ver) && Number(current.version) !== ver) {
      const err = new Error("This record has been modified by another user. Please reload.");
      err.status = 409;
      throw err;
    }
  }

  const allowedFields = ["driver_id", "truck_id", "trailer_id", "status", "eta", "current_stop", "dispatch_notes"];
  const setClauses = [];
  const params = [];
  let idx = 1;

  for (const field of allowedFields) {
    if (fields[field] !== undefined) {
      setClauses.push(`${field} = $${idx}`);
      params.push(fields[field] === "" ? null : fields[field]);
      idx++;
    }
  }

  if (setClauses.length === 0) return current;

  params.push(id);
  const updateQuery = `
    UPDATE trips 
    SET ${setClauses.join(", ")}, version = version + 1, updated_at = NOW() 
    WHERE id = $${idx} 
    RETURNING *
  `;
  
  const result = await query(updateQuery, params);
  const updated = result.rows[0];

  // 1. Log timeline changes
  if (fields.driver_id !== undefined && fields.driver_id !== current.driver_id) {
    if (fields.driver_id) {
      const dName = await query("SELECT full_name FROM drivers WHERE id = $1", [fields.driver_id]);
      await logTripEvent(id, "Driver Assigned", `Driver ${dName.rows[0]?.full_name} assigned to trip.`);
    } else {
      await logTripEvent(id, "Driver Removed", "Driver unassigned from trip.");
    }
  }

  if (fields.truck_id !== undefined && fields.truck_id !== current.truck_id) {
    if (fields.truck_id) {
      const tUnit = await query("SELECT unit_number FROM trucks WHERE id = $1", [fields.truck_id]);
      await logTripEvent(id, "Truck Assigned", `Truck ${tUnit.rows[0]?.unit_number} assigned to trip.`);
    } else {
      await logTripEvent(id, "Truck Removed", "Truck unassigned from trip.");
    }
  }

  if (fields.trailer_id !== undefined && fields.trailer_id !== current.trailer_id) {
    if (fields.trailer_id) {
      const trNum = await query("SELECT trailer_number FROM trailers WHERE id = $1", [fields.trailer_id]);
      await logTripEvent(id, "Trailer Assigned", `Trailer ${trNum.rows[0]?.trailer_number} assigned to trip.`);
    } else {
      await logTripEvent(id, "Trailer Removed", "Trailer unassigned from trip.");
    }
  }

  if (fields.status !== undefined && fields.status !== current.status) {
    await logTripEvent(id, "Status Changed", `Operational status changed from ${current.status} to ${fields.status}.`);
  }

  // Automatically sync driver payroll
  await syncPayrollIfGenerated(id);

  return updated;
}

// ═══ STOPS OPERATIONS ═══

export async function addStop(tripId, stopData) {
  // Find highest sequence
  const seqRes = await query("SELECT COALESCE(MAX(sequence), 0) AS max_seq FROM stops WHERE trip_id = $1", [tripId]);
  const nextSeq = seqRes.rows[0].max_seq + 1;

  const res = await query(
    `INSERT INTO stops (trip_id, type, sequence, address, city, state, postal_code, country, appointment, notes)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
     RETURNING *`,
    [
      tripId,
      stopData.type || "Delivery",
      nextSeq,
      stopData.address || null,
      stopData.city,
      stopData.state || null,
      stopData.postal_code || null,
      stopData.country || null,
      stopData.appointment ? new Date(stopData.appointment).toISOString() : null,
      stopData.notes || null
    ]
  );
  
  await logTripEvent(tripId, "Stop Added", `New stop added in ${stopData.city}.`);
  try {
    await recalculateTripMileage(tripId);
  } catch (err) {
    console.error(`Failed to recalculate mileage for trip ${tripId}:`, err.message);
  }
  return res.rows[0];
}

export async function updateStop(stopId, stopData) {
  const currentRes = await query("SELECT * FROM stops WHERE id = $1", [stopId]);
  const current = currentRes.rows[0];
  if (!current) throw new Error("Stop not found");

  const res = await query(
    `UPDATE stops
     SET type = $1, address = $2, city = $3, state = $4, postal_code = $5, country = $6, appointment = $7, arrival = $8, departure = $9, waiting_time = $10, notes = $11, updated_at = NOW()
     WHERE id = $12
     RETURNING *`,
    [
      stopData.type || current.type,
      stopData.address !== undefined ? stopData.address : current.address,
      stopData.city || current.city,
      stopData.state !== undefined ? stopData.state : current.state,
      stopData.postal_code !== undefined ? stopData.postal_code : current.postal_code,
      stopData.country !== undefined ? stopData.country : current.country,
      stopData.appointment ? new Date(stopData.appointment).toISOString() : (stopData.appointment === "" ? null : current.appointment),
      stopData.arrival ? new Date(stopData.arrival).toISOString() : (stopData.arrival === "" ? null : current.arrival),
      stopData.departure ? new Date(stopData.departure).toISOString() : (stopData.departure === "" ? null : current.departure),
      stopData.waiting_time !== undefined ? Number(stopData.waiting_time) : current.waiting_time,
      stopData.notes !== undefined ? stopData.notes : current.notes,
      stopId
    ]
  );

  const updated = res.rows[0];
  await logTripEvent(current.trip_id, "Stop Edited", `Stop in ${updated.city} was updated.`);
  try {
    await recalculateTripMileage(current.trip_id);
  } catch (err) {
    console.error(`Failed to recalculate mileage for trip ${current.trip_id}:`, err.message);
  }
  return updated;
}

export async function deleteStop(stopId) {
  const currentRes = await query("SELECT * FROM stops WHERE id = $1", [stopId]);
  const current = currentRes.rows[0];
  if (!current) throw new Error("Stop not found");

  await query("DELETE FROM stops WHERE id = $1", [stopId]);

  // Repair sequence numbers
  await query(
    `WITH ordered AS (
       SELECT id, row_number() OVER (PARTITION BY trip_id ORDER BY sequence) as seq
       FROM stops
       WHERE trip_id = $1
     )
     UPDATE stops s
     SET sequence = o.seq
     FROM ordered o
     WHERE s.id = o.id`,
    [current.trip_id]
  );

  await logTripEvent(current.trip_id, "Stop Removed", `Stop in ${current.city} was deleted.`);
  try {
    await recalculateTripMileage(current.trip_id);
  } catch (err) {
    console.error(`Failed to recalculate mileage for trip ${current.trip_id}:`, err.message);
  }
  return current;
}

export async function reorderStops(tripId, orderedIds) {
  for (let i = 0; i < orderedIds.length; i++) {
    await query("UPDATE stops SET sequence = $1 WHERE id = $2 AND trip_id = $3", [i + 1, orderedIds[i], tripId]);
  }
  await logTripEvent(tripId, "Stops Reordered", "Stops dispatch routing order was updated.");
  try {
    await recalculateTripMileage(tripId);
  } catch (err) {
    console.error(`Failed to recalculate mileage for trip ${tripId}:`, err.message);
  }
  return true;
}

// ═══ EMPTY MILES OPERATIONS ═══

export async function addEmptyMiles(tripId, data) {
  let miles = Number(data.miles || 0);
  if (data.auto_calculate && data.from_address && data.to_address) {
    try {
      miles = await calculateOSRMiles(data.from_address, data.to_address);
    } catch (err) {
      console.error("Auto empty miles routing failed:", err.message);
    }
  }

  const res = await query(
    `INSERT INTO empty_miles (trip_id, from_address, to_address, reason, miles, paid, include_in_payroll)
     VALUES ($1, $2, $3, $4, $5, $6, $7)
     RETURNING *`,
    [
      tripId,
      data.from_address,
      data.to_address,
      data.reason || "Deadhead",
      miles,
      data.paid ?? true,
      data.include_in_payroll ?? true
    ]
  );

  await logTripEvent(tripId, "Empty Miles Added", `Added empty miles (${miles} mi) from ${data.from_address} to ${data.to_address}.`);
  try {
    await recalculateTripMileage(tripId);
  } catch (err) {
    console.error(`Failed to recalculate mileage for trip ${tripId}:`, err.message);
  }
  return res.rows[0];
}

export async function deleteEmptyMiles(id) {
  const currentRes = await query("SELECT * FROM empty_miles WHERE id = $1", [id]);
  const current = currentRes.rows[0];
  if (!current) throw new Error("Empty mile record not found");

  await query("DELETE FROM empty_miles WHERE id = $1", [id]);
  await logTripEvent(current.trip_id, "Empty Miles Removed", "Empty miles record deleted.");
  try {
    await recalculateTripMileage(current.trip_id);
  } catch (err) {
    console.error(`Failed to recalculate mileage for trip ${current.trip_id}:`, err.message);
  }
  return current;
}

// ═══ ACCESSORIALS OPERATIONS ═══

export async function addAccessorial(tripId, data) {
  const res = await query(
    `INSERT INTO accessorials (trip_id, type, description, amount, who_pays, include_in_payroll)
     VALUES ($1, $2, $3, $4, $5, $6)
     RETURNING *`,
    [
      tripId,
      data.type,
      data.description || null,
      Number(data.amount || 0),
      data.who_pays || "Broker",
      data.include_in_payroll ?? true
    ]
  );
  await logTripEvent(tripId, "Accessorial Added", `Added accessorial payout: ${data.type} ($${Number(data.amount).toFixed(2)}).`);
  await syncPayrollIfGenerated(tripId);
  return res.rows[0];
}

export async function deleteAccessorial(id) {
  const currentRes = await query("SELECT * FROM accessorials WHERE id = $1", [id]);
  const current = currentRes.rows[0];
  if (!current) throw new Error("Accessorial not found");

  await query("DELETE FROM accessorials WHERE id = $1", [id]);
  await logTripEvent(current.trip_id, "Accessorial Removed", `Accessorial ${current.type} was deleted.`);
  await syncPayrollIfGenerated(current.trip_id);
  return current;
}

// ═══ DEDUCTIONS OPERATIONS ═══

export async function addDeduction(tripId, data) {
  const res = await query(
    `INSERT INTO deductions (trip_id, type, description, amount)
     VALUES ($1, $2, $3, $4)
     RETURNING *`,
    [
      tripId,
      data.type,
      data.description || null,
      Number(data.amount || 0)
    ]
  );
  await logTripEvent(tripId, "Deduction Added", `Added driver deduction: ${data.type} ($${Number(data.amount).toFixed(2)}).`);
  await syncPayrollIfGenerated(tripId);
  return res.rows[0];
}

export async function deleteDeduction(id) {
  const currentRes = await query("SELECT * FROM deductions WHERE id = $1", [id]);
  const current = currentRes.rows[0];
  if (!current) throw new Error("Deduction not found");

  await query("DELETE FROM deductions WHERE id = $1", [id]);
  await logTripEvent(current.trip_id, "Deduction Removed", `Deduction ${current.type} was deleted.`);
  await syncPayrollIfGenerated(current.trip_id);
  return current;
}

// ═══ TRIP SPLIT OPERATIONS ═══

export async function splitTrip(tripId, splitData) {
  // Find current trip and its load
  const tripRes = await query("SELECT * FROM trips WHERE id = $1", [tripId]);
  const trip = tripRes.rows[0];
  if (!trip) throw new Error("Trip not found");

  const loadRes = await query("SELECT id, load_id, is_split FROM loads WHERE id = $1", [trip.load_id]);
  const load = loadRes.rows[0];
  if (!load) throw new Error("Load not found");

  // Determine sequence next index
  const loadTripsRes = await query(
    "SELECT COUNT(*)::int AS count FROM trips WHERE load_id = $1",
    [trip.load_id]
  );
  const nextSeq = loadTripsRes.rows[0].count + 1;
  const nextTripNumber = `${load.load_id}-${nextSeq}`;

  return withTransaction(async (client) => {
    // Ensure load marked is_split = true
    await client.query("UPDATE loads SET is_split = TRUE WHERE id = $1", [trip.load_id]);

    // Create new trip T_new
    const newTripRes = await client.query(
      `INSERT INTO trips (trip_number, load_id, driver_id, truck_id, trailer_id, status)
       VALUES ($1, $2, $3, $4, $5, 'Planning')
       RETURNING *`,
      [
        nextTripNumber,
        trip.load_id,
        splitData.driver_id ? Number(splitData.driver_id) : null,
        splitData.truck_id ? Number(splitData.truck_id) : null,
        trip.trailer_id
      ]
    );
    const newTrip = newTripRes.rows[0];

    // Fetch stops of original trip
    const stopsRes = await client.query("SELECT * FROM stops WHERE trip_id = $1 ORDER BY sequence ASC", [tripId]);
    const originalStops = stopsRes.rows;

    if (originalStops.length === 0) {
      throw new Error("Cannot split a trip that has no stops.");
    }

    const firstStop = originalStops[0];
    const lastStop = originalStops[originalStops.length - 1];

    // Clean out original trip's stops after the first stop, replacing the second stop with Split Location
    await client.query("DELETE FROM stops WHERE trip_id = $1 AND sequence > 1", [trip.id]);
    
    // Add Relay stop to original trip as sequence 2 (drop off at split location)
    await client.query(
      `INSERT INTO stops (trip_id, type, sequence, city, appointment)
       VALUES ($1, 'Delivery', 2, $2, NOW())`,
      [trip.id, splitData.split_location]
    );

    // Add Split Location as Pickup sequence 1 on new trip
    await client.query(
      `INSERT INTO stops (trip_id, type, sequence, city, appointment)
       VALUES ($1, 'Pickup', 1, $2, NOW())`,
      [newTrip.id, splitData.split_location]
    );

    // Add original final destination stop as sequence 2 on new trip
    await client.query(
      `INSERT INTO stops (trip_id, type, sequence, address, city, state, postal_code, country, appointment, notes)
       VALUES ($1, 'Delivery', 2, $2, $3, $4, $5, $6, $7, $8)`,
      [
        newTrip.id,
        lastStop.address,
        lastStop.city,
        lastStop.state,
        lastStop.postal_code,
        lastStop.country,
        lastStop.appointment,
        lastStop.notes
      ]
    );

    // Timeline events
    await logTripEvent(trip.id, "Trip Split", `Trip split at ${splitData.split_location}. Spawned next trip: ${nextTripNumber}.`, client);
    await logTripEvent(newTrip.id, "Trip Created", `Trip ${nextTripNumber} spawned via split at ${splitData.split_location}.`, client);

    // Outside transaction, recalculate mileage asynchronously in the background
    setTimeout(() => {
      recalculateTripMileage(trip.id).catch(err => console.error(`[splitTrip] Error recalculating mileage for trip ${trip.id}:`, err.message));
      recalculateTripMileage(newTrip.id).catch(err => console.error(`[splitTrip] Error recalculating mileage for trip ${newTrip.id}:`, err.message));
    }, 0);

    return { originalTripId: trip.id, newTripId: newTrip.id };
  });
}

// ═══ DRIVER PAYROLL OPERATIONS ═══

export async function generatePayroll(tripId) {
  const tripResult = await query("SELECT * FROM trips WHERE id = $1", [tripId]);
  const trip = tripResult.rows[0];
  if (!trip) throw new Error("Trip not found");
  if (!trip.driver_id) return null; // No driver assigned

  const loadResult = await query("SELECT rate, currency, load_id FROM loads WHERE id = $1", [trip.load_id]);
  const load = loadResult.rows[0] || { rate: 0, currency: "USD", load_id: "" };

  const driverConfig = await getDriverPayConfig(trip.driver_id);

  // Fetch accessorials included in payroll
  const accResult = await query(
    "SELECT COALESCE(SUM(amount), 0)::numeric AS total_acc FROM accessorials WHERE trip_id = $1 AND include_in_payroll = TRUE",
    [tripId]
  );
  const accessorialsPay = Number(accResult.rows[0]?.total_acc || 0);

  // Fetch deductions
  const dedResult = await query(
    "SELECT COALESCE(SUM(amount), 0)::numeric AS total_ded FROM deductions WHERE trip_id = $1",
    [tripId]
  );
  const deductionsAmount = Number(dedResult.rows[0]?.total_ded || 0);

  const basePay = calculateLegDriverPay(
    Number(trip.loaded_miles || 0),
    Number(trip.empty_miles || 0),
    Number(load.rate || 0),
    driverConfig,
    null // no manual override column in new trips table
  );

  const netPay = basePay + accessorialsPay - deductionsAmount;

  const rateVal = driverConfig.mode === "per_mile" ? driverConfig.value : 0;
  const flatVal = driverConfig.mode === "flat" ? driverConfig.value : 0;

  // Insert or Update payroll record
  const payrollRes = await query(
    `INSERT INTO driver_payroll (
       trip_id, driver_id, trip_number, load_number, loaded_miles, empty_miles, 
       mileage_rate, flat_rate, accessorials_pay, deductions_amount, net_pay, status
     ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, 'Pending')
     ON CONFLICT (trip_id) DO UPDATE
     SET driver_id = EXCLUDED.driver_id,
         trip_number = EXCLUDED.trip_number,
         load_number = EXCLUDED.load_number,
         loaded_miles = EXCLUDED.loaded_miles,
         empty_miles = EXCLUDED.empty_miles,
         mileage_rate = EXCLUDED.mileage_rate,
         flat_rate = EXCLUDED.flat_rate,
         accessorials_pay = EXCLUDED.accessorials_pay,
         deductions_amount = EXCLUDED.deductions_amount,
         net_pay = EXCLUDED.net_pay,
         updated_at = NOW()
     RETURNING *`,
    [
      tripId,
      trip.driver_id,
      trip.trip_number,
      load.load_id || String(load.id),
      Number(trip.loaded_miles || 0),
      Number(trip.empty_miles || 0),
      rateVal,
      flatVal,
      accessorialsPay,
      deductionsAmount,
      netPay
    ]
  );

  await logTripEvent(tripId, "Payroll Generated", `Generated payroll for driver. Net Pay: $${netPay.toFixed(2)}.`);
  return payrollRes.rows[0];
}

// Get completed trips with calculated payroll details pending approval
export async function getPendingPayrollList() {
  // Select completed trips that don't have paid payroll, or have pending payroll
  const res = await query(
    `SELECT t.id AS trip_id, t.trip_number, t.loaded_miles, t.empty_miles, t.driver_id,
            l.load_id AS load_number, l.rate AS load_rate, l.currency AS load_currency,
            d.full_name AS driver_name,
            dp.id AS payroll_id, dp.net_pay, dp.status AS payroll_status
     FROM trips t
     JOIN loads l ON l.id = t.load_id
     JOIN drivers d ON d.id = t.driver_id
     LEFT JOIN driver_payroll dp ON dp.trip_id = t.id
     WHERE (t.status = 'Delivered' OR t.status = 'Closed')
       AND (dp.status IS NULL OR dp.status = 'Pending')
     ORDER BY t.updated_at DESC`
  );
  return res.rows;
}

// Get approved/paid payroll history records
export async function getApprovedPayrollList() {
  const res = await query(
    `SELECT dp.*, d.full_name AS driver_name
     FROM driver_payroll dp
     JOIN drivers d ON d.id = dp.driver_id
     WHERE dp.status = 'Approved' OR dp.status = 'Paid'
     ORDER BY dp.updated_at DESC`
  );
  return res.rows;
}

// Approve and lock a payroll item
export async function approvePayroll(tripId, version) {
  const check = await query("SELECT id, version FROM driver_payroll WHERE trip_id = $1", [tripId]);
  if (check.rows.length === 0) {
    // Generate first
    await generatePayroll(tripId);
  } else if (version != null) {
    const ver = Number(version);
    if (!Number.isNaN(ver) && Number(check.rows[0].version) !== ver) {
      const err = new Error("This record has been modified by another user. Please reload.");
      err.status = 409;
      throw err;
    }
  }
  const res = await query(
    "UPDATE driver_payroll SET status = 'Approved', version = version + 1, updated_at = NOW() WHERE trip_id = $1 RETURNING *",
    [tripId]
  );
  await logTripEvent(tripId, "Payroll Approved", "Driver payroll details approved and locked.");
  return res.rows[0];
}

// Update settlement adjustments for an approved payroll record
export async function updatePayrollAdjustments(tripId, adjustments) {
  const existing = await query("SELECT * FROM driver_payroll WHERE trip_id = $1", [tripId]);
  if (existing.rows.length === 0) throw new Error("No payroll record found for this trip.");

  // Optimistic lock check
  if (adjustments.version != null) {
    const ver = Number(adjustments.version);
    if (!Number.isNaN(ver) && Number(existing.rows[0].version) !== ver) {
      const err = new Error("This record has been modified by another user. Please reload.");
      err.status = 409;
      throw err;
    }
  }

  const current = existing.rows[0];

  const tripResult = await query("SELECT * FROM trips WHERE id = $1", [tripId]);
  const trip = tripResult.rows[0];
  const loadResult = await query("SELECT rate FROM loads WHERE id = $1", [trip?.load_id]);
  const load = loadResult.rows[0] || { rate: 0 };
  const driverConfig = await getDriverPayConfig(current.driver_id);

  const defaultMileageRate = (driverConfig.mode === "per_mile" || driverConfig.mode === "percentage") ? driverConfig.value : 0;
  const defaultFlatRate = driverConfig.mode === "flat" ? driverConfig.value : 0;

  // Build the effective values: use adjusted if set, else original
  const effLoadedMiles = adjustments.loaded_miles !== undefined ? Number(adjustments.loaded_miles) : Number(current.adjusted_loaded_miles ?? current.loaded_miles);
  const effEmptyMiles = adjustments.empty_miles !== undefined ? Number(adjustments.empty_miles) : Number(current.adjusted_empty_miles ?? current.empty_miles);
  const effMileageRate = adjustments.mileage_rate !== undefined ? Number(adjustments.mileage_rate) : Number(current.adjusted_mileage_rate ?? (current.mileage_rate || defaultMileageRate));
  const effFlatRate = adjustments.flat_rate !== undefined ? Number(adjustments.flat_rate) : Number(current.adjusted_flat_rate ?? (current.flat_rate || defaultFlatRate));
  const effAccessorials = adjustments.accessorials_pay !== undefined ? Number(adjustments.accessorials_pay) : Number(current.adjusted_accessorials ?? current.accessorials_pay);
  const effDeductions = adjustments.deductions_amount !== undefined ? Number(adjustments.deductions_amount) : Number(current.adjusted_deductions ?? current.deductions_amount);

  let mileagePay = 0;
  if (driverConfig.mode === "percentage") {
    mileagePay = Number(load.rate || 0) * effMileageRate;
  } else if (driverConfig.mode === "flat") {
    mileagePay = effFlatRate;
  } else {
    // per_mile
    const emptyMileageRate = driverConfig.empty_value ?? 0.50;
    mileagePay = effLoadedMiles * effMileageRate + effEmptyMiles * emptyMileageRate;
  }

  // Use manual net_pay override if provided, otherwise compute from formula
  const netPay = (adjustments.net_pay !== undefined && adjustments.net_pay > 0)
    ? Number(adjustments.net_pay)
    : (mileagePay + effAccessorials - effDeductions);

  const res = await query(
    `UPDATE driver_payroll
     SET adjusted_loaded_miles = $1,
         adjusted_empty_miles = $2,
         adjusted_mileage_rate = $3,
         adjusted_flat_rate = $4,
         adjusted_accessorials = $5,
         adjusted_deductions = $6,
         net_pay = $7,
         version = version + 1,
         updated_at = NOW()
     WHERE trip_id = $8
     RETURNING *`,
    [effLoadedMiles, effEmptyMiles, effMileageRate, effFlatRate, effAccessorials, effDeductions, netPay, tripId]
  );

  await logTripEvent(tripId, "Payroll Adjusted", `Settlement adjusted. New Net Pay: $${netPay.toFixed(2)}.`);
  return res.rows[0];
}

// Delete an operational trip and get its associated load_id
export async function deleteTrip(tripId) {
  const tripRes = await query("SELECT load_id FROM trips WHERE id = $1", [tripId]);
  const trip = tripRes.rows[0];
  if (!trip) {
    throw new Error("Trip not found");
  }

  // Delete trip (cascades database stops, timeline, payroll, deductions, accessorials, etc.)
  await query("DELETE FROM trips WHERE id = $1", [tripId]);
  
  return trip;
}
