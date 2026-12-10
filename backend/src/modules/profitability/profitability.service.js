import { query } from "../../db/pool.js";

function calculateDriverPay(load, config, override) {
  if (override !== null && override !== undefined) return override;
  if (config.mode === "percentage") return Number(load.rate) * Number(config.value);
  if (config.mode === "flat") return Number(config.value);
  return (Number(load.miles || 0) + Number(load.empty_miles || 0)) * Number(config.value);
}

async function getDriverPayConfig(driverId) {
  const result = await query(
    "SELECT pay_type AS mode, pay_value AS value FROM drivers WHERE id = $1",
    [driverId]
  );
  if (!result.rows[0]) return { mode: "per_mile", value: 0.65 };
  return result.rows[0];
}

export async function calculateLoadProfitability(loadId, payload) {
  const loadResult = await query("SELECT id, rate, miles, empty_miles, assigned_driver FROM loads WHERE id = $1", [loadId]);
  const load = loadResult.rows[0];
  if (!load) return null;

  const config = load.assigned_driver ? await getDriverPayConfig(load.assigned_driver) : { mode: "per_mile", value: 0.65 };
  const totalMiles = Number(load.miles || 0) + Number(load.empty_miles || 0);
  const ratePerMile = totalMiles > 0 ? Number(load.rate) / totalMiles : 0;
  const estimatedFuelCost = totalMiles * Number(payload.fuel_cost_per_mile || 0);
  const driverPay = calculateDriverPay(load, config, payload.driver_pay_override ?? null);
  const detention = Number(payload.detention || 0);
  const layover = Number(payload.layover || 0);
  const netProfit = Number(load.rate) - estimatedFuelCost - driverPay - detention - layover;

  const save = await query(
    `INSERT INTO load_profitability (load_id, rate_per_mile, estimated_fuel_cost, driver_pay, detention, layover, net_profit_per_load)
     VALUES ($1,$2,$3,$4,$5,$6,$7)
     ON CONFLICT (load_id) DO UPDATE
     SET rate_per_mile = EXCLUDED.rate_per_mile,
         estimated_fuel_cost = EXCLUDED.estimated_fuel_cost,
         driver_pay = EXCLUDED.driver_pay,
         detention = EXCLUDED.detention,
         layover = EXCLUDED.layover,
         net_profit_per_load = EXCLUDED.net_profit_per_load,
         updated_at = NOW()
     RETURNING *`,
    [loadId, ratePerMile, estimatedFuelCost, driverPay, detention, layover, netProfit]
  );

  return save.rows[0];
}

export async function getLoadProfitability(loadId) {
  return query(
    `SELECT p.*, l.load_id, l.rate, l.miles, l.empty_miles
     FROM load_profitability p
     JOIN loads l ON l.id = p.load_id
     WHERE p.load_id = $1`,
    [loadId]
  );
}

export async function updateDriverPayConfig(driverId, mode, value) {
  const result = await query(
    "UPDATE drivers SET pay_type = $1, pay_value = $2, updated_at = NOW() WHERE id = $3 RETURNING id, full_name, pay_type, pay_value",
    [mode, value, driverId]
  );
  return result.rows[0];
}

export async function truckMonthlyProfit(month) {
  return query(
    `SELECT t.id AS truck_id,
            t.unit_number,
            DATE_TRUNC('month', l.delivery_datetime) AS month,
            COALESCE(SUM(p.net_profit_per_load), 0) AS total_profit
     FROM trucks t
     LEFT JOIN loads l ON l.assigned_truck = t.id
     LEFT JOIN load_profitability p ON p.load_id = l.id
     WHERE ($1::date IS NULL OR DATE_TRUNC('month', l.delivery_datetime) = DATE_TRUNC('month', $1::date))
     GROUP BY t.id, t.unit_number, DATE_TRUNC('month', l.delivery_datetime)
     ORDER BY t.unit_number`,
    [month || null]
  );
}
