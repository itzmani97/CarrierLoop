import * as tripsService from "./trips.service.js";
import { emitDataUpdate, emitEntityUpdate } from "../../socket.js";
import { calculateOSRMiles } from "../../utils/mileage.js";
import { logUserAction } from "../activity/activity.service.js";
import { query } from "../../db/pool.js";
import { env } from "../../config/env.js";

// Fetch list of trips with filtering, pagination and sorting
export async function getTrips(req, res, next) {
  try {
    const filters = {
      limit: req.query.limit || 50,
      page: Number(req.query.page) || 1,
      search: req.query.search || "",
      sort: req.query.sort || "trip_number_desc",
      status: req.query.status || "all",
      driver_id: req.query.driver_id || "all",
      truck_id: req.query.truck_id || "all",
      customer_id: req.query.customer_id || "all",
      broker_name: req.query.broker_name || "all"
    };
    const result = await tripsService.getTrips(filters);
    res.json(result);
  } catch (err) {
    next(err);
  }
}

// Manually create an operational trip for a load
export async function createTrip(req, res, next) {
  try {
    const { load_id } = req.body;
    if (!load_id) {
      return res.status(400).json({ error: "Missing required field: load_id" });
    }
    const trip = await tripsService.createTripForLoad(Number(load_id));
    
    // Emit updates for real-time boards
    emitDataUpdate();
    emitEntityUpdate("TRIP", trip.id);
    emitEntityUpdate("LOAD", Number(load_id));
    
    res.status(201).json(trip);
  } catch (err) {
    next(err);
  }
}

// Fetch single trip with detailed stops, payroll, and logs
export async function getTripById(req, res, next) {
  try {
    const trip = await tripsService.getTripById(Number(req.params.id));
    if (!trip) {
      return res.status(404).json({ error: "Trip not found" });
    }
    res.json(trip);
  } catch (err) {
    next(err);
  }
}

// Update Trip details (assigned crew, status, etc.)
export async function updateTrip(req, res, next) {
  try {
    const trip = await tripsService.updateTrip(Number(req.params.id), { ...req.body, version: req.body.version }, req.user?.id);
    emitDataUpdate();
    emitEntityUpdate("TRIP", Number(req.params.id));
    res.json(trip);
  } catch (err) {
    if (err.status === 409) return res.status(409).json({ message: err.message });
    next(err);
  }
}

// ═══ STOPS CONTROLLERS ═══

export async function addStop(req, res, next) {
  try {
    const stop = await tripsService.addStop(Number(req.params.id), req.body);
    emitDataUpdate();
    emitEntityUpdate("TRIP", Number(req.params.id));
    res.status(201).json(stop);
  } catch (err) {
    next(err);
  }
}

export async function updateStop(req, res, next) {
  try {
    const stop = await tripsService.updateStop(Number(req.params.stopId), req.body);
    emitDataUpdate();
    emitEntityUpdate("TRIP", stop.trip_id);
    res.json(stop);
  } catch (err) {
    next(err);
  }
}

export async function deleteStop(req, res, next) {
  try {
    const stop = await tripsService.deleteStop(Number(req.params.stopId));

    // Fetch trip details for description
    const tripRes = await query("SELECT trip_number FROM trips WHERE id = $1", [stop.trip_id]);
    const tripNum = tripRes.rows[0]?.trip_number || "Unknown";

    await logUserAction(req, `Deleted stop from Trip: ${tripNum}`, "trip", stop.trip_id, {
      oldValue: `Stop: ${stop.type} - seq ${stop.sequence} at ${stop.city} (${stop.address || "No address"})`,
      newValue: `Stop deleted from trip. Sequence repaired.`
    });

    emitDataUpdate();
    res.json(stop);
  } catch (err) {
    next(err);
  }
}

export async function reorderStops(req, res, next) {
  try {
    const { orderedIds } = req.body;
    if (!Array.isArray(orderedIds)) {
      return res.status(400).json({ error: "orderedIds array is required" });
    }
    await tripsService.reorderStops(Number(req.params.id), orderedIds);
    emitDataUpdate();
    emitEntityUpdate("TRIP", Number(req.params.id));
    res.json({ success: true });
  } catch (err) {
    next(err);
  }
}

// ═══ EMPTY MILES CONTROLLERS ═══

