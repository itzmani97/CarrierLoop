import { query } from "../../db/pool.js";

function calculateOwnerOpTotals({ loads = [], additions = [], deductions = [], usd_rate = 1.35, dispatch_rate = 0 }) {
  const usdRate = Number(usd_rate) || 1.35;
  const grossCad = loads.reduce((sum, load) => {
    const rate = Number(load.adjusted_rate ?? load.rate) || 0;
    return sum + ((load.currency || "USD") === "USD" ? rate * usdRate : rate);
  }, 0);
  const additionsTotal = additions.reduce((sum, item) => sum + (Number(item.amount) || 0), 0);
  const manualDeductionsTotal = deductions.reduce((sum, item) => sum + (Number(item.amount) || 0), 0);
  const dispatchFee = grossCad * ((Number(dispatch_rate) || 0) / 100);
  const deductionsTotal = manualDeductionsTotal + dispatchFee;
  return {
    grossCad,
    additionsTotal,
    deductionsTotal,
    dispatchFee,
    netPay: grossCad + additionsTotal - deductionsTotal
  };
}

async function nextOwnerOpStatementNumber() {
  const res = await query(
    `SELECT statement_number
     FROM owner_op_statements
     WHERE statement_number LIKE 'OO-%'
     ORDER BY id DESC LIMIT 1`
  );
  let nextNum = 1001;
  if (res.rows[0]?.statement_number) {
    const parsed = parseInt(res.rows[0].statement_number.replace("OO-", ""), 10);
    if (!Number.isNaN(parsed)) nextNum = parsed + 1;
  }
  return `OO-${nextNum}`;
}

export async function listOwnerOpStatements(organizationId) {
  const result = await query(
    `SELECT id, statement_number, pay_to, address, email, phone, truck_number, start_date, end_date,
            usd_rate, dispatch_rate, gross_cad, additions_total, deductions_total, dispatch_fee, net_pay,
            status, loads, additions, deductions, notes, created_at, updated_at
     FROM owner_op_statements
     WHERE organization_id = $1
     ORDER BY created_at DESC`,
    [organizationId]
  );
  return result.rows;
}

export async function compileOwnerOpLoads({ startDate, endDate, organizationId, driverId }) {
  let queryText = `
     SELECT l.id, l.load_id, l.internal_load_number, l.broker_name,
            l.pickup_city, l.delivery_city, l.pickup_datetime,
            l.rate, l.currency, l.assigned_truck, t.unit_number AS truck_number,
            (SELECT message FROM load_communications WHERE load_id = l.id ORDER BY created_at DESC LIMIT 1) AS load_notes
     FROM loads l
     LEFT JOIN trucks t ON t.id = l.assigned_truck
     WHERE l.organization_id = $1
       AND l.pickup_datetime::date BETWEEN $2 AND $3
       AND l.stage <> 'Cancelled'
  `;
  const params = [organizationId, startDate, endDate];

  if (driverId) {
    // Resolve driver details (full name, first name, truck unit number)
    const drvRes = await query("SELECT full_name FROM drivers WHERE id = $1", [driverId]);
    let driverName = "";
    let firstName = "";
    if (drvRes.rows.length > 0) {
      driverName = drvRes.rows[0].full_name || "";
      firstName = driverName.split(" ")[0] || driverName;
    }

    const truckRes = await query(
      `SELECT t.unit_number 
       FROM drivers d 
       JOIN trucks t ON t.id = d.default_truck_id 
       WHERE d.id = $1`, 
      [driverId]
    );
    let truckUnit = "";
    if (truckRes.rows.length > 0) {
      truckUnit = truckRes.rows[0].unit_number || "";
    }

    let driverConditions = [`l.assigned_driver = $4`];
    params.push(driverId);

    let noteConditions = [];
    if (driverName) {
      params.push(`%${driverName.toLowerCase()}%`);
      noteConditions.push(`LOWER(lc.message) LIKE $${params.length}`);
    }
    if (firstName && firstName.length >= 3 && firstName.toLowerCase() !== driverName.toLowerCase()) {
      params.push(`%${firstName.toLowerCase()}%`);
      noteConditions.push(`LOWER(lc.message) LIKE $${params.length}`);
    }
    if (truckUnit && truckUnit.length >= 3) {
      params.push(`%${truckUnit.toLowerCase()}%`);
      noteConditions.push(`LOWER(lc.message) LIKE $${params.length}`);
    }

    if (noteConditions.length > 0) {
      driverConditions.push(`EXISTS (
        SELECT 1 FROM load_communications lc 
        WHERE lc.load_id = l.id 
          AND (${noteConditions.join(" OR ")})
      )`);
    }

    queryText += ` AND (${driverConditions.join(" OR ")})`;
  }

  queryText += ` ORDER BY l.pickup_datetime ASC, l.id ASC`;

  const result = await query(queryText, params);
  return result.rows.map((load) => ({
    id: load.id,
    load_id: load.load_id,
    internal_load_number: load.internal_load_number,
    broker_name: load.broker_name,
    pickup_city: load.pickup_city,
    delivery_city: load.delivery_city,
    pickup_date: load.pickup_datetime,
    route: `${load.pickup_city || "-"} to ${load.delivery_city || "-"}`,
    rate: Number(load.rate || 0),
    adjusted_rate: Number(load.rate || 0),
    currency: load.currency || "USD",
    truck_number: load.truck_number || "",
    load_notes: load.load_notes || ""
  }));
}

