import { query } from "../../db/pool.js";
import * as loadsService from "../loads/loads.service.js";
import * as tripsService from "../trips/trips.service.js";
import * as invoicesService from "../invoices/invoices.service.js";
import * as communicationsService from "../communication/communication.service.js";
import * as dashboardService from "../dashboard/dashboard.service.js";
import * as fleetService from "../fleet/fleet.service.js";
import * as customersService from "../customers/customers.service.js";
import * as expensesService from "../expenses/expenses.service.js";
import * as maintenanceService from "../maintenance/maintenance.service.js";
import { getCachedDashboard, setCachedDashboard, getCachedSchedule, setCachedSchedule } from "../../utils/dashboard-cache.js";

// Fleet, Customers & Vendors cache: cache for 30 minutes, partitioned by tenantId to prevent leakage
import { tenantStorage } from "../../db/pool.js";

const FLEET_CACHE_TTL_MS = 30 * 60 * 1000;
const CUSTOMERS_CACHE_TTL_MS = 30 * 60 * 1000;
const VENDORS_CACHE_TTL_MS = 30 * 60 * 1000;

let fleetCaches = {}; // Key: tenantId, Value: { data, expiresAt }
let customersCaches = {}; // Key: tenantId, Value: { data, expiresAt }
let vendorsCaches = {}; // Key: tenantId, Value: { data, expiresAt }

async function getCachedFleet() {
  const tenantId = tenantStorage.getStore() || "global";
  const cache = fleetCaches[tenantId];
  if (cache && Date.now() < cache.expiresAt) {
    return cache.data;
  }
  const [trucks, trailers, drivers] = await Promise.all([
    fleetService.list("trucks"),
    fleetService.list("trailers"),
    fleetService.list("drivers")
  ]);
  const data = {
    trucks: trucks.rows || [],
    trailers: trailers.rows || [],
    drivers: drivers.rows || []
  };
  fleetCaches[tenantId] = { data, expiresAt: Date.now() + FLEET_CACHE_TTL_MS };
  return data;
}

export function invalidateFleetCache() {
  fleetCaches = {};
}

async function getCachedCustomers() {
  const tenantId = tenantStorage.getStore() || "global";
  const cache = customersCaches[tenantId];
  if (cache && Date.now() < cache.expiresAt) {
    return cache.data;
  }
  const res = await customersService.lookup();
  const data = res.rows || [];
  customersCaches[tenantId] = { data, expiresAt: Date.now() + CUSTOMERS_CACHE_TTL_MS };
  return data;
}

async function getCachedVendors() {
  const tenantId = tenantStorage.getStore() || "global";
  const cache = vendorsCaches[tenantId];
  if (cache && Date.now() < cache.expiresAt) {
    return cache.data;
  }
  const res = await maintenanceService.listVendors();
  const data = Array.isArray(res) ? res : (res.rows || []);
  vendorsCaches[tenantId] = { data, expiresAt: Date.now() + VENDORS_CACHE_TTL_MS };
  return data;
}

export function invalidateCustomersCache() {
  customersCaches = {};
}

export function invalidateVendorsCache() {
  vendorsCaches = {};
}

/**
 * Get Load Workspace Data
 */