export async function addEmptyMiles(req, res, next) {
  try {
    const record = await tripsService.addEmptyMiles(Number(req.params.id), req.body);
    emitDataUpdate();
    emitEntityUpdate("TRIP", Number(req.params.id));
    res.status(201).json(record);
  } catch (err) {
    next(err);
  }
}

export async function deleteEmptyMiles(req, res, next) {
  try {
    const record = await tripsService.deleteEmptyMiles(Number(req.params.id));
    emitDataUpdate();
    emitEntityUpdate("TRIP", Number(req.params.id));
    res.json(record);
  } catch (err) {
    next(err);
  }
}

// ═══ ACCESSORIALS CONTROLLERS ═══

export async function addAccessorial(req, res, next) {
  try {
    const record = await tripsService.addAccessorial(Number(req.params.id), req.body);
    emitDataUpdate();
    emitEntityUpdate("TRIP", Number(req.params.id));
    res.status(201).json(record);
  } catch (err) {
    next(err);
  }
}

export async function deleteAccessorial(req, res, next) {
  try {
    const record = await tripsService.deleteAccessorial(Number(req.params.id));
    emitDataUpdate();
    emitEntityUpdate("TRIP", Number(req.params.id));
    res.json(record);
  } catch (err) {
    next(err);
  }
}

// ═══ DEDUCTIONS CONTROLLERS ═══

export async function addDeduction(req, res, next) {
  try {
    const record = await tripsService.addDeduction(Number(req.params.id), req.body);
    emitDataUpdate();
    emitEntityUpdate("TRIP", Number(req.params.id));
    res.status(201).json(record);
  } catch (err) {
    next(err);
  }
}

export async function deleteDeduction(req, res, next) {
  try {
    const record = await tripsService.deleteDeduction(Number(req.params.id));
    emitDataUpdate();
    emitEntityUpdate("TRIP", Number(req.params.id));
    res.json(record);
  } catch (err) {
    next(err);
  }
}

// ═══ TRIP SPLIT CONTROLLER ═══

export async function splitTrip(req, res, next) {
  try {
    const tripId = Number(req.params.id);

    // Fetch trip details for the log
    const tripRes = await query("SELECT trip_number, status FROM trips WHERE id = $1", [tripId]);
    const oldTripNum = tripRes.rows[0]?.trip_number || "Unknown";
    const oldStatus = tripRes.rows[0]?.status || "Unknown";

    const result = await tripsService.splitTrip(tripId, req.body);

    // Fetch the new trip's details
    const newTripRes = await query("SELECT trip_number FROM trips WHERE id = $1", [result.newTripId]);
    const newTripNum = newTripRes.rows[0]?.trip_number || "Unknown";

    await logUserAction(req, `Split Trip: ${oldTripNum}`, "trip", tripId, {
      oldValue: `Trip: ${oldTripNum} (${oldStatus})`,
      newValue: `Split original trip. Created next leg: ${newTripNum} at split location: ${req.body.split_location || "Unknown"}`
    });

    emitDataUpdate();
    if (result?.newTripId) emitEntityUpdate("TRIP", result.newTripId);
    res.status(201).json(result);
  } catch (err) {
    next(err);
  }
}

// ═══ PAYROLL CONTROLLERS ═══

export async function getPendingPayroll(req, res, next) {
  try {
    const list = await tripsService.getPendingPayrollList();
    res.json(list);
  } catch (err) {
    next(err);
  }
}

export async function getApprovedPayroll(req, res, next) {
  try {
    const list = await tripsService.getApprovedPayrollList();
    res.json(list);
  } catch (err) {
    next(err);
  }
}

export async function approvePayroll(req, res, next) {
  try {
    const tripId = Number(req.params.id);

    // Fetch trip details
    const tripRes = await query("SELECT trip_number FROM trips WHERE id = $1", [tripId]);
    const tripNum = tripRes.rows[0]?.trip_number || "Unknown";

    const record = await tripsService.approvePayroll(tripId, req.body.version);

    await logUserAction(req, `Approved Payroll for Trip: ${tripNum}`, "trip", tripId, {
      oldValue: `Status: Pending`,
      newValue: `Status: Approved (Net payout: $${record.net_payout})`
    });

    emitDataUpdate();
    emitEntityUpdate("TRIP", tripId);
    res.json(record);
  } catch (err) {
    if (err.status === 409) return res.status(409).json({ message: err.message });
    next(err);
  }
}

