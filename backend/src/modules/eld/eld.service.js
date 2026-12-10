import { env } from "../../config/env.js";
import { query } from "../../db/pool.js";
import { getCoordinates } from "../../utils/mileage.js";
import { emitDataUpdate, emitTrackingUpdate } from "../../socket.js";

const AUTH_LOGIN_URL = "https://api-gw2.eldroadmap.com/auth-service/api/v1/user/login";
const DASHBOARDS_URL = "https://backend-gw-env2.eldroadmap.com/atcompass/ws/WSHOS.asmx/GetDashboards";

let cachedToken = null;
let tokenExpiresAt = 0;
let syncIntervalTimer = null;
let cleanupIntervalTimer = null;
const TELEMATICS_CLEANUP_INTERVAL_MS = 6 * 60 * 60 * 1000; // Run cleanup every 6 hours

let lastSyncResult = {
  lastSyncAt: null,
  success: false,
  driverCount: 0,
  drivers: [],
  error: null
};

/**
 * Clean up location string returned by ELD (e.g. "2.17 km S Oakville ON" -> "Oakville, ON")
 */
export function cleanLocationString(rawLocation) {
  if (!rawLocation || typeof rawLocation !== "string") return "";
  let clean = rawLocation.trim();
  // Strip distance and bearing prefixes (e.g. "2.17 km S ", "0.5 mi NW ")
  clean = clean.replace(/^[\d\.]+\s*(?:km|mi|miles)\s+[NESWnesw]+\s+/i, "");
  // Ensure exactly one comma and space before 2-letter state/province (e.g. "Oakville ON" or "Oakville, ON" -> "Oakville, ON")
  clean = clean.replace(/,?\s+([A-Za-z]{2})$/, ", $1");
  return clean;
}

/**
 * Authenticate with ELD Mandate / Apollo gateway and return a fresh Bearer token
 */
export async function getEldAuthToken() {
  const now = Math.floor(Date.now() / 1000);
  if (cachedToken && tokenExpiresAt > now + 300) {
    return cachedToken;
  }

  const payload = JSON.stringify({
    username: env.eldUsername,
    password: env.eldPassword
  });

  const res = await fetch(AUTH_LOGIN_URL, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "Origin": "https://prime.eldmandate.biz",
      "Referer": "https://prime.eldmandate.biz/",
      "Accept": "application/json, text/plain, */*"
    },
    body: payload
  });

  if (!res.ok) {
    const text = await res.text();
    throw new Error(`ELD Auth failed with status ${res.status}: ${text}`);
  }

  const data = await res.json();
  const token = data?.authToken;
  if (!token) {
    throw new Error("ELD Auth response did not contain an authToken.");
  }

  cachedToken = token;
  try {
    const payloadPart = token.split(".")[1];
    const decoded = JSON.parse(Buffer.from(payloadPart, "base64").toString("utf8"));
    tokenExpiresAt = decoded.exp || (now + 7200);
  } catch {
    tokenExpiresAt = now + 7200;
  }

  return cachedToken;
}

/**
 * Fetch telematics dashboards for the configured HOSClientId
 */
export async function fetchEldDashboards() {
  const token = await getEldAuthToken();
  const payload = JSON.stringify({ HOSClientId: env.eldClientId });

  const res = await fetch(DASHBOARDS_URL, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "Authorization": `Bearer ${token}`,
      "Origin": "https://prime.eldmandate.biz",
      "Referer": "https://prime.eldmandate.biz/",
      "Accept": "application/json, text/plain, */*"
    },
    body: payload
  });

  if (!res.ok) {
    if (res.status === 401) {
      cachedToken = null;
      tokenExpiresAt = 0;
    }
    const text = await res.text();
    throw new Error(`ELD GetDashboards failed with status ${res.status}: ${text}`);
  }

  const json = await res.json();
  return Array.isArray(json?.d) ? json.d : [];
}

/**
 * Sync ELD live data into TMS database (gps_pings, location_logs, WebSockets)
 */
