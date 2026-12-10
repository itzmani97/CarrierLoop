import React, { useEffect, useState, useRef } from "react";
import { useParams } from "react-router-dom";
import { apiRequest } from "../api";
import { getSocket } from "../socket";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import logoImg from "../assets/logo.png";

// Style overrides for Leaflet container and markers
const mapStyles = {
  width: "100%",
  height: "100%",
  borderRadius: "12px",
  background: "#F8FAFC"
};

export default function TrackingPage() {
  const { token } = useParams();
  const [load, setLoad] = useState(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");
  
  // Geocoding coordinates state
  const [pickupCoords, setPickupCoords] = useState(null);
  const [deliveryCoords, setDeliveryCoords] = useState(null);

  const mapContainerRef = useRef(null);
  const mapInstanceRef = useRef(null);

  const truckMarkerRef = useRef(null);
  const pickupMarkerRef = useRef(null);
  const deliveryMarkerRef = useRef(null);
  const hasFitBoundsRef = useRef(false);

  async function fetchTrackingData(isManual = false) {
    if (isManual) setRefreshing(true);
    try {
      const data = await apiRequest(`/public/track/${token}`);
      setLoad(data);
    } catch (err) {
      console.error("Tracking fetch error:", err);
      setError(err.message || "Failed to load tracking information.");
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }

  // Fetch tracking data initially
  useEffect(() => {
    fetchTrackingData();
  }, [token]);

  // Set up socket listener for live coordinates
  useEffect(() => {
    const socket = getSocket();

    const handleTrackingUpdate = (update) => {
      // Check if this update matches our active token or load_id
      if (update.tracking_token === token || update.load_id === load?.load_id) {
        setLoad((prev) => {
          if (!prev) return null;
          // Append new location to location_history
          const newHistory = [...(prev.location_history || [])];
          // Check if coordinate is different
          const lastLog = newHistory[newHistory.length - 1];
          if (!lastLog || lastLog.latitude !== update.latitude || lastLog.longitude !== update.longitude) {
            newHistory.push({
              latitude: update.latitude,
              longitude: update.longitude,
              speed_mph: update.speed_mph,
              location_city: update.location_city,
              next_stop_name: update.next_stop_name,
              created_at: new Date().toISOString()
            });
          }
          return {
            ...prev,
            location_history: newHistory
          };
        });
      }
    };

    socket.on("tracking:update", handleTrackingUpdate);

    return () => {
      socket.off("tracking:update", handleTrackingUpdate);
    };
  }, [token, load]);

  // Reset map layers when token changes
  useEffect(() => {
    if (mapInstanceRef.current) {
      if (pickupMarkerRef.current) {
        pickupMarkerRef.current.remove();
        pickupMarkerRef.current = null;
      }
      if (deliveryMarkerRef.current) {
        deliveryMarkerRef.current.remove();
        deliveryMarkerRef.current = null;
      }
      if (truckMarkerRef.current) {
        truckMarkerRef.current.remove();
        truckMarkerRef.current = null;
      }

      mapInstanceRef.current.remove();
      mapInstanceRef.current = null;
    }
    setPickupCoords(null);
    setDeliveryCoords(null);
    hasFitBoundsRef.current = false;
  }, [token]);

  // Geocode pickup and delivery addresses on load change
  useEffect(() => {
    if (!load) return;
    let cancelled = false;

    const norm = (s) => s.toLowerCase().replace(/[^a-z0-9]/g, "");

    // Build exact street query without duplicating address + city, and never fall back to a bare street name
    const buildCandidates = (address, city) => {
      const cleanAddr = address ? address.trim() : "";
      const cleanCity = city ? city.trim() : "";

      let primary = "";
      if (cleanAddr && cleanCity) {
        const normAddr = norm(cleanAddr);
        const normCity = norm(cleanCity);
        if (normAddr.includes(normCity) || normCity.includes(normAddr)) {
          primary = cleanAddr.length >= cleanCity.length ? cleanAddr : cleanCity;
        } else {
          primary = `${cleanAddr}, ${cleanCity}`;
        }
      } else {
        primary = cleanAddr || cleanCity;
      }

      let fallback = "";
      if (cleanCity && (!cleanAddr || !cleanAddr.includes(",") || norm(cleanCity) !== norm(cleanAddr.split(",")[0]))) {
        fallback = cleanCity;
      } else if (cleanAddr && cleanAddr.includes(",")) {
        fallback = cleanAddr.split(",").slice(1).map((p) => p.trim()).filter(Boolean).join(", ");
      }
      if (fallback && norm(fallback) === norm(primary)) {
        fallback = "";
      }

      return { primary, fallback };
    };

    const geocodeViaNominatim = async (queryStr) => {
      const res = await fetch(
        `https://nominatim.openstreetmap.org/search?q=${encodeURIComponent(queryStr)}&format=json&limit=1`
      );
      if (!res.ok) return null;
      const data = await res.json();
      if (data && data[0]) {
        return [parseFloat(data[0].lat), parseFloat(data[0].lon)];
      }
      return null;
    };

    const geocodeStop = async (address, city) => {
      const { primary, fallback } = buildCandidates(address, city);
      if (!primary) return null;

      try {
        const params = new URLSearchParams({ q: primary });
        if (fallback) params.set("fallback", fallback);
        const data = await apiRequest(`/public/geocode?${params.toString()}`);
        if (data && Number.isFinite(data.lat) && Number.isFinite(data.lon)) {
          return [data.lat, data.lon];
        }
      } catch (err) {
        console.warn("Backend geocode unavailable, falling back to Nominatim:", err.message);
      }

      // Client-side fallback only if backend geocode could not resolve
      const direct = await geocodeViaNominatim(primary);
      if (direct) return direct;
      if (fallback) {
        return await geocodeViaNominatim(fallback);
      }
      return null;
    };

    (async () => {
      try {
        const pickup = await geocodeStop(load.pickup_address, load.pickup_city);
        if (!cancelled && pickup) setPickupCoords(pickup);
      } catch (err) {
        console.error("Geocoding pickup failed:", err);
      }

      try {
        const delivery = await geocodeStop(load.delivery_address, load.delivery_city);
        if (!cancelled && delivery) setDeliveryCoords(delivery);
      } catch (err) {
        console.error("Geocoding delivery failed:", err);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [load?.pickup_city, load?.pickup_address, load?.delivery_city, load?.delivery_address]);

  // Render & Update Leaflet Map
  useEffect(() => {
    if (!load || loading || error || !mapContainerRef.current) return;

    const history = load.location_history || [];
    const hasHistory = history.length > 0;
    const currentLoc = hasHistory ? history[history.length - 1] : null;

    // 1. Initialize Map Instance
    if (!mapInstanceRef.current) {
      const center = currentLoc 
        ? [currentLoc.latitude, currentLoc.longitude] 
        : [43.6532, -79.3832]; // Default to Toronto

      const map = L.map(mapContainerRef.current, {
        center: center,
        zoom: currentLoc ? 8 : 4,
        zoomControl: true,
        attributionControl: false
      });

      // Street Map Layer (Voyager theme with colorful roads & route shields)
      const streetLayer = L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
        maxZoom: 19,
        attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
      });

      // Satellite Layer (Esri World Imagery)
      const satelliteLayer = L.tileLayer("https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}", {
        maxZoom: 19,
        attribution: "Tiles &copy; Esri &mdash; Source: Esri"
      });

      // Add default street layer
      streetLayer.addTo(map);

      // Layer switcher configuration
      const baseMaps = {
        "Street View": streetLayer,
        "Satellite View": satelliteLayer
      };

      L.control.layers(baseMaps, null, { position: "topright" }).addTo(map);

      mapInstanceRef.current = map;
    }

    const map = mapInstanceRef.current;

    // 2. Custom Light-Themed Icons
    const pickupIcon = L.divIcon({
      html: `
        <div style="display: flex; flex-direction: column; align-items: center; justify-content: center; position: relative;">
          <!-- Map Label Tag -->
          <div style="
            background: #ffffff;
            border: 1.5px solid #10b981;
            border-radius: 6px;
            padding: 4px 8px;
            color: #172033;
            font-size: 11px;
            font-weight: 700;
            font-family: 'Outfit', -apple-system, sans-serif;
            white-space: nowrap;
            box-shadow: 0 4px 12px rgba(0,0,0,0.12);
            margin-bottom: 5px;
            text-align: center;
            line-height: 1.25;
          ">
            <div style="color: #059669; font-size: 8.5px; font-weight: 800; text-transform: uppercase; letter-spacing: 0.6px; margin-bottom: 1px;">PICKUP</div>
            <div>${load.pickup_city || "Pickup"}</div>
          </div>
          <!-- Dot Pin -->
          <div style="
            width: 14px;
            height: 14px;
            background: #10b981;
            border: 3px solid #ffffff;
            border-radius: 50%;
            box-shadow: 0 2px 6px rgba(0,0,0,0.25);
          "></div>
        </div>
      `,
      className: "custom-pickup-marker",
      iconSize: [120, 52],
      iconAnchor: [60, 52]
    });

    const deliveryIcon = L.divIcon({
      html: `
        <div style="display: flex; flex-direction: column; align-items: center; justify-content: center; position: relative;">
          <!-- Map Label Tag -->
          <div style="
            background: #ffffff;
            border: 1.5px solid #ef4444;
            border-radius: 6px;
            padding: 4px 8px;
            color: #172033;
            font-size: 11px;
            font-weight: 700;
            font-family: 'Outfit', -apple-system, sans-serif;
            white-space: nowrap;
            box-shadow: 0 4px 12px rgba(0,0,0,0.12);
            margin-bottom: 5px;
            text-align: center;
            line-height: 1.25;
          ">
            <div style="color: #dc2626; font-size: 8.5px; font-weight: 800; text-transform: uppercase; letter-spacing: 0.6px; margin-bottom: 1px;">DELIVERY</div>
            <div>${load.delivery_city || "Delivery"}</div>
          </div>
          <!-- Dot Pin -->
          <div style="
            width: 14px;
            height: 14px;
            background: #ef4444;
            border: 3px solid #ffffff;
            border-radius: 50%;
            box-shadow: 0 2px 6px rgba(0,0,0,0.25);
          "></div>
        </div>
      `,
      className: "custom-delivery-marker",
      iconSize: [120, 52],
      iconAnchor: [60, 52]
    });

    const truckIcon = L.divIcon({
      html: `
        <div style="
          display: flex;
          align-items: center;
          justify-content: center;
          width: 40px;
          height: 40px;
          background: #2563eb;
          border: 3px solid #ffffff;
          border-radius: 50%;
          box-shadow: 0 4px 14px rgba(37,99,235,0.35);
          position: relative;
        ">
          <!-- Small pointer triangle at the bottom -->
          <div style="
            position: absolute;
            bottom: -8px;
            left: 50%;
            transform: translateX(-50%);
            width: 0;
            height: 0;
            border-left: 6px solid transparent;
            border-right: 6px solid transparent;
            border-top: 6px solid #2563eb;
          "></div>
          <!-- Semi Truck SVG -->
          <svg viewBox="0 0 24 24" width="20" height="20" fill="#ffffff" style="display: block;">
            <path d="M20 8h-3V4H3c-1.1 0-2 .9-2 2v11h2c0 1.66 1.34 3 3 3s3-1.34 3-3h6c0 1.66 1.34 3 3 3s3-1.34 3-3h2v-5l-3-4zM6 18.5c-.83 0-1.5-.67-1.5-1.5s.67-1.5 1.5-1.5 1.5.67 1.5 1.5-.67 1.5-1.5 1.5zm12 0c-.83 0-1.5-.67-1.5-1.5s.67-1.5 1.5-1.5 1.5.67 1.5 1.5-.67 1.5-1.5 1.5zm1.5-6.5H17V9h2.5l1 3z"/>
          </svg>
        </div>
      `,
      className: "custom-leaflet-icon",
      iconSize: [40, 49],
      iconAnchor: [20, 49]
    });

    // 3. Draw Pickup Marker
    if (pickupCoords) {
      const pickupPopup = `
        <div style="color: #172033; font-family: 'Outfit', -apple-system, sans-serif; padding: 2px 4px; font-size: 11px; line-height: 1.4;">
          <div style="font-weight: 800; font-size: 10px; color: #059669; text-transform: uppercase; letter-spacing: 0.5px;">PICKUP</div>
          <div style="font-weight: 700;">${load.pickup_address || load.pickup_city || "Pickup Location"}</div>
        </div>
      `;
      if (pickupMarkerRef.current) {
        pickupMarkerRef.current.setLatLng(pickupCoords);
        if (pickupMarkerRef.current.getPopup()) {
          pickupMarkerRef.current.setPopupContent(pickupPopup);
        }
      } else {
        pickupMarkerRef.current = L.marker(pickupCoords, { icon: pickupIcon })
          .addTo(map)
          .bindPopup(pickupPopup, { closeButton: true });
      }
    }

    // 6. Draw Delivery Marker
    if (deliveryCoords) {
      const deliveryPopup = `
        <div style="color: #172033; font-family: 'Outfit', -apple-system, sans-serif; padding: 2px 4px; font-size: 11px; line-height: 1.4;">
          <div style="font-weight: 800; font-size: 10px; color: #dc2626; text-transform: uppercase; letter-spacing: 0.5px;">DELIVERY</div>
          <div style="font-weight: 700;">${load.delivery_address || load.delivery_city || "Delivery Location"}</div>
        </div>
      `;
      if (deliveryMarkerRef.current) {
        deliveryMarkerRef.current.setLatLng(deliveryCoords);
        if (deliveryMarkerRef.current.getPopup()) {
          deliveryMarkerRef.current.setPopupContent(deliveryPopup);
        }
      } else {
        deliveryMarkerRef.current = L.marker(deliveryCoords, { icon: deliveryIcon })
          .addTo(map)
          .bindPopup(deliveryPopup, { closeButton: true });
      }
    }

    // 7. Draw or Update Truck Marker with Popup (open on click only)
    if (currentLoc) {
      const pos = [currentLoc.latitude, currentLoc.longitude];
      
      const popupContent = `
        <div style="color: #172033; font-family: 'Outfit', -apple-system, sans-serif; padding: 4px 6px; font-size: 11px; line-height: 1.4; min-width: 140px;">
          <div style="font-weight: 800; font-size: 13px; color: #2563eb; margin-bottom: 2px; text-transform: uppercase;">🚛 TRUCK ${load.truck_number || "N/A"}</div>
          <div style="font-weight: 600; color: #475569; margin-bottom: 4px;">${formatDriverName(load.driver_name) || "Driver Assigned"}</div>
          <div style="border-top: 1px solid #E5E9EF; padding-top: 4px; display: flex; flex-direction: column; gap: 2px;">
            <div>Speed: <strong style="color: #2563eb;">${Math.round(currentLoc.speed_mph)} mph</strong></div>
          </div>
        </div>
      `;

      if (truckMarkerRef.current) {
        truckMarkerRef.current.setLatLng(pos);
        if (truckMarkerRef.current.getPopup()) {
          truckMarkerRef.current.setPopupContent(popupContent);
        } else {
          truckMarkerRef.current.bindPopup(popupContent, { closeButton: true });
        }
      } else {
        truckMarkerRef.current = L.marker(pos, { icon: truckIcon })
          .addTo(map)
          .bindPopup(popupContent, { closeButton: true });
      }
      
      // Auto pan map to truck if we haven't fit bounds yet
      if (!hasFitBoundsRef.current && !pickupCoords && !deliveryCoords) {
        map.panTo(pos);
      }
    }

    // Adjust map bounds to fit everything (pickup, delivery, and current location)
    if (!hasFitBoundsRef.current) {
      const boundsPoints = [];
      if (pickupCoords) boundsPoints.push(pickupCoords);
      if (deliveryCoords) boundsPoints.push(deliveryCoords);
      if (currentLoc) boundsPoints.push([currentLoc.latitude, currentLoc.longitude]);

      if (boundsPoints.length > 0) {
        const bounds = L.latLngBounds(boundsPoints);
        map.fitBounds(bounds, { padding: [60, 60] });

        // Check if we should lock the bounds (i.e., we got all the geocoded coordinates we expected)
        const expectingPickup = !!(load?.pickup_city || load?.pickup_address);
        const expectingDelivery = !!(load?.delivery_city || load?.delivery_address);

        const hasPickupIfExpected = !expectingPickup || pickupCoords;
        const hasDeliveryIfExpected = !expectingDelivery || deliveryCoords;

        if (hasPickupIfExpected && hasDeliveryIfExpected) {
          hasFitBoundsRef.current = true;
        }
      }
    }

  }, [load, loading, error, pickupCoords, deliveryCoords]);

  if (loading) {
    return (
      <div style={{ display: "flex", flexDirection: "column", height: "100vh", background: "#F6F8FA", color: "#172033", alignItems: "center", justifyContent: "center", fontFamily: "'Outfit', -apple-system, sans-serif" }}>
        <div style={{ border: "3px solid #E5E9EF", borderTop: "3px solid #2563eb", borderRadius: "50%", width: "42px", height: "42px", animation: "spin 0.9s linear infinite" }}></div>
        <p style={{ marginTop: "1.25rem", fontSize: "1.05rem", fontWeight: "600", color: "#172033" }}>Connecting to live tracking network...</p>
        <p style={{ margin: "0.25rem 0 0 0", fontSize: "0.85rem", color: "#687386" }}>Retrieving shipment coordinates and status</p>
        <style>{`@keyframes spin { 0% { transform: rotate(0deg); } 100% { transform: rotate(360deg); } }`}</style>
      </div>
    );
  }

  if (error || !load) {
    return (
      <div style={{ display: "flex", flexDirection: "column", height: "100vh", background: "#F6F8FA", color: "#172033", alignItems: "center", justifyContent: "center", padding: "2rem", textAlign: "center", fontFamily: "'Outfit', -apple-system, sans-serif" }}>
        <div style={{ background: "#FFFFFF", padding: "2.5rem 2rem", borderRadius: "14px", border: "1px solid #E5E9EF", boxShadow: "0 4px 20px rgba(0,0,0,0.05)", maxWidth: "460px", width: "100%", display: "flex", flexDirection: "column", alignItems: "center" }}>
          <div style={{ width: "52px", height: "52px", borderRadius: "50%", background: "#fef2f2", display: "flex", alignItems: "center", justifyContent: "center", fontSize: "1.6rem", color: "#dc2626", marginBottom: "1rem" }}>
            ⚠️
          </div>
          <h2 style={{ fontSize: "1.35rem", fontWeight: "800", color: "#172033", margin: "0 0 0.5rem 0" }}>Tracking Unavailable</h2>
          <p style={{ color: "#687386", fontSize: "0.9rem", lineHeight: "1.5", margin: "0 0 1.5rem 0" }}>
            {error || "This shipment tracking link is either expired, invalid, or has not started reporting locations yet."}
          </p>
          <button 
            onClick={() => fetchTrackingData(true)}
            style={{
              background: "#2563eb",
              color: "#FFFFFF",
              border: "none",
              padding: "0.6rem 1.4rem",
              borderRadius: "8px",
              fontWeight: "600",
              fontSize: "0.9rem",
              cursor: "pointer",
              boxShadow: "0 1px 3px rgba(37,99,235,0.2)"
            }}
          >
            Retry Connection
          </button>
        </div>
      </div>
    );
  }

  const latestLoc = load.location_history && load.location_history.length > 0
    ? load.location_history[load.location_history.length - 1]
    : null;



  function formatDriverName(fullName) {
    if (!fullName) return "";
    const parts = fullName.trim().split(/\s+/);
    if (parts.length > 1) {
      return `${parts[0]} ${parts[parts.length - 1][0]}.`;
    }
    return fullName;
  }

  const getDistanceMiles = (lat1, lon1, lat2, lon2) => {
    const R = 6371e3; // Earth radius in meters
    const phi1 = lat1 * Math.PI / 180;
    const phi2 = lat2 * Math.PI / 180;
    const deltaPhi = (lat2 - lat1) * Math.PI / 180;
    const deltaLambda = (lon2 - lon1) * Math.PI / 180;
    const a = Math.sin(deltaPhi / 2) * Math.sin(deltaPhi / 2) +
              Math.cos(phi1) * Math.cos(phi2) *
              Math.sin(deltaLambda / 2) * Math.sin(deltaLambda / 2);
    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
    const distMeters = R * c;
    return distMeters * 0.000621371;
  };

  const stage = load.stage || "Going to pickup";
  const isEnRouteToPickup = stage === "Booked" || stage === "Going to pickup" || latestLoc?.next_stop_name === "Pickup";
  const isAtPickup = stage === "at pickup";
  const isAtDelivery = stage === "At Delivery";
  const isDelivered = stage === "Delivered" || load.status === "Completed";

  const nextStopName = isEnRouteToPickup || isAtPickup 
    ? (load.pickup_city || "Pickup Location") 
    : (load.delivery_city || "Delivery Location");

  const getRemainingMiles = () => {
    if (!latestLoc) return null;
    if (isEnRouteToPickup && pickupCoords) {
      const dist = getDistanceMiles(latestLoc.latitude, latestLoc.longitude, pickupCoords[0], pickupCoords[1]);
      return Math.round(dist * 1.2);
    } else if (isAtPickup) {
      return 0;
    } else if (deliveryCoords) {
      const dist = getDistanceMiles(latestLoc.latitude, latestLoc.longitude, deliveryCoords[0], deliveryCoords[1]);
      return Math.round(dist * 1.2);
    }
    return null;
  };

  const remainingMiles = getRemainingMiles();

  // Dynamic ETA Calculation to NEXT stop
  const calculateETA = () => {
    if (isAtPickup) {
      return {
        display: "At Pickup Location",
        type: "Driver Arrived / Loading",
        targetCity: load.pickup_city || "Pickup Location"
      };
    }

    if (isDelivered) {
      return {
        display: "Delivered",
        type: "Completed",
        targetCity: load.delivery_city || "Delivery Location"
      };
    }

    if (typeof remainingMiles === "number" && remainingMiles > 0) {
      const speed = latestLoc?.speed_mph && latestLoc.speed_mph >= 25 ? latestLoc.speed_mph : 50;
      const hoursRemaining = remainingMiles / speed;
      const etaDate = new Date(Date.now() + hoursRemaining * 3600000);
      
      const isToday = etaDate.toDateString() === new Date().toDateString();
      const isTomorrow = new Date(Date.now() + 86400000).toDateString() === etaDate.toDateString();
      
      const dayPrefix = isToday ? "Today, " : isTomorrow ? "Tomorrow, " : etaDate.toLocaleDateString([], { weekday: 'short', month: 'short', day: 'numeric' }) + " · ";
      const timeStr = etaDate.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });

      return {
        display: `${dayPrefix}${timeStr}`,
        type: isEnRouteToPickup ? "Estimated Pickup (Live GPS)" : "Estimated Delivery (Live GPS)",
        targetCity: nextStopName
      };
    }

    const scheduledDate = isEnRouteToPickup ? load.pickup_datetime : load.delivery_datetime;
    if (scheduledDate) {
      const d = new Date(scheduledDate);
      const isToday = d.toDateString() === new Date().toDateString();
      const isTomorrow = new Date(Date.now() + 86400000).toDateString() === d.toDateString();
      const dayPrefix = isToday ? "Today, " : isTomorrow ? "Tomorrow, " : d.toLocaleDateString([], { weekday: 'short', month: 'short', day: 'numeric' }) + " · ";
      return {
        display: `${dayPrefix}${d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}`,
        type: isEnRouteToPickup ? "Scheduled Pickup" : "Scheduled Delivery",
        targetCity: nextStopName
      };
    }

    return null;
  };

  const etaInfo = calculateETA();

  const statusLabel = isEnRouteToPickup 
    ? "EN ROUTE TO PICKUP" 
    : isAtPickup
    ? "AT PICKUP"
    : isAtDelivery
    ? "AT DELIVERY"
    : isDelivered
    ? "DELIVERED"
    : "EN ROUTE TO DELIVERY";

  // Reusable Route Timeline component
  const RouteTimeline = () => (
    <div className="card-box timeline-section" style={{ background: "#FFFFFF", border: "1px solid #E5E9EF", borderRadius: "12px", padding: "18px", boxShadow: "0 1px 3px rgba(0,0,0,0.02)" }}>
      <div style={{ fontSize: "0.72rem", color: "#687386", textTransform: "uppercase", letterSpacing: "1px", fontWeight: "700", marginBottom: "14px" }}>
        Route Details
      </div>
      <div style={{ position: "relative", paddingLeft: "1.5rem" }}>
        {/* Subtle connecting track line */}
        <div style={{ 
          position: "absolute", 
          left: "6px", 
          top: "12px", 
          bottom: "16px", 
          width: "2px", 
          background: "linear-gradient(to bottom, #10b981, #ef4444)" 
        }}></div>

        {/* Pickup Stop */}
        <div style={{ position: "relative", marginBottom: "1.4rem" }}>
          <div style={{ 
            position: "absolute", 
            left: "-22px", 
            top: "3px", 
            width: "10px", 
            height: "10px", 
            borderRadius: "50%", 
            background: "#10b981", 
            boxShadow: "0 0 0 3px #d1fae5" 
          }}></div>
          <div style={{ display: "flex", alignItems: "center", gap: "6px" }}>
            <span style={{ fontSize: "0.68rem", color: "#059669", background: "#ecfdf5", border: "1px solid #a7f3d0", padding: "1px 5px", borderRadius: "4px", fontWeight: "700", letterSpacing: "0.5px" }}>
              PICKUP
            </span>
          </div>
          <div style={{ fontSize: "0.95rem", fontWeight: "800", color: "#172033", marginTop: "4px" }}>
            {load.pickup_city || "Pickup Location"}
          </div>
          {load.pickup_address && (
            <div style={{ fontSize: "0.78rem", color: "#687386", marginTop: "2px" }}>
              {load.pickup_address}
            </div>
          )}
          <div style={{ fontSize: "0.75rem", color: "#687386", marginTop: "4px", display: "flex", alignItems: "center", gap: "4px" }}>
            <span>📅</span>
            <span>
              {load.pickup_datetime 
                ? new Date(load.pickup_datetime).toLocaleDateString([], { month: 'short', day: 'numeric', year: 'numeric' }) + " · " + new Date(load.pickup_datetime).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }) 
                : "Schedule Pending"}
            </span>
          </div>
        </div>

        {/* Delivery Stop */}
        <div style={{ position: "relative" }}>
          <div style={{ 
            position: "absolute", 
            left: "-22px", 
            top: "3px", 
            width: "10px", 
            height: "10px", 
            borderRadius: "50%", 
            background: "#ef4444", 
            boxShadow: "0 0 0 3px #fee2e2" 
          }}></div>
          <div style={{ display: "flex", alignItems: "center", gap: "6px" }}>
            <span style={{ fontSize: "0.68rem", color: "#dc2626", background: "#fef2f2", border: "1px solid #fecaca", padding: "1px 5px", borderRadius: "4px", fontWeight: "700", letterSpacing: "0.5px" }}>
              DELIVERY
            </span>
          </div>
          <div style={{ fontSize: "0.95rem", fontWeight: "800", color: "#172033", marginTop: "4px" }}>
            {load.delivery_city || "Delivery Location"}
          </div>
          {load.delivery_address && (
            <div style={{ fontSize: "0.78rem", color: "#687386", marginTop: "2px" }}>
              {load.delivery_address}
            </div>
          )}
          <div style={{ fontSize: "0.75rem", color: "#687386", marginTop: "4px", display: "flex", alignItems: "center", gap: "4px" }}>
            <span>🏁</span>
            <span>
              {load.delivery_datetime 
                ? new Date(load.delivery_datetime).toLocaleDateString([], { month: 'short', day: 'numeric', year: 'numeric' }) + " · " + new Date(load.delivery_datetime).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }) 
                : "Schedule Pending"}
            </span>
          </div>
        </div>
      </div>
    </div>
  );

  return (
    <div className="tracking-page-root" style={{ background: "#F6F8FA", color: "#172033", fontFamily: "'Outfit', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif", minHeight: "100vh", display: "flex", flexDirection: "column" }}>
      
      {/* ─── FULL-WIDTH CLEAN WHITE HEADER ─── */}
      <header style={{
        background: "#FFFFFF",
        borderBottom: "1px solid #E5E9EF",
        padding: "0 1.5rem",
        height: "64px",
        display: "flex",
        alignItems: "center",
        justifyContent: "space-between",
        flexShrink: 0,
        zIndex: 20
      }}>
        {/* Left: Carrier Branding */}
        <div style={{ display: "flex", alignItems: "center", gap: "12px" }}>
          {load?.organization_logo_url ? (
            <img 
              src={load.organization_logo_url} 
              alt={load.organization_name || "Carrier Logo"} 
              style={{ maxHeight: "36px", maxWidth: "160px", objectFit: "contain" }} 
            />
          ) : (
            <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
              <img 
                src={logoImg} 
                alt="CarrierLoop" 
                style={{ maxHeight: "32px", width: "auto", objectFit: "contain" }} 
                onError={(e) => { e.target.style.display = 'none'; }} 
              />
              <div style={{ display: "flex", flexDirection: "column", lineHeight: 1.1 }}>
                <span style={{ fontSize: "1.1rem", fontWeight: "800", color: "#172033", letterSpacing: "-0.5px" }}>
                  CARRIER<span style={{ color: "#2563eb" }}>LOOP</span>
                </span>
                <span style={{ fontSize: "0.7rem", fontWeight: "600", color: "#687386", textTransform: "uppercase", letterSpacing: "1px" }}>
                  Freight Tracking
                </span>
              </div>
            </div>
          )}
        </div>

        {/* Right: Live GPS Status Badge & Refresh Button */}
        <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
          <div style={{
            background: "#ecfdf5",
            border: "1px solid #bbf7d0",
            borderRadius: "20px",
            padding: "4px 12px",
            display: "flex",
            alignItems: "center",
            gap: "7px"
          }}>
            <span style={{
              width: "8px",
              height: "8px",
              borderRadius: "50%",
              background: "#16a34a",
              boxShadow: "0 0 0 2px rgba(22, 163, 74, 0.2)",
              display: "inline-block",
              animation: "live-pulse 1.8s infinite ease-in-out"
            }} />
            <span style={{ fontSize: "0.75rem", fontWeight: "700", color: "#15803d", letterSpacing: "0.4px" }}>
              LIVE TRACKING
            </span>
          </div>

          <button 
            onClick={() => fetchTrackingData(true)} 
            disabled={refreshing}
            style={{
              background: "#FFFFFF",
              border: "1px solid #E5E9EF",
              borderRadius: "8px",
              width: "36px",
              height: "36px",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              cursor: refreshing ? "not-allowed" : "pointer",
              transition: "all 0.15s ease",
              color: refreshing ? "#9ca3af" : "#172033",
              boxShadow: "0 1px 2px rgba(0,0,0,0.03)"
            }}
            title="Refresh tracking data"
          >
            <span style={{ 
              fontSize: "0.95rem", 
              display: "inline-block", 
              animation: refreshing ? "spin-refresh 0.9s linear infinite" : "none" 
            }}>
              🔄
            </span>
          </button>
        </div>
      </header>

      {/* ─── MAIN CONTENT BODY ─── */}
      <div className="tracking-body-container" style={{ display: "flex", flex: 1, minHeight: 0 }}>
        
        {/* Left Information Panel */}
        <div className="tracking-info-panel custom-scroll" style={{
          width: "38%",
          minWidth: "360px",
          maxWidth: "440px",
          background: "#FFFFFF",
          borderRight: "1px solid #E5E9EF",
          padding: "1.5rem",
          display: "flex",
          flexDirection: "column",
          gap: "1rem",
          overflowY: "auto",
          boxSizing: "border-box"
        }}>
          
          {/* Card 1: Load Reference & Vehicle/Driver Info */}
          <div className="card-box load-info-card" style={{ background: "#FFFFFF", border: "1px solid #E5E9EF", borderRadius: "12px", padding: "18px", boxShadow: "0 1px 3px rgba(0,0,0,0.02)" }}>
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
              <span style={{ fontSize: "0.68rem", color: "#687386", textTransform: "uppercase", letterSpacing: "1.2px", fontWeight: "700" }}>
                {load.is_quick_track ? "Tracking Reference" : "Load Reference"}
              </span>
              {load.is_quick_track && (
                <span style={{ fontSize: "0.65rem", background: "#f1f5f9", color: "#475569", border: "1px solid #cbd5e1", padding: "1px 6px", borderRadius: "4px", fontWeight: "700" }}>
                  LIVE TRACK
                </span>
              )}
            </div>
            <h1 style={{ fontSize: "1.6rem", margin: "2px 0 10px 0", color: "#172033", fontWeight: "800", letterSpacing: "-0.5px" }}>
              {load.reference_number ? `#${load.reference_number}` : (String(load.load_id).startsWith("#") ? load.load_id : `#${load.load_id}`)}
            </h1>

            {load.commodity && (
              <div style={{ fontSize: "0.78rem", color: "#687386", marginBottom: "10px" }}>
                <strong style={{ color: "#172033" }}>Freight:</strong> {load.commodity}
              </div>
            )}
            {load.notes && (
              <div style={{ fontSize: "0.75rem", color: "#64748b", background: "#f8fafc", padding: "6px 10px", borderRadius: "6px", border: "1px solid #e2e8f0", marginBottom: "12px", lineHeight: "1.4" }}>
                📌 {load.notes}
              </div>
            )}

            <div style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              background: "#F6F8FA",
              border: "1px solid #E5E9EF",
              borderRadius: "8px",
              padding: "10px 14px"
            }}>
              <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                <span style={{ fontSize: "1.1rem" }}>🚛</span>
                <div>
                  <div style={{ fontSize: "0.85rem", fontWeight: "800", color: "#172033" }}>
                    TRUCK {load.truck_number || "N/A"}
                  </div>
                  {load.driver_name && (
                    <div style={{ fontSize: "0.75rem", color: "#687386", fontWeight: "500", marginTop: "1px" }}>
                      Driver: {formatDriverName(load.driver_name)}
                    </div>
                  )}
                </div>
              </div>

              <div style={{ fontSize: "0.7rem", fontWeight: "700", color: "#2563eb", background: "#eff6ff", border: "1px solid #dbeafe", padding: "2px 8px", borderRadius: "4px" }}>
                ASSIGNED
              </div>
            </div>
          </div>

          {/* Card 2: Current Status & Live ETA */}
          <div className="card-box status-eta-card" style={{ background: "#FFFFFF", border: "1px solid #E5E9EF", borderRadius: "12px", padding: "18px", boxShadow: "0 1px 3px rgba(0,0,0,0.02)" }}>
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
              <span style={{ fontSize: "0.68rem", color: "#687386", textTransform: "uppercase", letterSpacing: "1.2px", fontWeight: "700" }}>
                Current Status
              </span>
              <span style={{
                fontSize: "0.75rem",
                fontWeight: "700",
                color: isEnRouteToPickup ? "#0369a1" : (isAtPickup ? "#d97706" : (isAtDelivery ? "#7c3aed" : "#15803d")),
                background: isEnRouteToPickup ? "#f0f9ff" : (isAtPickup ? "#fffbeb" : (isAtDelivery ? "#f5f3ff" : "#ecfdf5")),
                border: isEnRouteToPickup ? "1px solid #bae6fd" : (isAtPickup ? "1px solid #fde68a" : (isAtDelivery ? "1px solid #ddd6fe" : "1px solid #bbf7d0")),
                padding: "3px 8px",
                borderRadius: "6px",
                letterSpacing: "0.4px"
              }}>
                ● {statusLabel}
              </span>
            </div>

            <div style={{ borderTop: "1px solid #E5E9EF", marginTop: "14px", paddingTop: "14px" }}>
              <div style={{ fontSize: "0.68rem", color: "#687386", textTransform: "uppercase", letterSpacing: "1px", fontWeight: "700" }}>
                Estimated Arrival ({isEnRouteToPickup ? "Pickup ETA" : (isAtPickup ? "Pickup Status" : "Delivery ETA")})
              </div>
              
              {etaInfo ? (
                <div style={{ marginTop: "4px" }}>
                  <div style={{ fontSize: "1.35rem", fontWeight: "800", color: "#172033", letterSpacing: "-0.5px" }}>
                    {etaInfo.display}
                  </div>
                  <div style={{ fontSize: "0.75rem", color: "#687386", marginTop: "2px" }}>
                    Arriving at {etaInfo.targetCity} · <span style={{ color: "#2563eb", fontWeight: "600" }}>{etaInfo.type}</span>
                  </div>
                </div>
              ) : (
                <div style={{ fontSize: "0.9rem", color: "#687386", marginTop: "4px" }}>
                  Calculating arrival based on transit...
                </div>
              )}
            </div>
          </div>

          {/* Card 3: Current Location & Last Update */}
          <div className="card-box location-card" style={{ background: "#FFFFFF", border: "1px solid #E5E9EF", borderRadius: "12px", padding: "16px", boxShadow: "0 1px 3px rgba(0,0,0,0.02)" }}>
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "12px" }}>
              <div>
                <span style={{ fontSize: "0.68rem", color: "#687386", textTransform: "uppercase", letterSpacing: "0.5px", fontWeight: "700" }}>
                  Current Location
                </span>
                <div style={{ fontSize: "0.95rem", fontWeight: "800", color: "#172033", marginTop: "4px", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }} title={latestLoc?.location_city || "In Transit"}>
                  {latestLoc?.location_city || "In Transit"}
                </div>
              </div>

              <div>
                <span style={{ fontSize: "0.68rem", color: "#687386", textTransform: "uppercase", letterSpacing: "0.5px", fontWeight: "700" }}>
                  Last GPS Ping
                </span>
                <div style={{ fontSize: "0.95rem", fontWeight: "800", color: "#172033", marginTop: "4px" }}>
                  {latestLoc ? new Date(latestLoc.created_at).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }) : "N/A"}
                </div>
              </div>
            </div>
          </div>

          {/* Card 4: Distance & Speed Metrics */}
          <div className="card-box metrics-card" style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "12px" }}>
            <div style={{ background: "#FFFFFF", border: "1px solid #E5E9EF", borderRadius: "12px", padding: "14px", boxShadow: "0 1px 3px rgba(0,0,0,0.02)" }}>
              <span style={{ fontSize: "0.68rem", color: "#687386", textTransform: "uppercase", letterSpacing: "0.5px", fontWeight: "700" }}>
                Distance Left
              </span>
              <div style={{ fontSize: "1.35rem", fontWeight: "800", color: "#172033", marginTop: "4px" }}>
                {remainingMiles !== null ? `${remainingMiles} mi` : "—"}
              </div>
              <div style={{ fontSize: "0.72rem", color: "#687386", marginTop: "2px" }}>
                {isEnRouteToPickup ? "To pickup location" : (isAtPickup ? "At shipper / loading" : "To final delivery")}
              </div>
            </div>

            <div style={{ background: "#FFFFFF", border: "1px solid #E5E9EF", borderRadius: "12px", padding: "14px", boxShadow: "0 1px 3px rgba(0,0,0,0.02)" }}>
              <span style={{ fontSize: "0.68rem", color: "#687386", textTransform: "uppercase", letterSpacing: "0.5px", fontWeight: "700" }}>
                Vehicle Speed
              </span>
              <div style={{ fontSize: "1.35rem", fontWeight: "800", color: "#2563eb", marginTop: "4px" }}>
                {latestLoc ? `${Math.round(latestLoc.speed_mph)} mph` : "0 mph"}
              </div>
              <div style={{ fontSize: "0.72rem", color: "#687386", marginTop: "2px" }}>
                Live radar telemetry
              </div>
            </div>
          </div>

          {/* Desktop Route Timeline (Hidden on mobile via CSS class, shown below map on mobile) */}
          <div className="desktop-timeline-wrapper">
            <RouteTimeline />
          </div>

          {/* Footer Notice */}
          <div className="footer-notice" style={{ fontSize: "0.72rem", color: "#687386", textAlign: "center", marginTop: "auto", paddingTop: "0.5rem" }}>
            🔒 Verified carrier tracking · Updates automatically every 5 minutes
          </div>

        </div>

        {/* Right Main Map Container */}
        <div className="tracking-map-area" style={{ flex: 1, position: "relative", padding: "1rem", boxSizing: "border-box", display: "flex", flexDirection: "column" }}>
          <div ref={mapContainerRef} style={mapStyles} />
        </div>

        {/* Mobile Route Timeline (Displayed on mobile below map) */}
        <div className="mobile-timeline-wrapper" style={{ padding: "0 1rem 1.5rem 1rem" }}>
          <RouteTimeline />
        </div>

      </div>

      {/* ─── COMPONENT STYLES & RESPONSIVE RULES ─── */}
      <style>{`
        @keyframes live-pulse {
          0% { transform: scale(1); opacity: 1; }
          50% { transform: scale(1.3); opacity: 0.5; }
          100% { transform: scale(1); opacity: 1; }
        }

        @keyframes spin-refresh {
          from { transform: rotate(0deg); }
          to { transform: rotate(360deg); }
        }

        /* Clean scrollbar for the info panel */
        .custom-scroll::-webkit-scrollbar {
          width: 5px;
        }
        .custom-scroll::-webkit-scrollbar-track {
          background: #F6F8FA;
        }
        .custom-scroll::-webkit-scrollbar-thumb {
          background: #E5E9EF;
          border-radius: 4px;
        }
        .custom-scroll::-webkit-scrollbar-thumb:hover {
          background: #cbd5e1;
        }

        /* Leaflet Controls & Popups light styling */
        .leaflet-control-zoom {
          border: 1px solid #E5E9EF !important;
          border-radius: 8px !important;
          overflow: hidden;
          box-shadow: 0 2px 8px rgba(0,0,0,0.06) !important;
        }
        .leaflet-control-zoom a {
          background: #FFFFFF !important;
          color: #172033 !important;
          border-bottom: 1px solid #E5E9EF !important;
        }
        .leaflet-control-zoom a:hover {
          background: #F6F8FA !important;
        }

        .leaflet-control-layers {
          background: #FFFFFF !important;
          border: 1px solid #E5E9EF !important;
          border-radius: 8px !important;
          box-shadow: 0 2px 8px rgba(0,0,0,0.06) !important;
          color: #172033 !important;
          font-family: 'Outfit', -apple-system, sans-serif !important;
          font-size: 12px !important;
          padding: 6px 10px !important;
        }

        .leaflet-popup-content-wrapper {
          background: #FFFFFF !important;
          color: #172033 !important;
          border: 1px solid #E5E9EF !important;
          border-radius: 10px !important;
          box-shadow: 0 10px 25px -5px rgba(0,0,0,0.1), 0 8px 10px -6px rgba(0,0,0,0.04) !important;
        }
        .leaflet-popup-tip {
          background: #FFFFFF !important;
          border: 1px solid #E5E9EF !important;
        }

        /* Default Desktop Visibility */
        .mobile-timeline-wrapper {
          display: none;
        }
        .desktop-timeline-wrapper {
          display: block;
        }

        /* Mobile Responsive Breakpoint (≤ 900px) */
        @media (max-width: 900px) {
          .tracking-page-root {
            height: auto !important;
            overflow-y: auto !important;
          }

          .tracking-body-container {
            display: flex !important;
            flex-direction: column !important;
            height: auto !important;
          }

          .tracking-info-panel {
            width: 100% !important;
            max-width: 100% !important;
            border-right: none !important;
            border-bottom: 1px solid #E5E9EF !important;
            padding: 1rem !important;
            height: auto !important;
            overflow-y: visible !important;
          }

          .desktop-timeline-wrapper {
            display: none !important;
          }

          .mobile-timeline-wrapper {
            display: block !important;
            order: 7 !important;
          }

          .tracking-map-area {
            height: 380px !important;
            min-height: 380px !important;
            padding: 1rem !important;
            order: 6 !important;
          }
        }
      `}</style>

    </div>
  );
}