export async function getLoadWorkspace({ loadId, sections, permissions }) {
  const tasks = [];
  const result = {};

  // 1. Overview (Load detail)
  if (sections.includes("overview")) {
    tasks.push(
      loadsService.getLoad(loadId).then((res) => {
        result.overview = res.rows[0] || null;
      })
    );
  }

  // 2. Trips associated with the load
  if (sections.includes("trips")) {
    tasks.push(
      query(
        `SELECT t.*, 
                d.full_name AS driver_name, 
                tr.unit_number AS truck_unit, 
                trl.trailer_number AS trailer_number 
         FROM trips t
         LEFT JOIN drivers d ON d.id = t.driver_id
         LEFT JOIN trucks tr ON tr.id = t.truck_id
         LEFT JOIN trailers trl ON trl.id = t.trailer_id
         WHERE t.load_id = $1 
         ORDER BY t.trip_number ASC`,
        [loadId]
      ).then((res) => {
        result.trips = res.rows || [];
      })
    );
  }

  // 3. Invoice Summary (Redacted if no invoices.view permission)
  if (sections.includes("invoice")) {
    if (permissions.canViewInvoice) {
      // Find invoice matching internal_load_number of the load
      tasks.push(
        loadsService.getLoad(loadId).then(async (loadRes) => {
          const load = loadRes.rows[0];
          if (load && load.internal_load_number) {
            const invRes = await query(
              `SELECT id, internal_load_number, broker_name, amount_usd, amount_cad, submitted_to_name, submission_target, source, status, submitted_at, due_date, customer_id, paid_amount_usd, paid_amount_cad, quickpay_fee_usd, quickpay_fee_cad, created_at, updated_at 
               FROM invoices 
               WHERE TRIM(internal_load_number) = $1`,
              [String(load.internal_load_number).trim()]
            );
            result.invoice = invRes.rows[0] || null;
          } else {
            result.invoice = null;
          }
        })
      );
    } else {
      result.invoice = null;
    }
  }

  // 4. Communications Logs
  if (sections.includes("communications")) {
    tasks.push(
      communicationsService.listLogs(loadId).then((res) => {
        result.communications = res.rows || [];
      })
    );
  }

  // 5. History Log
  if (sections.includes("history")) {
    tasks.push(
      loadsService.loadHistory(loadId).then((res) => {
        result.history = res.rows || [];
      })
    );
  }

  // Execute all requested tasks concurrently
  await Promise.all(tasks);

  // If the core overview was loaded and nothing came back, the load doesn't exist
  if (sections.includes("overview") && !result.overview) {
    return null;
  }

  return result;
}

/**
 * Get Trip Workspace Data
 */
export async function getTripWorkspace({ tripId, sections, permissions }) {
  const tasks = [];
  const result = {};

  // Fetch basic trip & load details
  let tripData = null;
  tasks.push(
    query(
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
      [tripId]
    ).then((res) => {
      tripData = res.rows[0] || null;
    })
  );

  await Promise.all(tasks); // Need tripData to proceed or fail early
  if (!tripData) return null;

  result.trip = tripData;
  const subTasks = [];

  // Stops
  if (sections.includes("stops")) {
    subTasks.push(
      query("SELECT * FROM stops WHERE trip_id = $1 ORDER BY sequence ASC", [tripId]).then((res) => {
        result.stops = res.rows || [];
      })
    );
  }

  // Empty Miles
  if (sections.includes("emptyMiles")) {
    subTasks.push(
      query("SELECT * FROM empty_miles WHERE trip_id = $1 ORDER BY id ASC", [tripId]).then((res) => {
        result.emptyMiles = res.rows || [];
      })
    );
  }

  // Accessorials
  if (sections.includes("accessorials")) {
    subTasks.push(
      query("SELECT * FROM accessorials WHERE trip_id = $1 ORDER BY id ASC", [tripId]).then((res) => {
        result.accessorials = res.rows || [];
      })
    );
  }

  // Deductions
  if (sections.includes("deductions")) {
    subTasks.push(
      query("SELECT * FROM deductions WHERE trip_id = $1 ORDER BY id ASC", [tripId]).then((res) => {
        result.deductions = res.rows || [];
      })
    );
  }

  // Payroll (Redacted if user lacks accounting.view)
  if (sections.includes("payroll")) {
    if (permissions.canViewPayroll) {
      subTasks.push(
        query("SELECT * FROM driver_payroll WHERE trip_id = $1", [tripId]).then(async (res) => {
          let payrollRow = res.rows[0] || null;
          if (tripData.driver_id && !payrollRow) {
            try {
              payrollRow = await tripsService.generatePayroll(tripId);
            } catch (err) {
              console.error(`[getTripWorkspace] Auto-payroll failed for trip ${tripId}:`, err.message);
            }
          }
          result.payroll = payrollRow;
        })
      );
    } else {
      result.payroll = null;
    }
  }

  // Timeline
  if (sections.includes("timeline")) {
    subTasks.push(
      query("SELECT * FROM trip_timeline WHERE trip_id = $1 ORDER BY created_at ASC", [tripId]).then((res) => {
        result.timeline = res.rows || [];
      })
    );
  }

  await Promise.all(subTasks);

  const responseData = {
    ...tripData
  };
  if (sections.includes("stops")) responseData.stops = result.stops;
  if (sections.includes("emptyMiles")) responseData.empty_miles_list = result.emptyMiles;
  if (sections.includes("accessorials")) responseData.accessorials = result.accessorials;
  if (sections.includes("deductions")) responseData.deductions = result.deductions;
  if (sections.includes("payroll")) responseData.payroll = result.payroll;
  if (sections.includes("timeline")) responseData.timeline = result.timeline;

  return responseData;
}

