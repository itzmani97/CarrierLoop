import { query } from "../../db/pool.js";

const INACTIVE_TRANSIT_STAGES = ["Booked", "Delivered", "invoiced", "Cancelled"];

const CANADA_CODES = new Set(["AB", "BC", "MB", "NB", "NL", "NS", "NT", "NU", "ON", "PE", "QC", "SK", "YT"]);
const USA_CODES = new Set([
  "AL", "AK", "AZ", "AR", "CA", "CO", "CT", "DE", "FL", "GA", "HI", "IA", "ID", "IL", "IN", "KS", "KY", "LA",
  "MA", "MD", "ME", "MI", "MN", "MO", "MS", "MT", "NC", "ND", "NE", "NH", "NJ", "NM", "NV", "NY", "OH", "OK",
  "OR", "PA", "RI", "SC", "SD", "TN", "TX", "UT", "VA", "VT", "WA", "WI", "WV", "WY"
]);
const CANADA_NAMES = [
  "ONTARIO", "QUEBEC", "BRITISH COLUMBIA", "ALBERTA", "MANITOBA", "SASKATCHEWAN",
  "NEW BRUNSWICK", "NOVA SCOTIA", "PRINCE EDWARD ISLAND", "NEWFOUNDLAND", "YUKON",
  "NORTHWEST TERRITORIES", "NUNAVUT"
];
const USA_NAMES = [
  "ALABAMA", "ALASKA", "ARIZONA", "ARKANSAS", "CALIFORNIA", "COLORADO", "CONNECTICUT", "DELAWARE", "FLORIDA", "GEORGIA",
  "HAWAII", "IDAHO", "ILLINOIS", "INDIANA", "IOWA", "KANSAS", "KENTUCKY", "LOUISIANA", "MAINE", "MARYLAND",
  "MASSACHUSETTS", "MICHIGAN", "MINNESOTA", "MISSISSIPPI", "MISSOURI", "MONTANA", "NEBRASKA", "NEVADA", "NEW HAMPSHIRE",
  "NEW JERSEY", "NEW MEXICO", "NEW YORK", "NORTH CAROLINA", "NORTH DAKOTA", "OHIO", "OKLAHOMA", "OREGON", "PENNSYLVANIA",
  "RHODE ISLAND", "SOUTH CAROLINA", "SOUTH DAKOTA", "TENNESSEE", "TEXAS", "UTAH", "VERMONT", "VIRGINIA", "WASHINGTON",
  "WEST VIRGINIA", "WISCONSIN", "WYOMING", "UNITED STATES"
];

export function detectCountry(city, address = null) {
  const check = (val) => {
    if (!val) return null;
    const normalized = String(val).toUpperCase().replace(/[^A-Z,\s]/g, " ").replace(/\s+/g, " ").trim();
    if (!normalized) return null;
    const tokens = normalized.split(/[,\s]+/).filter(Boolean);
    if (tokens.length === 0) return null;

    for (let i = tokens.length - 1; i >= 0; i--) {
      const t = tokens[i];
      if (t === "CANADA" || t === "CAN" || CANADA_CODES.has(t)) return "canada";
      if (t === "USA" || t === "US" || USA_CODES.has(t)) return "usa";
    }

    if (CANADA_NAMES.some((name) => normalized.includes(name))) return "canada";
    if (USA_NAMES.some((name) => normalized.includes(name))) return "usa";
    return null;
  };

  return check(city) || check(address) || null;
}

function resolveWindowFilter(windowKey, dateValue) {
  const isValidDate = typeof dateValue === "string" && /^\d{4}-\d{2}-\d{2}$/.test(dateValue);
  if (windowKey === "custom" && isValidDate) {
    return {
      key: "custom",
      date: dateValue,
      sql: "%FIELD% >= (($1::varchar || ' 00:00:00')::timestamp AT TIME ZONE 'America/Toronto') AND %FIELD% < ((($1::varchar || ' 00:00:00')::timestamp + INTERVAL '1 day') AT TIME ZONE 'America/Toronto')",
      params: [dateValue]
    };
  }
  if (windowKey === "tomorrow") {
    return {
      key: "tomorrow",
      date: null,
      sql: "%FIELD% >= ((DATE_TRUNC('day', NOW() AT TIME ZONE 'America/Toronto') + INTERVAL '1 day') AT TIME ZONE 'America/Toronto') AND %FIELD% < ((DATE_TRUNC('day', NOW() AT TIME ZONE 'America/Toronto') + INTERVAL '2 day') AT TIME ZONE 'America/Toronto')",
      params: []
    };
  }
  if (windowKey === "7d") {
    return {
      key: "7d",
      date: null,
      sql: "%FIELD% >= (DATE_TRUNC('day', NOW() AT TIME ZONE 'America/Toronto') AT TIME ZONE 'America/Toronto') AND %FIELD% < ((DATE_TRUNC('day', NOW() AT TIME ZONE 'America/Toronto') + INTERVAL '7 day') AT TIME ZONE 'America/Toronto')",
      params: []
    };
  }
  if (windowKey === "all") {
    return {
      key: "all",
      date: null,
      sql: "%FIELD% IS NOT NULL",
      params: []
    };
  }
  return {
    key: "today",
    date: null,
    sql: "%FIELD% >= (DATE_TRUNC('day', NOW() AT TIME ZONE 'America/Toronto') AT TIME ZONE 'America/Toronto') AND %FIELD% < ((DATE_TRUNC('day', NOW() AT TIME ZONE 'America/Toronto') + INTERVAL '1 day') AT TIME ZONE 'America/Toronto')",
    params: []
  };
}