export async function syncEldTelematics({ onlyActiveQuickTracks = true } = {}) {
  if (!env.eldEnabled) {
    return { skipped: true, reason: "ELD background pings are disabled (ELD_ENABLED is not true)" };
  }

  let activeDriverIds = null;
  if (onlyActiveQuickTracks) {
    const activeLinks = await query(
      `SELECT DISTINCT driver_id FROM quick_tracking_links WHERE status = 'Active'`
    );
    if (activeLinks.rows.length === 0) {
      stopEldSyncIntervalOnly();
      return { skipped: true, reason: "No active custom tracking links" };
    }
    activeDriverIds = new Set(activeLinks.rows.map((r) => r.driver_id));
  }

  try {
    const dashboards = await fetchEldDashboards();
    const syncedDrivers = [];

    for (const item of dashboards) {
      const driverFullName = `${item.DriverName || ""} ${item.DriverLastName || ""}`.trim();
      const rawLocation = item.LastLocation || "";
      const cleanedLocation = cleanLocationString(rawLocation);
      const timestamp = item.LastUpdateTimestamp ? new Date(item.LastUpdateTimestamp * 1000) : new Date();
      const dutyStatus = item.CurrentDutyStatus || "OFF";
      const drivingHours = item.DrivingString || "";
      const onDutyHours = item.OnDutyString || "";
      const weekHours = item.OnDutyWeekString || "";

      // Match driver in database
      const driverResult = await query(
        `SELECT id, full_name, default_truck_id, organization_id, status 
         FROM drivers 
         WHERE LOWER(TRIM(full_name)) = LOWER($1) 
            OR LOWER(TRIM(full_name)) = LOWER($2)
         LIMIT 1`,
        [driverFullName, item.DriverName]
      );

      const driver = driverResult.rows[0];
      if (activeDriverIds && (!driver || !activeDriverIds.has(driver.id))) {
        continue;
      }

      let geocoded = null;

      if (cleanedLocation) {
        geocoded = await getCoordinates(cleanedLocation);
      }

      const driverSyncData = {
        eldDriverId: item.HOSDriverId,
        eldUserName: item.HOSUserName,
        driverName: driverFullName,
        matchedDriverId: driver ? driver.id : null,
        rawLocation,
        cleanedLocation,
        coordinates: geocoded,
        dutyStatus,
        drivingHours,
        onDutyHours,
        weekHours,
        isConnected: item.IsDeviceConnected === 1,
        isGpsEnabled: item.IsGPSEnabled === 2,
        lastUpdate: timestamp
      };

      syncedDrivers.push(driverSyncData);

      if (driver && geocoded) {
        // Record into gps_pings if not already recorded recently
        const sixtySecsAgo = new Date(timestamp.getTime() - 60000);
        const recentPing = await query(
          `SELECT id FROM gps_pings 
           WHERE driver_id = $1 
             AND created_at >= $2
           LIMIT 1`,
          [driver.id, sixtySecsAgo]
        );

        if (recentPing.rows.length === 0) {
          const speedMph = dutyStatus === "D" ? (item.DrivingAmount ? 50 : 0) : 0;
          await query(
            `INSERT INTO gps_pings (driver_id, latitude, longitude, speed_mph, battery_level, location_city, organization_id, created_at)
             VALUES ($1, $2, $3, $4, 100, $5, $6, $7)`,
            [driver.id, geocoded.lat, geocoded.lon, speedMph, rawLocation, driver.organization_id, timestamp]
          );
        }

        // Find active assigned load for this driver only if a new gps_ping was recorded
        if (recentPing.rows.length === 0) {
          const activeLoadResult = await query(
            `SELECT id, load_id, tracking_token, stage, delivery_city
             FROM loads
             WHERE assigned_driver = $1
               AND stage IN ('Going to pickup', 'at pickup', 'Manifest pending', 'Entry pending', 'in yard', 'Going to delivery', 'At Delivery')
             ORDER BY updated_at DESC
             LIMIT 1`,
            [driver.id]
          );

          if (activeLoadResult.rows.length > 0) {
            const load = activeLoadResult.rows[0];

            // Emit live tracking event for public tracking links & dashboard
            emitTrackingUpdate({
              load_id: load.id,
              load_number: load.load_id,
              tracking_token: load.tracking_token,
              driver_name: driver.full_name,
              latitude: geocoded.lat,
              longitude: geocoded.lon,
              speed_mph: 0,
              location_city: rawLocation,
              battery_level: 100,
              status: dutyStatus,
              created_at: timestamp.toISOString()
            });
          }
        }
      }
    }

    lastSyncResult = {
      lastSyncAt: new Date().toISOString(),
      success: true,
      driverCount: syncedDrivers.length,
      drivers: syncedDrivers,
      error: null
    };

    // Emit broad data update so Fleet Map & TMS refresh
    emitDataUpdate();

    return lastSyncResult;
  } catch (err) {
    console.error("ELD Telematics sync error:", err.message);
    lastSyncResult = {
      lastSyncAt: new Date().toISOString(),
      success: false,
      driverCount: 0,
      drivers: [],
      error: err.message
    };
    return lastSyncResult;
  }
}