export async function updatePayrollAdjustments(req, res, next) {
  try {
    const tripId = Number(req.params.id);

    // Fetch existing payroll values
    const tripRes = await query("SELECT trip_number FROM trips WHERE id = $1", [tripId]);
    const tripNum = tripRes.rows[0]?.trip_number || "Unknown";

    const oldPayrollRes = await query("SELECT loaded_miles, empty_miles, rate_per_mile, fuel_surcharge, extra_pay, deductions, net_payout FROM driver_payroll WHERE trip_id = $1", [tripId]);
    const oldPayroll = oldPayrollRes.rows[0];

    const record = await tripsService.updatePayrollAdjustments(tripId, { ...req.body, version: req.body.version });

    await logUserAction(req, `Updated Payroll Adjustments for Trip: ${tripNum}`, "trip", tripId, {
      oldValue: oldPayroll,
      newValue: {
        loaded_miles: record.adjusted_loaded_miles || record.loaded_miles,
        empty_miles: record.adjusted_empty_miles || record.empty_miles,
        rate_per_mile: record.adjusted_rate_per_mile || record.rate_per_mile,
        fuel_surcharge: record.adjusted_fuel_surcharge || record.fuel_surcharge,
        extra_pay: record.adjusted_extra_pay || record.extra_pay,
        deductions: record.adjusted_deductions || record.deductions,
        net_payout: record.net_payout
      }
    });

    emitDataUpdate();
    emitEntityUpdate("TRIP", tripId);
    res.json(record);
  } catch (err) {
    if (err.status === 409) return res.status(409).json({ message: err.message });
    next(err);
  }
}

// Calculate miles on backend to bypass CORS rate-limiting in browsers
export async function calculateMiles(req, res, next) {
  try {
    const { pickup, delivery } = req.body;
    if (!pickup || !delivery) {
      return res.status(400).json({ error: "pickup and delivery locations are required" });
    }
    const miles = await calculateOSRMiles(pickup, delivery);
    res.json({ miles });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
}

export async function recalculateMilesEndpoint(req, res, next) {
  try {
    const tripId = Number(req.params.id);
    const result = await tripsService.recalculateTripMileage(tripId);
    emitDataUpdate();
    emitEntityUpdate("TRIP", tripId);
    res.json(result);
  } catch (err) {
    next(err);
  }
}

// Manually delete an operational trip
export async function deleteTrip(req, res, next) {
  try {
    const tripId = Number(req.params.id);
    const trip = await tripsService.deleteTrip(tripId);
    
    // Emit updates for real-time boards
    emitDataUpdate();
    emitEntityUpdate("TRIP", tripId);
    if (trip?.load_id) emitEntityUpdate("LOAD", trip.load_id);
    
    res.json({ message: "Trip deleted successfully" });
  } catch (err) {
    next(err);
  }
}

export async function autocompleteAddress(req, res, next) {
  try {
    const { q } = req.query;
    if (!q || q.trim().length < 2) {
      return res.json([]);
    }

    const apiKey = env.locationIqApiKey;
    if (!apiKey) {
      return res.json([]);
    }

    const url = `https://api.locationiq.com/v1/autocomplete.php?key=${apiKey}&q=${encodeURIComponent(q)}&limit=5&dedupe=1`;
    const response = await fetch(url);
    if (!response.ok) {
      throw new Error(`LocationIQ autocomplete failed: ${response.statusText}`);
    }
    const data = await response.json();
    
    const suggestions = data.map((item) => {
      const addressObj = item.address || {};
      const city = addressObj.city || addressObj.town || addressObj.village || addressObj.county || "";
      const state = addressObj.state || addressObj.state_code || "";
      const country = addressObj.country || "";
      const cityState = [city, state, country].filter(Boolean).join(", ");
      
      return {
        id: item.place_id || String(Math.random()),
        name: item.display_place || item.display_address || "",
        address: item.display_name || "",
        city: cityState,
        lat: item.lat,
        lon: item.lon
      };
    });

    res.json(suggestions);
  } catch (err) {
    console.error("Autocomplete error:", err.message);
    res.json([]);
  }
}
