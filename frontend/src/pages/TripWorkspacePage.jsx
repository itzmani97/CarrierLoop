import { useState, useEffect } from "react";
import { useParams, useNavigate, Link } from "react-router-dom";
import { useAppContext, formatCompactDateTime } from "../context/AppContext";
import { AddressAutocompleteInput } from "../App";
import { apiRequest } from "../api";

export default function TripWorkspacePage() {
  const { id: loadId, tripId } = useParams();
  const navigate = useNavigate();

  const {
    token, fleet, customers, fetchTripDetails, handleUpdateTrip, handleSplitTrip,
    handleDeleteTrip, addTripStop, updateTripStop, deleteTripStop, reorderTripStops,
    addTripEmptyMiles, deleteTripEmptyMiles, addTripAccessorial, deleteTripAccessorial,
    addTripDeduction, deleteTripDeduction, approveDriverPayroll, updatePayrollAdjustments, showToast,
    loadTabSpecificData, hasPermission
  } = useAppContext();

  const [tripDetails, setTripDetails] = useState(null);
  const [detailsLoading, setDetailsLoading] = useState(true);

  // Modals state
  const [showSplitModal, setShowSplitModal] = useState(false);
  const [showStopModal, setShowStopModal] = useState(false);
  const [showEmptyMilesModal, setShowEmptyMilesModal] = useState(false);
  const [showAccessorialModal, setShowAccessorialModal] = useState(false);
  const [showDeductionModal, setShowDeductionModal] = useState(false);
  const [editingPayroll, setEditingPayroll] = useState(false);
  const [payrollEditDraft, setPayrollEditDraft] = useState({ loaded_miles: '', empty_miles: '', mileage_rate: '', accessorials_pay: '', deductions_amount: '', net_pay: '' });

  // Form states
  const [splitForm, setSplitForm] = useState({ split_location: "", driver_id: "", truck_id: "" });
  const [stopForm, setStopForm] = useState({ id: null, type: "Delivery", address: "", city: "", state: "", postal_code: "", country: "USA", appointment: "", notes: "" });
  const [emptyMilesForm, setEmptyMilesForm] = useState({ from_address: "", to_address: "", reason: "Deadhead", miles: "", auto_calculate: true, paid: true, include_in_payroll: true });
  const [accessorialForm, setAccessorialForm] = useState({ type: "Live Pickup", description: "", amount: "", who_pays: "Broker", include_in_payroll: true });
  const [deductionForm, setDeductionForm] = useState({ type: "Cash Advance", description: "", amount: "" });
  const [calculatingMiles, setCalculatingMiles] = useState(false);

  const handleRecalculateMiles = async () => {
    if (!tripDetails) return;
    setCalculatingMiles(true);
    try {
      await apiRequest(`/trips/${tripDetails.id}/recalculate-miles`, { method: "POST" }, token);
      await refreshWorkspace();
      showToast("Miles recalculated successfully!");
    } catch (err) {
      showToast("Failed to calculate miles: " + err.message);
    } finally {
      setCalculatingMiles(false);
    }
  };

  const loadData = async () => {
    setDetailsLoading(true);
    try {
      const data = await fetchTripDetails(tripId);
      setTripDetails(data);
    } catch (err) {
      showToast("Error loading trip details: " + err.message);
    } finally {
      setDetailsLoading(false);
    }
  };

  useEffect(() => {
    if (token && tripId) {
      loadData();
      loadTabSpecificData("Trips");
    }
  }, [token, tripId]);

  const refreshWorkspace = async () => {
    try {
      const data = await fetchTripDetails(tripId);
      setTripDetails(data);
    } catch (err) {
      console.error("Workspace refresh failed:", err);
    }
  };

  const handleDispatchChange = async (field, value) => {
    if (!tripDetails) return;
    try {
      const updatedFields = { [field]: value };
      const updated = await handleUpdateTrip(tripDetails.id, updatedFields);
      setTripDetails(prev => ({ ...prev, ...updated }));
      await refreshWorkspace();
    } catch (err) {
      showToast("Failed to update dispatch details: " + err.message);
    }
  };

  // Stops operations
  const handleSaveStop = async (e) => {
    e.preventDefault();
    if (!tripDetails) return;
    try {
      if (stopForm.id) {
        await updateTripStop(stopForm.id, stopForm);
      } else {
        await addTripStop(tripDetails.id, stopForm);
      }
      setShowStopModal(false);
      await refreshWorkspace();
    } catch (err) {
      showToast("Failed to save stop: " + err.message);
    }
  };

  const handleEditStopClick = (stop) => {
    setStopForm({
      id: stop.id,
      type: stop.type,
      address: stop.address || "",
      city: stop.city,
      state: stop.state || "",
      postal_code: stop.postal_code || "",
      country: stop.country || "USA",
      appointment: stop.appointment ? stop.appointment.slice(0, 16) : "",
      notes: stop.notes || ""
    });
    setShowStopModal(true);
  };

  const handleDeleteStopClick = async (stopId) => {
    if (window.confirm("Remove this stop from the dispatch route?")) {
      try {
        await deleteTripStop(stopId);
        await refreshWorkspace();
      } catch (err) {
        showToast("Failed to delete stop: " + err.message);
      }
    }
  };

  const handleMoveStop = async (index, direction) => {
    if (!tripDetails) return;
    const stopsCopy = [...tripDetails.stops];
    const targetIdx = index + direction;
    if (targetIdx < 0 || targetIdx >= stopsCopy.length) return;

    const temp = stopsCopy[index];
    stopsCopy[index] = stopsCopy[targetIdx];
    stopsCopy[targetIdx] = temp;

    try {
      await reorderTripStops(tripDetails.id, stopsCopy.map(s => s.id));
      await refreshWorkspace();
    } catch (err) {
      showToast("Failed to reorder stops: " + err.message);
    }
  };

  // Empty Miles operations
  const handleSaveEmptyMiles = async (e) => {
    e.preventDefault();
    if (!tripDetails) return;
    try {
      await addTripEmptyMiles(tripDetails.id, emptyMilesForm);
      setShowEmptyMilesModal(false);
      setEmptyMilesForm({ from_address: "", to_address: "", reason: "Deadhead", miles: "", auto_calculate: true, paid: true, include_in_payroll: true });
      await refreshWorkspace();
    } catch (err) {
      showToast("Failed to add empty miles: " + err.message);
    }
  };

  const handleDeleteEmptyMiles = async (id) => {
    if (window.confirm("Delete this empty miles record?")) {
      try {
        await deleteTripEmptyMiles(id);
        await refreshWorkspace();
      } catch (err) {
        showToast("Failed to remove empty miles: " + err.message);
      }
    }
  };

  // Accessorials operations
  const handleSaveAccessorial = async (e) => {
    e.preventDefault();
    if (!tripDetails) return;
    try {
      await addTripAccessorial(tripDetails.id, accessorialForm);
      setShowAccessorialModal(false);
      setAccessorialForm({ type: "Live Pickup", description: "", amount: "", who_pays: "Broker", include_in_payroll: true });
      await refreshWorkspace();
    } catch (err) {
      showToast("Failed to add accessorial: " + err.message);
    }
  };

  const handleDeleteAccessorial = async (id) => {
    if (window.confirm("Remove this accessorial charge?")) {
      try {
        await deleteTripAccessorial(id);
        await refreshWorkspace();
      } catch (err) {
        showToast("Failed to remove accessorial: " + err.message);
      }
    }
  };

  // Deductions operations
  const handleSaveDeduction = async (e) => {
    e.preventDefault();
    if (!tripDetails) return;
    try {
      await addTripDeduction(tripDetails.id, deductionForm);
      setShowDeductionModal(false);
      setDeductionForm({ type: "Cash Advance", description: "", amount: "" });
      await refreshWorkspace();
    } catch (err) {
      showToast("Failed to add deduction: " + err.message);
    }
  };

  const handleDeleteDeduction = async (id) => {
    if (window.confirm("Delete this deduction?")) {
      try {
        await deleteTripDeduction(id);
        await refreshWorkspace();
      } catch (err) {
        showToast("Failed to remove deduction: " + err.message);
      }
    }
  };

  const handleStartEditPayroll = () => {
    if (!tripDetails?.payroll) return;
    setPayrollEditDraft({
      loaded_miles: String(tripDetails.payroll.adjusted_loaded_miles ?? tripDetails.payroll.loaded_miles ?? ''),
      empty_miles: String(tripDetails.payroll.adjusted_empty_miles ?? tripDetails.payroll.empty_miles ?? ''),
      mileage_rate: String(tripDetails.payroll.adjusted_mileage_rate ?? tripDetails.payroll.mileage_rate ?? ''),
      accessorials_pay: String(tripDetails.payroll.adjusted_accessorials ?? tripDetails.payroll.accessorials_pay ?? ''),
      deductions_amount: String(tripDetails.payroll.adjusted_deductions ?? tripDetails.payroll.deductions_amount ?? ''),
      net_pay: String(tripDetails.payroll.net_pay ?? '')
    });
    setEditingPayroll(true);
  };

  const handleSavePayrollEdit = async () => {
    if (!tripDetails) return;
    try {
      const adjusted = {
        loaded_miles: Number(payrollEditDraft.loaded_miles) || 0,
        empty_miles: Number(payrollEditDraft.empty_miles) || 0,
        mileage_rate: Number(payrollEditDraft.mileage_rate) || 0,
        accessorials_pay: Number(payrollEditDraft.accessorials_pay) || 0,
        deductions_amount: Number(payrollEditDraft.deductions_amount) || 0,
        net_pay: Number(payrollEditDraft.net_pay) || 0
      };
      const updated = await updatePayrollAdjustments(tripDetails.id, adjusted);
      setTripDetails(prev => ({ ...prev, payroll: updated }));
      setEditingPayroll(false);
    } catch (err) {
      showToast("Failed to update settlement: " + err.message);
    }
  };

  const handleTriggerSplit = async (e) => {
    e.preventDefault();
    if (!tripDetails) return;
    if (!splitForm.split_location.trim()) {
      showToast("Please specify a relay/split location.");
      return;
    }
    try {
      await handleSplitTrip(tripDetails.id, splitForm);
      setShowSplitModal(false);
      setSplitForm({ split_location: "", driver_id: "", truck_id: "" });
      showToast("Trip split completed!");
      navigate(`/loads/${loadId}`);
    } catch (err) {
      showToast("Failed to split trip: " + err.message);
    }
  };

  const handleApprovePayroll = async () => {
    if (!tripDetails) return;
    if (window.confirm(`Approve and lock payroll for Trip #${tripDetails.trip_number}?`)) {
      try {
        await approveDriverPayroll(tripDetails.id);
        await refreshWorkspace();
      } catch (err) {
        showToast("Failed to approve payroll: " + err.message);
      }
    }
  };

  const getStatusBadgeStyle = (status) => {
    const defaultStyle = { padding: "0.25rem 0.6rem", borderRadius: "12px", fontSize: "0.75rem", fontWeight: 700 };
    switch (status) {
      case "Planning":
        return { ...defaultStyle, background: "#f3f4f6", color: "#374151" };
      case "Assigned":
        return { ...defaultStyle, background: "#e0f2fe", color: "#0369a1" };
      case "Dispatched":
        return { ...defaultStyle, background: "#dbeafe", color: "#1d4ed8" };
      case "At Pickup":
      case "Loaded":
        return { ...defaultStyle, background: "#fef3c7", color: "#b45309" };
      case "In Transit":
      case "At Relay":
        return { ...defaultStyle, background: "#fae8ff", color: "#a21caf" };
      case "Out For Delivery":
        return { ...defaultStyle, background: "#ffedd5", color: "#c2410c" };
      case "Delivered":
        return { ...defaultStyle, background: "#d1fae5", color: "#047857" };
      case "Closed":
        return { ...defaultStyle, background: "#ecfdf5", color: "#065f46", border: "1px solid #047857" };
      case "Cancelled":
        return { ...defaultStyle, background: "#fee2e2", color: "#b91c1c" };
      default:
        return defaultStyle;
    }
  };

  if (detailsLoading || !tripDetails) {
    return (
      <div style={{ padding: "3rem", textAlign: "center", fontSize: "1.2rem", color: "var(--ink-muted)" }}>
        Loading dispatch workspace details...
      </div>
    );
  }

  const loadedMilesVal = Number(tripDetails.loaded_miles || 0);
  const emptyMilesVal = Number(tripDetails.empty_miles || 0);
  const accessorialsSum = (tripDetails.accessorials || [])
    .filter(a => a.include_in_payroll)
    .reduce((sum, curr) => sum + Number(curr.amount || 0), 0);
  const deductionsSum = (tripDetails.deductions || [])
    .reduce((sum, curr) => sum + Number(curr.amount || 0), 0);

  const fallbackMileageRate = Number(tripDetails.payroll?.mileage_rate || 0.65);
  const fallbackEmptyRate = 0.50;
  const isCompleted = tripDetails.status === "Delivered" || tripDetails.status === "Closed";

  return (
    <div style={{ display: "flex", flexDirection: "column", background: "#f8fafc", padding: "1rem", borderRadius: "12px", border: "1px solid var(--line)" }}>
      {/* Header bar */}
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "0.85rem 1rem", background: "#fff", border: "1px solid var(--line)", borderRadius: "8px", marginBottom: "1rem", boxShadow: "var(--shadow-xs)" }}>
        <div style={{ display: "flex", alignItems: "center", gap: "1rem" }}>
          <button onClick={() => navigate(`/loads/${loadId}`)} className="action-button" style={{ padding: "0.4rem 0.8rem", display: "flex", alignItems: "center", gap: "0.3rem" }}>
            ⬅ Back to Load
          </button>
          <h2 style={{ margin: 0, fontSize: "1.2rem", color: "#1e293b", fontWeight: 700 }}>
            Dispatch Workspace — Trip #{tripDetails.trip_number}
          </h2>
          <span style={getStatusBadgeStyle(tripDetails.status)}>{tripDetails.status}</span>
        </div>
        <div style={{ display: "flex", gap: "0.5rem" }}>
          <button onClick={() => {
            setSplitForm({ split_location: "", driver_id: "", truck_id: "" });
            setShowSplitModal(true);
          }} className="action-button" style={{ background: "#6366f1", color: "#fff", border: "none" }}>
            🔗 Split Trip
          </button>
          <button
            onClick={async () => {
              if (window.confirm(`Are you sure you want to delete Trip #${tripDetails.trip_number}? This will delete all stops, logs, payroll records, and revert the load to undispatched status.`)) {
                try {
                  await handleDeleteTrip(tripDetails.id);
                  navigate(`/loads/${loadId}`);
                } catch (err) {
                  showToast("Failed to delete trip: " + err.message);
                }
              }
            }}
            className="danger-button"
            style={{ padding: "0.45rem 1rem", fontSize: "0.83rem" }}
          >
            🗑️ Delete Trip
          </button>
        </div>
      </div>

      {/* 3-Panel workspace container */}
      <div className="workspace-container" style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(320px, 1fr))", gap: "1.5rem", marginTop: "1rem" }}>
        
        {/* Left Column: Commercial Load & Stops */}
        <div style={{ background: "#fff", border: "1px solid var(--line, #e2e8f0)", borderRadius: "8px", padding: "1.25rem", display: "flex", flexDirection: "column", gap: "1rem", boxShadow: "0 1px 3px rgba(0,0,0,0.04)" }}>
          <h3 style={{ margin: 0, fontSize: "1.05rem", fontWeight: 800, color: "#1e293b", borderBottom: "2px solid #6366f1", paddingBottom: "0.5rem", display: "flex", justifyContent: "space-between", alignItems: "center" }}>
            Commercial Load & Stops Route
          </h3>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "0.75rem", background: "#f8fafc", padding: "0.75rem", borderRadius: "6px", fontSize: "0.82rem", border: "1px solid #cbd5e1" }}>
            <div>Broker: <strong style={{ color: "#334155" }}>{tripDetails.broker_name || "-"}</strong></div>
            <div>Customer ID: <strong style={{ color: "#334155" }}>{tripDetails.customer_id || "-"}</strong></div>
            <div>Revenue: <strong style={{ color: "#047857" }}>{hasPermission("loads.view-financials") ? `${tripDetails.load_currency} ${Number(tripDetails.load_rate || 0).toLocaleString(undefined, { minimumFractionDigits: 2 })}` : "[Hidden]"}</strong></div>
            <div>Internal RE#: <strong style={{ color: "#334155" }}>{tripDetails.internal_load_number ? `RE${tripDetails.internal_load_number}` : "-"}</strong></div>
          </div>

          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
            <h4 style={{ margin: 0, fontSize: "0.92rem", fontWeight: 800, color: "#1e293b" }}>Stops Route Timeline</h4>
            <button
              onClick={() => {
                setStopForm({ id: null, type: "Delivery", address: "", city: "", state: "", postal_code: "", country: "USA", appointment: "", notes: "" });
                setShowStopModal(true);
              }}
              style={{ background: "#ecfdf5", color: "#047857", border: "1px dashed #a7f3d0", borderRadius: "4px", padding: "0.25rem 0.5rem", fontSize: "0.78rem", cursor: "pointer", fontWeight: 600 }}
            >
              ➕ Add Stop
            </button>
          </div>

          <div style={{ display: "flex", flexDirection: "column", gap: "1rem", position: "relative", paddingLeft: "0.5rem" }}>
            {/* Draw a real vertical track line behind the stop items */}
            <div style={{ position: "absolute", left: "15px", top: "10px", bottom: "10px", width: "2px", background: "linear-gradient(180deg, #10b981 0%, #cbd5e1 50%, #ef4444 100%)", zIndex: 1 }} />
            
            {(tripDetails.stops || []).map((stop, index) => (
              <div key={stop.id} style={{ display: "flex", gap: "1rem", position: "relative", zIndex: 2 }}>
                {/* Node circle */}
                <div style={{
                  width: "22px", height: "22px", borderRadius: "50%",
                  background: stop.type === "Pickup" ? "#10b981" : stop.type === "Delivery" ? "#ef4444" : "#a855f7",
                  border: "4px solid #fff",
                  boxShadow: "0 1px 3px rgba(0,0,0,0.15)",
                  display: "flex", alignItems: "center", justifyContent: "center",
                  flexShrink: 0, marginTop: "6px"
                }} />
                
                <div style={{ flex: 1, background: "#fff", padding: "0.85rem", borderRadius: "8px", border: "1px solid #e2e8f0", boxShadow: "0 1px 2px rgba(0,0,0,0.02)" }}>
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start" }}>
                    <span style={{ fontSize: "0.7rem", textTransform: "uppercase", fontWeight: 800, letterSpacing: "0.05em", color: stop.type === "Pickup" ? "#047857" : stop.type === "Delivery" ? "#b91c1c" : "#7e22ce" }}>
                      Stop {index + 1}: {stop.type}
                    </span>
                    <div style={{ display: "flex", gap: "0.35rem" }}>
                      <button
                        type="button"
                        disabled={index === 0}
                        onClick={() => handleMoveStop(index, -1)}
                        style={{
                          background: index === 0 ? "#f1f5f9" : "#eff6ff",
                          border: index === 0 ? "1px solid #e2e8f0" : "1px solid #3b82f6",
                          color: index === 0 ? "#94a3b8" : "#1d4ed8",
                          width: "28px",
                          height: "28px",
                          borderRadius: "6px",
                          display: "inline-flex",
                          alignItems: "center",
                          justifyContent: "center",
                          cursor: index === 0 ? "not-allowed" : "pointer",
                          fontSize: "0.8rem",
                          fontWeight: 700,
                          padding: 0,
                          transition: "all 0.15s ease",
                          boxShadow: "0 1px 2px rgba(0,0,0,0.05)"
                        }}
                        title="Move Up"
                      >
                        ▲
                      </button>
                      <button
                        type="button"
                        disabled={index === (tripDetails.stops || []).length - 1}
                        onClick={() => handleMoveStop(index, 1)}
                        style={{
                          background: index === (tripDetails.stops || []).length - 1 ? "#f1f5f9" : "#eff6ff",
                          border: index === (tripDetails.stops || []).length - 1 ? "1px solid #e2e8f0" : "1px solid #3b82f6",
                          color: index === (tripDetails.stops || []).length - 1 ? "#94a3b8" : "#1d4ed8",
                          width: "28px",
                          height: "28px",
                          borderRadius: "6px",
                          display: "inline-flex",
                          alignItems: "center",
                          justifyContent: "center",
                          cursor: index === (tripDetails.stops || []).length - 1 ? "not-allowed" : "pointer",
                          fontSize: "0.8rem",
                          fontWeight: 700,
                          padding: 0,
                          transition: "all 0.15s ease",
                          boxShadow: "0 1px 2px rgba(0,0,0,0.05)"
                        }}
                        title="Move Down"
                      >
                        ▼
                      </button>
                      <button
                        type="button"
                        onClick={() => handleEditStopClick(stop)}
                        style={{
                          background: "#fef3c7",
                          border: "1px solid #f59e0b",
                          color: "#d97706",
                          width: "28px",
                          height: "28px",
                          borderRadius: "6px",
                          display: "inline-flex",
                          alignItems: "center",
                          justifyContent: "center",
                          cursor: "pointer",
                          fontSize: "0.85rem",
                          padding: 0,
                          transition: "all 0.15s ease",
                          boxShadow: "0 1px 2px rgba(0,0,0,0.05)"
                        }}
                        title="Edit Stop"
                      >
                        ✏️
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteStopClick(stop.id)}
                        style={{
                          background: "#fee2e2",
                          border: "1px solid #ef4444",
                          color: "#b91c1c",
                          width: "28px",
                          height: "28px",
                          borderRadius: "6px",
                          display: "inline-flex",
                          alignItems: "center",
                          justifyContent: "center",
                          cursor: "pointer",
                          fontSize: "0.85rem",
                          padding: 0,
                          transition: "all 0.15s ease",
                          boxShadow: "0 1px 2px rgba(0,0,0,0.05)"
                        }}
                        title="Delete Stop"
                      >
                        🗑️
                      </button>
                    </div>
                  </div>
                  
                  <div style={{ fontSize: "0.95rem", fontWeight: 700, color: "#1e293b", margin: "2px 0" }}>
                    {stop.city}{stop.state ? `, ${stop.state}` : ""}
                  </div>
                  {stop.address && <div style={{ fontSize: "0.8rem", color: "#64748b" }}>{stop.address}</div>}
                  <div style={{ fontSize: "0.78rem", color: "#475569", fontWeight: 500, marginTop: "4px" }}>
                    📅 {formatCompactDateTime(stop.appointment)}
                  </div>
                  {stop.notes && (
                    <div style={{ fontSize: "0.78rem", fontStyle: "italic", marginTop: "4px", borderTop: "1px dashed #e2e8f0", paddingTop: "4px", color: "#475569" }}>
                      Note: {stop.notes}
                    </div>
                  )}
                </div>
              </div>
            ))}
          </div>

          <div style={{ marginTop: "1rem", borderTop: "1px solid var(--line, #cbd5e1)", paddingTop: "1rem" }}>
            <h4 style={{ margin: "0 0 0.5rem 0", fontSize: "0.9rem", color: "#475569", fontWeight: 800 }}>Load Billing & Commercial Notes</h4>
            <p style={{ margin: 0, fontSize: "0.82rem", color: "#64748b", whiteSpace: "pre-line", fontStyle: "italic" }}>
              {tripDetails.load_notes || "No billing or commercial notes added to this order."}
            </p>
          </div>
        </div>

        {/* Center Column: Operations & Crew Control */}
        <div style={{ background: "#fff", border: "1px solid var(--line, #e2e8f0)", borderRadius: "8px", padding: "1.25rem", display: "flex", flexDirection: "column", gap: "1.25rem", boxShadow: "0 1px 3px rgba(0,0,0,0.04)" }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", borderBottom: "2px solid #6366f1", paddingBottom: "0.5rem" }}>
            <h3 style={{ margin: 0, fontSize: "1.05rem", fontWeight: 800, color: "#1e293b" }}>
              Operations & Crew Control
            </h3>
            <button
              onClick={handleRecalculateMiles}
              disabled={calculatingMiles}
              style={{
                background: "#f0fdf4",
                color: "#166534",
                border: "1px dashed #bbf7d0",
                borderRadius: "4px",
                padding: "0.25rem 0.5rem",
                fontSize: "0.75rem",
                cursor: "pointer",
                fontWeight: 600,
                display: "inline-flex",
                alignItems: "center",
                gap: "0.25rem",
                transition: "all 0.15s ease"
              }}
            >
              {calculatingMiles ? "Calculating..." : "🔄 Recalculate Miles"}
            </button>
          </div>

          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "0.75rem" }}>
            <label style={{ display: "flex", flexDirection: "column", gap: "0.25rem", fontSize: "0.75rem", fontWeight: 700, color: "#475569" }}>
              DISPATCH STATUS
              <select value={tripDetails.status} onChange={(e) => handleDispatchChange("status", e.target.value)} style={{ padding: "0.45rem 0.6rem", border: "1px solid #cbd5e1", borderRadius: "6px", fontSize: "0.85rem", background: "#fff", minHeight: "36px" }}>
                <option value="Planning">Planning</option>
                <option value="Assigned">Assigned</option>
                <option value="Dispatched">Dispatched</option>
                <option value="At Pickup">At Pickup</option>
                <option value="Loaded">Loaded</option>
                <option value="In Transit">In Transit</option>
                <option value="At Relay">At Relay</option>
                <option value="Out For Delivery">Out For Delivery</option>
                <option value="Delivered">Delivered</option>
                <option value="Closed">Closed</option>
                <option value="Cancelled">Cancelled</option>
              </select>
            </label>

            <label style={{ display: "flex", flexDirection: "column", gap: "0.25rem", fontSize: "0.75rem", fontWeight: 700, color: "#475569" }}>
              ASSIGNED DRIVER
              <select value={tripDetails.driver_id || ""} onChange={(e) => handleDispatchChange("driver_id", e.target.value)} style={{ padding: "0.45rem 0.6rem", border: "1px solid #cbd5e1", borderRadius: "6px", fontSize: "0.85rem", background: "#fff", minHeight: "36px" }}>
                <option value="">Unassigned</option>
                {(fleet.drivers || []).map(d => <option key={d.id} value={d.id}>{d.full_name}</option>)}
              </select>
            </label>

            <label style={{ display: "flex", flexDirection: "column", gap: "0.25rem", fontSize: "0.75rem", fontWeight: 700, color: "#475569" }}>
              ASSIGNED TRUCK
              <select value={tripDetails.truck_id || ""} onChange={(e) => handleDispatchChange("truck_id", e.target.value)} style={{ padding: "0.45rem 0.6rem", border: "1px solid #cbd5e1", borderRadius: "6px", fontSize: "0.85rem", background: "#fff", minHeight: "36px" }}>
                <option value="">Unassigned</option>
                {(fleet.trucks || []).map(t => <option key={t.id} value={t.id}>{t.unit_number}</option>)}
              </select>
            </label>

            <label style={{ display: "flex", flexDirection: "column", gap: "0.25rem", fontSize: "0.75rem", fontWeight: 700, color: "#475569" }}>
              ASSIGNED TRAILER
              <select value={tripDetails.trailer_id || ""} onChange={(e) => handleDispatchChange("trailer_id", e.target.value)} style={{ padding: "0.45rem 0.6rem", border: "1px solid #cbd5e1", borderRadius: "6px", fontSize: "0.85rem", background: "#fff", minHeight: "36px" }}>
                <option value="">Unassigned</option>
                {(fleet.trailers || []).map(t => <option key={t.id} value={t.id}>{t.trailer_number}</option>)}
              </select>
            </label>

            <label style={{ display: "flex", flexDirection: "column", gap: "0.25rem", fontSize: "0.75rem", fontWeight: 700, color: "#475569", gridColumn: "span 2" }}>
              TRIP ETA
              <input type="datetime-local" value={tripDetails.eta ? tripDetails.eta.slice(0, 16) : ""} onChange={(e) => handleDispatchChange("eta", e.target.value)} style={{ padding: "0.45rem 0.6rem", border: "1px solid #cbd5e1", borderRadius: "6px", fontSize: "0.85rem", background: "#fff", minHeight: "36px" }} />
            </label>
          </div>

          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: "0.5rem", background: "#f8fafc", padding: "0.85rem", borderRadius: "8px", border: "1px solid #cbd5e1", textAlign: "center" }}>
            <div>
              <span style={{ fontSize: "0.7rem", color: "#64748b", fontWeight: 700, textTransform: "uppercase" }}>Loaded Miles</span>
              <div style={{ fontSize: "1.15rem", fontWeight: 800, color: "#1e293b", marginTop: "2px" }}>{tripDetails.loaded_miles} mi</div>
            </div>
            <div>
              <span style={{ fontSize: "0.7rem", color: "#64748b", fontWeight: 700, textTransform: "uppercase" }}>Empty Miles</span>
              <div style={{ fontSize: "1.15rem", fontWeight: 800, color: "#1e293b", marginTop: "2px" }}>{tripDetails.empty_miles} mi</div>
            </div>
            <div>
              <span style={{ fontSize: "0.7rem", color: "#64748b", fontWeight: 700, textTransform: "uppercase" }}>Total Miles</span>
              <div style={{ fontSize: "1.15rem", fontWeight: 800, color: "#6366f1", marginTop: "2px" }}>{Number(tripDetails.loaded_miles || 0) + Number(tripDetails.empty_miles || 0)} mi</div>
            </div>
          </div>

          <label style={{ display: "flex", flexDirection: "column", gap: "0.25rem", fontSize: "0.75rem", fontWeight: 700, color: "#475569" }}>
            DISPATCHER OPERATIONS NOTES
            <textarea
              value={tripDetails.dispatch_notes || ""}
              onChange={(e) => setTripDetails(prev => ({ ...prev, dispatch_notes: e.target.value }))}
              onBlur={(e) => handleDispatchChange("dispatch_notes", e.target.value)}
              placeholder="Enter routing directives, gate codes or operational notes..."
              style={{ minHeight: "88px", fontSize: "0.85rem", padding: "0.5rem", border: "1px solid #cbd5e1", borderRadius: "6px", boxSizing: "border-box", fontFamily: "inherit" }}
            />
          </label>

          <div>
            <h4 style={{ margin: "0 0 0.5rem 0", fontSize: "0.9rem", color: "#1e293b", fontWeight: 800 }}>Operational Event Log</h4>
            <div style={{ display: "flex", flexDirection: "column", gap: "0.5rem", maxHeight: "150px", overflowY: "auto", background: "#f8fafc", padding: "0.75rem", borderRadius: "6px", border: "1px solid #cbd5e1" }}>
              {(tripDetails.timeline || []).map(event => (
                <div key={event.id} style={{ display: "flex", justifyContent: "space-between", gap: "0.5rem", fontSize: "0.78rem", borderBottom: "1px dashed #cbd5e1", paddingBottom: "3px", alignItems: "flex-start" }}>
                  <span style={{ color: "#334155" }}>
                    <strong style={{ color: "#6366f1" }}>[{event.event_type}]</strong> {event.description}
                  </span>
                  <span style={{ color: "#94a3b8", flexShrink: 0 }}>{new Date(event.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>
                </div>
              ))}
              {(tripDetails.timeline || []).length === 0 && (
                <span style={{ fontSize: "0.78rem", color: "#94a3b8", fontStyle: "italic" }}>No operational events recorded yet.</span>
              )}
            </div>
          </div>
        </div>

        {/* Right Column: Operational Costs & Payroll */}
        <div style={{ background: "#fff", border: "1px solid var(--line, #e2e8f0)", borderRadius: "8px", padding: "1.25rem", display: "flex", flexDirection: "column", gap: "1.25rem", boxShadow: "0 1px 3px rgba(0,0,0,0.04)" }}>
          <h3 style={{ margin: 0, fontSize: "1.05rem", fontWeight: 800, color: "#1e293b", borderBottom: "2px solid #6366f1", paddingBottom: "0.5rem" }}>
            Operational Costs & Payroll
          </h3>

          <div>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <h4 style={{ margin: 0, fontSize: "0.9rem", color: "#1e293b", fontWeight: 800 }}>Empty Miles Legs</h4>
              <button onClick={() => setShowEmptyMilesModal(true)} style={{ background: "transparent", border: "none", color: "#4f46e5", cursor: "pointer", fontSize: "0.8rem", fontWeight: 700 }}>+ Add</button>
            </div>
            <div style={{ display: "flex", flexDirection: "column", gap: "0.35rem", marginTop: "0.4rem" }}>
              {(tripDetails.empty_miles_list || []).map(em => (
                <div key={em.id} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", background: "#f8fafc", padding: "0.35rem 0.5rem", borderRadius: "4px", border: "1px solid #e2e8f0", fontSize: "0.78rem" }}>
                  <span>{em.from_address} ➡️ {em.to_address} (<strong>{em.miles} mi</strong>)</span>
                  <button onClick={() => handleDeleteEmptyMiles(em.id)} style={{ background: "transparent", border: "none", color: "#ef4444", cursor: "pointer", fontSize: "0.95rem" }}>✕</button>
                </div>
              ))}
              {(tripDetails.empty_miles_list || []).length === 0 && (
                <span style={{ fontSize: "0.78rem", color: "#94a3b8", fontStyle: "italic" }}>No deadhead miles added.</span>
              )}
            </div>
          </div>

          <div style={{ borderTop: "1px solid #e2e8f0", paddingTop: "0.75rem" }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <h4 style={{ margin: 0, fontSize: "0.9rem", color: "#1e293b", fontWeight: 800 }}>Trip Accessorial Payouts</h4>
              <button onClick={() => setShowAccessorialModal(true)} style={{ background: "transparent", border: "none", color: "#4f46e5", cursor: "pointer", fontSize: "0.8rem", fontWeight: 700 }}>+ Add</button>
            </div>
            <div style={{ display: "flex", flexDirection: "column", gap: "0.35rem", marginTop: "0.4rem" }}>
              {(tripDetails.accessorials || []).map(acc => (
                <div key={acc.id} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", background: "#f8fafc", padding: "0.35rem 0.5rem", borderRadius: "4px", border: "1px solid #e2e8f0", fontSize: "0.78rem" }}>
                  <span>{acc.type} - <strong style={{ color: "#047857" }}>${Number(acc.amount).toFixed(2)}</strong></span>
                  <button onClick={() => handleDeleteAccessorial(acc.id)} style={{ background: "transparent", border: "none", color: "#ef4444", cursor: "pointer", fontSize: "0.95rem" }}>✕</button>
                </div>
              ))}
              {(tripDetails.accessorials || []).length === 0 && (
                <span style={{ fontSize: "0.78rem", color: "#94a3b8", fontStyle: "italic" }}>No accessorial pay added.</span>
              )}
            </div>
          </div>

          <div style={{ borderTop: "1px solid #e2e8f0", paddingTop: "0.75rem" }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <h4 style={{ margin: 0, fontSize: "0.9rem", color: "#1e293b", fontWeight: 800 }}>Driver Deductions</h4>
              <button onClick={() => setShowDeductionModal(true)} style={{ background: "transparent", border: "none", color: "#4f46e5", cursor: "pointer", fontSize: "0.8rem", fontWeight: 700 }}>+ Add</button>
            </div>
            <div style={{ display: "flex", flexDirection: "column", gap: "0.35rem", marginTop: "0.4rem" }}>
              {(tripDetails.deductions || []).map(ded => (
                <div key={ded.id} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", background: "#fdf2f2", padding: "0.35rem 0.5rem", borderRadius: "4px", border: "1px solid #fecaca", fontSize: "0.78rem" }}>
                  <span style={{ color: "#991b1b" }}>{ded.type} - <strong>-${Number(ded.amount).toFixed(2)}</strong></span>
                  <button onClick={() => handleDeleteDeduction(ded.id)} style={{ background: "transparent", border: "none", color: "#ef4444", cursor: "pointer", fontSize: "0.95rem" }}>✕</button>
                </div>
              ))}
              {(tripDetails.deductions || []).length === 0 && (
                <span style={{ fontSize: "0.78rem", color: "#94a3b8", fontStyle: "italic" }}>No deductions added.</span>
              )}
            </div>
          </div>

          <div style={{ borderTop: "1px solid #cbd5e1", paddingTop: "0.85rem", marginTop: "auto" }}>
            <div style={{ background: tripDetails.payroll?.status === "Approved" ? "#f0fdf4" : "#f8fafc", border: "1px solid", borderColor: tripDetails.payroll?.status === "Approved" ? "#86efac" : "#cbd5e1", borderRadius: "8px", padding: "1rem", boxShadow: "0 1px 2px rgba(0,0,0,0.02)" }}>
              <h4 style={{ margin: "0 0 0.5rem 0", fontSize: "0.85rem", textTransform: "uppercase", letterSpacing: "0.04em", color: "#475569", fontWeight: 800 }}>
                Driver Payroll Calculation
              </h4>
              {tripDetails.driver_id ? (
                <div style={{ fontSize: "0.85rem", display: "grid", gap: "0.4rem" }}>
                  {editingPayroll ? (
                    <>
                      <label style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "0.5rem", fontSize: "0.8rem", fontWeight: 600 }}>
                        <span>Loaded Miles:</span>
                        <input type="number" step="0.01" value={payrollEditDraft.loaded_miles} onChange={e => setPayrollEditDraft(s => ({ ...s, loaded_miles: e.target.value }))} style={{ width: "100px", padding: "0.3rem 0.5rem", borderRadius: "6px", border: "1px solid #cbd5e1", fontSize: "0.82rem", textAlign: "right" }} />
                      </label>
                      <label style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "0.5rem", fontSize: "0.8rem", fontWeight: 600 }}>
                        <span>Empty Miles:</span>
                        <input type="number" step="0.01" value={payrollEditDraft.empty_miles} onChange={e => setPayrollEditDraft(s => ({ ...s, empty_miles: e.target.value }))} style={{ width: "100px", padding: "0.3rem 0.5rem", borderRadius: "6px", border: "1px solid #cbd5e1", fontSize: "0.82rem", textAlign: "right" }} />
                      </label>
                      <label style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "0.5rem", fontSize: "0.8rem", fontWeight: 600 }}>
                        <span>Mileage Rate ($/mi):</span>
                        <input type="number" step="0.01" value={payrollEditDraft.mileage_rate} onChange={e => setPayrollEditDraft(s => ({ ...s, mileage_rate: e.target.value }))} style={{ width: "100px", padding: "0.3rem 0.5rem", borderRadius: "6px", border: "1px solid #cbd5e1", fontSize: "0.82rem", textAlign: "right" }} />
                      </label>
                      <label style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "0.5rem", fontSize: "0.8rem", fontWeight: 600, color: "#047857" }}>
                        <span>Accessorials (+):</span>
                        <input type="number" step="0.01" value={payrollEditDraft.accessorials_pay} onChange={e => setPayrollEditDraft(s => ({ ...s, accessorials_pay: e.target.value }))} style={{ width: "100px", padding: "0.3rem 0.5rem", borderRadius: "6px", border: "1px solid #cbd5e1", fontSize: "0.82rem", textAlign: "right", color: "#047857", fontWeight: 700 }} />
                      </label>
                      <label style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "0.5rem", fontSize: "0.8rem", fontWeight: 600, color: "#b91c1c" }}>
                        <span>Deductions (-):</span>
                        <input type="number" step="0.01" value={payrollEditDraft.deductions_amount} onChange={e => setPayrollEditDraft(s => ({ ...s, deductions_amount: e.target.value }))} style={{ width: "100px", padding: "0.3rem 0.5rem", borderRadius: "6px", border: "1px solid #cbd5e1", fontSize: "0.82rem", textAlign: "right", color: "#b91c1c", fontWeight: 700 }} />
                      </label>
                      <label style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "0.5rem", fontSize: "1.05rem", fontWeight: 800, borderTop: "2px double #cbd5e1", paddingTop: "0.5rem", marginTop: "0.5rem" }}>
                        <span>Net Pay:</span>
                        <input type="number" step="0.01" value={payrollEditDraft.net_pay} onChange={e => setPayrollEditDraft(s => ({ ...s, net_pay: e.target.value }))} style={{ width: "100px", padding: "0.3rem 0.5rem", borderRadius: "6px", border: "1px solid #cbd5e1", fontSize: "0.95rem", fontWeight: 800, textAlign: "right", color: "#059669" }} />
                      </label>
                      <div style={{ display: "flex", gap: "0.5rem", marginTop: "0.5rem" }}>
                        <button onClick={handleSavePayrollEdit} style={{ flex: 1, background: "#10b981", color: "#fff", border: "none", borderRadius: "6px", padding: "0.45rem", cursor: "pointer", fontWeight: 700, fontSize: "0.8rem" }}>💾 Save</button>
                        <button onClick={() => setEditingPayroll(false)} style={{ flex: 1, background: "#64748b", color: "#fff", border: "none", borderRadius: "6px", padding: "0.45rem", cursor: "pointer", fontWeight: 700, fontSize: "0.8rem" }}>✕ Cancel</button>
                      </div>
                    </>
                  ) : (
                    <>
                      <div style={{ display: "flex", justifyContent: "space-between" }}>
                        <span>Loaded Miles Pay:</span>
                        <strong>{loadedMilesVal} mi @ ${tripDetails.payroll?.mileage_rate ? `${tripDetails.payroll.adjusted_mileage_rate ?? tripDetails.payroll.mileage_rate ?? fallbackMileageRate}` : `${fallbackMileageRate}`}</strong>
                      </div>
                      <div style={{ display: "flex", justifyContent: "space-between" }}>
                        <span>Empty Miles Pay:</span>
                        <strong>{tripDetails.payroll?.adjusted_empty_miles ?? emptyMilesVal} mi @ ${fallbackEmptyRate}</strong>
                      </div>
                      <div style={{ display: "flex", justifyContent: "space-between", color: "#047857" }}>
                        <span>Accessorials Pay:</span>
                        <strong>+${Number(tripDetails.payroll?.adjusted_accessorials ?? accessorialsSum).toFixed(2)}</strong>
                      </div>
                      <div style={{ display: "flex", justifyContent: "space-between", color: "#b91c1c" }}>
                        <span>Deductions:</span>
                        <strong>-${Number(tripDetails.payroll?.adjusted_deductions ?? deductionsSum).toFixed(2)}</strong>
                      </div>
                      <div style={{ display: "flex", justifyContent: "space-between", fontSize: "1.1rem", fontWeight: 800, borderTop: "2px double #cbd5e1", paddingTop: "0.5rem", marginTop: "0.5rem" }}>
                        <span>Net Pay:</span>
                        <span style={{ color: "#059669" }}>
                          ${tripDetails.payroll ? `${Number(tripDetails.payroll.net_pay).toLocaleString(undefined, { minimumFractionDigits: 2 })}` : `~${(fallbackNetPay).toLocaleString(undefined, { minimumFractionDigits: 2 })} (est.)`}
                        </span>
                      </div>
                      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginTop: "0.5rem" }}>
                        <span>Status:</span>
                        <div style={{ display: "flex", alignItems: "center", gap: "0.5rem" }}>
                          <strong style={{ textTransform: "uppercase", color: tripDetails.payroll?.status === "Approved" ? "#047857" : "#b45309", fontWeight: 800 }}>
                            {tripDetails.payroll?.status || "Draft"}
                          </strong>
                          {tripDetails.payroll?.status === "Approved" && (
                            <button onClick={handleStartEditPayroll} style={{ background: "transparent", border: "1px dashed #6366f1", borderRadius: "4px", padding: "0.15rem 0.45rem", cursor: "pointer", fontSize: "0.72rem", color: "#6366f1", fontWeight: 600 }} title="Edit settlement amounts">
                              ✏️ Edit
                            </button>
                          )}
                        </div>
                      </div>
                      {isCompleted && tripDetails.payroll?.status !== "Approved" && (
                        <button onClick={handleApprovePayroll} style={{ width: "100%", marginTop: "0.5rem", background: "linear-gradient(180deg, #10b981 0%, #059669 100%)", color: "#fff", border: "none", borderRadius: "6px", padding: "0.55rem", cursor: "pointer", fontWeight: 700, fontSize: "0.85rem", boxShadow: "0 1px 2px rgba(16, 185, 129, 0.2)" }}>
                          ✅ Approve & Lock Payroll
                        </button>
                      )}
                    </>
                  )}
                </div>
              ) : (
                <span style={{ fontSize: "0.82rem", color: "#94a3b8", fontStyle: "italic" }}>
                  Assign a driver to estimate payroll.
                </span>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Workspace Modals */}

      {/* 1. Split Trip Modal */}
      {showSplitModal && (
        <div className="load-drawer-backdrop" onClick={() => setShowSplitModal(false)}>
          <div className="panel" style={{ width: "min(460px, 96%)", margin: "10vh auto", zIndex: 60, position: "relative", background: "#fff" }} onClick={e => e.stopPropagation()}>
            <div className="load-drawer-header">
              <h3>Split Dispatch Trip</h3>
              <button onClick={() => setShowSplitModal(false)} className="btn-secondary" style={{ padding: "0.25rem 0.5rem" }}>✕</button>
            </div>
            <form onSubmit={handleTriggerSplit} style={{ display: "grid", gap: "0.75rem", padding: "1rem 0" }}>
              <p style={{ fontSize: "0.82rem", color: "var(--ink-muted)", margin: 0 }}>
                This will end the current Trip at the split location and create a new consecutive Trip starting from that location.
              </p>
              <label>
                SPLIT/RELAY LOCATION
                <AddressAutocompleteInput
                  value={splitForm.split_location}
                  onChange={e => setSplitForm(prev => ({ ...prev, split_location: e.target.value }))}
                  onSelectAddress={addr => setSplitForm(prev => ({ ...prev, split_location: [addr.address, addr.city].filter(Boolean).join(", ") }))}
                  placeholder="e.g. Chicago, IL"
                  required
                />
              </label>
              <label>
                ASSIGN NEXT DRIVER
                <select value={splitForm.driver_id} onChange={e => setSplitForm(prev => ({ ...prev, driver_id: e.target.value }))}>
                  <option value="">Select driver</option>
                  {(fleet.drivers || []).map(d => <option key={d.id} value={d.id}>{d.full_name}</option>)}
                </select>
              </label>
              <label>
                ASSIGN NEXT TRUCK
                <select value={splitForm.truck_id} onChange={e => setSplitForm(prev => ({ ...prev, truck_id: e.target.value }))}>
                  <option value="">Select truck</option>
                  {(fleet.trucks || []).map(t => <option key={t.id} value={t.id}>{t.unit_number}</option>)}
                </select>
              </label>

              <button type="submit" className="action-button" style={{ background: "#6366f1", color: "#fff", border: "none", padding: "0.6rem", cursor: "pointer", fontWeight: 700 }}>
                Confirm Split Legs
              </button>
            </form>
          </div>
        </div>
      )}

      {/* 2. Add/Edit Stop Modal */}
      {showStopModal && (
        <div className="load-drawer-backdrop" onClick={() => setShowStopModal(false)}>
          <div className="panel" style={{ width: "min(480px, 96%)", margin: "5vh auto", zIndex: 60, position: "relative", background: "#fff" }} onClick={e => e.stopPropagation()}>
            <div className="load-drawer-header">
              <h3>{stopForm.id ? "Edit Stop Details" : "Add Stop to Route"}</h3>
              <button onClick={() => setShowStopModal(false)} className="btn-secondary" style={{ padding: "0.25rem 0.5rem" }}>✕</button>
            </div>
            <form onSubmit={handleSaveStop} style={{ display: "grid", gap: "0.75rem", padding: "1rem 0" }}>
              <label>
                STOP TYPE
                <select value={stopForm.type} onChange={e => setStopForm(prev => ({ ...prev, type: e.target.value }))}>
                  <option value="Pickup">Pickup</option>
                  <option value="Delivery">Delivery</option>
                  <option value="Relay">Relay</option>
                </select>
              </label>
              <label>
                STREET ADDRESS
                <input type="text" placeholder="e.g. 123 Main St" value={stopForm.address} onChange={e => setStopForm(prev => ({ ...prev, address: e.target.value }))} />
              </label>
              <label>
                CITY / STATE
                <input type="text" required placeholder="e.g. Chicago, IL" value={stopForm.city} onChange={e => setStopForm(prev => ({ ...prev, city: e.target.value }))} />
              </label>
              <label>
                POSTAL CODE
                <input type="text" placeholder="e.g. 60601" value={stopForm.postal_code} onChange={e => setStopForm(prev => ({ ...prev, postal_code: e.target.value }))} />
              </label>
              <label>
                APPOINTMENT DATE & TIME
                <input type="datetime-local" value={stopForm.appointment} onChange={e => setStopForm(prev => ({ ...prev, appointment: e.target.value }))} />
              </label>
              <label>
                STOP NOTES
                <textarea placeholder="Special directives..." value={stopForm.notes} onChange={e => setStopForm(prev => ({ ...prev, notes: e.target.value }))} style={{ minHeight: "60px" }} />
              </label>
              <button type="submit" className="action-button" style={{ background: "#10b981", color: "#fff", border: "none", padding: "0.6rem", fontWeight: 700 }}>
                Save Stop
              </button>
            </form>
          </div>
        </div>
      )}

      {/* 3. Add Empty Miles Modal */}
      {showEmptyMilesModal && (
        <div className="load-drawer-backdrop" onClick={() => setShowEmptyMilesModal(false)}>
          <div className="panel" style={{ width: "min(460px, 96%)", margin: "8vh auto", zIndex: 60, position: "relative", background: "#fff" }} onClick={e => e.stopPropagation()}>
            <div className="load-drawer-header">
              <h3>Add Empty Miles Leg</h3>
              <button onClick={() => setShowEmptyMilesModal(false)} className="btn-secondary" style={{ padding: "0.25rem 0.5rem" }}>✕</button>
            </div>
            <form onSubmit={handleSaveEmptyMiles} style={{ display: "grid", gap: "0.75rem", padding: "1rem 0" }}>
              <label>
                FROM LOCATION
                <AddressAutocompleteInput
                  value={emptyMilesForm.from_address}
                  onChange={e => setEmptyMilesForm(prev => ({ ...prev, from_address: e.target.value }))}
                  onSelectAddress={addr => setEmptyMilesForm(prev => ({ ...prev, from_address: [addr.address, addr.city].filter(Boolean).join(", ") }))}
                  placeholder="e.g. Detroit, MI"
                  required
                />
              </label>
              <label>
                TO LOCATION
                <AddressAutocompleteInput
                  value={emptyMilesForm.to_address}
                  onChange={e => setEmptyMilesForm(prev => ({ ...prev, to_address: e.target.value }))}
                  onSelectAddress={addr => setEmptyMilesForm(prev => ({ ...prev, to_address: [addr.address, addr.city].filter(Boolean).join(", ") }))}
                  placeholder="e.g. Chicago, IL"
                  required
                />
              </label>
              <label>
                REASON
                <input type="text" placeholder="Deadhead" value={emptyMilesForm.reason} onChange={e => setEmptyMilesForm(prev => ({ ...prev, reason: e.target.value }))} />
              </label>
              <label className="checkbox-label" style={{ margin: "0.25rem 0" }}>
                <input type="checkbox" checked={emptyMilesForm.auto_calculate} onChange={e => setEmptyMilesForm(prev => ({ ...prev, auto_calculate: e.target.checked }))} />
                <span>Auto Calculate Distance</span>
              </label>
              {!emptyMilesForm.auto_calculate && (
                <label>
                  MANUAL MILES
                  <input type="number" required placeholder="Distance" value={emptyMilesForm.miles} onChange={e => setEmptyMilesForm(prev => ({ ...prev, miles: e.target.value }))} />
                </label>
              )}
              <div style={{ display: "flex", gap: "1rem" }}>
                <label className="checkbox-label">
                  <input type="checkbox" checked={emptyMilesForm.paid} onChange={e => setEmptyMilesForm(prev => ({ ...prev, paid: e.target.checked }))} />
                  <span>Paid deadhead</span>
                </label>
                <label className="checkbox-label">
                  <input type="checkbox" checked={emptyMilesForm.include_in_payroll} onChange={e => setEmptyMilesForm(prev => ({ ...prev, include_in_payroll: e.target.checked }))} />
                  <span>Include in payroll</span>
                </label>
              </div>
              <button type="submit" className="action-button" style={{ background: "#4f46e5", color: "#fff", border: "none", padding: "0.6rem", fontWeight: 700 }}>
                Save Empty Miles Leg
              </button>
            </form>
          </div>
        </div>
      )}

      {/* 4. Add Accessorial Modal */}
      {showAccessorialModal && (
        <div className="load-drawer-backdrop" onClick={() => setShowAccessorialModal(false)}>
          <div className="panel" style={{ width: "min(460px, 96%)", margin: "8vh auto", zIndex: 60, position: "relative", background: "#fff" }} onClick={e => e.stopPropagation()}>
            <div className="load-drawer-header">
              <h3>Add Trip Accessorial Payout</h3>
              <button onClick={() => setShowAccessorialModal(false)} className="btn-secondary" style={{ padding: "0.25rem 0.5rem" }}>✕</button>
            </div>
            <form onSubmit={handleSaveAccessorial} style={{ display: "grid", gap: "0.75rem", padding: "1rem 0" }}>
              <label>
                ACCESSORIAL TYPE
                <select value={accessorialForm.type} onChange={e => setAccessorialForm(prev => ({ ...prev, type: e.target.value }))}>
                  <option value="Live Pickup">Live Pickup</option>
                  <option value="Live Delivery">Live Delivery</option>
                  <option value="Detention">Detention</option>
                  <option value="Layover">Layover</option>
                  <option value="Driver Assist">Driver Assist</option>
                  <option value="Lumper">Lumper</option>
                  <option value="Border Delay">Border Delay</option>
                  <option value="Scale">Scale</option>
                  <option value="Washout">Washout</option>
                  <option value="Fuel Advance">Fuel Advance</option>
                  <option value="Bonus">Bonus</option>
                  <option value="Miscellaneous">Miscellaneous</option>
                </select>
              </label>
              <label>
                PAYMENT AMOUNT ($)
                <input type="number" step="0.01" required placeholder="Amount" value={accessorialForm.amount} onChange={e => setAccessorialForm(prev => ({ ...prev, amount: e.target.value }))} />
              </label>
              <label>
                WHO PAYS
                <input type="text" placeholder="Broker" value={accessorialForm.who_pays} onChange={e => setAccessorialForm(prev => ({ ...prev, who_pays: e.target.value }))} />
              </label>
              <label>
                DESCRIPTION
                <textarea placeholder="Details..." value={accessorialForm.description} onChange={e => setAccessorialForm(prev => ({ ...prev, description: e.target.value }))} style={{ minHeight: "50px" }} />
              </label>
              <label className="checkbox-label">
                <input type="checkbox" checked={accessorialForm.include_in_payroll} onChange={e => setAccessorialForm(prev => ({ ...prev, include_in_payroll: e.target.checked }))} />
                <span>Include in driver payroll</span>
              </label>
              <button type="submit" className="action-button" style={{ background: "#4f46e5", color: "#fff", border: "none", padding: "0.6rem", fontWeight: 700 }}>
                Add Accessorial
              </button>
            </form>
          </div>
        </div>
      )}

      {/* 5. Add Deduction Modal */}
      {showDeductionModal && (
        <div className="load-drawer-backdrop" onClick={() => setShowDeductionModal(false)}>
          <div className="panel" style={{ width: "min(460px, 96%)", margin: "10vh auto", zIndex: 60, position: "relative", background: "#fff" }} onClick={e => e.stopPropagation()}>
            <div className="load-drawer-header">
              <h3>Add Driver Deduction</h3>
              <button onClick={() => setShowDeductionModal(false)} className="btn-secondary" style={{ padding: "0.25rem 0.5rem" }}>✕</button>
            </div>
            <form onSubmit={handleSaveDeduction} style={{ display: "grid", gap: "0.75rem", padding: "1rem 0" }}>
              <label>
                DEDUCTION TYPE
                <select value={deductionForm.type} onChange={e => setDeductionForm(prev => ({ ...prev, type: e.target.value }))}>
                  <option value="Cash Advance">Cash Advance</option>
                  <option value="Fuel Advance Recovery">Fuel Advance Recovery</option>
                  <option value="Repair Charge">Repair Charge</option>
                  <option value="Insurance Deduction">Insurance Deduction</option>
                  <option value="Equipment Damage">Equipment Damage</option>
                  <option value="Other">Other</option>
                </select>
              </label>
              <label>
                DEDUCTION AMOUNT ($)
                <input type="number" step="0.01" required placeholder="Amount" value={deductionForm.amount} onChange={e => setDeductionForm(prev => ({ ...prev, amount: e.target.value }))} />
              </label>
              <label>
                DESCRIPTION
                <textarea placeholder="Details..." value={deductionForm.description} onChange={e => setDeductionForm(prev => ({ ...prev, description: e.target.value }))} style={{ minHeight: "50px" }} />
              </label>
              <button type="submit" className="action-button" style={{ background: "#ef4444", color: "#fff", border: "none", padding: "0.6rem", fontWeight: 700 }}>
                Save Deduction
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
