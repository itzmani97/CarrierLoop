import { query } from "../../db/pool.js";
import crypto from "crypto";

/**
 * Generate a unique 6-digit numeric tracking token
 */
async function generateUniqueToken() {
  for (let i = 0; i < 10; i++) {
    const token = Math.floor(100000 + Math.random() * 900000).toString();
    const existing = await query("SELECT id FROM quick_tracking_links WHERE tracking_token = $1", [token]);
    if (existing.rows.length === 0) {
      return token;
    }
  }
  // Fallback to random alphanumeric if numeric collisions occur
  return crypto.randomBytes(4).toString("hex").toUpperCase();
}

const COUNTRY_LABELS = new Set(["usa", "us", "united states", "united states of america", "canada", "ca"]);
const STREET_SUFFIX_RE = /\b(st|street|ave|avenue|rd|road|way|dr|drive|blvd|boulevard|ln|lane|ct|court|pkwy|parkway|hwy|highway|cir|circle|pl|place|trl|trail|ter|terrace|cres|crescent)\b\.?$/i;
const UNIT_SEGMENT_RE = /^(suite|ste|unit|apt|bldg|building|dock|gate|floor|fl|#)\b/i;

/**
 * Derive a clean "City, State/Province" display label from a full street address
 * without grabbing the street line itself.
 */
function extractCityLabel(address) {
  if (!address) return "";
  const parts = address.split(",").map((p) => p.trim()).filter(Boolean);
  if (parts.length <= 1) return parts[0] || "";

  const firstLooksLikeStreet = /^\d/.test(parts[0]) || STREET_SUFFIX_RE.test(parts[0]);
  let cityParts = firstLooksLikeStreet ? parts.slice(1) : parts.slice();

  while (cityParts.length > 1 && UNIT_SEGMENT_RE.test(cityParts[0])) {
    cityParts = cityParts.slice(1);
  }
  if (cityParts.length > 1 && COUNTRY_LABELS.has(cityParts[cityParts.length - 1].toLowerCase())) {
    cityParts = cityParts.slice(0, -1);
  }

  return cityParts.slice(0, 2).join(", ") || parts[0];
}

/**
 * Repair legacy rows where pickup_city/delivery_city was saved as the leading street segment.
 */
function resolveCityLabel(city, address) {
  if (!address) return city || "";
  const firstSegment = address.split(",")[0].trim().toLowerCase();
  const hasComma = address.includes(",");
  if (!city || (hasComma && city.trim().toLowerCase() === firstSegment)) {
    return extractCityLabel(address);
  }
  return city;
}

function normalizeQuickTrackRow(row) {
  if (!row) return row;
  return {
    ...row,
    pickup_city: resolveCityLabel(row.pickup_city, row.pickup_address),
    delivery_city: resolveCityLabel(row.delivery_city, row.delivery_address)
  };
}

/**
 * Create a new standalone Quick Tracking link
 */
export async function createQuickTrack(payload, userId, organizationId) {
  const token = await generateUniqueToken();
  const orgId = organizationId || "de305d54-75b4-431b-adb2-eb6b9e546013";

  // Derive clean city label from address when city is empty or matches street segment
  const pickupCity = resolveCityLabel(payload.pickup_city, payload.pickup_address);
  const deliveryCity = resolveCityLabel(payload.delivery_city, payload.delivery_address);

  const stage = payload.stage || (payload.status === "Completed" ? "Delivered" : "Going to pickup");

  const result = await query(
    `INSERT INTO quick_tracking_links (
      tracking_token, reference_number, driver_id,
      pickup_address, pickup_city, pickup_datetime,
      delivery_address, delivery_city, delivery_datetime,
      commodity, notes, status, stage, organization_id, created_by
    ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15)
    RETURNING *`,
    [
      token,
      payload.reference_number || null,
      payload.driver_id,
      payload.pickup_address,
      pickupCity,
      payload.pickup_datetime || null,
      payload.delivery_address,
      deliveryCity,
      payload.delivery_datetime || null,
      payload.commodity || null,
      payload.notes || null,
      payload.status || "Active",
      stage,
      orgId,
      userId || null
    ]
  );

  return getQuickTrackById(result.rows[0].id, orgId);
}

/**
 * List all Quick Tracking links for an organization
 */
export async function listQuickTracks(organizationId, filters = {}) {
  const orgId = organizationId || "de305d54-75b4-431b-adb2-eb6b9e546013";
  const params = [orgId];
  let whereClause = "WHERE q.organization_id = $1";

  if (filters.status && filters.status !== "all") {
    params.push(filters.status);
    whereClause += ` AND q.status = $${params.length}`;
  }

  const result = await query(
    `SELECT q.*,
            d.full_name AS driver_name,
            d.phone AS driver_phone,
            d.tracker_id,
            t.unit_number AS truck_number,
            g.latitude,
            g.longitude,
            g.speed_mph,
            g.battery_level,
            g.location_city,
            g.created_at AS last_ping_time
     FROM quick_tracking_links q
     JOIN drivers d ON d.id = q.driver_id
     LEFT JOIN trucks t ON t.id = d.default_truck_id
     LEFT JOIN LATERAL (
       SELECT latitude, longitude, speed_mph, battery_level, location_city, created_at
       FROM gps_pings
       WHERE driver_id = d.id
       ORDER BY created_at DESC
       LIMIT 1
     ) g ON TRUE
     ${whereClause}
     ORDER BY q.created_at DESC`,
    params
  );

  return result.rows.map(normalizeQuickTrackRow);
}

/**
 * Get a single Quick Tracking link by ID
 */
export async function getQuickTrackById(id, organizationId) {
  const orgId = organizationId || "de305d54-75b4-431b-adb2-eb6b9e546013";
  const result = await query(
    `SELECT q.*,
            d.full_name AS driver_name,
            d.phone AS driver_phone,
            d.tracker_id,
            t.unit_number AS truck_number,
            g.latitude,
            g.longitude,
            g.speed_mph,
            g.battery_level,
            g.location_city,
            g.created_at AS last_ping_time
     FROM quick_tracking_links q
     JOIN drivers d ON d.id = q.driver_id
     LEFT JOIN trucks t ON t.id = d.default_truck_id
     LEFT JOIN LATERAL (
       SELECT latitude, longitude, speed_mph, battery_level, location_city, created_at
       FROM gps_pings
       WHERE driver_id = d.id
       ORDER BY created_at DESC
       LIMIT 1
     ) g ON TRUE
     WHERE q.id = $1 AND q.organization_id = $2`,
    [id, orgId]
  );

  return normalizeQuickTrackRow(result.rows[0] || null);
}

/**
 * Update an existing Quick Tracking link
 */
export async function updateQuickTrack(id, payload, organizationId) {
  const orgId = organizationId || "de305d54-75b4-431b-adb2-eb6b9e546013";

  const pickupCity = payload.pickup_address !== undefined
    ? resolveCityLabel(payload.pickup_city, payload.pickup_address)
    : (payload.pickup_city || "");
  const deliveryCity = payload.delivery_address !== undefined
    ? resolveCityLabel(payload.delivery_city, payload.delivery_address)
    : (payload.delivery_city || "");

  const stage = payload.stage !== undefined 
    ? payload.stage 
    : (payload.status === "Completed" ? "Delivered" : null);

  const result = await query(
    `UPDATE quick_tracking_links
     SET reference_number = COALESCE($1, reference_number),
         driver_id = COALESCE($2, driver_id),
         pickup_address = COALESCE($3, pickup_address),
         pickup_city = COALESCE($4, pickup_city),
         pickup_datetime = $5,
         delivery_address = COALESCE($6, delivery_address),
         delivery_city = COALESCE($7, delivery_city),
         delivery_datetime = $8,
         commodity = $9,
         notes = $10,
         status = COALESCE($11, status),
         stage = COALESCE($12, stage),
         updated_at = NOW()
     WHERE id = $13 AND organization_id = $14
     RETURNING id`,
    [
      payload.reference_number !== undefined ? payload.reference_number : null,
      payload.driver_id !== undefined ? payload.driver_id : null,
      payload.pickup_address !== undefined ? payload.pickup_address : null,
      pickupCity || null,
      payload.pickup_datetime !== undefined ? payload.pickup_datetime : null,
      payload.delivery_address !== undefined ? payload.delivery_address : null,
      deliveryCity || null,
      payload.delivery_datetime !== undefined ? payload.delivery_datetime : null,
      payload.commodity !== undefined ? payload.commodity : null,
      payload.notes !== undefined ? payload.notes : null,
      payload.status !== undefined ? payload.status : null,
      stage,
      id,
      orgId
    ]
  );

  if (result.rows.length === 0) {
    return null;
  }

  return getQuickTrackById(id, orgId);
}

/**
 * Delete a Quick Tracking link
 */
export async function deleteQuickTrack(id, organizationId) {
  const orgId = organizationId || "de305d54-75b4-431b-adb2-eb6b9e546013";
  const result = await query(
    `DELETE FROM quick_tracking_links
     WHERE id = $1 AND organization_id = $2
     RETURNING id`,
    [id, orgId]
  );
  return result.rows.length > 0;
}

/**
 * Resolve a Quick Tracking link by public token (View-only for public tracker)
 */
export async function getQuickTrackByToken(token) {
  const result = await query(
    `SELECT q.*,
            d.full_name AS driver_name,
            d.tracker_id,
            t.unit_number AS truck_number,
            o.name AS organization_name,
            o.logo_url AS organization_logo_url,
            o.phone AS organization_phone,
            o.email AS organization_email
     FROM quick_tracking_links q
     JOIN drivers d ON d.id = q.driver_id
     LEFT JOIN trucks t ON t.id = d.default_truck_id
     LEFT JOIN organizations o ON o.id = q.organization_id
     WHERE q.tracking_token = $1`,
    [token]
  );

  if (result.rows.length === 0) {
    return null;
  }

  const track = result.rows[0];
  const currentStage = track.stage || (track.status === "Completed" ? "Delivered" : "Going to pickup");
  const isEnRouteToPickup = currentStage === "Booked" || currentStage === "Going to pickup";
  const nextStopName = isEnRouteToPickup ? "Pickup" : "Delivery";

  // Fetch location history from gps_pings since the tracking link was created (up to 100 pings)
  const historyResult = await query(
    `SELECT latitude, longitude, speed_mph, battery_level, location_city, $3 AS next_stop_name, created_at
     FROM gps_pings
     WHERE driver_id = $1 AND created_at >= ($2::timestamptz - INTERVAL '2 hours')
     ORDER BY created_at ASC
     LIMIT 100`,
    [track.driver_id, track.created_at, nextStopName]
  );

  return {
    is_quick_track: true,
    load_id: track.reference_number || `TRK-${track.tracking_token}`,
    reference_number: track.reference_number,
    pickup_city: resolveCityLabel(track.pickup_city, track.pickup_address) || track.pickup_address,
    pickup_address: track.pickup_address,
    pickup_datetime: track.pickup_datetime,
    delivery_city: resolveCityLabel(track.delivery_city, track.delivery_address) || track.delivery_address,
    delivery_address: track.delivery_address,
    delivery_datetime: track.delivery_datetime,
    stage: currentStage,
    next_stop_name: nextStopName,
    status: track.status,
    commodity: track.commodity,
    notes: track.notes,
    tracking_token: track.tracking_token,
    truck_number: track.truck_number,
    driver_name: track.driver_name,
    organization_name: track.organization_name,
    organization_logo_url: track.organization_logo_url,
    organization_phone: track.organization_phone,
    organization_email: track.organization_email,
    check_ins: [],
    location_history: historyResult.rows
  };
}
