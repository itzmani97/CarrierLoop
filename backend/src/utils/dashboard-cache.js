let dashboardCache = {}; // Keyed by cacheKey
let scheduleCache = {}; // Keyed by target date

import { tenantStorage } from "../db/pool.js";

export function getCachedDashboard(windowKey, dateValue) {
  const tenantId = tenantStorage.getStore() || "global";
  const cacheKey = `${tenantId}_${windowKey}_${dateValue || ""}`;
  const cache = dashboardCache[cacheKey];
  if (cache && (Date.now() - cache.timestamp < 60000)) { // 60s TTL
    return cache.data;
  }
  return null;
}

export function setCachedDashboard(windowKey, dateValue, data) {
  const tenantId = tenantStorage.getStore() || "global";
  const cacheKey = `${tenantId}_${windowKey}_${dateValue || ""}`;
  dashboardCache[cacheKey] = {
    data,
    timestamp: Date.now()
  };
}

export function getCachedSchedule(dateValue) {
  const tenantId = tenantStorage.getStore() || "global";
  const cacheKey = `${tenantId}_${dateValue}`;
  const cache = scheduleCache[cacheKey];
  if (cache && (Date.now() - cache.timestamp < 60000)) { // 60s TTL
    return cache.data;
  }
  return null;
}

export function setCachedSchedule(dateValue, data) {
  const tenantId = tenantStorage.getStore() || "global";
  const cacheKey = `${tenantId}_${dateValue}`;
  scheduleCache[cacheKey] = {
    data,
    timestamp: Date.now()
  };
}

export function invalidateDashboardCache() {
  console.log("[CACHE] Invalidate dashboard and schedule cache due to write operation.");
  dashboardCache = {};
  scheduleCache = {};
}