export async function createOwnerOpStatement(data, organizationId) {
  const {
    pay_to = "",
    address = "",
    email = "",
    phone = "",
    truck_number = "",
    start_date,
    end_date,
    usd_rate = 1.35,
    dispatch_rate = 0,
    loads = [],
    additions = [],
    deductions = [],
    notes = ""
  } = data;

  if (!start_date || !end_date) throw new Error("Missing required statement fields: start_date, end_date");
  if (!loads.length) throw new Error("Cannot create an owner-op statement with zero loads.");

  const totals = calculateOwnerOpTotals({ loads, additions, deductions, usd_rate, dispatch_rate });
  const statementNumber = await nextOwnerOpStatementNumber();
  const result = await query(
    `INSERT INTO owner_op_statements (
      organization_id, statement_number, pay_to, address, email, phone, truck_number,
      start_date, end_date, usd_rate, dispatch_rate, loads, additions, deductions,
      gross_cad, additions_total, deductions_total, dispatch_fee, net_pay, status, notes
    ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18, $19, 'Draft', $20)
     RETURNING *`,
    [
      organizationId,
      statementNumber,
      pay_to,
      address,
      email,
      phone,
      truck_number,
      start_date,
      end_date,
      Number(usd_rate) || 1.35,
      Number(dispatch_rate) || 0,
      JSON.stringify(loads),
      JSON.stringify(additions),
      JSON.stringify(deductions),
      totals.grossCad,
      totals.additionsTotal,
      totals.deductionsTotal,
      totals.dispatchFee,
      totals.netPay,
      notes
    ]
  );
  return result.rows[0];
}

export async function updateOwnerOpStatement(id, data, organizationId) {
  const {
    pay_to = "",
    address = "",
    email = "",
    phone = "",
    truck_number = "",
    start_date,
    end_date,
    usd_rate = 1.35,
    dispatch_rate = 0,
    loads = [],
    additions = [],
    deductions = [],
    notes = "",
    status = "Draft"
  } = data;

  if (!start_date || !end_date) throw new Error("Missing required statement fields: start_date, end_date");

  const totals = calculateOwnerOpTotals({ loads, additions, deductions, usd_rate, dispatch_rate });

  const result = await query(
    `UPDATE owner_op_statements
     SET pay_to = $1, address = $2, email = $3, phone = $4, truck_number = $5,
         start_date = $6, end_date = $7, usd_rate = $8, dispatch_rate = $9,
         loads = $10, additions = $11, deductions = $12,
         gross_cad = $13, additions_total = $14, deductions_total = $15,
         dispatch_fee = $16, net_pay = $17, status = $18, notes = $19,
         updated_at = NOW()
     WHERE id = $20 AND organization_id = $21
     RETURNING *`,
    [
      pay_to,
      address,
      email,
      phone,
      truck_number,
      start_date,
      end_date,
      Number(usd_rate) || 1.35,
      Number(dispatch_rate) || 0,
      JSON.stringify(loads),
      JSON.stringify(additions),
      JSON.stringify(deductions),
      totals.grossCad,
      totals.additionsTotal,
      totals.deductionsTotal,
      totals.dispatchFee,
      totals.netPay,
      status,
      notes,
      id,
      organizationId
    ]
  );

  if (result.rows.length === 0) {
    throw new Error("Owner-operator statement not found or access denied.");
  }
  return result.rows[0];
}


export async function deleteOwnerOpStatement(id, organizationId) {
  const result = await query(
    `DELETE FROM owner_op_statements
     WHERE id = $1 AND organization_id = $2
     RETURNING id`,
    [id, organizationId]
  );
  return result.rows[0];
}

export async function updateOwnerOpStatementStatus(id, status, organizationId) {
  const result = await query(
    `UPDATE owner_op_statements
     SET status = $1, updated_at = NOW()
     WHERE id = $2 AND organization_id = $3
     RETURNING *`,
    [status, id, organizationId]
  );
  return result.rows[0];
}

