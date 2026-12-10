// Mileage Utility - Server-side Geocoding & HGV Routing
// Mirrors the frontend implementation using Nominatim and OpenRouteService
import { query } from "../db/pool.js";
import { env } from "../config/env.js";

// Global promise chain to space Nominatim geocoding requests by at least 1.2s to prevent rate-limiting (429/403)
let nominatimQueue = Promise.resolve();

const geocodeCache = {};
const reverseGeocodeCache = {};

export function getDistanceMeters(lat1, lon1, lat2, lon2) {
  const R = 6371e3; // Earth radius in meters
  const phi1 = lat1 * Math.PI / 180;
  const phi2 = lat2 * Math.PI / 180;
  const deltaPhi = (lat2 - lat1) * Math.PI / 180;
  const deltaLambda = (lon2 - lon1) * Math.PI / 180;
  const a = Math.sin(deltaPhi / 2) * Math.sin(deltaPhi / 2) +
            Math.cos(phi1) * Math.cos(phi2) *
            Math.sin(deltaLambda / 2) * Math.sin(deltaLambda / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c; // in meters
}

async function getLocationIQCoordinates(cityString) {
  const apiKey = env.locationIqApiKey;
  if (!apiKey) return null;
  const url = `https://us1.locationiq.com/v1/search?key=${apiKey}&q=${encodeURIComponent(cityString)}&format=json&limit=1`;
  const res = await fetch(url);
  if (!res.ok) {
    throw new Error(`LocationIQ error ${res.status}: ${res.statusText}`);
  }
  const data = await res.json();
  if (data && data.length > 0) {
    return {
      lat: parseFloat(data[0].lat),
      lon: parseFloat(data[0].lon)
    };
  }
  return null;
}

async function getOpenCageCoordinates(cityString) {
  const apiKey = env.opencageApiKey;
  if (!apiKey) return null;
  const url = `https://api.opencagedata.com/geocode/v1/json?q=${encodeURIComponent(cityString)}&key=${apiKey}&limit=1`;
  const res = await fetch(url);
  if (!res.ok) {
    throw new Error(`OpenCage error ${res.status}: ${res.statusText}`);
  }
  const data = await res.json();
  if (data.results && data.results.length > 0) {
    return {
      lat: parseFloat(data.results[0].geometry.lat),
      lon: parseFloat(data.results[0].geometry.lng)
    };
  }
  return null;
}

export async function getCoordinates(cityString) {
  if (!cityString) return null;
  if (geocodeCache[cityString]) {
    return geocodeCache[cityString];
  }
  
  // Try LocationIQ first (Tier 1: 5,000-10,000 requests/day free)
  if (env.locationIqApiKey) {
    try {
      const coords = await getLocationIQCoordinates(cityString);
      if (coords) {
        geocodeCache[cityString] = coords;
        return coords;
      }
    } catch (err) {
      console.warn(`LocationIQ geocoding failed for ${cityString}:`, err.message);
    }
  }

  // Try OpenCage second (Tier 2: 2,500 requests/day free)
  if (env.opencageApiKey) {
    try {
      const coords = await getOpenCageCoordinates(cityString);
      if (coords) {
        geocodeCache[cityString] = coords;
        return coords;
      }
    } catch (err) {
      console.warn(`OpenCage geocoding failed for ${cityString}:`, err.message);
    }
  }
  
  const nextPromise = nominatimQueue.then(async () => {
    const url = `https://nominatim.openstreetmap.org/search?q=${encodeURIComponent(cityString)}&format=json&limit=1`;
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 5000);
    try {
      const res = await fetch(url, { 
        headers: { "User-Agent": "CarrierLoop/1.0" },
        signal: controller.signal
      });
      clearTimeout(timeoutId);
      if (!res.ok) {
        console.warn(`Nominatim geocoding error ${res.status}: ${res.statusText}`);
        return null;
      }
      const data = await res.json();
      if (data && data.length > 0) {
        const coords = {
          lat: parseFloat(data[0].lat),
          lon: parseFloat(data[0].lon)
        };
        geocodeCache[cityString] = coords;
        return coords;
      }
    } catch (err) {
      clearTimeout(timeoutId);
      console.error(`Geocoding error for ${cityString}:`, err.message);
    } finally {
      // Space out calls by 1.2 seconds to satisfy Nominatim rate limits
      await new Promise(r => setTimeout(r, 1200));
    }
    return null;
  });

  nominatimQueue = nextPromise;
  return nextPromise;
}

