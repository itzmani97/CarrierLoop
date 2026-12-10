import React, { useEffect, useState, useRef } from "react";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import { getSocket } from "../socket";
import { apiRequest } from "../api";
import { useAppContext } from "../context/AppContext";
import QuickTrackingManager from "../components/QuickTrackingManager";

// Style overrides for Leaflet container and markers in FleetMapPage
const mapStyleOverride = `
  .fleet-leaflet-container {
    width: 100%;
    height: 100%;
    border-radius: var(--radius-lg);
    box-shadow: 0 4px 20px rgba(0,0,0,0.06);
    background: var(--bg);
  }
  .custom-fleet-icon {
    background: transparent !important;
    border: none !important;
  }
  .fleet-popup-content-wrapper {
    background: #0d111b !important;
    color: #ffffff !important;
    border: 1px solid rgba(255, 255, 255, 0.1) !important;
    border-radius: 12px !important;
    font-family: 'Outfit', sans-serif !important;
    padding: 6px !important;
  }
  .fleet-popup-tip {
    background: #0d111b !important;
    border: 1px solid rgba(255, 255, 255, 0.1) !important;
  }
`;

export default function FleetMapPage() {
  const { token } = useAppContext();
  const [drivers, setDrivers] = useState([]);
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [selectedDriverId, setSelectedDriverId] = useState(null);
  const [activeView, setActiveView] = useState("map"); // "map" or "tracking-links"

  const mapContainerRef = useRef(null);
  const mapInstanceRef = useRef(null);
  const markersRef = useRef({});

  // Ensure map tiles redraw properly when switching back from tracking links
  useEffect(() => {
    if (activeView === "map" && mapInstanceRef.current) {
      setTimeout(() => {
        mapInstanceRef.current?.invalidateSize();
      }, 150);
    }
  }, [activeView]);

  // Fetch driver locations
  const fetchLocations = async () => {
    try {
      const data = await apiRequest("/fleet/locations", { method: "GET" }, token);
      setDrivers(data || []);
    } catch (err) {
      console.error("Failed to fetch fleet locations:", err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (activeView !== "map") return;

    fetchLocations();

    // Set up polling fallback (30s) only while Fleet Map tab is active
    const interval = setInterval(fetchLocations, 30000);

    // Set up real-time socket updates
    const socket = getSocket();
    const handleTrackingUpdate = () => {
      fetchLocations();
    };

    socket.on("tracking:update", handleTrackingUpdate);
    socket.on("data:update", handleTrackingUpdate); // Fallback for dispatcher updates

    return () => {
      clearInterval(interval);
      socket.off("tracking:update", handleTrackingUpdate);
      socket.off("data:update", handleTrackingUpdate);
    };
  }, [token, activeView]);

  // Leaflet map initialization
  useEffect(() => {
    if (loading || !mapContainerRef.current) return;

    if (!mapInstanceRef.current) {
      // Default center: Center of US/Mexico cross border area
      const center = [31.5, -99.5];
      const map = L.map(mapContainerRef.current, {
        center: center,
        zoom: 5,
        zoomControl: true,
        attributionControl: false
      });

      const streetLayer = L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
        maxZoom: 19,
        attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
      });

      const satelliteLayer = L.tileLayer("https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}", {
        maxZoom: 19,
        attribution: "Tiles &copy; Esri &mdash; Source: Esri"
      });

      streetLayer.addTo(map);

      const baseMaps = {
        "Street View": streetLayer,
        "Satellite View": satelliteLayer
      };

      L.control.layers(baseMaps, null, { position: "topright" }).addTo(map);
      mapInstanceRef.current = map;
    }

    const map = mapInstanceRef.current;

    // Clear existing markers that are no longer in our drivers list
    const currentMarkerIds = Object.keys(markersRef.current);
    const apiDriverIds = drivers
      .filter(d => d.latitude && d.longitude)
      .map(d => String(d.driver_id));

    currentMarkerIds.forEach(id => {
      if (!apiDriverIds.includes(id)) {
        map.removeLayer(markersRef.current[id]);
        delete markersRef.current[id];
      }
    });

    // Plot markers
    drivers.forEach(d => {
      if (!d.latitude || !d.longitude) return;

      const markerId = String(d.driver_id);
      const isSelected = selectedDriverId === d.driver_id;
      const lat = parseFloat(d.latitude);
      const lon = parseFloat(d.longitude);

      // Determine marker color based on activity status
      // Active = Green (#10b981), Idle = Orange (#f59e0b), Off Duty = Gray (#6b7280)
      let color = "#10b981";
      let statusLabel = "Active";

      if (d.driver_status === "off_duty") {
        color = "#6b7280";
        statusLabel = "Off Duty";
      } else if (!d.active_load_number) {
        color = "#f59e0b";
        statusLabel = "Idle (Unassigned)";
      } else {
        statusLabel = `Active (Load: ${d.active_load_number})`;
      }

      // Update color highlight if selected in list
      const ringBorder = isSelected ? `border: 3px solid #4f46e5; transform: scale(1.15); z-index: 1000;` : `border: 2.5px solid #ffffff;`;

      const customIcon = L.divIcon({
        html: `
          <div style="display: flex; flex-direction: column; align-items: center; justify-content: center; position: relative;">
            <div style="
              background: ${color};
              width: 14px;
              height: 14px;
              border-radius: 50%;
              box-shadow: 0 2px 8px rgba(0,0,0,0.3);
              ${ringBorder}
            "></div>
            <!-- Arrow tip showing direction if available -->
            ${d.course ? `<div style="
              width: 0;
              height: 0;
              border-left: 5px solid transparent;
              border-right: 5px solid transparent;
              border-bottom: 8px solid ${color};
              transform: rotate(${d.course}deg);
              margin-top: -3px;
            "></div>` : ""}
          </div>
        `,
        className: "custom-fleet-icon",
        iconSize: [24, 24],
        iconAnchor: [12, 12]
      });

      const popupHtml = `
        <div style="min-width: 220px; font-family: 'Outfit', sans-serif;">
          <h4 style="margin: 0 0 4px 0; font-size: 14px; font-weight: 700; color: #fff;">👤 ${d.driver_name}</h4>
          <p style="margin: 0 0 8px 0; font-size: 11px; color: #94a3b8; font-weight: 500;">🚛 Unit: ${d.truck_number || "Unassigned"}</p>
          
          <div style="display: flex; flex-direction: column; gap: 4px; border-top: 1px solid rgba(255,255,255,0.1); padding-top: 6px; font-size: 12px; color: #e2e8f0;">
            <div><strong>Status:</strong> <span style="color: ${color}; font-weight: 600;">${statusLabel}</span></div>
            ${d.eld_duty_status ? `
              <div style="background: rgba(39, 174, 96, 0.15); border: 1px solid rgba(39, 174, 96, 0.3); border-radius: 6px; padding: 4px 6px; margin-top: 2px;">
                <div style="color: #2ecc71; font-weight: 700; font-size: 11px;">⏱️ ELD: ${d.eld_duty_status === 'D' ? 'DRIVING' : d.eld_duty_status === 'ON' ? 'ON DUTY' : d.eld_duty_status}</div>
                ${d.eld_driving_hours ? `<div style="font-size: 11px; color: #a7f3d0;">Drive Clock: <strong>${d.eld_driving_hours}</strong></div>` : ""}
                ${d.eld_onduty_hours ? `<div style="font-size: 10px; color: #94a3b8;">Shift Clock: ${d.eld_onduty_hours}</div>` : ""}
              </div>
            ` : ""}
            ${d.active_load_number ? `
              <div><strong>Load Stage:</strong> ${d.active_load_stage}</div>
              <div><strong>Route:</strong> ${d.pickup_city || "-"} ➔ ${d.delivery_city || "-"}</div>
            ` : ""}
            <div style="margin-top: 4px; display: flex; justify-content: space-between; font-size: 11px; color: #94a3b8;">
              <span>Speed: ${Math.round(parseFloat(d.speed_mph || 0))} mph</span>
              ${d.battery_level ? `<span>🔋 ${d.battery_level}%</span>` : ""}
            </div>
            <div style="font-size: 10px; color: #64748b; margin-top: 2px;">
              Last Ping: ${d.last_ping_time ? new Date(d.last_ping_time).toLocaleTimeString() : "N/A"}
            </div>
          </div>
        </div>
      `;

      if (markersRef.current[markerId]) {
        // Update existing marker position, icon, and popup
        const marker = markersRef.current[markerId];
        marker.setLatLng([lat, lon]);
        marker.setIcon(customIcon);
        marker.setPopupContent(popupHtml);
      } else {
        // Create new marker
        const marker = L.marker([lat, lon], { icon: customIcon });
        marker.bindPopup(popupHtml, {
          className: "fleet-popup-content-wrapper",
          closeButton: false,
          offset: [0, -4]
        });
        marker.on("click", () => {
          setSelectedDriverId(d.driver_id);
        });
        marker.addTo(map);
        markersRef.current[markerId] = marker;
      }
    });

  }, [drivers, loading, selectedDriverId]);

  // Center map on selected driver
  const handleSelectDriver = (driver) => {
    setSelectedDriverId(driver.driver_id);
    if (driver.latitude && driver.longitude && mapInstanceRef.current) {
      mapInstanceRef.current.setView([parseFloat(driver.latitude), parseFloat(driver.longitude)], 10, {
        animate: true,
        duration: 0.8
      });
      const marker = markersRef.current[String(driver.driver_id)];
      if (marker) {
        marker.openPopup();
      }
    }
  };

  const filteredDrivers = drivers.filter(d => 
    d.driver_name.toLowerCase().includes(search.toLowerCase()) ||
    (d.truck_number && d.truck_number.toLowerCase().includes(search.toLowerCase())) ||
    (d.active_load_number && d.active_load_number.toLowerCase().includes(search.toLowerCase()))
  );

  return (
    <div style={{ display: "flex", flexDirection: "column", height: "calc(100vh - 105px)", gap: "0.75rem", position: "relative" }}>
      <style>{mapStyleOverride}</style>

      {/* View Switcher Header Bar */}
      <div style={{
        display: "flex",
        alignItems: "center",
        justifyContent: "space-between",
        flexWrap: "wrap",
        gap: "0.75rem",
        background: "var(--panel)",
        border: "1px solid var(--border)",
        borderRadius: "var(--radius-md)",
        padding: "0.5rem 0.85rem",
        flexShrink: 0
      }}>
        <div style={{ display: "flex", gap: "0.5rem" }}>
          <button
            onClick={() => setActiveView("map")}
            style={{
              background: activeView === "map" ? "var(--clr-primary)" : "transparent",
              color: activeView === "map" ? "#ffffff" : "var(--ink)",
              border: "none",
              borderRadius: "6px",
              padding: "0.45rem 1rem",
              fontSize: "0.85rem",
              fontWeight: 700,
              cursor: "pointer",
              display: "flex",
              alignItems: "center",
              gap: "6px",
              boxShadow: activeView === "map" ? "0 2px 6px rgba(37,99,235,0.25)" : "none"
            }}
          >
            <span>🗺️</span>
            <span>Fleet Live Map</span>
          </button>

          <button
            onClick={() => setActiveView("tracking-links")}
            style={{
              background: activeView === "tracking-links" ? "var(--clr-primary)" : "transparent",
              color: activeView === "tracking-links" ? "#ffffff" : "var(--ink)",
              border: "none",
              borderRadius: "6px",
              padding: "0.45rem 1rem",
              fontSize: "0.85rem",
              fontWeight: 700,
              cursor: "pointer",
              display: "flex",
              alignItems: "center",
              gap: "6px",
              boxShadow: activeView === "tracking-links" ? "0 2px 6px rgba(37,99,235,0.25)" : "none"
            }}
          >
            <span>🔗</span>
            <span>Trucker Tools Quick Tracking</span>
          </button>
        </div>

        {activeView === "map" && (
          <button
            onClick={() => setActiveView("tracking-links")}
            style={{
              background: "rgba(37,99,235,0.1)",
              color: "#2563eb",
              border: "1px solid rgba(37,99,235,0.3)",
              borderRadius: "6px",
              padding: "0.4rem 0.9rem",
              fontSize: "0.82rem",
              fontWeight: 700,
              cursor: "pointer",
              display: "flex",
              alignItems: "center",
              gap: "6px"
            }}
          >
            <span>＋</span>
            <span>Generate Shareable Tracking Link</span>
          </button>
        )}
      </div>

      {activeView === "tracking-links" ? (
        <div style={{ flex: 1, minHeight: 0, background: "var(--panel)", border: "1px solid var(--border)", borderRadius: "var(--radius-lg)", overflow: "hidden" }}>
          <QuickTrackingManager />
        </div>
      ) : (
        <div style={{ display: "flex", gap: "1rem", flex: 1, minHeight: 0, position: "relative" }}>
          {/* Left Sidebar */}
          <div style={{
            width: "360px",
            background: "var(--panel)",
            border: "1px solid var(--border)",
            borderRadius: "var(--radius-lg)",
            display: "flex",
            flexDirection: "column",
            overflow: "hidden"
          }}>
            {/* Search Header */}
            <div style={{ padding: "1rem", borderBottom: "1px solid var(--border)" }}>
              <h2 style={{ fontSize: "1rem", fontWeight: 700, margin: "0 0 0.75rem 0", color: "var(--ink)" }}>Fleet Dispatch Map</h2>
              <input
                type="text"
                placeholder="Search driver, truck#, or load..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                style={{
                  width: "100%",
                  padding: "0.5rem 0.75rem",
                  fontSize: "0.85rem",
                  borderRadius: "var(--radius-md)",
                  border: "1px solid var(--border)",
                  background: "var(--bg)",
                  color: "var(--ink)"
                }}
              />
            </div>

            {/* Driver List */}
            <div style={{ flex: 1, overflowY: "auto", padding: "0.75rem" }}>
              {loading ? (
                <div style={{ textAlign: "center", padding: "2rem", color: "var(--ink-muted)" }}>Loading fleet locations...</div>
              ) : filteredDrivers.length === 0 ? (
                <div style={{ textAlign: "center", padding: "2rem", color: "var(--ink-muted)" }}>No drivers found</div>
              ) : (
                <div style={{ display: "flex", flexDirection: "column", gap: "0.5rem" }}>
                  {filteredDrivers.map(d => {
                    const hasLocation = d.latitude && d.longitude;
                    const isSelected = selectedDriverId === d.driver_id;
                    
                    let color = "#10b981"; // active
                    if (d.driver_status === "off_duty") color = "#6b7280";
                    else if (!d.active_load_number) color = "#f59e0b"; // idle

                    return (
                      <div
                        key={d.driver_id}
                        onClick={() => handleSelectDriver(d)}
                        style={{
                          background: isSelected ? "var(--bg-active)" : "var(--bg)",
                          border: isSelected ? "1.5px solid var(--primary)" : "1px solid var(--border)",
                          borderRadius: "10px",
                          padding: "0.8rem",
                          cursor: "pointer",
                          transition: "all 0.15s ease",
                          boxShadow: isSelected ? "0 4px 12px rgba(79,70,229,0.08)" : "0 1px 3px rgba(0,0,0,0.02)"
                        }}
                      >
                        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: "0.25rem" }}>
                          <span style={{ fontWeight: 700, fontSize: "0.9rem", color: "var(--ink)" }}>{d.driver_name}</span>
                          <div style={{ display: "flex", alignItems: "center", gap: "6px" }}>
                            <button
                              onClick={(e) => {
                                e.stopPropagation();
                                setActiveView("tracking-links");
                              }}
                              style={{
                                background: "rgba(37,99,235,0.1)",
                                color: "#2563eb",
                                border: "1px solid rgba(37,99,235,0.25)",
                                borderRadius: "4px",
                                padding: "1px 6px",
                                fontSize: "0.68rem",
                                fontWeight: 700,
                                cursor: "pointer"
                              }}
                              title="Create quick tracking link for this driver"
                            >
                              🔗 Track
                            </button>
                            <span style={{
                              display: "inline-block",
                              width: "8px",
                              height: "8px",
                              borderRadius: "50%",
                              background: color
                            }} />
                          </div>
                        </div>

                        <div style={{ display: "flex", justifyContent: "space-between", fontSize: "0.78rem", color: "var(--ink-muted)", marginBottom: "0.4rem" }}>
                          <span>🚛 Unit: <strong>{d.truck_number || "Unassigned"}</strong></span>
                          {hasLocation && (
                            <span>📡 {Math.round(parseFloat(d.speed_mph || 0))} mph</span>
                          )}
                        </div>

                        {d.eld_duty_status && (
                          <div style={{
                            background: d.eld_duty_status === 'D' ? 'rgba(16,185,129,0.1)' : 'rgba(148,163,184,0.1)',
                            border: `1px solid ${d.eld_duty_status === 'D' ? 'rgba(16,185,129,0.3)' : 'rgba(148,163,184,0.2)'}`,
                            borderRadius: '6px',
                            padding: '0.3rem 0.5rem',
                            fontSize: '0.74rem',
                            color: d.eld_duty_status === 'D' ? '#059669' : 'var(--ink-muted)',
                            marginBottom: '0.3rem',
                            display: 'flex',
                            justifyContent: 'space-between',
                            alignItems: 'center'
                          }}>
                            <span><strong>ELD:</strong> {d.eld_duty_status === 'D' ? 'Driving' : d.eld_duty_status === 'ON' ? 'On Duty' : 'Off Duty'}</span>
                            {d.eld_driving_hours && (
                              <span style={{ fontWeight: 600 }}>⏱️ {d.eld_driving_hours.split('/')[1] || d.eld_driving_hours} rem</span>
                            )}
                          </div>
                        )}

                        {d.active_load_number ? (
                          <div style={{
                            background: "rgba(16,185,129,0.08)",
                            border: "1px solid rgba(16,185,129,0.2)",
                            borderRadius: "6px",
                            padding: "0.35rem 0.5rem",
                            fontSize: "0.78rem",
                            color: "#059669",
                            marginTop: "0.3rem"
                          }}>
                            📦 Active Load: <strong>{d.active_load_number}</strong>
                            <div style={{ fontSize: "0.72rem", color: "#047857", marginTop: "1px" }}>
                              {d.pickup_city} ➔ {d.delivery_city}
                            </div>
                          </div>
                        ) : (
                          <div style={{ fontSize: "0.75rem", color: "var(--ink-muted)", fontStyle: "italic", marginTop: "0.2rem" }}>
                            Idle / No Active Load
                          </div>
                        )}

                        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", fontSize: "0.7rem", color: "var(--ink-muted)", marginTop: "0.5rem", paddingTop: "0.4rem", borderTop: "1px solid var(--border-light)" }}>
                          <span>{hasLocation ? `📍 ${d.location_city || "Active Ping"}` : "❌ No GPS Location"}</span>
                          {hasLocation && d.last_ping_time && (
                            <span>{new Date(d.last_ping_time).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>

          {/* Map Pane */}
          <div style={{ flex: 1, height: "100%", position: "relative" }}>
            <div ref={mapContainerRef} className="fleet-leaflet-container" />
          </div>
        </div>
      )}
    </div>
  );
}