export async function getOwnerOpStatementById(id, organizationId) {
  let queryText = `SELECT * FROM owner_op_statements WHERE id = $1`;
  const params = [id];
  if (organizationId) {
    queryText += ` AND organization_id = $2`;
    params.push(organizationId);
  }
  const result = await query(queryText, params);
  if (result.rows.length === 0) return null;
  const row = result.rows[0];
  if (typeof row.loads === "string") {
    try { row.loads = JSON.parse(row.loads); } catch {}
  }
  if (typeof row.additions === "string") {
    try { row.additions = JSON.parse(row.additions); } catch {}
  }
  if (typeof row.deductions === "string") {
    try { row.deductions = JSON.parse(row.deductions); } catch {}
  }
  return row;
}

// List all statements
export async function listStatements() {
  const result = await query(
    `SELECT s.*, d.full_name AS driver_name 
     FROM driver_statements s 
     JOIN drivers d ON d.id = s.driver_id 
     ORDER BY s.created_at DESC`
  );
  return result.rows;
}

// Fetch single statement with its associated trip records
export async function getStatementById(id) {
  const statementRes = await query(
    `SELECT s.*, d.full_name AS driver_name 
     FROM driver_statements s 
     JOIN drivers d ON d.id = s.driver_id 
     WHERE s.id = $1`,
    [id]
  );
  const statement = statementRes.rows[0];
  if (!statement) return null;

  const tripsRes = await query(
    `SELECT dp.*, l.pickup_city, l.delivery_city, l.internal_load_number
     FROM driver_payroll dp
     LEFT JOIN loads l ON l.load_id = dp.load_number
     WHERE dp.statement_id = $1 
     ORDER BY dp.sequence ASC`,
    [id]
  );

  return {
    ...statement,
    trips: tripsRes.rows
  };
}

// Compile approved trips for a driver within a date range that aren't already linked to a statement
export async function compileApprovedTrips(driverId, startDate, endDate) {
  const result = await query(
    `SELECT dp.*, t.trip_number, l.pickup_city, l.delivery_city, l.internal_load_number
     FROM driver_payroll dp
     JOIN trips t ON t.id = dp.trip_id
     JOIN loads l ON l.load_id = dp.load_number
     WHERE dp.driver_id = $1 
       AND dp.status = 'Approved' 
       AND dp.statement_id IS NULL 
       AND (dp.updated_at::date BETWEEN $2 AND $3)
     ORDER BY dp.created_at ASC`,
    [driverId, startDate, endDate]
  );
  return result.rows;
}

