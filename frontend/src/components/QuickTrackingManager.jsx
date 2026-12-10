import React, { useState, useEffect, useMemo } from "react";
import { useAppContext } from "../context/AppContext";
import { apiRequest } from "../api";
import { getSocket } from "../socket";

export default function QuickTrackingManager({ onSelectDriverOnMap }) {
  const { token, showToast, fleet } = useAppContext();
  const [links, setLinks] = useState([]);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState("all");
  const [search, setSearch] = useState("");

  // Modal states
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingItem, setEditingItem] = useState(null);
  const [shareSuccessItem, setShareSuccessItem] = useState(null);
  const [copiedToken, setCopiedToken] = useState(null);

  // Form states
  const [driverId, setDriverId] = useState("");
  const [referenceNumber, setReferenceNumber] = useState("");
  const [pickupAddress, setPickupAddress] = useState("");
  const [pickupCity, setPickupCity] = useState("");
  const [pickupDatetime, setPickupDatetime] = useState("");
  const [deliveryAddress, setDeliveryAddress] = useState("");
  const [deliveryCity, setDeliveryCity] = useState("");
  const [deliveryDatetime, setDeliveryDatetime] = useState("");
  const [commodity, setCommodity] = useState("");
  const [notes, setNotes] = useState("");
  const [stage, setStage] = useState("Going to pickup");
  const [status, setStatus] = useState("Active");
  const [submitting, setSubmitting] = useState(false);

  // Available drivers from fleet
  const driversList = useMemo(() => {
    return fleet?.drivers || [];
  }, [fleet?.drivers]);

  // Fetch quick tracking links
  const fetchLinks = async () => {
    try {
      const data = await apiRequest("/tracking/quick-links", {}, token);
      setLinks(data || []);
    } catch (err) {
      console.error("Failed to load tracking links:", err);
      showToast("Failed to load tracking links: " + err.message, "error");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (token) {
      fetchLinks();
    }
  }, [token]);

  // Real-time socket updates for driver GPS and link updates
  useEffect(() => {
    const socket = getSocket();

    const handleUpdate = () => {
      fetchLinks();
    };

    socket.on("tracking:update", handleUpdate);
    socket.on("data:update", handleUpdate);

    return () => {
      socket.off("tracking:update", handleUpdate);
      socket.off("data:update", handleUpdate);
    };
  }, []);

  const openCreateModal = () => {
    setEditingItem(null);
    setDriverId(driversList[0]?.id ? String(driversList[0].id) : "");
    setReferenceNumber("");
    setPickupAddress("");
    setPickupCity("");
    setPickupDatetime("");
    setDeliveryAddress("");
    setDeliveryCity("");
    setDeliveryDatetime("");
    setCommodity("");
    setNotes("");
    setStage("Going to pickup");
    setStatus("Active");
    setIsModalOpen(true);
  };

  const openEditModal = (item) => {
    setEditingItem(item);
    setDriverId(String(item.driver_id));
    setReferenceNumber(item.reference_number || "");
    setPickupAddress(item.pickup_address || "");
    setPickupCity(item.pickup_city || "");
    setPickupDatetime(item.pickup_datetime ? item.pickup_datetime.slice(0, 16) : "");
    setDeliveryAddress(item.delivery_address || "");
    setDeliveryCity(item.delivery_city || "");
    setDeliveryDatetime(item.delivery_datetime ? item.delivery_datetime.slice(0, 16) : "");
    setCommodity(item.commodity || "");
    setNotes(item.notes || "");
    setStage(item.stage || (item.status === "Completed" ? "Delivered" : "Going to pickup"));
    setStatus(item.status || "Active");
    setIsModalOpen(true);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!driverId || !pickupAddress.trim() || !deliveryAddress.trim()) {
      showToast("Driver, Pickup Address, and Delivery Address are required.", "error");
      return;
    }

    setSubmitting(true);
    try {
      const pickupUnchanged = editingItem && pickupAddress.trim() === (editingItem.pickup_address || "").trim();
      const deliveryUnchanged = editingItem && deliveryAddress.trim() === (editingItem.delivery_address || "").trim();

      const payload = {
        driver_id: parseInt(driverId, 10),
        reference_number: referenceNumber.trim() || null,
        pickup_address: pickupAddress.trim(),
        pickup_city: pickupUnchanged && pickupCity.trim() ? pickupCity.trim() : null,
        pickup_datetime: pickupDatetime ? new Date(pickupDatetime).toISOString() : null,
        delivery_address: deliveryAddress.trim(),
        delivery_city: deliveryUnchanged && deliveryCity.trim() ? deliveryCity.trim() : null,
        delivery_datetime: deliveryDatetime ? new Date(deliveryDatetime).toISOString() : null,
        commodity: commodity.trim() || null,
        notes: notes.trim() || null,
        stage,
        status
      };

      if (editingItem) {
        await apiRequest(`/tracking/quick-links/${editingItem.id}`, {
          method: "PUT",
          body: JSON.stringify(payload)
        }, token);
        showToast("Tracking link updated successfully!");
        setIsModalOpen(false);
      } else {
        const created = await apiRequest("/tracking/quick-links", {
          method: "POST",
          body: JSON.stringify(payload)
        }, token);
        showToast("Tracking link created successfully!");
        setIsModalOpen(false);
        setShareSuccessItem(created);
      }

      fetchLinks();
    } catch (err) {
      showToast(err.message || "Failed to save tracking link", "error");
    } finally {
      setSubmitting(false);
    }
  };

  const handleUpdateStage = async (item, newStage) => {
    const newStatus = newStage === "Delivered" ? "Completed" : "Active";
    try {
      await apiRequest(`/tracking/quick-links/${item.id}`, {
        method: "PUT",
        body: JSON.stringify({ stage: newStage, status: newStatus })
      }, token);
      showToast(`Tracking stage updated to: ${newStage}`);
      fetchLinks();
    } catch (err) {
      showToast("Failed to update stage: " + err.message, "error");
    }
  };

  const handleToggleStatus = async (item) => {
    const nextStatus = item.status === "Active" ? "Completed" : "Active";
    try {
      await apiRequest(`/tracking/quick-links/${item.id}`, {
        method: "PUT",
        body: JSON.stringify({ status: nextStatus })
      }, token);
      showToast(`Tracking status updated to ${nextStatus}!`);
      fetchLinks();
    } catch (err) {
      showToast("Failed to update status: " + err.message, "error");
    }
  };

  const handleDelete = async (item) => {
    if (!window.confirm(`Are you sure you want to delete tracking link #${item.reference_number || item.tracking_token}?`)) {
      return;
    }
    try {
      await apiRequest(`/tracking/quick-links/${item.id}`, {
        method: "DELETE"
      }, token);
      showToast("Tracking link deleted.");
      fetchLinks();
    } catch (err) {
      showToast("Failed to delete link: " + err.message, "error");
    }
  };

  const copyToClipboard = (tokenCode) => {
    const fullUrl = `${window.location.origin}/track/${tokenCode}`;
    navigator.clipboard.writeText(fullUrl)
      .then(() => {
        setCopiedToken(tokenCode);
        showToast("Tracking link copied to clipboard!");
        setTimeout(() => setCopiedToken(null), 2500);
      })
      .catch((err) => {
        showToast("Failed to copy link: " + err.message, "error");
      });
  };

  // Filtered links
  const filteredLinks = useMemo(() => {
    return links.filter(l => {
      const matchStatus = statusFilter === "all" || l.status.toLowerCase() === statusFilter.toLowerCase();
      const query = search.toLowerCase();
      const matchSearch = !query ||
        (l.reference_number && l.reference_number.toLowerCase().includes(query)) ||
        (l.tracking_token && l.tracking_token.includes(query)) ||
        (l.driver_name && l.driver_name.toLowerCase().includes(query)) ||
        (l.pickup_city && l.pickup_city.toLowerCase().includes(query)) ||
        (l.delivery_city && l.delivery_city.toLowerCase().includes(query));
      return matchStatus && matchSearch;
    });
  }, [links, statusFilter, search]);

  const activeCount = links.filter(l => l.status === "Active").length;
  const completedCount = links.filter(l => l.status === "Completed").length;

  return (
    <div style={{ display: "flex", flexDirection: "column", height: "100%", overflowY: "auto", padding: "1.25rem", boxSizing: "border-box" }}>
      
      {/* ── Header Bar ── */}
      <div style={{
        display: "flex",
        alignItems: "center",
        justifyContent: "space-between",
        flexWrap: "wrap",
        gap: "1rem",
        marginBottom: "1.25rem",
        paddingBottom: "1rem",
        borderBottom: "1px solid var(--border)"
      }}>
        <div>
          <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
            <h2 style={{ fontSize: "1.25rem", fontWeight: 800, margin: 0, color: "var(--ink)" }}>
              Shareable Live Tracking (Trucker Tools Style)
            </h2>
            <span style={{
              background: "rgba(37,99,235,0.1)",
              color: "#2563eb",
              border: "1px solid rgba(37,99,235,0.25)",
              fontSize: "0.72rem",
              fontWeight: 700,
              padding: "2px 8px",
              borderRadius: "12px"
            }}>
              Device GPS Driven
            </span>
          </div>
          <p style={{ margin: "0.25rem 0 0 0", fontSize: "0.82rem", color: "var(--ink-muted)" }}>
            Create on-demand, view-only tracking links for brokers and customers without creating a full TMS load.
          </p>
        </div>

        <button
          onClick={openCreateModal}
          style={{
            background: "#2563eb",
            color: "#ffffff",
            border: "none",
            borderRadius: "8px",
            padding: "0.6rem 1.2rem",
            fontWeight: 700,
            fontSize: "0.88rem",
            cursor: "pointer",
            display: "flex",
            alignItems: "center",
            gap: "6px",
            boxShadow: "0 2px 8px rgba(37,99,235,0.3)",
            transition: "all 0.15s ease"
          }}
          onMouseEnter={e => e.currentTarget.style.transform = "translateY(-1px)"}
          onMouseLeave={e => e.currentTarget.style.transform = "translateY(0)"}
        >
          <span>＋</span>
          <span>Create Tracking Link</span>
        </button>
      </div>

      {/* ── Summary KPI Cards ── */}
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))", gap: "1rem", marginBottom: "1.25rem" }}>
        <div style={{ background: "var(--panel)", border: "1px solid var(--border)", borderRadius: "10px", padding: "1rem" }}>
          <div style={{ fontSize: "0.75rem", color: "var(--ink-muted)", fontWeight: 600, textTransform: "uppercase" }}>Total Generated</div>
          <div style={{ fontSize: "1.5rem", fontWeight: 800, color: "var(--ink)", marginTop: "4px" }}>{links.length}</div>
        </div>

        <div style={{ background: "var(--panel)", border: "1px solid var(--border)", borderRadius: "10px", padding: "1rem" }}>
          <div style={{ fontSize: "0.75rem", color: "#16a34a", fontWeight: 600, textTransform: "uppercase", display: "flex", alignItems: "center", gap: "6px" }}>
            <span style={{ width: 8, height: 8, borderRadius: "50%", background: "#16a34a", display: "inline-block", animation: "live-pulse 1.8s infinite" }} />
            Active Live Tracking
          </div>
          <div style={{ fontSize: "1.5rem", fontWeight: 800, color: "#16a34a", marginTop: "4px" }}>{activeCount}</div>
        </div>

        <div style={{ background: "var(--panel)", border: "1px solid var(--border)", borderRadius: "10px", padding: "1rem" }}>
          <div style={{ fontSize: "0.75rem", color: "var(--ink-muted)", fontWeight: 600, textTransform: "uppercase" }}>Completed / Delivered</div>
          <div style={{ fontSize: "1.5rem", fontWeight: 800, color: "var(--ink)", marginTop: "4px" }}>{completedCount}</div>
        </div>
      </div>

      {/* ── Filter & Search Toolbar ── */}
      <div style={{
        display: "flex",
        alignItems: "center",
        justifyContent: "space-between",
        flexWrap: "wrap",
        gap: "0.75rem",
        marginBottom: "1rem"
      }}>
        {/* Status Tab Pills */}
        <div style={{ display: "flex", gap: "0.5rem", background: "var(--bg)", padding: "3px", borderRadius: "8px", border: "1px solid var(--border)" }}>
          {[
            { key: "all", label: `All (${links.length})` },
            { key: "active", label: `Active (${activeCount})` },
            { key: "completed", label: `Completed (${completedCount})` }
          ].map(tab => (
            <button
              key={tab.key}
              onClick={() => setStatusFilter(tab.key)}
              style={{
                background: statusFilter === tab.key ? "var(--panel)" : "transparent",
                border: "none",
                borderRadius: "6px",
                padding: "0.4rem 0.85rem",
                fontSize: "0.8rem",
                fontWeight: statusFilter === tab.key ? 700 : 500,
                color: statusFilter === tab.key ? "var(--ink)" : "var(--ink-muted)",
                cursor: "pointer",
                boxShadow: statusFilter === tab.key ? "0 1px 3px rgba(0,0,0,0.08)" : "none"
              }}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {/* Search Field */}
        <div style={{ minWidth: "260px" }}>
          <input
            type="text"
            placeholder="Search reference, driver, city..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            style={{
              width: "100%",
              padding: "0.45rem 0.75rem",
              fontSize: "0.82rem",
              borderRadius: "8px",
              border: "1px solid var(--border)",
              background: "var(--bg)",
              color: "var(--ink)"
            }}
          />
        </div>
      </div>

      {/* ── Links Cards / List ── */}
      {loading ? (
        <div style={{ textAlign: "center", padding: "3rem", color: "var(--ink-muted)" }}>
          Loading live tracking links...
        </div>
      ) : filteredLinks.length === 0 ? (
        <div style={{
          textAlign: "center",
          padding: "3.5rem 1.5rem",
          background: "var(--panel)",
          borderRadius: "12px",
          border: "1px dashed var(--border)",
          color: "var(--ink-muted)"
        }}>
          <div style={{ fontSize: "2rem", marginBottom: "0.5rem" }}>📡</div>
          <div style={{ fontSize: "1rem", fontWeight: 700, color: "var(--ink)" }}>No Tracking Links Found</div>
          <p style={{ fontSize: "0.82rem", margin: "0.3rem 0 1rem 0" }}>
            {search ? "No links match your search filter." : "Get started by generating your first Trucker Tools-style tracking link."}
          </p>
          <button
            onClick={openCreateModal}
            style={{
              background: "#2563eb",
              color: "#fff",
              border: "none",
              borderRadius: "6px",
              padding: "0.5rem 1rem",
              fontWeight: 600,
              fontSize: "0.85rem",
              cursor: "pointer"
            }}
          >
            Create Tracking Link Now
          </button>
        </div>
      ) : (
        <div style={{ display: "flex", flexDirection: "column", gap: "0.75rem" }}>
          {filteredLinks.map((item) => {
            const hasLocation = item.latitude && item.longitude;
            const isCopied = copiedToken === item.tracking_token;

            return (
              <div
                key={item.id}
                style={{
                  background: "var(--panel)",
                  border: "1px solid var(--border)",
                  borderRadius: "12px",
                  padding: "1.1rem",
                  display: "flex",
                  flexDirection: "column",
                  gap: "0.85rem",
                  boxShadow: "0 2px 6px rgba(0,0,0,0.02)",
                  transition: "all 0.15s ease"
                }}
              >
                {/* Top Row: Reference, Status, & Quick Share */}
                <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: "0.5rem" }}>
                  <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
                    <span style={{ fontSize: "1.05rem", fontWeight: 800, color: "var(--ink)" }}>
                      {item.reference_number ? `#${item.reference_number}` : `Tracking #${item.tracking_token}`}
                    </span>
                    <span style={{
                      display: "inline-flex",
                      alignItems: "center",
                      gap: "5px",
                      padding: "2px 8px",
                      borderRadius: "6px",
                      fontSize: "0.72rem",
                      fontWeight: 700,
                      background: item.status === "Active" ? "rgba(22, 163, 74, 0.1)" : "rgba(100, 116, 139, 0.1)",
                      color: item.status === "Active" ? "#16a34a" : "#64748b",
                      border: `1px solid ${item.status === "Active" ? "rgba(22, 163, 74, 0.25)" : "rgba(100, 116, 139, 0.2)"}`
                    }}>
                      {item.status === "Active" && (
                        <span style={{ width: 6, height: 6, borderRadius: "50%", background: "#16a34a" }} />
                      )}
                      {item.status.toUpperCase()}
                    </span>

                    <span style={{ fontSize: "0.75rem", color: "var(--ink-muted)", fontFamily: "monospace", background: "var(--bg)", padding: "2px 6px", borderRadius: "4px" }}>
                      PIN: {item.tracking_token}
                    </span>

                    <div style={{ display: "flex", alignItems: "center", gap: "5px", marginLeft: "4px" }}>
                      <span style={{ fontSize: "0.72rem", color: "var(--ink-muted)", fontWeight: 700, textTransform: "uppercase" }}>Stage:</span>
                      <select
                        value={item.stage || (item.status === "Completed" ? "Delivered" : "Going to pickup")}
                        onChange={(e) => handleUpdateStage(item, e.target.value)}
                        style={{
                          padding: "2px 8px",
                          fontSize: "0.74rem",
                          fontWeight: 700,
                          borderRadius: "6px",
                          border: "1px solid var(--border)",
                          background: (item.stage === "Going to pickup" || !item.stage)
                            ? "#f0f9ff" 
                            : (item.stage === "at pickup" ? "#fffbeb" : (item.stage === "Delivered" ? "#f1f5f9" : "#ecfdf5")),
                          color: (item.stage === "Going to pickup" || !item.stage)
                            ? "#0369a1"
                            : (item.stage === "at pickup" ? "#b45309" : (item.stage === "Delivered" ? "#475569" : "#15803d")),
                          cursor: "pointer"
                        }}
                      >
                        <option value="Going to pickup">🚚 Going to pickup</option>
                        <option value="at pickup">📍 At pickup</option>
                        <option value="Going to delivery">🛣️ Going to delivery</option>
                        <option value="At Delivery">🏢 At Delivery</option>
                        <option value="Delivered">🏁 Delivered</option>
                      </select>
                    </div>
                  </div>

                  {/* Action Buttons */}
                  <div style={{ display: "flex", alignItems: "center", gap: "6px" }}>
                    <button
                      onClick={() => copyToClipboard(item.tracking_token)}
                      style={{
                        background: isCopied ? "#16a34a" : "var(--bg)",
                        color: isCopied ? "#fff" : "var(--ink)",
                        border: "1px solid var(--border)",
                        padding: "0.4rem 0.75rem",
                        borderRadius: "6px",
                        fontSize: "0.78rem",
                        fontWeight: 600,
                        cursor: "pointer",
                        display: "flex",
                        alignItems: "center",
                        gap: "4px"
                      }}
                      title="Copy public tracking link for broker/customer"
                    >
                      <span>{isCopied ? "✓" : "📋"}</span>
                      <span>{isCopied ? "Copied Link!" : "Copy Link"}</span>
                    </button>

                    <a
                      href={`/track/${item.tracking_token}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      style={{
                        background: "var(--bg)",
                        color: "var(--clr-primary)",
                        border: "1px solid var(--border)",
                        padding: "0.4rem 0.75rem",
                        borderRadius: "6px",
                        fontSize: "0.78rem",
                        fontWeight: 600,
                        textDecoration: "none",
                        display: "flex",
                        alignItems: "center",
                        gap: "4px"
                      }}
                      title="Open public view-only page in new tab"
                    >
                      <span>👁️</span>
                      <span>Preview</span>
                    </a>

                    <button
                      onClick={() => openEditModal(item)}
                      style={{
                        background: "var(--bg)",
                        color: "var(--ink)",
                        border: "1px solid var(--border)",
                        padding: "0.4rem 0.6rem",
                        borderRadius: "6px",
                        fontSize: "0.78rem",
                        cursor: "pointer"
                      }}
                      title="Edit details (pickup, delivery, driver)"
                    >
                      ✏️ Edit
                    </button>

                    <button
                      onClick={() => handleToggleStatus(item)}
                      style={{
                        background: "var(--bg)",
                        color: item.status === "Active" ? "#d97706" : "#16a34a",
                        border: "1px solid var(--border)",
                        padding: "0.4rem 0.6rem",
                        borderRadius: "6px",
                        fontSize: "0.78rem",
                        fontWeight: 600,
                        cursor: "pointer"
                      }}
                      title={item.status === "Active" ? "Mark Delivered / Completed" : "Re-activate Tracking"}
                    >
                      {item.status === "Active" ? "🏁 Complete" : "🔄 Re-activate"}
                    </button>

                    <button
                      onClick={() => handleDelete(item)}
                      style={{
                        background: "var(--bg)",
                        color: "#ef4444",
                        border: "1px solid var(--border)",
                        padding: "0.4rem 0.5rem",
                        borderRadius: "6px",
                        fontSize: "0.78rem",
                        cursor: "pointer"
                      }}
                      title="Delete this tracking link"
                    >
                      🗑️
                    </button>
                  </div>
                </div>

                {/* Middle Row: Route, Driver, Telemetry */}
                <div style={{
                  display: "grid",
                  gridTemplateColumns: "repeat(auto-fit, minmax(240px, 1fr))",
                  gap: "1rem",
                  background: "var(--bg)",
                  borderRadius: "8px",
                  padding: "0.85rem",
                  border: "1px solid var(--border-light)"
                }}>
                  {/* Route Information */}
                  <div>
                    <div style={{ fontSize: "0.7rem", color: "var(--ink-muted)", fontWeight: 700, textTransform: "uppercase" }}>Route</div>
                    <div style={{ fontSize: "0.92rem", fontWeight: 700, color: "var(--ink)", marginTop: "2px" }}>
                      🟢 {item.pickup_city || item.pickup_address} ➔ 🔴 {item.delivery_city || item.delivery_address}
                    </div>
                    <div style={{ fontSize: "0.75rem", color: "var(--ink-muted)", marginTop: "2px" }}>
                      {item.pickup_address} ➔ {item.delivery_address}
                    </div>
                  </div>

                  {/* Driver Information */}
                  <div>
                    <div style={{ fontSize: "0.7rem", color: "var(--ink-muted)", fontWeight: 700, textTransform: "uppercase" }}>Assigned Driver</div>
                    <div style={{ fontSize: "0.92rem", fontWeight: 700, color: "var(--ink)", marginTop: "2px", display: "flex", alignItems: "center", gap: "6px" }}>
                      <span>👤 {item.driver_name}</span>
                      {item.truck_number && (
                        <span style={{ fontSize: "0.75rem", background: "var(--panel)", padding: "1px 6px", borderRadius: "4px", border: "1px solid var(--border)" }}>
                          Unit {item.truck_number}
                        </span>
                      )}
                    </div>
                    <div style={{ fontSize: "0.75rem", color: "var(--ink-muted)", marginTop: "2px" }}>
                      Tracker Device: {item.tracker_id ? <span style={{ color: "#16a34a", fontWeight: 600 }}>Active ({item.tracker_id})</span> : <span style={{ color: "#d97706" }}>No Tracker ID</span>}
                    </div>
                  </div>

                  {/* Live GPS Telemetry */}
                  <div>
                    <div style={{ fontSize: "0.7rem", color: "var(--ink-muted)", fontWeight: 700, textTransform: "uppercase" }}>Live Driver Location</div>
                    {hasLocation ? (
                      <div>
                        <div style={{ fontSize: "0.92rem", fontWeight: 700, color: "#2563eb", marginTop: "2px" }}>
                          📍 {item.location_city || "Active Ping"} · {Math.round(parseFloat(item.speed_mph || 0))} mph
                        </div>
                        <div style={{ fontSize: "0.74rem", color: "var(--ink-muted)", marginTop: "2px" }}>
                          Last update: {item.last_ping_time ? new Date(item.last_ping_time).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : "Recently"}
                          {item.battery_level ? ` · 🔋 ${item.battery_level}%` : ""}
                        </div>
                      </div>
                    ) : (
                      <div style={{ fontSize: "0.8rem", color: "var(--ink-muted)", fontStyle: "italic", marginTop: "4px" }}>
                        Waiting for driver device ping...
                      </div>
                    )}
                  </div>
                </div>

                {/* Bottom Row: Commodity & Notes (if any) */}
                {(item.commodity || item.notes) && (
                  <div style={{ display: "flex", gap: "1.5rem", fontSize: "0.78rem", color: "var(--ink-muted)" }}>
                    {item.commodity && (
                      <div><strong style={{ color: "var(--ink)" }}>Freight:</strong> {item.commodity}</div>
                    )}
                    {item.notes && (
                      <div><strong style={{ color: "var(--ink)" }}>Notes:</strong> {item.notes}</div>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* ── Modal: Create / Edit Quick Tracking Link ── */}
      {isModalOpen && (
        <div style={{
          position: "fixed",
          inset: 0,
          background: "rgba(0,0,0,0.5)",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          zIndex: 9999,
          padding: "1rem"
        }}>
          <div style={{
            background: "var(--panel)",
            border: "1px solid var(--border)",
            borderRadius: "14px",
            width: "100%",
            maxWidth: "540px",
            maxHeight: "90vh",
            overflowY: "auto",
            boxShadow: "0 10px 30px rgba(0,0,0,0.2)",
            display: "flex",
            flexDirection: "column"
          }}>
            {/* Modal Header */}
            <div style={{ padding: "1.25rem 1.5rem", borderBottom: "1px solid var(--border)", display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <div>
                <h3 style={{ margin: 0, fontSize: "1.15rem", fontWeight: 800, color: "var(--ink)" }}>
                  {editingItem ? "Edit Live Tracking Link" : "Create Shareable Tracking Link"}
                </h3>
                <p style={{ margin: "2px 0 0 0", fontSize: "0.78rem", color: "var(--ink-muted)" }}>
                  {editingItem ? "Update details for this tracking link." : "Enter pickup, delivery, and choose driver to generate instant share link."}
                </p>
              </div>
              <button
                onClick={() => setIsModalOpen(false)}
                style={{ background: "transparent", border: "none", fontSize: "1.2rem", cursor: "pointer", color: "var(--ink-muted)" }}
              >
                ✕
              </button>
            </div>

            {/* Modal Form */}
            <form onSubmit={handleSubmit} style={{ padding: "1.5rem", display: "flex", flexDirection: "column", gap: "1rem" }}>
              
              {/* Driver Selection */}
              <div>
                <label style={{ display: "block", fontSize: "0.82rem", fontWeight: 700, marginBottom: "0.3rem", color: "var(--ink)" }}>
                  Select Driver *
                </label>
                <select
                  value={driverId}
                  onChange={(e) => setDriverId(e.target.value)}
                  required
                  style={{
                    width: "100%",
                    padding: "0.55rem 0.75rem",
                    borderRadius: "8px",
                    border: "1px solid var(--border)",
                    background: "var(--bg)",
                    color: "var(--ink)",
                    fontSize: "0.88rem"
                  }}
                >
                  <option value="" disabled>Choose a driver...</option>
                  {driversList.map(d => (
                    <option key={d.id} value={d.id}>
                      {d.full_name} {d.tracker_id ? " [📡 Tracker ID: " + d.tracker_id + "]" : " [⚠️ No Tracker ID]"}
                    </option>
                  ))}
                </select>
                <div style={{ fontSize: "0.72rem", color: "var(--ink-muted)", marginTop: "3px" }}>
                  The tracking page will stream live GPS pings reported by this driver's phone/device.
                </div>
              </div>

              {/* Reference # */}
              <div>
                <label style={{ display: "block", fontSize: "0.82rem", fontWeight: 700, marginBottom: "0.3rem", color: "var(--ink)" }}>
                  Reference / Load # (Optional)
                </label>
                <input
                  type="text"
                  placeholder="e.g. PO-8921, BOL-1049, or Customer Order #"
                  value={referenceNumber}
                  onChange={(e) => setReferenceNumber(e.target.value)}
                  style={{
                    width: "100%",
                    padding: "0.55rem 0.75rem",
                    borderRadius: "8px",
                    border: "1px solid var(--border)",
                    background: "var(--bg)",
                    color: "var(--ink)",
                    fontSize: "0.88rem"
                  }}
                />
              </div>

              {/* Pickup Address */}
              <div>
                <label style={{ display: "block", fontSize: "0.82rem", fontWeight: 700, marginBottom: "0.3rem", color: "var(--ink)" }}>
                  Pickup Address / City *
                </label>
                <input
                  type="text"
                  placeholder="e.g. 1400 S Canal St, Chicago, IL or Chicago, IL"
                  value={pickupAddress}
                  onChange={(e) => setPickupAddress(e.target.value)}
                  required
                  style={{
                    width: "100%",
                    padding: "0.55rem 0.75rem",
                    borderRadius: "8px",
                    border: "1px solid var(--border)",
                    background: "var(--bg)",
                    color: "var(--ink)",
                    fontSize: "0.88rem"
                  }}
                />
              </div>

              {/* Delivery Address */}
              <div>
                <label style={{ display: "block", fontSize: "0.82rem", fontWeight: 700, marginBottom: "0.3rem", color: "var(--ink)" }}>
                  Delivery Address / City *
                </label>
                <input
                  type="text"
                  placeholder="e.g. 2400 E 5th St, Dallas, TX or Dallas, TX"
                  value={deliveryAddress}
                  onChange={(e) => setDeliveryAddress(e.target.value)}
                  required
                  style={{
                    width: "100%",
                    padding: "0.55rem 0.75rem",
                    borderRadius: "8px",
                    border: "1px solid var(--border)",
                    background: "var(--bg)",
                    color: "var(--ink)",
                    fontSize: "0.88rem"
                  }}
                />
              </div>

              {/* Scheduled Dates (Optional) */}
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "1rem" }}>
                <div>
                  <label style={{ display: "block", fontSize: "0.8rem", fontWeight: 600, marginBottom: "0.25rem", color: "var(--ink-muted)" }}>
                    Pickup Appointment (Optional)
                  </label>
                  <input
                    type="datetime-local"
                    value={pickupDatetime}
                    onChange={(e) => setPickupDatetime(e.target.value)}
                    style={{
                      width: "100%",
                      padding: "0.45rem 0.65rem",
                      borderRadius: "6px",
                      border: "1px solid var(--border)",
                      background: "var(--bg)",
                      color: "var(--ink)",
                      fontSize: "0.82rem"
                    }}
                  />
                </div>

                <div>
                  <label style={{ display: "block", fontSize: "0.8rem", fontWeight: 600, marginBottom: "0.25rem", color: "var(--ink-muted)" }}>
                    Delivery Appointment (Optional)
                  </label>
                  <input
                    type="datetime-local"
                    value={deliveryDatetime}
                    onChange={(e) => setDeliveryDatetime(e.target.value)}
                    style={{
                      width: "100%",
                      padding: "0.45rem 0.65rem",
                      borderRadius: "6px",
                      border: "1px solid var(--border)",
                      background: "var(--bg)",
                      color: "var(--ink)",
                      fontSize: "0.82rem"
                    }}
                  />
                </div>
              </div>

              {/* Commodity & Notes */}
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "1rem" }}>
                <div>
                  <label style={{ display: "block", fontSize: "0.8rem", fontWeight: 600, marginBottom: "0.25rem", color: "var(--ink-muted)" }}>
                    Commodity / Cargo (Optional)
                  </label>
                  <input
                    type="text"
                    placeholder="e.g. Produce, Auto Parts"
                    value={commodity}
                    onChange={(e) => setCommodity(e.target.value)}
                    style={{
                      width: "100%",
                      padding: "0.45rem 0.65rem",
                      borderRadius: "6px",
                      border: "1px solid var(--border)",
                      background: "var(--bg)",
                      color: "var(--ink)",
                      fontSize: "0.82rem"
                    }}
                  />
                </div>

                <div>
                  <label style={{ display: "block", fontSize: "0.8rem", fontWeight: 600, marginBottom: "0.25rem", color: "var(--ink-muted)" }}>
                    Tracking Status
                  </label>
                  <select
                    value={status}
                    onChange={(e) => {
                      setStatus(e.target.value);
                      if (e.target.value === "Completed") setStage("Delivered");
                    }}
                    style={{
                      width: "100%",
                      padding: "0.45rem 0.65rem",
                      borderRadius: "6px",
                      border: "1px solid var(--border)",
                      background: "var(--bg)",
                      color: "var(--ink)",
                      fontSize: "0.82rem"
                    }}
                  >
                    <option value="Active">Active (Streaming Live GPS)</option>
                    <option value="Completed">Completed / Delivered</option>
                  </select>
                </div>
              </div>

              {/* Driver Stage / ETA Target */}
              <div>
                <label style={{ display: "block", fontSize: "0.82rem", fontWeight: 700, marginBottom: "0.3rem", color: "var(--ink)" }}>
                  Current Stage (Determines ETA & Live Badge)
                </label>
                <select
                  value={stage}
                  onChange={(e) => {
                    setStage(e.target.value);
                    if (e.target.value === "Delivered") setStatus("Completed");
                  }}
                  style={{
                    width: "100%",
                    padding: "0.55rem 0.75rem",
                    borderRadius: "8px",
                    border: "1px solid var(--border)",
                    background: "var(--bg)",
                    color: "var(--ink)",
                    fontSize: "0.88rem"
                  }}
                >
                  <option value="Going to pickup">🚚 Going to pickup (Calculates ETA to Pickup Location)</option>
                  <option value="at pickup">📍 At pickup (Driver arrived at Shipper / Loading)</option>
                  <option value="Going to delivery">🛣️ Going to delivery (Calculates ETA to Delivery Destination)</option>
                  <option value="At Delivery">🏢 At Delivery (Driver arrived at Receiver / Unloading)</option>
                  <option value="Delivered">🏁 Delivered (Load completed)</option>
                </select>
                <div style={{ fontSize: "0.72rem", color: "var(--ink-muted)", marginTop: "3px" }}>
                  When set to "Going to pickup", the public tracking page displays <strong>EN ROUTE TO PICKUP</strong> and calculates live ETA to the pickup facility.
                </div>
              </div>

              <div>
                <label style={{ display: "block", fontSize: "0.8rem", fontWeight: 600, marginBottom: "0.25rem", color: "var(--ink-muted)" }}>
                  Instructions / Notes (Optional)
                </label>
                <textarea
                  placeholder="e.g. Check in at security gate, trailer seal #98124"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  rows={2}
                  style={{
                    width: "100%",
                    padding: "0.45rem 0.65rem",
                    borderRadius: "6px",
                    border: "1px solid var(--border)",
                    background: "var(--bg)",
                    color: "var(--ink)",
                    fontSize: "0.82rem",
                    fontFamily: "inherit"
                  }}
                />
              </div>

              {/* Form Buttons */}
              <div style={{ display: "flex", justifyContent: "flex-end", gap: "0.75rem", marginTop: "0.5rem" }}>
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  style={{
                    background: "var(--bg)",
                    border: "1px solid var(--border)",
                    borderRadius: "8px",
                    padding: "0.6rem 1.2rem",
                    color: "var(--ink)",
                    fontWeight: 600,
                    cursor: "pointer"
                  }}
                >
                  Cancel
                </button>

                <button
                  type="submit"
                  disabled={submitting}
                  style={{
                    background: "#2563eb",
                    border: "none",
                    borderRadius: "8px",
                    padding: "0.6rem 1.4rem",
                    color: "#ffffff",
                    fontWeight: 700,
                    cursor: submitting ? "not-allowed" : "pointer",
                    boxShadow: "0 2px 8px rgba(37,99,235,0.3)"
                  }}
                >
                  {submitting ? "Saving..." : (editingItem ? "Update Tracking Details" : "Generate Share Link")}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ── Modal: Share Success Pop-over ── */}
      {shareSuccessItem && (
        <div style={{
          position: "fixed",
          inset: 0,
          background: "rgba(0,0,0,0.6)",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          zIndex: 10000,
          padding: "1rem"
        }}>
          <div style={{
            background: "var(--panel)",
            border: "1px solid var(--border)",
            borderRadius: "16px",
            width: "100%",
            maxWidth: "500px",
            padding: "2rem",
            boxShadow: "0 20px 40px rgba(0,0,0,0.3)",
            textAlign: "center"
          }}>
            <div style={{
              width: "60px",
              height: "60px",
              borderRadius: "50%",
              background: "rgba(34, 197, 94, 0.15)",
              color: "#16a34a",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              fontSize: "1.8rem",
              margin: "0 auto 1rem auto"
            }}>
              ✓
            </div>

            <h3 style={{ fontSize: "1.35rem", fontWeight: 800, margin: "0 0 0.5rem 0", color: "var(--ink)" }}>
              Live Tracking Link Ready!
            </h3>
            <p style={{ fontSize: "0.85rem", color: "var(--ink-muted)", margin: "0 0 1.5rem 0", lineHeight: "1.4" }}>
              Share this link with your customer, broker, or receiver. They can view the live truck location, route, and ETA on any device without logging in.
            </p>

            <div style={{
              background: "var(--bg)",
              border: "1px solid var(--border)",
              borderRadius: "8px",
              padding: "0.75rem 1rem",
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              marginBottom: "1.5rem",
              gap: "8px"
            }}>
              <span style={{ fontSize: "0.85rem", color: "var(--ink)", fontWeight: 600, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                {window.location.origin}/track/{shareSuccessItem.tracking_token}
              </span>
              <button
                onClick={() => copyToClipboard(shareSuccessItem.tracking_token)}
                style={{
                  background: "#2563eb",
                  color: "#fff",
                  border: "none",
                  padding: "0.45rem 0.9rem",
                  borderRadius: "6px",
                  fontSize: "0.8rem",
                  fontWeight: 700,
                  cursor: "pointer",
                  whiteSpace: "nowrap"
                }}
              >
                {copiedToken === shareSuccessItem.tracking_token ? "✓ Copied!" : "Copy Link"}
              </button>
            </div>

            <div style={{ display: "flex", gap: "0.75rem", justifyContent: "center" }}>
              <a
                href={`/track/${shareSuccessItem.tracking_token}`}
                target="_blank"
                rel="noopener noreferrer"
                style={{
                  background: "var(--bg)",
                  color: "var(--ink)",
                  border: "1px solid var(--border)",
                  borderRadius: "8px",
                  padding: "0.6rem 1.2rem",
                  fontWeight: 600,
                  fontSize: "0.85rem",
                  textDecoration: "none",
                  display: "inline-block"
                }}
              >
                👁️ Open Live Preview
              </a>

              <button
                onClick={() => setShareSuccessItem(null)}
                style={{
                  background: "#2563eb",
                  color: "#fff",
                  border: "none",
                  borderRadius: "8px",
                  padding: "0.6rem 1.5rem",
                  fontWeight: 700,
                  fontSize: "0.85rem",
                  cursor: "pointer"
                }}
              >
                Done
              </button>
            </div>
          </div>
        </div>
      )}

    </div>
  );
}