/**
 * Get Dashboard Workspace Data
 */
export async function getDashboardWorkspace({ sections, permissions, dateValue, windowKey }) {
  const tasks = [];
  const result = {};

  // 1. Dashboard summary stats
  if (sections.includes("summary")) {
    const cached = getCachedDashboard(windowKey, dateValue);
    if (cached) {
      result.summary = cached;
    } else {
      tasks.push(
        dashboardService.summary(windowKey, dateValue).then((res) => {
          result.summary = res || null;
          setCachedDashboard(windowKey, dateValue, res || null);
        })
      );
    }
  }

  // 2. Daily schedule
  if (sections.includes("dailySchedule")) {
    const cached = getCachedSchedule(dateValue || "");
    if (cached) {
      result.dailySchedule = cached;
    } else {
      tasks.push(
        dashboardService.getDailySchedule(dateValue || "").then((res) => {
          result.dailySchedule = res || null;
          setCachedSchedule(dateValue || "", res || null);
        })
      );
    }
  }

  // 3. Owner Summary (Only if permissions check passes)
  if (sections.includes("ownerSummary")) {
    if (permissions.canViewOwnerSummary) {
      tasks.push(
        dashboardService.ownerSummary().then((res) => {
          result.ownerSummary = res || null;
        })
      );
    } else {
      result.ownerSummary = null;
    }
  }

  // 4. Accountant Summary (Only if permissions check passes)
  if (sections.includes("accountantSummary")) {
    if (permissions.canViewAccountantSummary) {
      tasks.push(
        dashboardService.accountantSummary().then((res) => {
          result.accountantSummary = res || null;
        })
      );
    } else {
      result.accountantSummary = null;
    }
  }

  // 5. Fleet lists (cached for 5 min to avoid repeated Supabase queries)
  if (sections.includes("fleet")) {
    tasks.push(
      getCachedFleet().then((fleet) => {
        result.fleet = fleet;
      })
    );
  }

  // 6. Customers list
  if (sections.includes("customers")) {
    tasks.push(
      getCachedCustomers().then((customers) => {
        result.customers = customers;
      })
    );
  }

  await Promise.all(tasks);
  return result;
}

/**
 * Get Loads List Workspace Data
 */
export async function getLoadsListWorkspace({ filters, sections, permissions }) {
  const tasks = [];
  const result = {};

  if (sections.includes("loads")) {
    tasks.push(
      loadsService.listLoads(filters).then((res) => {
        result.loads = res;
      })
    );
  }

  if (sections.includes("trucks") || sections.includes("trailers") || sections.includes("drivers")) {
    if (permissions.canViewFleet) {
      const needFleet = sections.includes("trucks") || sections.includes("trailers") || sections.includes("drivers");
      if (needFleet) {
        tasks.push(
          getCachedFleet().then((fleet) => {
            if (sections.includes("trucks")) result.trucks = fleet.trucks;
            if (sections.includes("trailers")) result.trailers = fleet.trailers;
            if (sections.includes("drivers")) result.drivers = fleet.drivers;
          })
        );
      }
    } else {
      if (sections.includes("trucks")) result.trucks = [];
      if (sections.includes("trailers")) result.trailers = [];
      if (sections.includes("drivers")) result.drivers = [];
    }
  }

  if (sections.includes("customers")) {
    if (permissions.canViewInvoices) {
      tasks.push(
        getCachedCustomers().then((customers) => {
          result.customers = customers;
        })
      );
    } else {
      result.customers = [];
    }
  }

  if (sections.includes("trips")) {
    // Use default pagination (50) — never fetch ALL trips from the loads list view
    tasks.push(
      tripsService.getTrips({}).then((res) => {
        result.trips = res.rows || [];
      })
    );
  }

  await Promise.all(tasks);
  return result;
}

/**
 * Get Trips List Workspace Data
 */
export async function getTripsListWorkspace({ filters, sections, permissions }) {
  const tasks = [];
  const result = {};

  if (sections.includes("trips")) {
    tasks.push(
      tripsService.getTrips(filters).then((res) => {
        result.trips = res;
      })
    );
  }

  if (sections.includes("trucks") || sections.includes("trailers") || sections.includes("drivers")) {
    if (permissions.canViewFleet) {
      tasks.push(
        getCachedFleet().then((fleet) => {
          if (sections.includes("trucks")) result.trucks = fleet.trucks;
          if (sections.includes("trailers")) result.trailers = fleet.trailers;
          if (sections.includes("drivers")) result.drivers = fleet.drivers;
        })
      );
    } else {
      if (sections.includes("trucks")) result.trucks = [];
      if (sections.includes("trailers")) result.trailers = [];
      if (sections.includes("drivers")) result.drivers = [];
    }
  }

  if (sections.includes("customers")) {
    if (permissions.canViewInvoices) {
      tasks.push(
        getCachedCustomers().then((customers) => {
          result.customers = customers;
        })
      );
    } else {
      result.customers = [];
    }
  }

  await Promise.all(tasks);
  return result;
}

