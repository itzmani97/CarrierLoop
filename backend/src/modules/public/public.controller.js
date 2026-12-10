import { query } from "../../db/pool.js";
import { calculateOSRMiles, getCoordinates, reverseGeocode, getDistanceMeters } from "../../utils/mileage.js";
import { emitDataUpdate, emitTrackingUpdate } from "../../socket.js";
import { getQuickTrackByToken } from "../tracking/quick-tracking.service.js";

// Keep track of the last coordinates geocoded via Nominatim for each load to prevent geocode cache chaining
const lastGeocodedCoords = {};

// 1. Shipment Tracking (Public)
export async function trackShipment(req, res, next) {
  try {
    const { id } = req.params;
    if (!id) {
      return res.status(400).json({ message: "Tracking ID is required" });
    }

    // 1. First check if it matches a standalone Quick Tracking link
    const quickTrack = await getQuickTrackByToken(id);
    if (quickTrack) {
      return res.json(quickTrack);
    }

    // 2. Search by load_id, pars_paps, internal_load_number, or tracking_token
    const loadResult = await query(
      `SELECT l.id, l.load_id, l.pickup_city, l.pickup_address, l.pickup_datetime, l.pickup_window_end, l.delivery_city, l.delivery_address, l.delivery_datetime, l.delivery_window_end, l.stage, l.border_eta, l.customs_cleared_at, l.is_border_crossing, l.pars_paps, l.tracking_token,
              t.unit_number AS truck_number,
              d.full_name AS driver_name,
              o.name AS organization_name,
              o.logo_url AS organization_logo_url,
              o.phone AS organization_phone,
              o.email AS organization_email
       FROM loads l
       LEFT JOIN trucks t ON t.id = l.assigned_truck
       LEFT JOIN drivers d ON d.id = l.assigned_driver
       LEFT JOIN organizations o ON o.id = l.organization_id
       WHERE l.load_id = $1 OR l.pars_paps = $1 OR l.internal_load_number = $1 OR l.tracking_token = $1`,
      [id]
    );

    if (loadResult.rows.length === 0) {
      return res.status(404).json({ message: "Shipment not found" });
    }

    const load = loadResult.rows[0];

    // Fetch public check-ins
    const checkinsResult = await query(
      `SELECT timestamp, location, notes
       FROM driver_check_ins
       WHERE load_id = $1
       ORDER BY timestamp DESC`,
      [load.id]
    );

    // Fetch GPS location history
    const locationHistoryResult = await query(
      `SELECT latitude, longitude, speed_mph, battery_level, location_city, next_stop_name, created_at
       FROM location_logs
       WHERE load_id = $1
       ORDER BY created_at ASC`,
      [load.id]
    );

    res.json({
      load_id: load.load_id,
      pickup_city: load.pickup_city,
      pickup_address: load.pickup_address,
      pickup_datetime: load.pickup_datetime,
      pickup_window_end: load.pickup_window_end,
      delivery_city: load.delivery_city,
      delivery_address: load.delivery_address,
      delivery_datetime: load.delivery_datetime,
      delivery_window_end: load.delivery_window_end,
      stage: load.stage,
      border_eta: load.border_eta,
      customs_cleared_at: load.customs_cleared_at,
      is_border_crossing: load.is_border_crossing,
      pars_paps: load.pars_paps,
      tracking_token: load.tracking_token,
      truck_number: load.truck_number,
      driver_name: load.driver_name,
      organization_name: load.organization_name,
      organization_logo_url: load.organization_logo_url,
      organization_phone: load.organization_phone,
      organization_email: load.organization_email,
      check_ins: checkinsResult.rows,
      location_history: locationHistoryResult.rows
    });
  } catch (err) {
    next(err);
  }
}

// 2. Mileage Estimator (Public)
export async function calculateMiles(req, res, next) {
  try {
    const { pickup, delivery } = req.body;
    if (!pickup || !delivery) {
      return res.status(400).json({ message: "Pickup and delivery locations are required" });
    }

    const miles = await calculateOSRMiles(pickup, delivery);
    res.json({ miles });
  } catch (err) {
    next(err);
  }
}