export async function summary(windowKey = "today", dateValue = null) {
  const resolvedWindow = resolveWindowFilter(windowKey, dateValue);



  // Fetch only raw datasets and list queries concurrently
  const [
    trucksRes,
    tripsRes,
    driversRes,
    driverCheckInsRes,
    consolidatedLoadsRes,
    recentTrips,
    upcomingPickups,
    upcomingDeliveries,
    delayedTripsRes
  ] = await Promise.all([
    query(`SELECT id, status FROM trucks`),
    query(`
      SELECT t.id, t.status, t.eta, t.load_id
      FROM trips t
      WHERE t.status NOT IN ('Delivered', 'Closed', 'Cancelled')
    `),
    query(`SELECT id, status FROM drivers`),
    query(`SELECT DISTINCT load_id FROM driver_check_ins WHERE timestamp >= NOW() - INTERVAL '4 hours'`),
    
    // Single consolidated query for all dashboard load lists (pickups, deliveries, active transit)
    // Optimized: removed LATERAL JOIN (6 extra joins per row) → uses load's own assignment
    // Added 30-day window to avoid fetching ancient Delivered loads from Supabase
    query(
      `SELECT * FROM (
         SELECT l.id, l.load_id, l.internal_load_number, l.pu_number,
             l.pickup_city, l.delivery_city,
             l.pickup_address, l.delivery_address,
             l.pickup_datetime, l.pickup_window_end,
             l.delivery_datetime, l.delivery_window_end,
             l.broker_name, l.stage, l.rate, l.currency, l.delivered_at,
             l.border_eta, l.customs_cleared_at, l.created_at,
             d.full_name AS driver_name,
             t.unit_number AS truck_unit,
             tr.trailer_number AS trailer_number
          FROM loads l
          LEFT JOIN drivers d ON d.id = l.assigned_driver
          LEFT JOIN trucks t ON t.id = l.assigned_truck
          LEFT JOIN trailers tr ON tr.id = l.assigned_trailer
          WHERE l.stage IN ('Booked', 'Going to pickup', 'at pickup', 'Manifest pending', 'Entry pending', 'in yard', 'Going to delivery', 'At Delivery')
          
          UNION ALL
          
          SELECT l.id, l.load_id, l.internal_load_number, l.pu_number,
             l.pickup_city, l.delivery_city,
             l.pickup_address, l.delivery_address,
             l.pickup_datetime, l.pickup_window_end,
             l.delivery_datetime, l.delivery_window_end,
             l.broker_name, l.stage, l.rate, l.currency, l.delivered_at,
             l.border_eta, l.customs_cleared_at, l.created_at,
             d.full_name AS driver_name,
             t.unit_number AS truck_unit,
             tr.trailer_number AS trailer_number
          FROM loads l
          LEFT JOIN drivers d ON d.id = l.assigned_driver
          LEFT JOIN trucks t ON t.id = l.assigned_truck
          LEFT JOIN trailers tr ON tr.id = l.assigned_trailer
          WHERE l.stage = 'Delivered' AND l.created_at >= NOW() - INTERVAL '30 days'
       ) combined
       ORDER BY combined.pickup_datetime ASC NULLS LAST, combined.delivery_datetime ASC NULLS LAST`,
      []
    ),
    query(
      `SELECT t.id, t.trip_number, t.status, t.eta, t.created_at,
              l.load_id AS load_number, d.full_name AS driver_name, tr.unit_number AS truck_unit
       FROM trips t
       LEFT JOIN loads l ON l.id = t.load_id
       LEFT JOIN drivers d ON d.id = t.driver_id
       LEFT JOIN trucks tr ON tr.id = t.truck_id
       ORDER BY t.created_at DESC
       LIMIT 5`
    ),
    query(
      `SELECT s.id, s.city, s.appointment, s.type,
              t.trip_number, d.full_name AS driver_name
       FROM stops s
       JOIN trips t ON t.id = s.trip_id
       LEFT JOIN drivers d ON d.id = t.driver_id
       WHERE s.type = 'Pickup'
         AND t.status NOT IN ('Delivered', 'Closed', 'Cancelled')
         AND s.appointment >= NOW()
       ORDER BY s.appointment ASC
       LIMIT 5`
    ),
    query(
      `SELECT s.id, s.city, s.appointment, s.type,
              t.trip_number, d.full_name AS driver_name
       FROM stops s
       JOIN trips t ON t.id = s.trip_id
       LEFT JOIN drivers d ON d.id = t.driver_id
       WHERE s.type = 'Delivery'
         AND t.status NOT IN ('Delivered', 'Closed', 'Cancelled')
         AND s.appointment >= NOW()
       ORDER BY s.appointment ASC
       LIMIT 5`
    ),
    query(`
       SELECT COUNT(t.id)::int AS count
       FROM trips t
       WHERE t.status NOT IN ('Delivered', 'Closed', 'Cancelled')
         AND t.eta IS NOT NULL AND t.eta < NOW()
     `)
  ]);

  const allActiveLoads = consolidatedLoadsRes.rows;
  const trucks = trucksRes.rows;
  const trips = tripsRes.rows;
  const drivers = driversRes.rows;
  const driverCheckIns = driverCheckInsRes.rows;
  const delayed_trips_count = Number(delayedTripsRes.rows[0]?.count || 0);

  if (allActiveLoads.length > 0) {
    const loadIds = allActiveLoads.map(r => r.id);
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
    for (const row of allActiveLoads) {
      row.note_count = (commsMap.get(row.id) || 0) + (relayMap.get(row.id) || 0);
      row.latest_note = latestMap.get(row.id) || null;
    }
  }

  // Partition the single consolidated load set into pickups/deliveries/active-transit in JS
  const torontoDateFormatter = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Toronto', year: 'numeric', month: '2-digit', day: '2-digit' });
  const torontoFormatter = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Toronto' });
  const getTorontoDateStr = (d) => d ? torontoDateFormatter.format(new Date(d)) : '';
  const getTorontoStr = (date) => {
    if (!date) return '';
    return torontoFormatter.format(date);
  };

  // Date matching helper (used for pickups/deliveries filtering and cross-border balance)
  const getLocalDateString = (d) => torontoDateFormatter.format(d);
  const todayLocalStr = getLocalDateString(new Date());
  const tomorrowDate = new Date();
  tomorrowDate.setDate(tomorrowDate.getDate() + 1);
  const tomorrowLocalStr = getLocalDateString(tomorrowDate);

  const dateMatcher = (dateStr) => {
    if (!dateStr) return false;
    const d = new Date(dateStr);
    if (isNaN(d.getTime())) return false;
    const localStr = getLocalDateString(d);
    if (windowKey === 'custom') return localStr === dateValue;
    if (windowKey === 'today') return localStr === todayLocalStr;
    if (windowKey === 'tomorrow') return localStr === tomorrowLocalStr;
    if (windowKey === '7d') {
      const diffTime = d.getTime() - new Date(todayLocalStr).getTime();
      const diffDays = Math.ceil(diffTime / 86400000);
      return diffDays >= 0 && diffDays < 7;
    }
    return true; // all
  };

  const pickupsToday = [];
  const deliveriesToday = [];
  const activeTransitLoads = [];
  const inactiveTransitStagesSet = new Set(INACTIVE_TRANSIT_STAGES);

  for (const load of allActiveLoads) {
    const isTransit = !inactiveTransitStagesSet.has(load.stage);
    if (load.pickup_datetime && dateMatcher(load.pickup_datetime)) pickupsToday.push(load);
    if (load.delivery_datetime && dateMatcher(load.delivery_datetime)) deliveriesToday.push(load);
    if (isTransit) activeTransitLoads.push(load);
  }

  const getCountryRank = (c) => (c === "canada" ? 0 : c === "usa" ? 1 : 2);
  const getIsoTime = (iso) => {
    if (!iso) return Infinity;
    const t = new Date(iso).getTime();
    return Number.isNaN(t) ? Infinity : t;
  };

  pickupsToday.sort((a, b) => {
    const aCountry = detectCountry(a.pickup_city, a.pickup_address);
    const bCountry = detectCountry(b.pickup_city, b.pickup_address);
    const rankDiff = getCountryRank(aCountry) - getCountryRank(bCountry);
    if (rankDiff !== 0) return rankDiff;

    const aTime = getIsoTime(a.pickup_datetime);
    const bTime = getIsoTime(b.pickup_datetime);
    if (aTime !== bTime) return aTime - bTime;

    const aWindow = getIsoTime(a.pickup_window_end);
    const bWindow = getIsoTime(b.pickup_window_end);
    if (aWindow !== bWindow) return aWindow - bWindow;

    return String(a.load_id || "").localeCompare(String(b.load_id || ""));
  });

  deliveriesToday.sort((a, b) => {
    const aCountry = detectCountry(a.delivery_city, a.delivery_address);
    const bCountry = detectCountry(b.delivery_city, b.delivery_address);
    const rankDiff = getCountryRank(aCountry) - getCountryRank(bCountry);
    if (rankDiff !== 0) return rankDiff;

    const aTime = getIsoTime(a.delivery_datetime);
    const bTime = getIsoTime(b.delivery_datetime);
    if (aTime !== bTime) return aTime - bTime;

    const aWindow = getIsoTime(a.delivery_window_end);
    const bWindow = getIsoTime(b.delivery_window_end);
    if (aWindow !== bWindow) return aWindow - bWindow;

    return String(a.load_id || "").localeCompare(String(b.load_id || ""));
  });

  const loads = allActiveLoads; // For backward compat with stage counting loop below

  const now = new Date();
  const nowMs = now.getTime();

  const todayTorontoStr = getTorontoStr(now);

  const yesterday = new Date(nowMs - 24 * 60 * 60 * 1000);
  const yesterdayTorontoStr = getTorontoStr(yesterday);

  const getTorontoStartOfWeek = () => {
    const d = new Date(now.toLocaleString("en-US", { timeZone: "America/Toronto" }));
    const day = d.getDay();
    const diff = d.getDate() - day + (day === 0 ? -6 : 1); // Monday
    const start = new Date(d.setDate(diff));
    start.setHours(0,0,0,0);
    return new Date(start.toLocaleString("en-US", { timeZone: "America/Toronto" }));
  };
  const startOfWeek = getTorontoStartOfWeek();
  const startOfWeekMs = startOfWeek.getTime();
  const endOfWeekMs = startOfWeekMs + 7 * 24 * 60 * 60 * 1000;

  const currentMonth = now.getMonth();
  const currentYear = now.getFullYear();
  
  const startOfThisMonth = new Date(currentYear, currentMonth, 1);
  const startOfThisMonthMs = startOfThisMonth.getTime();

  const startOfLastMonth = new Date(currentYear, currentMonth - 1, 1);
  const startOfLastMonthMs = startOfLastMonth.getTime();

  const endOfLastMonthMTD = new Date(currentYear, currentMonth - 1, now.getDate(), now.getHours(), now.getMinutes(), now.getSeconds());
  const endOfLastMonthMTDMs = endOfLastMonthMTD.getTime();

  const getTorontoMidnight = (refDate) => {
    const d = new Date(refDate.toLocaleString("en-US", { timeZone: "America/Toronto" }));
    d.setHours(0, 0, 0, 0);
    return new Date(d.toLocaleString("en-US", { timeZone: "America/Toronto" }));
  };
  const startOfToday = getTorontoMidnight(now);
  const startOfTodayMs = startOfToday.getTime();

  const activeAssignedTrucks = new Set();
  const activeTripLoads = new Set();
  const activeCheckInLoads = new Set();
  const profitMap = new Map();
  const invoiceNumbers = new Set();

  trips.forEach(t => {
    if (t.load_id) activeTripLoads.add(t.load_id);
  });
  driverCheckIns.forEach(dci => {
    if (dci.load_id) activeCheckInLoads.add(dci.load_id);
  });
  // Profitability and invoices queries are removed to save database egress
  let pending_invoices_count = 0;
  let pending_invoices_usd = 0;
  let pending_invoices_cad = 0;

  const stageCounts = {};
  let deliveredCount = 0;
  let onTimeCount = 0;
  let loads_at_risk = 0;
  let monthly_revenue = 0;
  let monthly_profit = 0;
  let todays_loads_count = 0;
  let revenue_today = { usd: 0, cad: 0 };
  let revenue_this_week = { usd: 0, cad: 0 };
  let active_loads_yesterday = 0;
  let revenue_yesterday = { usd: 0, cad: 0 };
  let revenue_last_month_mtd = { usd: 0, cad: 0 };
  let revenue_this_month_mtd = { usd: 0, cad: 0 };
  const workingDriversSet = new Set();
  let delivered_yesterday = 0;

  const sixHoursFromNowMs = nowMs + 6 * 60 * 60 * 1000;
  const fourHoursFromNowMs = nowMs + 4 * 60 * 60 * 1000;
  const fortyFiveMinFromNowMs = nowMs + 45 * 60 * 1000;

  let alert_pickup_soon = 0;
  let alert_delivery_missed = 0;
  let alert_manifest_pending = 0;
  let alert_customs_missing = 0;
  let alert_invoice_not_created = 0;
  const alertCheckInDrivers = new Set();
  let alert_trailer_unassigned = 0;
  let alert_trip_not_connected = 0;

  for (let i = 0; i < loads.length; i++) {
    const l = loads[i];
    const pickupMs = l.pickup_datetime ? l.pickup_datetime.getTime() : null;
    const deliveryMs = l.delivery_datetime ? l.delivery_datetime.getTime() : null;
    const deliveredMs = l.delivered_at ? l.delivered_at.getTime() : null;
    const borderEtaMs = l.border_eta ? l.border_eta.getTime() : null;
    const createdMs = l.created_at ? l.created_at.getTime() : null;
    const rate = Number(l.rate || 0);

    const isTransit = l.stage !== 'Delivered' && l.stage !== 'invoiced';

    if (isTransit) {
      if (l.assigned_truck) activeAssignedTrucks.add(l.assigned_truck);
      if (l.assigned_driver) workingDriversSet.add(l.assigned_driver);
    }

    if (l.stage !== 'invoiced') {
      stageCounts[l.stage] = (stageCounts[l.stage] || 0) + 1;
    }

    if (l.stage === 'Delivered' || l.stage === 'invoiced') {
      deliveredCount++;
      if (deliveredMs && deliveryMs && deliveredMs <= deliveryMs) {
        onTimeCount++;
      }
    }

    if (isTransit && deliveryMs && deliveryMs <= sixHoursFromNowMs) {
      loads_at_risk++;
    } else if (!l.customs_cleared_at && borderEtaMs && borderEtaMs <= fourHoursFromNowMs) {
      loads_at_risk++;
    }

    if (deliveryMs && deliveryMs >= startOfThisMonthMs && deliveryMs < nowMs) {
      monthly_revenue += rate;
      monthly_profit += profitMap.get(l.id) || 0;
    }

    const pickupTorontoStr = l.pickup_datetime ? getTorontoStr(l.pickup_datetime) : "";
    const deliveryTorontoStr = l.delivery_datetime ? getTorontoStr(l.delivery_datetime) : "";

    const isToday = pickupTorontoStr === todayTorontoStr || deliveryTorontoStr === todayTorontoStr;
    if (isToday) {
      todays_loads_count++;
    }

    if (deliveryTorontoStr === todayTorontoStr) {
      if (l.currency === 'USD') revenue_today.usd += rate;
      else if (l.currency === 'CAD') revenue_today.cad += rate;
    }

    if (deliveryMs && deliveryMs >= startOfWeekMs && deliveryMs < endOfWeekMs) {
      if (l.currency === 'USD') revenue_this_week.usd += rate;
      else if (l.currency === 'CAD') revenue_this_week.cad += rate;
    }

    if (createdMs && createdMs < startOfTodayMs && (!deliveredMs || deliveredMs >= startOfTodayMs)) {
      active_loads_yesterday++;
    }

    if (deliveryTorontoStr === yesterdayTorontoStr) {
      if (l.currency === 'USD') revenue_yesterday.usd += rate;
      else if (l.currency === 'CAD') revenue_yesterday.cad += rate;
    }

    if (deliveryMs && deliveryMs >= startOfLastMonthMs && deliveryMs < endOfLastMonthMTDMs) {
      if (l.currency === 'USD') revenue_last_month_mtd.usd += rate;
      else if (l.currency === 'CAD') revenue_last_month_mtd.cad += rate;
    }

    if (deliveryMs && deliveryMs >= startOfThisMonthMs && deliveryMs < nowMs) {
      if (l.currency === 'USD') revenue_this_month_mtd.usd += rate;
      else if (l.currency === 'CAD') revenue_this_month_mtd.cad += rate;
    }

    if ((l.stage === 'Delivered' || l.stage === 'invoiced') && deliveryTorontoStr === yesterdayTorontoStr) {
      delivered_yesterday++;
    }

    if ((l.stage === 'Booked' || l.stage === 'Going to pickup') && pickupMs && pickupMs >= nowMs && pickupMs <= fortyFiveMinFromNowMs) {
      alert_pickup_soon++;
    }
    if (isTransit && deliveryMs && deliveryMs < nowMs) {
      alert_delivery_missed++;
    }
    if (l.stage === 'Manifest pending') {
      alert_manifest_pending++;
    }
    if (l.is_border_crossing && !l.customs_cleared_at && borderEtaMs && borderEtaMs <= fourHoursFromNowMs) {
      alert_customs_missing++;
    }
    if (l.stage === 'Delivered' && !invoiceNumbers.has(l.internal_load_number)) {
      alert_invoice_not_created++;
    }
    if (isTransit && l.stage !== 'Booked' && l.assigned_driver && !activeCheckInLoads.has(l.id)) {
      alertCheckInDrivers.add(l.assigned_driver);
    }
    if (isTransit && !l.assigned_trailer) {
      alert_trailer_unassigned++;
    }
    if (isTransit && !activeTripLoads.has(l.id)) {
      alert_trip_not_connected++;
    }
  }

  const loads_by_stage = Object.entries(stageCounts).map(([stage, count]) => ({ stage, count }));
  const on_time_percentage = deliveredCount === 0 ? 100 : Number(((onTimeCount / deliveredCount) * 100).toFixed(2));
  const idle_trucks = trucks.filter(t => (t.status === 'idle' || t.status === 'available') && !activeAssignedTrucks.has(t.id)).length;
  const active_trips_count = trips.filter(t => t.status !== 'Delivered' && t.status !== 'Closed').length;
  const available_drivers_count = drivers.filter(d => d.status === 'available').length;
  const available_trucks_count = trucks.filter(t => t.status === 'available').length;
  const total_active_drivers = drivers.filter(d => !['off_duty', 'resigned', 'left_company', 'terminated'].includes(d.status)).length;
  const working_drivers = workingDriversSet.size;
  const alert_checkin_gap = alertCheckInDrivers.size;

  // Compute cross border balance
  const sideStats = {
    usa: { side: "USA", pickups: 0, deliveries: 0 },
    canada: { side: "Canada", pickups: 0, deliveries: 0 }
  };

  for (const row of allActiveLoads) {
    const pCountry = detectCountry(row.pickup_city, row.pickup_address);
    const dCountry = detectCountry(row.delivery_city, row.delivery_address);
    if (!pCountry || !dCountry || pCountry === dCountry) continue;

    if (dateMatcher(row.pickup_datetime) && sideStats[pCountry]) {
      sideStats[pCountry].pickups += 1;
    }
    if (dateMatcher(row.delivery_datetime) && sideStats[dCountry]) {
      sideStats[dCountry].deliveries += 1;
    }
  }

  const crossBorderBalance = Object.values(sideStats).map((entry) => {
    const net = entry.pickups - entry.deliveries;
    let status = "Balanced";
    if (net > 0) {
      status = `${net} truck${net === 1 ? "" : "s"} short`;
    } else if (net < 0) {
      const gap = Math.abs(net);
      status = `${gap} load${gap === 1 ? "" : "s"} short`;
    }
    return {
      side: entry.side,
      deliveries: entry.deliveries,
      pickups: entry.pickups,
      net,
      status
    };
  });

  return {
    loads_by_stage,
    on_time_percentage,
    trucks_idle: idle_trucks,
    loads_at_risk,
    monthly_revenue,
    monthly_profit,
    selected_window: resolvedWindow.key,
    selected_date: resolvedWindow.date,      pickups_today_count: pickupsToday.length,
      deliveries_today_count: deliveriesToday.length,
      pickups_today: pickupsToday,
      deliveries_today: deliveriesToday,
      active_transit_count: activeTransitLoads.length,
      active_transit_loads: activeTransitLoads,
    cross_border_balance: crossBorderBalance,
    // Redesigned dashboard values
    active_trips_count,
    available_drivers_count,
    available_trucks_count,
    todays_loads_count,
    revenue_today,
    revenue_this_week,
    delayed_trips_count,
    recent_trips: recentTrips.rows,
    upcoming_pickups: upcomingPickups.rows,
    upcoming_deliveries: upcomingDeliveries.rows,
    // Upgraded comparison calculations
    active_loads_yesterday,
    revenue_yesterday,
    revenue_last_month_mtd,
    revenue_this_month_mtd,
    total_active_drivers,
    working_drivers,
    delivered_yesterday,
    pending_invoices_stats: {
      count: pending_invoices_count,
      usd: pending_invoices_usd,
      cad: pending_invoices_cad
    },
    // Alert counts
    alerts: {
      pickup_soon: alert_pickup_soon,
      delivery_missed: alert_delivery_missed,
      manifest_pending: alert_manifest_pending,
      customs_missing: alert_customs_missing,
      invoice_not_created: alert_invoice_not_created,
      checkin_gap: alert_checkin_gap,
      trailer_unassigned: alert_trailer_unassigned,
      trip_not_connected: alert_trip_not_connected
    }
  };
}