// Create and save a new driver settlement statement
export async function createStatement(data, userId) {
  const { driver_id, start_date, end_date, additions = [], deductions = [], hst_rate = 0, trips = [], notes = "" } = data;

  if (!driver_id || !start_date || !end_date) {
    throw new Error("Missing required statement fields: driver_id, start_date, end_date");
  }

  // 1. Generate Statement Number (ST-1001, ST-1002, etc.)
  const lastStatementRes = await query(
    `SELECT statement_number 
     FROM driver_statements 
     WHERE statement_number LIKE 'ST-%' 
     ORDER BY id DESC LIMIT 1`
  );
  let nextNum = 1001;
  if (lastStatementRes.rows.length > 0) {
    const lastNumStr = lastStatementRes.rows[0].statement_number.replace("ST-", "");
    const parsed = parseInt(lastNumStr, 10);
    if (!isNaN(parsed)) {
      nextNum = parsed + 1;
    }
  }
  const statementNumber = `ST-${nextNum}`;

  // 2. Compute statement totals
  let tripsGross = 0;
  let tripsDeductions = 0;

  // Process trips to compile gross and deductions
  const processedTrips = trips.map((trip, idx) => {
    // If adjusted values exist, use them. Otherwise, default to original values.
    const loadedMiles = trip.adjusted_loaded_miles !== undefined && trip.adjusted_loaded_miles !== null 
      ? Number(trip.adjusted_loaded_miles) 
      : Number(trip.loaded_miles || 0);

    const emptyMiles = trip.adjusted_empty_miles !== undefined && trip.adjusted_empty_miles !== null 
      ? Number(trip.adjusted_empty_miles) 
      : Number(trip.empty_miles || 0);

    const mileageRate = trip.adjusted_mileage_rate !== undefined && trip.adjusted_mileage_rate !== null 
      ? Number(trip.adjusted_mileage_rate) 
      : Number(trip.mileage_rate || 0);

    const flatRate = trip.adjusted_flat_rate !== undefined && trip.adjusted_flat_rate !== null 
      ? Number(trip.adjusted_flat_rate) 
      : Number(trip.flat_rate || 0);

    const accessorials = trip.adjusted_accessorials !== undefined && trip.adjusted_accessorials !== null 
      ? Number(trip.adjusted_accessorials) 
      : Number(trip.accessorials_pay || 0);

    const deductionsAmount = trip.adjusted_deductions !== undefined && trip.adjusted_deductions !== null 
      ? Number(trip.adjusted_deductions) 
      : Number(trip.deductions_amount || 0);

    // Calculate trip net pay with overrides
    let tripGross = 0;
    if (flatRate > 0) {
      tripGross = flatRate + accessorials;
    } else {
      // Default to mileage pay
      const loadedPay = loadedMiles * mileageRate;
      // Empty miles pay is computed at 0.50/mi by default if no override exists (or uses a flat rate)
      const emptyPay = emptyMiles * 0.50; 
      tripGross = loadedPay + emptyPay + accessorials;
    }

    tripsGross += tripGross;
    tripsDeductions += deductionsAmount;

    return {
      ...trip,
      sequence: idx + 1,
      calculated_trip_gross: tripGross
    };
  });

  // Compile custom statement additions & deductions
  const additionsTotal = additions.reduce((sum, item) => sum + (Number(item.amount) || 0), 0);
  const statementDeductionsTotal = deductions.reduce((sum, item) => sum + (Number(item.amount) || 0), 0);

  const grossPay = tripsGross + additionsTotal;
  const deductionsTotal = tripsDeductions + statementDeductionsTotal;

  // HST calculation (applied on gross payout)
  const hstRateVal = Number(hst_rate) || 0;
  const hstAmount = grossPay * (hstRateVal / 100);

  const netPay = grossPay + hstAmount - deductionsTotal;

  // 3. Write Statement to database
  const insertStatementRes = await query(
    `INSERT INTO driver_statements (
      driver_id, statement_number, start_date, end_date, additions, deductions, 
      hst_rate, hst_amount, gross_pay, deductions_total, net_pay, status, notes
    ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13)
     RETURNING *`,
    [
      driver_id, statementNumber, start_date, end_date, JSON.stringify(additions), JSON.stringify(deductions),
      hstRateVal, hstAmount, grossPay, deductionsTotal, netPay, "Draft", notes
    ]
  );
  const statement = insertStatementRes.rows[0];

  // 4. Update and link driver payroll trip rows
  for (const trip of processedTrips) {
    await query(
      `UPDATE driver_payroll 
       SET statement_id = $1,
           sequence = $2,
           adjusted_loaded_miles = $3,
           adjusted_empty_miles = $4,
           adjusted_mileage_rate = $5,
           adjusted_flat_rate = $6,
           adjusted_accessorials = $7,
           adjusted_deductions = $8,
           net_pay = $9,
           updated_at = NOW()
       WHERE id = $10`,
      [
        statement.id,
        trip.sequence,
        trip.adjusted_loaded_miles !== undefined ? trip.adjusted_loaded_miles : null,
        trip.adjusted_empty_miles !== undefined ? trip.adjusted_empty_miles : null,
        trip.adjusted_mileage_rate !== undefined ? trip.adjusted_mileage_rate : null,
        trip.adjusted_flat_rate !== undefined ? trip.adjusted_flat_rate : null,
        trip.adjusted_accessorials !== undefined ? trip.adjusted_accessorials : null,
        trip.adjusted_deductions !== undefined ? trip.adjusted_deductions : null,
        (trip.calculated_trip_gross - (trip.adjusted_deductions !== undefined ? Number(trip.adjusted_deductions) : Number(trip.deductions_amount || 0))),
        trip.id
      ]
    );
  }

  return {
    ...statement,
    trips: processedTrips
  };
}

// Delete statement and release linked payroll items back to unbilled pool
export async function deleteStatement(id) {
  // Reset linked trip records
  await query(
    `UPDATE driver_payroll 
     SET statement_id = NULL,
         sequence = 0,
         adjusted_loaded_miles = NULL,
         adjusted_empty_miles = NULL,
         adjusted_mileage_rate = NULL,
         adjusted_flat_rate = NULL,
         adjusted_accessorials = NULL,
         adjusted_deductions = NULL,
         updated_at = NOW()
     WHERE statement_id = $1`,
    [id]
  );

  const result = await query(
    `DELETE FROM driver_statements 
     WHERE id = $1 
     RETURNING id`,
    [id]
  );
  return result.rows[0];
}

// Mark statement status as paid
export async function updateStatementStatus(id, status) {
  const result = await query(
    `UPDATE driver_statements 
     SET status = $1, updated_at = NOW() 
     WHERE id = $2 
     RETURNING *`,
    [status, id]
  );
  return result.rows[0];
}