// 2b. Exact Address Geocoding (Public, used by live tracking map)
export async function geocodeAddress(req, res, next) {
  try {
    const rawQuery = typeof req.query.q === "string" ? req.query.q.trim() : "";
    const rawFallback = typeof req.query.fallback === "string" ? req.query.fallback.trim() : "";

    if (!rawQuery) {
      return res.status(400).json({ message: "Query parameter q is required" });
    }

    const candidates = [rawQuery];
    const stripped = rawQuery
      .replace(/,?\s*\b(?:suite|ste|unit|apt|bldg|building|dock|gate|floor|fl)\b\.?\s*[a-z0-9-]+/gi, "")
      .replace(/\s+#[a-z0-9-]+/gi, "")
      .replace(/,\s*,+/g, ",")
      .replace(/^[,\s]+|[,\s]+$/g, "");
    if (stripped && stripped !== rawQuery) {
      candidates.push(stripped);
    }
    if (rawFallback && rawFallback.toLowerCase() !== rawQuery.toLowerCase()) {
      candidates.push(rawFallback);
    }

    for (const candidate of candidates) {
      const coords = await getCoordinates(candidate);
      if (coords && Number.isFinite(coords.lat) && Number.isFinite(coords.lon)) {
        return res.json({ lat: coords.lat, lon: coords.lon, matched_query: candidate });
      }
    }

    res.json({ lat: null, lon: null, matched_query: null });
  } catch (err) {
    next(err);
  }
}

// 3. Submit Quote Request (Public)
export async function createQuoteRequest(req, res, next) {
  try {
    const {
      company_name,
      contact_name,
      contact_email,
      contact_phone,
      pickup_city,
      pickup_state_country,
      delivery_city,
      delivery_state_country,
      pickup_date,
      delivery_date,
      equipment_type,
      weight_lbs,
      commodity,
      is_hazmat,
      is_reefer,
      notes
    } = req.body;

    if (!company_name || !contact_name || !contact_email || !contact_phone || !pickup_city || !delivery_city || !pickup_date || !delivery_date || !equipment_type) {
      return res.status(400).json({ message: "Missing required fields for quote request" });
    }

    const result = await query(
      `INSERT INTO quote_requests (
        company_name, contact_name, contact_email, contact_phone,
        pickup_city, pickup_state_country, delivery_city, delivery_state_country,
        pickup_date, delivery_date, equipment_type, weight_lbs, commodity,
        is_hazmat, is_reefer, notes
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16)
      RETURNING *`,
      [
        company_name, contact_name, contact_email, contact_phone,
        pickup_city, pickup_state_country, delivery_city, delivery_state_country,
        pickup_date, delivery_date, equipment_type, Number(weight_lbs || 0), commodity || "General Freight",
        Boolean(is_hazmat), Boolean(is_reefer), notes || ""
      ]
    );

    emitDataUpdate();
    res.status(201).json(result.rows[0]);
  } catch (err) {
    next(err);
  }
}

// 4. Submit Driver Application (Public)
export async function createDriverApplication(req, res, next) {
  try {
    const {
      full_name,
      phone,
      email,
      experience_years,
      license_class,
      hazmat_certified,
      clean_abstract
    } = req.body;

    if (!full_name || !phone || !email || experience_years === undefined || !license_class) {
      return res.status(400).json({ message: "Missing required fields for driver application" });
    }

    const result = await query(
      `INSERT INTO driver_applications (
        full_name, phone, email, experience_years, license_class, hazmat_certified, clean_abstract
      ) VALUES ($1, $2, $3, $4, $5, $6, $7)
      RETURNING *`,
      [
        full_name, phone, email, Number(experience_years), license_class,
        Boolean(hazmat_certified), Boolean(clean_abstract)
      ]
    );

    emitDataUpdate();
    res.status(201).json(result.rows[0]);
  } catch (err) {
    next(err);
  }
}

// 5. List Quote Requests (Staff - Authenticated)
export async function listQuoteRequests(req, res, next) {
  try {
    const result = await query("SELECT * FROM quote_requests ORDER BY created_at DESC");
    res.json(result.rows);
  } catch (err) {
    next(err);
  }
}

// 6. Update Quote Request Status (Staff - Authenticated)
export async function updateQuoteStatus(req, res, next) {
  try {
    const { id } = req.params;
    const { status } = req.body;

    if (!["Pending", "Approved", "Rejected"].includes(status)) {
      return res.status(400).json({ message: "Invalid status value" });
    }

    const result = await query(
      `UPDATE quote_requests
       SET status = $1, updated_at = NOW()
       WHERE id = $2
       RETURNING *`,
      [status, id]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ message: "Quote request not found" });
    }

    emitDataUpdate();
    res.json(result.rows[0]);
  } catch (err) {
    next(err);
  }
}