export async function getDailySchedule(dateValue) {
  const loadsRes = await query(
    `SELECT l.id,
            l.load_id,
            l.internal_load_number,
            l.broker_name,
            l.pickup_city,
            l.pickup_datetime,
            l.pickup_window_end,
            l.delivery_city,
            l.delivery_datetime,
            l.delivery_window_end,
            l.stage,
            l.border_eta,
            l.customs_cleared_at,
            l.customs_broker,
            l.pars_paps,
            l.is_reefer,
            l.is_hazmat,
            l.is_team,
            l.is_high_priority,
            l.is_border_crossing,
            d.full_name AS driver_name,
            t.unit_number AS truck_number,
            tr.trailer_number AS trailer_number     
     FROM loads l
     LEFT JOIN drivers d ON d.id = l.assigned_driver
     LEFT JOIN trucks t ON t.id = l.assigned_truck
     LEFT JOIN trailers tr ON tr.id = l.assigned_trailer
     WHERE l.pickup_datetime >= (($1::varchar || ' 00:00:00')::timestamp AT TIME ZONE 'America/Toronto')
       AND l.pickup_datetime < ((($1::varchar || ' 00:00:00')::timestamp + INTERVAL '1 day') AT TIME ZONE 'America/Toronto')
     
     UNION
     
     SELECT l.id,
            l.load_id,
            l.internal_load_number,
            l.broker_name,
            l.pickup_city,
            l.pickup_datetime,
            l.pickup_window_end,
            l.delivery_city,
            l.delivery_datetime,
            l.delivery_window_end,
            l.stage,
            l.border_eta,
            l.customs_cleared_at,
            l.customs_broker,
            l.pars_paps,
            l.is_reefer,
            l.is_hazmat,
            l.is_team,
            l.is_high_priority,
            l.is_border_crossing,
            d.full_name AS driver_name,
            t.unit_number AS truck_number,
            tr.trailer_number AS trailer_number
     FROM loads l
     LEFT JOIN drivers d ON d.id = l.assigned_driver
     LEFT JOIN trucks t ON t.id = l.assigned_truck
     LEFT JOIN trailers tr ON tr.id = l.assigned_trailer
     WHERE l.delivery_datetime >= (($1::varchar || ' 00:00:00')::timestamp AT TIME ZONE 'America/Toronto')
       AND l.delivery_datetime < ((($1::varchar || ' 00:00:00')::timestamp + INTERVAL '1 day') AT TIME ZONE 'America/Toronto')`,
    [dateValue]
  );

  return {
    loads: loadsRes.rows,
    summary: {
      total_pickups: 0,
      total_deliveries: 0,
      late_loads: 0,
      usa_active_loads: 0,
      canada_active_loads: 0
    }
  };
}