export async function reverseGeocode(lat, lon) {
  const roundedLat = parseFloat(lat).toFixed(4);
  const roundedLon = parseFloat(lon).toFixed(4);
  const cacheKey = `${roundedLat},${roundedLon}`;
  
  if (reverseGeocodeCache[cacheKey]) {
    return reverseGeocodeCache[cacheKey];
  }

  const nextPromise = nominatimQueue.then(async () => {
    const url = `https://nominatim.openstreetmap.org/reverse?lat=${lat}&lon=${lon}&format=json&accept-language=en`;
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 5000);
    try {
      const res = await fetch(url, { 
        headers: { "User-Agent": "CarrierLoop/1.0" },
        signal: controller.signal
      });
      clearTimeout(timeoutId);
      if (!res.ok) {
        console.warn(`Nominatim reverse geocoding error ${res.status}: ${res.statusText}`);
        return null;
      }
      const data = await res.json();
      if (data && data.address) {
        const addr = data.address;
        let city = addr.city || addr.town || addr.village || addr.hamlet || addr.suburb || addr.borough || addr.municipality || addr.county || "";
        
        if (city) {
          city = city
            .replace(/\s+Township$/i, "")
            .replace(/\s+Borough$/i, "")
            .replace(/\s+Town$/i, "")
            .trim();
        }

        const state = addr.state || addr.province || addr.region || "";
        
        let statePart = state;
        const iso = addr['ISO3166-2-lvl4'];
        if (iso && iso.includes('-')) {
          statePart = iso.split('-')[1];
        }
        
        let result = "";
        if (city && statePart) {
          result = `${city}, ${statePart}`;
        } else if (city) {
          result = city;
        } else if (statePart) {
          result = statePart;
        } else {
          result = addr.country || "Unknown Location";
        }
        
        reverseGeocodeCache[cacheKey] = result;
        return result;
      }
    } catch (err) {
      clearTimeout(timeoutId);
      console.error(`Reverse geocoding error for ${lat},${lon}:`, err.message);
    } finally {
      // Space out calls by 1.2 seconds to satisfy Nominatim rate limits
      await new Promise(r => setTimeout(r, 1200));
    }
    return null;
  });

  nominatimQueue = nextPromise;
  return nextPromise;
}

export async function calculateEtaToStop(currentLat, currentLon, destinationCity) {
  if (!currentLat || !currentLon || !destinationCity) return null;
  
  const destCoords = await getCoordinates(destinationCity);
  if (!destCoords) return null;
  
  // Fallback: Haversine distance * 1.2 / 50 mph
  const distMeters = getDistanceMeters(currentLat, currentLon, destCoords.lat, destCoords.lon);
  const distMiles = distMeters * 0.000621371;
  const durationHours = (distMiles * 1.2) / 50; // estimate at 50 mph average speed
  const durationMs = durationHours * 60 * 60 * 1000;
  return new Date(Date.now() + durationMs).toISOString();
}


export async function calculateOSRMiles(pickupString, deliveryString) {
  if (!pickupString || !deliveryString) return 0;

  const origin = pickupString.trim();
  const dest = deliveryString.trim();
  if (origin.toLowerCase() === dest.toLowerCase()) return 0;

  // 1. Check database cache first (both directions)
  try {
    const cached = await query(
      "SELECT miles FROM mileage_cache WHERE LOWER(origin) = $1 AND LOWER(destination) = $2",
      [origin.toLowerCase(), dest.toLowerCase()]
    );
    if (cached.rows.length > 0) {
      return Number(cached.rows[0].miles);
    }

    const reverseCached = await query(
      "SELECT miles FROM mileage_cache WHERE LOWER(origin) = $2 AND LOWER(destination) = $1",
      [origin.toLowerCase(), dest.toLowerCase()]
    );
    if (reverseCached.rows.length > 0) {
      return Number(reverseCached.rows[0].miles);
    }
  } catch (dbErr) {
    console.error("Mileage cache lookup error:", dbErr.message);
  }
  
  let pCoords = await getCoordinates(pickupString);
  if (!pCoords && pickupString.includes(",")) {
    const parts = pickupString.split(",");
    const cityFallback = parts.slice(1).join(",").trim();
    console.log(`Pickup geocode failed. Trying fallback: "${cityFallback}"`);
    pCoords = await getCoordinates(cityFallback);
  }
  if (!pCoords) {
    console.warn(`Could not find pickup location: ${pickupString}`);
    return 0;
  }
  
  let dCoords = await getCoordinates(deliveryString);
  if (!dCoords && deliveryString.includes(",")) {
    const parts = deliveryString.split(",");
    const cityFallback = parts.slice(1).join(",").trim();
    console.log(`Delivery geocode failed. Trying fallback: "${cityFallback}"`);
    dCoords = await getCoordinates(cityFallback);
  }
  if (!dCoords) {
    console.warn(`Could not find delivery location: ${deliveryString}`);
    return 0;
  }

  // Calculate miles using Haversine with a 1.2 circuity factor
  const distMeters = getDistanceMeters(pCoords.lat, pCoords.lon, dCoords.lat, dCoords.lon);
  const distMiles = distMeters * 0.000621371;
  const miles = Math.round(distMiles * 1.2);

  // 2. Save calculated mileage to database cache asynchronously
  query(
    "INSERT INTO mileage_cache (origin, destination, miles) VALUES ($1, $2, $3) ON CONFLICT (LOWER(origin), LOWER(destination)) DO NOTHING",
    [origin, dest, miles]
  ).catch(saveErr => {
    console.error("Failed to save mileage to cache:", saveErr.message);
  });

  return miles;
}