// 7. List Driver Applications (Staff - Authenticated)
export async function listDriverApplications(req, res, next) {
  try {
    const result = await query("SELECT * FROM driver_applications ORDER BY created_at DESC");
    res.json(result.rows);
  } catch (err) {
    next(err);
  }
}

// 8. Update Driver Application Status (Staff - Authenticated)
export async function updateApplicationStatus(req, res, next) {
  try {
    const { id } = req.params;
    const { status } = req.body;

    if (!["Pending", "Reviewed", "Archived"].includes(status)) {
      return res.status(400).json({ message: "Invalid status value" });
    }

    const result = await query(
      `UPDATE driver_applications
       SET status = $1, updated_at = NOW()
       WHERE id = $2
       RETURNING *`,
      [status, id]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ message: "Driver application not found" });
    }

    emitDataUpdate();
    res.json(result.rows[0]);
  } catch (err) {
    next(err);
  }
}

// 9. Location Ping Receiver (Public, used by Traccar Client app)
export async function pingLocation(req, res, next) {
  try {
    const id = req.query.id || req.body.id;
    const lat = req.query.lat || req.body.lat;
    const lon = req.query.lon || req.body.lon;
    const speed = req.query.speed || req.body.speed;
    const batt = req.query.batt || req.body.batt;

    if (!id || !lat || !lon) {
      return res.status(400).json({ message: "id, lat, and lon are required parameters" });
    }

    const latitude = parseFloat(lat);
    const longitude = parseFloat(lon);
    if (isNaN(latitude) || isNaN(longitude)) {
      return res.status(400).json({ message: "Invalid latitude or longitude value" });
    }

    const battery = batt ? parseInt(batt, 10) : null;

    let driver = null;
    let organizationId = null;
    let activeQuickTracks = [];

    // 1. Check if the id matches a permanent driver tracker_id
    const driverRes = await query(
      `SELECT id, organization_id FROM drivers WHERE tracker_id = $1`,
      [id]
    );

    if (driverRes.rows.length > 0) {
      driver = driverRes.rows[0];
      organizationId = driver.organization_id;

      // Only record live pings when this driver has at least one Active custom tracking link
      const qtRes = await query(
        `SELECT tracking_token, reference_number, stage
         FROM quick_tracking_links
         WHERE driver_id = $1 AND status = 'Active'`,
        [driver.id]
      );
      activeQuickTracks = qtRes.rows;

      if (activeQuickTracks.length === 0) {
        return res.json({ status: "ignored", message: "No active custom tracking link for this driver" });
      }
    } else {
      // 2. Check if the id directly matches an active custom tracking link token
      const tokenQtRes = await query(
        `SELECT driver_id, organization_id, tracking_token, reference_number, stage
         FROM quick_tracking_links
         WHERE tracking_token = $1 AND status = 'Active'`,
        [id]
      );

      if (tokenQtRes.rows.length > 0) {
        const qt = tokenQtRes.rows[0];
        driver = { id: qt.driver_id, organization_id: qt.organization_id };
        organizationId = qt.organization_id;
        activeQuickTracks = [qt];
      }
    }

    // Record ping and broadcast updates for active custom tracking links
    if (driver && activeQuickTracks.length > 0) {
      const speedKnots = parseFloat(speed || 0);
      let rawSpeedMph = isNaN(speedKnots) ? 0 : parseFloat((speedKnots * 1.15078).toFixed(2));
      if (rawSpeedMph < 5) rawSpeedMph = 0;

      await query(
        `INSERT INTO gps_pings (driver_id, latitude, longitude, speed_mph, battery_level, organization_id)
         VALUES ($1, $2, $3, $4, $5, $6)`,
        [
          driver.id,
          latitude,
          longitude,
          rawSpeedMph,
          isNaN(battery) ? null : battery,
          organizationId || 'de305d54-75b4-431b-adb2-eb6b9e546013'
        ]
      );

      try {
        for (const qt of activeQuickTracks) {
          const currentStage = qt.stage || "Going to pickup";
          const isEnRouteToPickup = currentStage === "Booked" || currentStage === "Going to pickup";
          const nextStop = isEnRouteToPickup ? "Pickup" : "Delivery";

          emitTrackingUpdate({
            tracking_token: qt.tracking_token,
            load_id: qt.reference_number || `TRK-${qt.tracking_token}`,
            latitude,
            longitude,
            speed_mph: rawSpeedMph,
            location_city: null,
            next_stop_name: nextStop,
            stage: currentStage
          });
        }
      } catch (e) {
        console.error("Failed to emit quick tracking update:", e);
      }

      return res.json({ status: "success", message: "Location ping recorded for active custom tracking link" });
    }

    // 3. Explicit legacy load tracking_token fallback (only when id matches a load token directly)
    let activeLoad = null;
    const loadResult = await query(
      `SELECT id, load_id, stage, tracking_token, pickup_city, delivery_city
       FROM loads
       WHERE tracking_token = $1`,
      [id]
    );
    if (loadResult.rows.length > 0) {
      const load = loadResult.rows[0];
      if (['Going to pickup', 'at pickup', 'Manifest pending', 'Entry pending', 'in yard', 'Going to delivery', 'At Delivery'].includes(load.stage)) {
        activeLoad = load;
      }
    }

    if (!activeLoad) {
      return res.json({ status: "ignored", message: "No active custom tracking link found" });
    }

    // If an explicit legacy load token is active, record to legacy location_logs
    if (activeLoad) {
      const cacheKey = `load_${activeLoad.id}`;

      // Fetch the last location log for this load to check distance
      const lastLogResult = await query(
        `SELECT latitude, longitude, location_city FROM location_logs WHERE load_id = $1 ORDER BY created_at DESC LIMIT 1`,
        [activeLoad.id]
      );
      const lastLog = lastLogResult.rows[0];

      const speedKnots = parseFloat(speed || 0);
      let speedMph = isNaN(speedKnots) ? 0 : parseFloat((speedKnots * 1.15078).toFixed(2));
      let locationCity = null;

      if (lastLog) {
        const distanceMeters = getDistanceMeters(
          parseFloat(lastLog.latitude),
          parseFloat(lastLog.longitude),
          latitude,
          longitude
        );

        // If we moved less than 30 meters, we are stationary
        if (distanceMeters < 30) {
          speedMph = 0;
        }
      }

      // Force speed to 0 if under 5 mph
      if (speedMph < 5) {
        speedMph = 0;
      }

      // Bootstrap the geocoding cache from the database on startup if empty
      if (!lastGeocodedCoords[cacheKey] && lastLog && lastLog.location_city) {
        lastGeocodedCoords[cacheKey] = {
          lat: parseFloat(lastLog.latitude),
          lon: parseFloat(lastLog.longitude),
          city: lastLog.location_city
        };
      }

      // Check if we can reuse the last geocoded coordinates to prevent rate limits without chaining
      const lastGeocoded = lastGeocodedCoords[cacheKey];
      if (lastGeocoded && lastGeocoded.city) {
        const dist = getDistanceMeters(
          lastGeocoded.lat,
          lastGeocoded.lon,
          latitude,
          longitude
        );
        if (dist < 4828) { // 3 miles (4828 meters)
          locationCity = lastGeocoded.city;
        }
      }

      // Resolve city name if not reuse-cached
      if (!locationCity) {
        locationCity = await reverseGeocode(latitude, longitude);
        if (locationCity) {
          // Cache the coordinates where this city was resolved
          lastGeocodedCoords[cacheKey] = {
            lat: latitude,
            lon: longitude,
            city: locationCity
          };
        }
      }

      // Determine next stop
      let nextStopName = "Delivery";

      if (activeLoad.stage === "Booked" || activeLoad.stage === "Going to pickup") {
        nextStopName = "Pickup";
      }

      // Log coordinates to legacy location_logs for customer-facing tracking maps
      await query(
        `INSERT INTO location_logs (load_id, latitude, longitude, speed_mph, battery_level, location_city, next_stop_name)
         VALUES ($1, $2, $3, $4, $5, $6, $7)`,
        [
          activeLoad.id,
          latitude,
          longitude,
          speedMph,
          isNaN(battery) ? null : battery,
          locationCity,
          nextStopName
        ]
      );

      // Emit live web socket update to update tracking page in real-time
      emitTrackingUpdate({
        load_id: activeLoad.load_id,
        tracking_token: activeLoad.tracking_token,
        latitude,
          longitude,
          speed_mph: speedMph,
          location_city: locationCity,
          next_stop_name: nextStopName
      });
    }

    res.json({ status: "success", message: "Location ping recorded successfully" });
  } catch (err) {
    next(err);
  }
}