export async function ownerSummary() {
  const revenueMonthRes = await query(`
    SELECT 
      COALESCE(SUM(CASE WHEN UPPER(COALESCE(currency, 'USD')) = 'USD' THEN rate ELSE 0 END), 0)::numeric AS revenue_usd,
      COALESCE(SUM(CASE WHEN UPPER(COALESCE(currency, 'USD')) = 'CAD' THEN rate ELSE 0 END), 0)::numeric AS revenue_cad
    FROM loads
    WHERE stage IN ('Delivered', 'invoiced') 
      AND DATE_TRUNC('month', delivery_datetime) = DATE_TRUNC('month', NOW())
  `);
  const invoicesOutstandingRes = await query(`
    SELECT 
      COALESCE(SUM(COALESCE(amount_usd, 0)), 0)::numeric AS outstanding_usd,
      COALESCE(SUM(COALESCE(amount_cad, 0)), 0)::numeric AS outstanding_cad
    FROM invoices
    WHERE status != 'Paid'
  `);
  const cashExpectedRes = await query(`
    SELECT 
      COALESCE(SUM(COALESCE(amount_usd, 0)), 0)::numeric AS expected_usd,
      COALESCE(SUM(COALESCE(amount_cad, 0)), 0)::numeric AS expected_cad
    FROM invoices
    WHERE status IN ('Submitted', 'Acknowledged')
  `);
  const fleetStatsRes = await query(`
    SELECT 
      SUM(CASE WHEN status = 'available' THEN 1 ELSE 0 END)::int AS available_trucks,
      SUM(CASE WHEN status = 'maintenance' THEN 1 ELSE 0 END)::int AS maintenance_trucks
    FROM trucks
  `);
  const maintenanceRemindersRes = await query(`
    SELECT COUNT(*)::int AS count
    FROM maintenance_reminders
    WHERE is_completed = false
      AND (due_date <= CURRENT_DATE + INTERVAL '14 days' OR due_odometer IS NOT NULL)
  `);
  const topCustomersRes = await query(`
    SELECT c.id, c.name, 
      COALESCE(r.revenue_usd, 0)::numeric AS revenue_usd,
      COALESCE(r.revenue_cad, 0)::numeric AS revenue_cad
    FROM customers c
    JOIN (
      SELECT customer_id,
        SUM(CASE WHEN UPPER(COALESCE(currency, 'USD')) = 'USD' THEN rate ELSE 0 END) AS revenue_usd,
        SUM(CASE WHEN UPPER(COALESCE(currency, 'USD')) = 'CAD' THEN rate ELSE 0 END) AS revenue_cad
      FROM loads
      WHERE stage IN ('Delivered', 'invoiced') AND pickup_datetime >= DATE_TRUNC('year', NOW())
      GROUP BY customer_id
    ) r ON r.customer_id = c.id
    ORDER BY (r.revenue_usd + r.revenue_cad * 0.72) DESC
    LIMIT 5
  `);
  const revenuePerTruckRes = await query(`
    SELECT t.unit_number,
      COALESCE(SUM(CASE WHEN UPPER(COALESCE(l.currency, 'USD')) = 'USD' THEN l.rate ELSE 0 END), 0)::numeric AS revenue_usd,
      COALESCE(SUM(CASE WHEN UPPER(COALESCE(l.currency, 'USD')) = 'CAD' THEN l.rate ELSE 0 END), 0)::numeric AS revenue_cad
    FROM trucks t
    LEFT JOIN loads l ON l.assigned_truck = t.id AND l.stage IN ('Delivered', 'invoiced')
    GROUP BY t.unit_number
    ORDER BY (COALESCE(SUM(CASE WHEN UPPER(COALESCE(l.currency, 'USD')) = 'USD' THEN l.rate ELSE 0 END), 0) + COALESCE(SUM(CASE WHEN UPPER(COALESCE(l.currency, 'USD')) = 'CAD' THEN l.rate ELSE 0 END), 0) * 0.72) DESC
  `);

  return {
    revenue_month: {
      usd: Number(revenueMonthRes.rows[0]?.revenue_usd || 0),
      cad: Number(revenueMonthRes.rows[0]?.revenue_cad || 0)
    },
    invoices_outstanding: {
      usd: Number(invoicesOutstandingRes.rows[0]?.outstanding_usd || 0),
      cad: Number(invoicesOutstandingRes.rows[0]?.outstanding_cad || 0)
    },
    cash_expected: {
      usd: Number(cashExpectedRes.rows[0]?.expected_usd || 0),
      cad: Number(cashExpectedRes.rows[0]?.expected_cad || 0)
    },
    available_trucks: fleetStatsRes.rows[0]?.available_trucks || 0,
    trucks_in_maintenance: fleetStatsRes.rows[0]?.maintenance_trucks || 0,
    maintenance_due_soon: maintenanceRemindersRes.rows[0]?.count || 0,
    top_customers: topCustomersRes.rows.map(row => ({
      ...row,
      revenue_usd: Number(row.revenue_usd),
      revenue_cad: Number(row.revenue_cad)
    })),
    revenue_per_truck: revenuePerTruckRes.rows.map(row => ({
      ...row,
      revenue_usd: Number(row.revenue_usd),
      revenue_cad: Number(row.revenue_cad)
    }))
  };
}