/**
 * Return in-memory cached state of the latest ELD sync
 */
export function getEldSyncStatus() {
  return lastSyncResult;
}

/**
 * Purge telemetry records older than 24 hours to prevent database bloat
 */
export async function purgeOldTelematics() {
  try {
    const resPings = await query(
      "DELETE FROM gps_pings WHERE created_at < NOW() - INTERVAL '24 hours'"
    );
    const resLogs = await query(
      "DELETE FROM location_logs WHERE created_at < NOW() - INTERVAL '24 hours'"
    );
    const pingsDeleted = resPings.rowCount || 0;
    const logsDeleted = resLogs.rowCount || 0;
    if (pingsDeleted > 0 || logsDeleted > 0) {
      console.log(
        `[Telematics Cleanup] Purged telemetry older than 24 hours: ${pingsDeleted} gps_pings, ${logsDeleted} location_logs.`
      );
    }
  } catch (err) {
    console.error("[Telematics Cleanup] Error purging old telematics:", err.message);
  }
}

function stopEldSyncIntervalOnly() {
  if (syncIntervalTimer) {
    clearInterval(syncIntervalTimer);
    syncIntervalTimer = null;
    console.log("Stopped ELD Telematics sync background job (no active tracking links).");
  }
}

/**
 * Enable or disable ELD polling dynamically based on active custom tracking links
 */
export async function refreshEldSyncTimerState() {
  if (!env.eldEnabled) {
    stopEldSyncIntervalOnly();
    return;
  }

  try {
    const res = await query(
      `SELECT 1 FROM quick_tracking_links WHERE status = 'Active' LIMIT 1`
    );
    const hasActiveLinks = res.rows.length > 0;

    if (!hasActiveLinks) {
      stopEldSyncIntervalOnly();
      return;
    }

    if (!syncIntervalTimer) {
      console.log(`Starting on-demand ELD sync (active custom tracking link detected, interval: ${env.eldSyncIntervalMs}ms)...`);
      syncEldTelematics({ onlyActiveQuickTracks: true }).catch((e) =>
        console.error("On-demand ELD sync failed:", e.message)
      );
      syncIntervalTimer = setInterval(() => {
        syncEldTelematics({ onlyActiveQuickTracks: true }).catch((e) =>
          console.error("Periodic ELD sync failed:", e.message)
        );
      }, env.eldSyncIntervalMs);
    }
  } catch (err) {
    console.error("Failed to check active custom tracking links for ELD sync:", err.message);
  }
}

/**
 * Start the background cleanup job (and on-demand ELD sync only if enabled and active links exist)
 */
export function startEldSyncCron() {
  // 1. Telematics 24-hour rolling cleanup job (runs on boot, then every 6 hours)
  if (cleanupIntervalTimer) {
    clearInterval(cleanupIntervalTimer);
  }

  purgeOldTelematics().catch((e) =>
    console.error("[Telematics Cleanup] Initial purge failed:", e.message)
  );

  cleanupIntervalTimer = setInterval(() => {
    purgeOldTelematics().catch((e) =>
      console.error("[Telematics Cleanup] Scheduled purge failed:", e.message)
    );
  }, TELEMATICS_CLEANUP_INTERVAL_MS);

  // 2. ELD API live sync job — disabled by default unless ELD_ENABLED=true AND active custom links exist
  if (!env.eldEnabled) {
    console.log("ELD Telematics background sync is disabled (on-demand custom tracking links only).");
    return;
  }

  refreshEldSyncTimerState().catch((e) =>
    console.error("Initial ELD timer state check failed:", e.message)
  );
}

/**
 * Stop background polling and cleanup jobs
 */
export function stopEldSyncCron() {
  if (syncIntervalTimer) {
    clearInterval(syncIntervalTimer);
    syncIntervalTimer = null;
    console.log("Stopped ELD Telematics sync background job.");
  }
  if (cleanupIntervalTimer) {
    clearInterval(cleanupIntervalTimer);
    cleanupIntervalTimer = null;
    console.log("Stopped telematics cleanup background job.");
  }
}