/**
 * Get Invoices Workspace Data
 */
export async function getInvoicesWorkspace({ filters, sections, permissions }) {
  const tasks = [];
  const result = {};

  if (sections.includes("invoices")) {
    if (permissions.canViewInvoices) {
      tasks.push(
        invoicesService.list(filters).then((res) => {
          result.invoices = res;
        })
      );
    } else {
      result.invoices = { rows: [], total: 0, page: 1, pages: 1 };
    }
  }

  if (sections.includes("customers")) {
    if (permissions.canViewInvoices) {
      tasks.push(
        getCachedCustomers().then((customers) => {
          result.customers = customers;
        })
      );
    } else {
      result.customers = [];
    }
  }

  if (sections.includes("arSummary")) {
    if (permissions.canViewInvoices) {
      tasks.push(
        invoicesService.getARSummary().then((res) => {
          result.arSummary = res;
        })
      );
    } else {
      result.arSummary = null;
    }
  }

  await Promise.all(tasks);
  return result;
}

/**
 * Get Fleet Workspace Data
 */
export async function getFleetWorkspace({ sections, permissions }) {
  const tasks = [];
  const result = {};

  if (sections.includes("trucks") || sections.includes("trailers") || sections.includes("drivers")) {
    if (permissions.canViewFleet) {
      tasks.push(
        getCachedFleet().then((fleet) => {
          if (sections.includes("trucks")) result.trucks = fleet.trucks;
          if (sections.includes("trailers")) result.trailers = fleet.trailers;
          if (sections.includes("drivers")) result.drivers = fleet.drivers;
        })
      );
    } else {
      if (sections.includes("trucks")) result.trucks = [];
      if (sections.includes("trailers")) result.trailers = [];
      if (sections.includes("drivers")) result.drivers = [];
    }
  }

  if (sections.includes("activeLoads")) {
    tasks.push(
      loadsService.listLoads({
        limit: 100,
        stages: [
          "Booked",
          "Going to pickup",
          "at pickup",
          "Manifest pending",
          "Entry pending",
          "in yard",
          "Going to delivery",
          "At Delivery"
        ]
      }).then((res) => {
        result.activeLoads = res.rows || [];
      })
    );
  }

  await Promise.all(tasks);
  return result;
}

/**
 * Get Maintenance Workspace Data
 */
export async function getMaintenanceWorkspace({ sections, permissions }) {
  const tasks = [];
  const result = {};

  if (sections.includes("records")) {
    if (permissions.canViewMaintenance) {
      tasks.push(
        maintenanceService.list().then((res) => {
          result.records = res.rows || [];
        })
      );
    } else {
      result.records = [];
    }
  }

  if (sections.includes("reminders")) {
    if (permissions.canViewMaintenance) {
      tasks.push(
        maintenanceService.listReminders().then((res) => {
          result.reminders = res.rows || [];
        })
      );
    } else {
      result.reminders = [];
    }
  }

  if (sections.includes("expenses")) {
    if (permissions.canViewMaintenance) {
      tasks.push(
        expensesService.list().then((res) => {
          result.expenses = res.rows || [];
        })
      );
    } else {
      result.expenses = [];
    }
  }

  if (sections.includes("trucks") || sections.includes("trailers")) {
    if (permissions.canViewFleet) {
      tasks.push(
        getCachedFleet().then((fleet) => {
          if (sections.includes("trucks")) result.trucks = fleet.trucks;
          if (sections.includes("trailers")) result.trailers = fleet.trailers;
        })
      );
    } else {
      if (sections.includes("trucks")) result.trucks = [];
      if (sections.includes("trailers")) result.trailers = [];
    }
  }

  if (sections.includes("vendors")) {
    if (permissions.canViewMaintenance) {
      tasks.push(
        getCachedVendors().then((vendors) => {
          result.vendors = vendors;
        })
      );
    } else {
      result.vendors = [];
    }
  }

  await Promise.all(tasks);
  return result;
}