export async function accountantSummary() {
  const missingPods = [];

  const pendingInvoicesRes = await query(`
    SELECT i.*, c.name AS customer_name
    FROM invoices i
    LEFT JOIN customers c ON c.id = i.customer_id
    WHERE i.status = 'Draft'
    ORDER BY i.created_at DESC
  `);
  const overdueInvoicesRes = await query(`
    SELECT i.*, c.name AS customer_name
    FROM invoices i
    LEFT JOIN customers c ON c.id = i.customer_id
    WHERE i.status = 'Overdue' 
       OR (i.status != 'Paid' AND i.due_date < CURRENT_DATE)
    ORDER BY i.due_date ASC
  `);
  const arSummaryRes = await query(`
    SELECT
      COALESCE(SUM(COALESCE(amount_usd, 0) - COALESCE(paid_amount_usd, 0)), 0)::numeric AS outstanding_usd,
      COALESCE(SUM(COALESCE(amount_cad, 0) - COALESCE(paid_amount_cad, 0)), 0)::numeric AS outstanding_cad,
      COALESCE(SUM(COALESCE(paid_amount_usd, 0)), 0)::numeric AS paid_usd,
      COALESCE(SUM(COALESCE(paid_amount_cad, 0)), 0)::numeric AS paid_cad
    FROM invoices
  `);
  const apAgingRes = await query(`
    SELECT bucket, COUNT(*)::int AS count,
      SUM(total_usd)::numeric AS total_usd,
      SUM(total_cad)::numeric AS total_cad
    FROM (
      SELECT
        CASE
          WHEN ap.due_date >= CURRENT_DATE THEN 'Current'
          WHEN CURRENT_DATE - ap.due_date BETWEEN 1 AND 30 THEN '1-30 Days'
          WHEN CURRENT_DATE - ap.due_date BETWEEN 31 AND 60 THEN '31-60 Days'
          WHEN CURRENT_DATE - ap.due_date BETWEEN 61 AND 90 THEN '61-90 Days'
          ELSE '90+ Days'
        END AS bucket,
        COALESCE(amount_usd,0) AS total_usd,
        COALESCE(amount_cad,0) AS total_cad
      FROM accounts_payable ap
      WHERE ap.status IN ('Pending', 'Overdue')
    ) sub
    GROUP BY bucket
    ORDER BY CASE bucket
      WHEN 'Current' THEN 0 WHEN '1-30 Days' THEN 1 WHEN '31-60 Days' THEN 2
      WHEN '61-90 Days' THEN 3 ELSE 4 END
  `);
  const apTotalRes = await query(`
    SELECT
      COALESCE(SUM(COALESCE(amount_usd,0)), 0)::numeric AS total_usd,
      COALESCE(SUM(COALESCE(amount_cad,0)), 0)::numeric AS total_cad
    FROM accounts_payable WHERE status IN ('Pending', 'Overdue')
  `);
  const recentPaymentsRes = await query(`
    SELECT p.payment_date, p.amount_usd, p.amount_cad, p.method, p.reference,
           i.internal_load_number, c.name AS customer_name
    FROM payments p
    LEFT JOIN invoices i ON i.id = p.invoice_id
    LEFT JOIN customers c ON c.id = i.customer_id
    ORDER BY p.payment_date DESC LIMIT 5
  `);
  const recentVendorPaymentsRes = await query(`
    SELECT vp.payment_date, vp.amount_usd, vp.amount_cad, vp.method, vp.reference,
           ap.vendor_name
    FROM vendor_payments vp
    LEFT JOIN accounts_payable ap ON ap.id = vp.payable_id
    ORDER BY vp.payment_date DESC LIMIT 5
  `);
  const vendorBillsRes = await query(`
    SELECT id, category, amount, date, unit_number, description, created_at, updated_at FROM expenses
    WHERE category IN ('Maintenance', 'Insurance', 'Office Expenses', 'Repairs', 'Permits', 'Other')
    ORDER BY date DESC
    LIMIT 10
  `);

  return {
    invoices_pending_submission: pendingInvoicesRes.rows.map(row => ({
      ...row,
      amount_usd: Number(row.amount_usd),
      amount_cad: Number(row.amount_cad)
    })),
    missing_pods: missingPods,
    missing_pods_count: missingPods.length,
    overdue_invoices: overdueInvoicesRes.rows.map(row => ({
      ...row,
      amount_usd: Number(row.amount_usd),
      amount_cad: Number(row.amount_cad)
    })),
    ar_summary: {
      outstanding_usd: Number(arSummaryRes.rows[0]?.outstanding_usd || 0),
      outstanding_cad: Number(arSummaryRes.rows[0]?.outstanding_cad || 0),
      paid_usd: Number(arSummaryRes.rows[0]?.paid_usd || 0),
      paid_cad: Number(arSummaryRes.rows[0]?.paid_cad || 0)
    },
    ap_aging: apAgingRes.rows.map(row => ({
      bucket: row.bucket, count: row.count,
      total_usd: Number(row.total_usd), total_cad: Number(row.total_cad)
    })),
    ap_total_outstanding: {
      usd: Number(apTotalRes.rows[0]?.total_usd || 0),
      cad: Number(apTotalRes.rows[0]?.total_cad || 0)
    },
    recent_customer_payments: recentPaymentsRes.rows.map(row => ({
      payment_date: row.payment_date, amount_usd: Number(row.amount_usd), amount_cad: Number(row.amount_cad),
      method: row.method, reference: row.reference, internal_load_number: row.internal_load_number, customer_name: row.customer_name
    })),
    recent_vendor_payments: recentVendorPaymentsRes.rows.map(row => ({
      payment_date: row.payment_date, amount_usd: Number(row.amount_usd), amount_cad: Number(row.amount_cad),
      method: row.method, reference: row.reference, vendor_name: row.vendor_name
    })),
    vendor_bills: vendorBillsRes.rows.map(row => ({
      ...row,
      amount: Number(row.amount)
    }))
  };
}



