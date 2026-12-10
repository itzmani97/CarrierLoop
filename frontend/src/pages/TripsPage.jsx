import { useState, useEffect, useMemo } from "react";
import { useNavigate } from "react-router-dom";
import { useAppContext, formatCompactDateTime } from "../context/AppContext";

export default function TripsPage() {
  const navigate = useNavigate();
  const {
    token,
    hasPermission,
    tripsList,
    tripsLoading,
    fleet,
    customers,
    tripSearch,
    setTripSearch,
    debouncedTripSearch,
    tripLimit,
    setTripLimit,
    tripPage,
    setTripPage,
    tripTotal,
    tripPages,
    tripSort,
    setTripSort,
    tripStatusFilter,
    setTripStatusFilter,
    tripDriverFilter,
    setTripDriverFilter,
    tripTruckFilter,
    setTripTruckFilter,
    tripCustomerFilter,
    setTripCustomerFilter,
    tripBrokerFilter,
    setTripBrokerFilter,
    
    loadTabSpecificData,
    fetchTripDetails,
    handleUpdateTrip,
    handleSplitTrip,
    handleDeleteTrip,
    addTripStop,
    updateTripStop,
    deleteTripStop,
    reorderTripStops,
    addTripEmptyMiles,
    deleteTripEmptyMiles,
    addTripAccessorial,
    deleteTripAccessorial,
    addTripDeduction,
    deleteTripDeduction,
    approveDriverPayroll,
    updatePayrollAdjustments,
    showToast
  } = useAppContext();

  // Selected trip for the workspace view
  const [selectedTripId, setSelectedTripId] = useState(null);
  const [tripDetails, setTripDetails] = useState(null);
  const [detailsLoading, setDetailsLoading] = useState(false);

  // Modals state
  const [showSplitModal, setShowSplitModal] = useState(false);
  const [showStopModal, setShowStopModal] = useState(false);
  const [showEmptyMilesModal, setShowEmptyMilesModal] = useState(false);
  const [showAccessorialModal, setShowAccessorialModal] = useState(false);
  const [showDeductionModal, setShowDeductionModal] = useState(false);

  // Form states
  const [splitForm, setSplitForm] = useState({ split_location: "", driver_id: "", truck_id: "", trailer_id: "" });
  const [stopForm, setStopForm] = useState({ id: null, type: "Delivery", address: "", city: "", state: "", postal_code: "", country: "USA", appointment: "", notes: "" });
  const [emptyMilesForm, setEmptyMilesForm] = useState({ from_address: "", to_address: "", reason: "Deadhead", miles: "", auto_calculate: true, paid: true, include_in_payroll: true });
  const [accessorialForm, setAccessorialForm] = useState({ type: "Live Pickup", description: "", amount: "", who_pays: "Broker", include_in_payroll: true });
  const [deductionForm, setDeductionForm] = useState({ type: "Cash Advance", description: "", amount: "" });
  const [editingPayroll, setEditingPayroll] = useState(false);
  const [payrollEditDraft, setPayrollEditDraft] = useState({ loaded_miles: '', empty_miles: '', mileage_rate: '', accessorials_pay: '', deductions_amount: '', net_pay: '' });

  useEffect(() => {
    if (token) {
      loadTabSpecificData("Trips");
    }
  }, [
    token,
    tripPage,
    tripLimit,
    debouncedTripSearch,
    tripSort,
    tripStatusFilter,
    tripDriverFilter,
    tripTruckFilter,
    tripCustomerFilter,
    tripBrokerFilter
  ]);

  // Load specific trip details when workspace opens
  const openWorkspace = async (tripId) => {
    setSelectedTripId(tripId);
    setDetailsLoading(true);
    try {
      const data = await fetchTripDetails(tripId);
      setTripDetails(data);
    } catch (err) {
      showToast("Error loading trip details: " + err.message);
      setSelectedTripId(null);
    } finally {
      setDetailsLoading(false);
    }
  };

  const refreshWorkspace = async () => {
    if (!selectedTripId) return;
    try {
      const data = await fetchTripDetails(selectedTripId);
      setTripDetails(data);
    } catch (err) {
      console.error("Workspace refresh failed:", err);
    }
  };

  const closeWorkspace = () => {
    setSelectedTripId(null);
    setTripDetails(null);
    loadTabSpecificData("Trips");
  };

  // Handle Dispatch Change auto-save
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

  // ═══ STOPS OPERATIONS ═══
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

    // Swap
    const temp = stopsCopy[index];
    stopsCopy[index] = stopsCopy[targetIdx];
    stopsCopy[targetIdx] = temp;

    try {
      await reorderStops(tripDetails.id, stopsCopy.map(s => s.id));
    } catch (err) {
      showToast("Failed to reorder stops: " + err.message);
    }
  };

  const reorderStops = async (tripId, orderedIds) => {
    await reorderTripStops(tripId, orderedIds);
    await refreshWorkspace();
  };

  // ═══ EMPTY MILES OPERATIONS ═══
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

  // ═══ ACCESSORIALS OPERATIONS ═══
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

  // ═══ DEDUCTIONS OPERATIONS ═══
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

  const handleDeleteTripClick = async (tripId, tripNumber) => {
    if (window.confirm(`Are you sure you want to delete Trip #${tripNumber}? This will delete all stops, timeline logs, and payroll records, and revert the load to undispatched status.`)) {
      try {
        await handleDeleteTrip(tripId);
      } catch (err) {
        showToast("Failed to delete trip: " + err.message);
      }
    }
  };

  // ═══ TRIP SPLIT OPERATIONS ═══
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
      setSplitForm({ split_location: "", driver_id: "", truck_id: "", trailer_id: "" });
      showToast("Trip split completed!");
      closeWorkspace();
    } catch (err) {
      showToast("Failed to split trip: " + err.message);
    }
  };

  // ═══ PAYROLL OPERATIONS ═══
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

  // Helper to color code statuses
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

  // ═══ RENDER WORKSPACE VIEW ═══
  if (selectedTripId) {
    if (detailsLoading || !tripDetails) {
      return (
        <div style={{ padding: "3rem", textAlign: "center", fontSize: "1.2rem", color: "var(--text-muted)" }}>
          Loading dispatch workspace details...
        </div>
      );
    }

    // Compute payroll preview on the fly
    const loadedMilesVal = Number(tripDetails.loaded_miles || 0);
    const emptyMilesVal = Number(tripDetails.empty_miles || 0);
    const accessorialsSum = (tripDetails.accessorials || [])
      .filter(a => a.include_in_payroll)
      .reduce((sum, curr) => sum + Number(curr.amount || 0), 0);
    const deductionsSum = (tripDetails.deductions || [])
      .reduce((sum, curr) => sum + Number(curr.amount || 0), 0);

    // Fallback estimate when payroll record not yet generated:
    // use the payroll's recorded rate if available, otherwise backend defaults (0.65/mi loaded, 0.50/mi empty)
    const fallbackMileageRate = Number(tripDetails.payroll?.mileage_rate || 0.65);
    const fallbackEmptyRate = 0.50;
    const fallbackNetPay = (loadedMilesVal * fallbackMileageRate) + (emptyMilesVal * fallbackEmptyRate) + accessorialsSum - deductionsSum;

    const isCompleted = tripDetails.status === "Delivered" || tripDetails.status === "Closed";

    return (
      <div style={{ display: "flex", flexDirection: "column", height: "calc(100vh - 100px)", background: "#f8fafc" }}>
        {/* Header */}
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "0.85rem 1.5rem", background: "#fff", borderBottom: "1px solid var(--line)", boxShadow: "0 1px 3px rgba(0,0,0,0.05)", zIndex: 10 }}>
          <div style={{ display: "flex", alignItems: "center", gap: "1rem" }}>
            <button onClick={closeWorkspace} className="btn-secondary" style={{ padding: "0.4rem 0.8rem", display: "flex", alignItems: "center", gap: "0.3rem" }}>
              ⬅ Back to Board
            </button>
            <h2 style={{ margin: 0, fontSize: "1.25rem", color: "#1e293b", fontWeight: 700 }}>
              Dispatch Workspace — Trip #{tripDetails.trip_number}
            </h2>
            <span style={getStatusBadgeStyle(tripDetails.status)}>{tripDetails.status}</span>
          </div>
          <div style={{ display: "flex", gap: "0.75rem" }}>
            <button onClick={() => {
              setSplitForm({ split_location: "", driver_id: "", truck_id: "", trailer_id: "" });
              setShowSplitModal(true);
            }} className="action-button" style={{ background: "#6366f1", color: "#fff", border: "none", borderRadius: "6px", padding: "0.45rem 1rem", fontSize: "0.85rem", cursor: "pointer", fontWeight: 600 }}>
              🔗 Split Trip
            </button>
            <button 
              onClick={async () => {
                if (window.confirm(`Are you sure you want to delete Trip #${tripDetails.trip_number}? This will delete all stops, logs, payroll records, and revert the load to undispatched status.`)) {
                  try {
                    await handleDeleteTrip(tripDetails.id);
                    closeWorkspace();
                  } catch (err) {
                    showToast("Failed to delete trip: " + err.message);
                  }
                }
              }} 
              className="action-button" 
              style={{ background: "#ef4444", color: "#fff", border: "none", borderRadius: "6px", padding: "0.45rem 1rem", fontSize: "0.85rem", cursor: "pointer", fontWeight: 600 }}
            >
              🗑️ Delete Trip
            </button>
          </div>
        </div>

        {/* Panel Container */}
        <div className="workspace-container" style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(320px, 1fr))", gap: "1.5rem", padding: "1.5rem" }}>
          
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
                      <div style={{ display: "flex", gap: "0.3rem" }}>
                        <button
                          type="button"
                          disabled={index === 0}
                          onClick={() => handleMoveStop(index, -1)}
                          style={{ background: "#f8fafc", border: "1px solid #cbd5e1", width: "22px", height: "22px", borderRadius: "4px", display: "inline-flex", alignItems: "center", justifyContent: "center", cursor: "pointer", fontSize: "0.65rem", padding: 0 }}
                          title="Move Up"
                        >
                          ▲
                        </button>
                        <button
                          type="button"
                          disabled={index === (tripDetails.stops || []).length - 1}
                          onClick={() => handleMoveStop(index, 1)}
                          style={{ background: "#f8fafc", border: "1px solid #cbd5e1", width: "22px", height: "22px", borderRadius: "4px", display: "inline-flex", alignItems: "center", justifyContent: "center", cursor: "pointer", fontSize: "0.65rem", padding: 0 }}
                          title="Move Down"
                        >
                          ▼
                        </button>
                        <button
                          type="button"
                          onClick={() => handleEditStopClick(stop)}
                          style={{ background: "#f8fafc", border: "1px solid #cbd5e1", width: "22px", height: "22px", borderRadius: "4px", display: "inline-flex", alignItems: "center", justifyContent: "center", cursor: "pointer", fontSize: "0.65rem", padding: 0 }}
                          title="Edit Stop"
                        >
                          ✏️
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteStopClick(stop.id)}
                          style={{ background: "#fee2e2", border: "1px solid #fecaca", width: "22px", height: "22px", borderRadius: "4px", display: "inline-flex", alignItems: "center", justifyContent: "center", cursor: "pointer", fontSize: "0.65rem", padding: 0, color: "#ef4444" }}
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
            <h3 style={{ margin: 0, fontSize: "1.05rem", fontWeight: 800, color: "#1e293b", borderBottom: "2px solid #6366f1", paddingBottom: "0.5rem" }}>
              Operations & Crew Control
            </h3>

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

        {/* ═══ WORKSPACE MODALS ═══ */}

        {/* 1. Split Trip Modal */}
        {showSplitModal && (
          <div className="fleet-popup-backdrop" onClick={() => setShowSplitModal(false)}>
            <div className="fleet-popup" onClick={e => e.stopPropagation()}>
              <div className="load-drawer-header">
                <h3>Split Dispatch Trip</h3>
                <button onClick={() => setShowSplitModal(false)} className="btn-secondary" style={{ padding: "0.25rem 0.5rem" }}>✕</button>
              </div>
              <form onSubmit={handleTriggerSplit} style={{ display: "grid", gap: "0.75rem", padding: "1rem 0" }}>
                <p style={{ fontSize: "0.82rem", color: "var(--text-muted)", margin: "0 0 0.5rem 0" }}>
                  This will end the current Trip at the split location and create a new consecutive Trip starting from that location.
                </p>
                <label style={{ display: "flex", flexDirection: "column", fontSize: "0.78rem", fontWeight: 700 }}>
                  SPLIT/RELAY LOCATION
                  <input
                    type="text"
                    required
                    placeholder="e.g. Chicago, IL or Detroit, MI"
                    value={splitForm.split_location}
                    onChange={e => setSplitForm(prev => ({ ...prev, split_location: e.target.value }))}
                    style={{ marginTop: "0.3rem", padding: "0.55rem", borderRadius: "6px", border: "1px solid var(--line)" }}
                  />
                </label>
                <label style={{ display: "flex", flexDirection: "column", fontSize: "0.78rem", fontWeight: 700 }}>
                  ASSIGN NEXT DRIVER
                  <select
                    value={splitForm.driver_id}
                    onChange={e => setSplitForm(prev => ({ ...prev, driver_id: e.target.value }))}
                    style={{ marginTop: "0.3rem", padding: "0.55rem", borderRadius: "6px", border: "1px solid var(--line)" }}
                  >
                    <option value="">Select driver</option>
                    {(fleet.drivers || []).map(d => (
                      <option key={d.id} value={d.id}>{d.full_name} ({d.status})</option>
                    ))}
                  </select>
                </label>
                <label style={{ display: "flex", flexDirection: "column", fontSize: "0.78rem", fontWeight: 700 }}>
                  ASSIGN NEXT TRUCK
                  <select
                    value={splitForm.truck_id}
                    onChange={e => setSplitForm(prev => ({ ...prev, truck_id: e.target.value }))}
                    style={{ marginTop: "0.3rem", padding: "0.55rem", borderRadius: "6px", border: "1px solid var(--line)" }}
                  >
                    <option value="">Select truck</option>
                    {(fleet.trucks || []).map(t => (
                      <option key={t.id} value={t.id}>{t.unit_number} ({t.status})</option>
                    ))}
                  </select>
                </label>
                <label style={{ display: "flex", flexDirection: "column", fontSize: "0.78rem", fontWeight: 700 }}>
                  ASSIGN NEXT TRAILER
                  <select
                    value={splitForm.trailer_id}
                    onChange={e => setSplitForm(prev => ({ ...prev, trailer_id: e.target.value }))}
                    style={{ marginTop: "0.3rem", padding: "0.55rem", borderRadius: "6px", border: "1px solid var(--line)" }}
                  >
                    <option value="">Select trailer</option>
                    {(fleet.trailers || []).map(t => (
                      <option key={t.id} value={t.id}>{t.trailer_number} ({t.status})</option>
                    ))}
                  </select>
                </label>
                <button type="submit" className="action-button" style={{ background: "#6366f1", color: "#fff", border: "none", padding: "0.6rem", borderRadius: "6px", cursor: "pointer", fontWeight: 700, marginTop: "0.5rem" }}>
                  Confirm Split Operational Legs
                </button>
              </form>
            </div>
          </div>
        )}

        {/* 2. Add/Edit Stop Modal */}
        {showStopModal && (
          <div className="fleet-popup-backdrop" onClick={() => setShowStopModal(false)}>
            <div className="fleet-popup" onClick={e => e.stopPropagation()}>
              <div className="load-drawer-header">
                <h3>{stopForm.id ? "Edit Stop Details" : "Add Stop to Route"}</h3>
                <button onClick={() => setShowStopModal(false)} className="btn-secondary" style={{ padding: "0.25rem 0.5rem" }}>✕</button>
              </div>
              <form onSubmit={handleSaveStop} style={{ display: "grid", gap: "0.75rem", padding: "1rem 0" }}>
                <label style={{ display: "flex", flexDirection: "column", fontSize: "0.78rem", fontWeight: 700 }}>
                  STOP TYPE
                  <select value={stopForm.type} onChange={e => setStopForm(prev => ({ ...prev, type: e.target.value }))} style={{ marginTop: "0.3rem", padding: "0.55rem", borderRadius: "6px", border: "1px solid var(--line)" }}>
                    <option value="Pickup">Pickup</option>
                    <option value="Delivery">Delivery</option>
                    <option value="Relay">Relay</option>
                  </select>
                </label>
                <label style={{ display: "flex", flexDirection: "column", fontSize: "0.78rem", fontWeight: 700 }}>
                  CITY / STATE
                  <input type="text" required placeholder="e.g. Chicago, IL" value={stopForm.city} onChange={e => setStopForm(prev => ({ ...prev, city: e.target.value }))} style={{ marginTop: "0.3rem", padding: "0.55rem", borderRadius: "6px", border: "1px solid var(--line)" }} />
                </label>
                <label style={{ display: "flex", flexDirection: "column", fontSize: "0.78rem", fontWeight: 700 }}>
                  STREET ADDRESS
                  <input type="text" placeholder="e.g. 123 Main St" value={stopForm.address} onChange={e => setStopForm(prev => ({ ...prev, address: e.target.value }))} style={{ marginTop: "0.3rem", padding: "0.55rem", borderRadius: "6px", border: "1px solid var(--line)" }} />
                </label>
                <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "0.5rem" }}>
                  <label style={{ display: "flex", flexDirection: "column", fontSize: "0.78rem", fontWeight: 700 }}>
                    POSTAL CODE
                    <input type="text" placeholder="e.g. 60601" value={stopForm.postal_code} onChange={e => setStopForm(prev => ({ ...prev, postal_code: e.target.value }))} style={{ marginTop: "0.3rem", padding: "0.55rem", borderRadius: "6px", border: "1px solid var(--line)" }} />
                  </label>
                  <label style={{ display: "flex", flexDirection: "column", fontSize: "0.78rem", fontWeight: 700 }}>
                    COUNTRY
                    <input type="text" placeholder="USA/Canada" value={stopForm.country} onChange={e => setStopForm(prev => ({ ...prev, country: e.target.value }))} style={{ marginTop: "0.3rem", padding: "0.55rem", borderRadius: "6px", border: "1px solid var(--line)" }} />
                  </label>
                </div>
                <label style={{ display: "flex", flexDirection: "column", fontSize: "0.78rem", fontWeight: 700 }}>
                  APPOINTMENT DATE & TIME
                  <input type="datetime-local" value={stopForm.appointment} onChange={e => setStopForm(prev => ({ ...prev, appointment: e.target.value }))} style={{ marginTop: "0.3rem", padding: "0.55rem", borderRadius: "6px", border: "1px solid var(--line)" }} />
                </label>
                <label style={{ display: "flex", flexDirection: "column", fontSize: "0.78rem", fontWeight: 700 }}>
                  STOP NOTES
                  <textarea placeholder="e.g. Call shipper before arrival, dock 12..." value={stopForm.notes} onChange={e => setStopForm(prev => ({ ...prev, notes: e.target.value }))} style={{ marginTop: "0.3rem", padding: "0.55rem", borderRadius: "6px", border: "1px solid var(--line)", minHeight: "60px" }} />
                </label>
                <button type="submit" className="action-button" style={{ background: "#10b981", color: "#fff", border: "none", padding: "0.6rem", borderRadius: "6px", cursor: "pointer", fontWeight: 700 }}>
                  Save Stop Details
                </button>
              </form>
            </div>
          </div>
        )}

        {/* 3. Add Empty Miles Modal */}
        {showEmptyMilesModal && (
          <div className="fleet-popup-backdrop" onClick={() => setShowEmptyMilesModal(false)}>
            <div className="fleet-popup" onClick={e => e.stopPropagation()}>
              <div className="load-drawer-header">
                <h3>Add Empty Miles Leg</h3>
                <button onClick={() => setShowEmptyMilesModal(false)} className="btn-secondary" style={{ padding: "0.25rem 0.5rem" }}>✕</button>
              </div>
              <form onSubmit={handleSaveEmptyMiles} style={{ display: "grid", gap: "0.75rem", padding: "1rem 0" }}>
                <label style={{ display: "flex", flexDirection: "column", fontSize: "0.78rem", fontWeight: 700 }}>
                  FROM LOCATION
                  <input type="text" required placeholder="e.g. Detroit, MI" value={emptyMilesForm.from_address} onChange={e => setEmptyMilesForm(prev => ({ ...prev, from_address: e.target.value }))} style={{ marginTop: "0.3rem", padding: "0.55rem", borderRadius: "6px", border: "1px solid var(--line)" }} />
                </label>
                <label style={{ display: "flex", flexDirection: "column", fontSize: "0.78rem", fontWeight: 700 }}>
                  TO LOCATION
                  <input type="text" required placeholder="e.g. Chicago, IL" value={emptyMilesForm.to_address} onChange={e => setEmptyMilesForm(prev => ({ ...prev, to_address: e.target.value }))} style={{ marginTop: "0.3rem", padding: "0.55rem", borderRadius: "6px", border: "1px solid var(--line)" }} />
                </label>
                <label style={{ display: "flex", flexDirection: "column", fontSize: "0.78rem", fontWeight: 700 }}>
                  REASON
                  <input type="text" placeholder="e.g. Deadhead to load pickup" value={emptyMilesForm.reason} onChange={e => setEmptyMilesForm(prev => ({ ...prev, reason: e.target.value }))} style={{ marginTop: "0.3rem", padding: "0.55rem", borderRadius: "6px", border: "1px solid var(--line)" }} />
                </label>
                <div style={{ display: "flex", gap: "1rem", alignItems: "center" }}>
                  <label style={{ display: "flex", gap: "0.3rem", alignItems: "center", fontSize: "0.78rem", fontWeight: 700 }}>
                    <input type="checkbox" checked={emptyMilesForm.auto_calculate} onChange={e => setEmptyMilesForm(prev => ({ ...prev, auto_calculate: e.target.checked }))} />
                    Auto Calculate Distance (ORS API)
                  </label>
                </div>
                {!emptyMilesForm.auto_calculate && (
                  <label style={{ display: "flex", flexDirection: "column", fontSize: "0.78rem", fontWeight: 700 }}>
                    MANUAL MILES
                    <input type="number" required placeholder="e.g. 280" value={emptyMilesForm.miles} onChange={e => setEmptyMilesForm(prev => ({ ...prev, miles: e.target.value }))} style={{ marginTop: "0.3rem", padding: "0.55rem", borderRadius: "6px", border: "1px solid var(--line)" }} />
                  </label>
                )}
                <div style={{ display: "flex", gap: "1rem" }}>
                  <label style={{ display: "flex", gap: "0.3rem", alignItems: "center", fontSize: "0.78rem", fontWeight: 700 }}>
                    <input type="checkbox" checked={emptyMilesForm.paid} onChange={e => setEmptyMilesForm(prev => ({ ...prev, paid: e.target.checked }))} />
                    Paid deadhead
                  </label>
                  <label style={{ display: "flex", gap: "0.3rem", alignItems: "center", fontSize: "0.78rem", fontWeight: 700 }}>
                    <input type="checkbox" checked={emptyMilesForm.include_in_payroll} onChange={e => setEmptyMilesForm(prev => ({ ...prev, include_in_payroll: e.target.checked }))} />
                    Include in payroll
                  </label>
                </div>
                <button type="submit" className="action-button" style={{ background: "#4f46e5", color: "#fff", border: "none", padding: "0.6rem", borderRadius: "6px", cursor: "pointer", fontWeight: 700 }}>
                  Save Empty Miles Leg
                </button>
              </form>
            </div>
          </div>
        )}

        {/* 4. Add Accessorial Modal */}
        {showAccessorialModal && (
          <div className="fleet-popup-backdrop" onClick={() => setShowAccessorialModal(false)}>
            <div className="fleet-popup" onClick={e => e.stopPropagation()}>
              <div className="load-drawer-header">
                <h3>Add Trip Accessorial Payout</h3>
                <button onClick={() => setShowAccessorialModal(false)} className="btn-secondary" style={{ padding: "0.25rem 0.5rem" }}>✕</button>
              </div>
              <form onSubmit={handleSaveAccessorial} style={{ display: "grid", gap: "0.75rem", padding: "1rem 0" }}>
                <label style={{ display: "flex", flexDirection: "column", fontSize: "0.78rem", fontWeight: 700 }}>
                  ACCESSORIAL TYPE
                  <select value={accessorialForm.type} onChange={e => setAccessorialForm(prev => ({ ...prev, type: e.target.value }))} style={{ marginTop: "0.3rem", padding: "0.55rem", borderRadius: "6px", border: "1px solid var(--line)" }}>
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
                <label style={{ display: "flex", flexDirection: "column", fontSize: "0.78rem", fontWeight: 700 }}>
                  PAYMENT AMOUNT ($)
                  <input type="number" step="0.01" required placeholder="e.g. 150.00" value={accessorialForm.amount} onChange={e => setAccessorialForm(prev => ({ ...prev, amount: e.target.value }))} style={{ marginTop: "0.3rem", padding: "0.55rem", borderRadius: "6px", border: "1px solid var(--line)" }} />
                </label>
                <label style={{ display: "flex", flexDirection: "column", fontSize: "0.78rem", fontWeight: 700 }}>
                  WHO PAYS
                  <input type="text" placeholder="e.g. Broker or Customer" value={accessorialForm.who_pays} onChange={e => setAccessorialForm(prev => ({ ...prev, who_pays: e.target.value }))} style={{ marginTop: "0.3rem", padding: "0.55rem", borderRadius: "6px", border: "1px solid var(--line)" }} />
                </label>
                <label style={{ display: "flex", flexDirection: "column", fontSize: "0.78rem", fontWeight: 700 }}>
                  DESCRIPTION
                  <textarea placeholder="Detention at warehouse for 3 hours..." value={accessorialForm.description} onChange={e => setAccessorialForm(prev => ({ ...prev, description: e.target.value }))} style={{ marginTop: "0.3rem", padding: "0.55rem", borderRadius: "6px", border: "1px solid var(--line)", minHeight: "50px" }} />
                </label>
                <label style={{ display: "flex", gap: "0.3rem", alignItems: "center", fontSize: "0.78rem", fontWeight: 700 }}>
                  <input type="checkbox" checked={accessorialForm.include_in_payroll} onChange={e => setAccessorialForm(prev => ({ ...prev, include_in_payroll: e.target.checked }))} />
                  Include in driver payroll
                </label>
                <button type="submit" className="action-button" style={{ background: "#4f46e5", color: "#fff", border: "none", padding: "0.6rem", borderRadius: "6px", cursor: "pointer", fontWeight: 700 }}>
                  Add Accessorial
                </button>
              </form>
            </div>
          </div>
        )}

        {/* 5. Add Deduction Modal */}
        {showDeductionModal && (
          <div className="fleet-popup-backdrop" onClick={() => setShowDeductionModal(false)}>
            <div className="fleet-popup" onClick={e => e.stopPropagation()}>
              <div className="load-drawer-header">
                <h3>Add Driver Deduction</h3>
                <button onClick={() => setShowDeductionModal(false)} className="btn-secondary" style={{ padding: "0.25rem 0.5rem" }}>✕</button>
              </div>
              <form onSubmit={handleSaveDeduction} style={{ display: "grid", gap: "0.75rem", padding: "1rem 0" }}>
                <label style={{ display: "flex", flexDirection: "column", fontSize: "0.78rem", fontWeight: 700 }}>
                  DEDUCTION TYPE
                  <select value={deductionForm.type} onChange={e => setDeductionForm(prev => ({ ...prev, type: e.target.value }))} style={{ marginTop: "0.3rem", padding: "0.55rem", borderRadius: "6px", border: "1px solid var(--line)" }}>
                    <option value="Cash Advance">Cash Advance</option>
                    <option value="Fuel Advance Recovery">Fuel Advance Recovery</option>
                    <option value="Repair Charge">Repair Charge</option>
                    <option value="Insurance Deduction">Insurance Deduction</option>
                    <option value="Equipment Damage">Equipment Damage</option>
                    <option value="Other">Other</option>
                  </select>
                </label>
                <label style={{ display: "flex", flexDirection: "column", fontSize: "0.78rem", fontWeight: 700 }}>
                  DEDUCTION AMOUNT ($)
                  <input type="number" step="0.01" required placeholder="e.g. 50.00" value={deductionForm.amount} onChange={e => setDeductionForm(prev => ({ ...prev, amount: e.target.value }))} style={{ marginTop: "0.3rem", padding: "0.55rem", borderRadius: "6px", border: "1px solid var(--line)" }} />
                </label>
                <label style={{ display: "flex", flexDirection: "column", fontSize: "0.78rem", fontWeight: 700 }}>
                  DESCRIPTION
                  <textarea placeholder="Fuel card cash advance..." value={deductionForm.description} onChange={e => setDeductionForm(prev => ({ ...prev, description: e.target.value }))} style={{ marginTop: "0.3rem", padding: "0.55rem", borderRadius: "6px", border: "1px solid var(--line)", minHeight: "50px" }} />
                </label>
                <button type="submit" className="action-button" style={{ background: "#ef4444", color: "#fff", border: "none", padding: "0.6rem", borderRadius: "6px", cursor: "pointer", fontWeight: 700 }}>
                  Save Deduction
                </button>
              </form>
            </div>
          </div>
        )}
      </div>
    );
  }

  // ═══ RENDER LIST DISPATCH BOARD VIEW ═══
  return (
    <div style={{ padding: "1.5rem", display: "flex", flexDirection: "column", gap: "1.5rem", background: "#f8fafc", minHeight: "100vh" }}>
      
      {/* Modern Filter Panel */}
      <div style={{ background: "#fff", padding: "1.25rem", borderRadius: "8px", border: "1px solid var(--line)", boxShadow: "0 4px 6px -1px rgba(0, 0, 0, 0.02)", display: "flex", flexDirection: "column", gap: "1rem" }}>
        
        {/* Row 1: Search and Status Quick Filters */}
        <div style={{ display: "flex", gap: "1rem", flexWrap: "wrap", alignItems: "center" }}>
          
          {/* Search bar */}
          <div style={{ display: "flex", alignItems: "center", border: "1px solid var(--line-strong)", borderRadius: "6px", padding: "0.45rem 0.75rem", flex: 1.5, minWidth: "260px" }}>
            <span style={{ fontSize: "1.1rem", marginRight: "0.4rem", color: "#94a3b8" }}>🔍</span>
            <input
              type="text"
              placeholder="Search Trip #, Load ID, Driver name, Truck unit, stops..."
              value={tripSearch}
              onChange={e => { setTripSearch(e.target.value); setTripPage(1); }}
              style={{ border: "none", outline: "none", width: "100%", fontSize: "0.9rem" }}
            />
            {tripSearch && (
              <button onClick={() => setTripSearch("")} style={{ background: "transparent", border: "none", cursor: "pointer", color: "#94a3b8" }}>✕</button>
            )}
          </div>

          {/* Quick status filter list */}
          <div style={{ display: "flex", gap: "0.35rem", flexWrap: "wrap" }}>
            {["all", "Planning", "Assigned", "Dispatched", "At Pickup", "Loaded", "In Transit", "Delivered"].map((status) => (
              <button
                key={status}
                onClick={() => { setTripStatusFilter(status); setTripPage(1); }}
                style={{
                  border: "1px solid var(--line)",
                  borderRadius: "20px",
                  padding: "0.35rem 0.85rem",
                  fontSize: "0.8rem",
                  fontWeight: 600,
                  cursor: "pointer",
                  background: tripStatusFilter === status ? "#6366f1" : "#fff",
                  color: tripStatusFilter === status ? "#fff" : "#475569"
                }}
              >
                {status === "all" ? "All Statuses" : status}
              </button>
            ))}
          </div>
        </div>

        {/* Row 2: Advanced filters */}
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))", gap: "0.75rem", borderTop: "1px solid var(--line)", paddingTop: "1rem" }}>
          
          <label style={{ display: "flex", flexDirection: "column", fontSize: "0.75rem", fontWeight: 700, color: "#64748b" }}>
            DRIVER FILTER
            <select
              value={tripDriverFilter}
              onChange={e => { setTripDriverFilter(e.target.value); setTripPage(1); }}
              style={{ marginTop: "0.25rem", padding: "0.45rem", borderRadius: "6px", border: "1px solid var(--line)", fontSize: "0.82rem" }}
            >
              <option value="all">All Drivers</option>
              {(fleet.drivers || []).map(d => (
                <option key={d.id} value={d.id}>{d.full_name}</option>
              ))}
            </select>
          </label>

          <label style={{ display: "flex", flexDirection: "column", fontSize: "0.75rem", fontWeight: 700, color: "#64748b" }}>
            TRUCK FILTER
            <select
              value={tripTruckFilter}
              onChange={e => { setTripTruckFilter(e.target.value); setTripPage(1); }}
              style={{ marginTop: "0.25rem", padding: "0.45rem", borderRadius: "6px", border: "1px solid var(--line)", fontSize: "0.82rem" }}
            >
              <option value="all">All Trucks</option>
              {(fleet.trucks || []).map(t => (
                <option key={t.id} value={t.id}>{t.unit_number}</option>
              ))}
            </select>
          </label>

          <label style={{ display: "flex", flexDirection: "column", fontSize: "0.75rem", fontWeight: 700, color: "#64748b" }}>
            CUSTOMER FILTER
            <select
              value={tripCustomerFilter}
              onChange={e => { setTripCustomerFilter(e.target.value); setTripPage(1); }}
              style={{ marginTop: "0.25rem", padding: "0.45rem", borderRadius: "6px", border: "1px solid var(--line)", fontSize: "0.82rem" }}
            >
              <option value="all">All Customers</option>
              {(customers || []).map(c => (
                <option key={c.id} value={c.id}>{c.name}</option>
              ))}
            </select>
          </label>

          <label style={{ display: "flex", flexDirection: "column", fontSize: "0.75rem", fontWeight: 700, color: "#64748b" }}>
            SORT BY
            <select
              value={tripSort}
              onChange={e => setTripSort(e.target.value)}
              style={{ marginTop: "0.25rem", padding: "0.45rem", borderRadius: "6px", border: "1px solid var(--line)", fontSize: "0.82rem" }}
            >
              <option value="trip_number_desc">Trip Number (Newest first)</option>
              <option value="trip_number_asc">Trip Number (Oldest first)</option>
              <option value="status_desc">Status (A-Z)</option>
              <option value="status_asc">Status (Z-A)</option>
            </select>
          </label>
        </div>
      </div>

      {/* Trips list display */}
      {tripsLoading ? (
        <div style={{ textAlign: "center", padding: "4rem", fontSize: "1.2rem", color: "var(--text-muted)" }}>
          Loading dispatch board...
        </div>
      ) : tripsList.length === 0 ? (
        <div style={{ textAlign: "center", padding: "5rem", background: "#fff", border: "1px dashed var(--line)", borderRadius: "8px", color: "var(--text-muted)" }}>
          No operational dispatch trips found. Select a different filter or search query.
        </div>
      ) : (
        <div style={{ background: "#fff", border: "1px solid var(--line)", borderRadius: "8px", overflow: "hidden", boxShadow: "0 4px 6px -1px rgba(0, 0, 0, 0.02)" }}>
          <div style={{ overflowX: "auto" }}>
            <table style={{ width: "100%", borderCollapse: "collapse", textAlign: "left" }}>
              <thead>
                <tr style={{ background: "#f8fafc", borderBottom: "1px solid var(--line)", fontSize: "0.8rem", textTransform: "uppercase", letterSpacing: "0.05em", color: "#64748b", fontWeight: 700 }}>
                  <th style={{ padding: "0.9rem 1.25rem" }}>Trip # / Customer</th>
                  <th style={{ padding: "0.9rem 1.25rem" }}>Commercial load #</th>
                  <th style={{ padding: "0.9rem 1.25rem" }}>Assigned Crew</th>
                  <th style={{ padding: "0.9rem 1.25rem" }}>Route Stops</th>
                  <th style={{ padding: "0.9rem 1.25rem", textAlign: "right" }}>Miles</th>
                  <th style={{ padding: "0.9rem 1.25rem" }}>Settlement</th>
                  <th style={{ padding: "0.9rem 1.25rem" }}>Status</th>
                  <th style={{ padding: "0.9rem 1.25rem", textAlign: "center" }}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {tripsList.map(trip => {
                  const firstStop = (trip.stops || [])[0];
                  const lastStop = (trip.stops || [])[(trip.stops || []).length - 1];

                  return (
                    <tr
                      key={trip.id}
                      style={{
                        borderBottom: "1px solid var(--line)",
                        fontSize: "0.88rem",
                        color: "#334155",
                        cursor: "pointer",
                        background: "#fff"
                      }}
                      onClick={() => navigate(`/loads/${trip.load_id}/trips/${trip.id}`)}
                      onMouseEnter={e => e.currentTarget.style.background = "#fafafa"}
                      onMouseLeave={e => e.currentTarget.style.background = "#fff"}
                    >
                      <td style={{ padding: "1.1rem 1.25rem" }}>
                        <div style={{ fontWeight: 700, color: "#4f46e5", fontSize: "0.95rem" }}>
                          Trip #{trip.trip_number}
                        </div>
                        <div style={{ fontSize: "0.78rem", color: "#64748b", fontWeight: 500, marginTop: "2px" }}>
                          {trip.broker_name || "Direct Customer"}
                        </div>
                      </td>
                      <td style={{ padding: "1.1rem 1.25rem" }}>
                        <div style={{ fontWeight: 600, color: "#334155" }}>{trip.load_number}</div>
                        {trip.internal_load_number && <div style={{ fontSize: "0.75rem", color: "#94a3b8" }}>re{trip.internal_load_number}</div>}
                      </td>
                      <td style={{ padding: "1.1rem 1.25rem" }}>
                        <div style={{ fontWeight: 700, color: "#1e293b" }}>{trip.driver_name || "Unassigned"}</div>
                        <div style={{ fontSize: "0.78rem", color: "#64748b", marginTop: "2px" }}>
                          Truck: <strong>{trip.truck_unit || "-"}</strong> • Trlr: <strong>{trip.trailer_number || "-"}</strong>
                        </div>
                      </td>
                      <td style={{ padding: "1.1rem 1.25rem" }}>
                        <div style={{ display: "flex", flexDirection: "column", gap: "2px" }}>
                          {firstStop && lastStop ? (
                            <>
                              <div style={{ fontWeight: 600, color: "#334155" }}>
                                🟢 {firstStop.city} ➡️ 🏁 {lastStop.city}
                              </div>
                              <div style={{ fontSize: "0.75rem", color: "#94a3b8" }}>
                                Route: {trip.stops.length} stop{trip.stops.length === 1 ? "" : "s"}
                              </div>
                            </>
                          ) : (
                            <span style={{ fontStyle: "italic", color: "#94a3b8" }}>No stops configured.</span>
                          )}
                        </div>
                      </td>
                      <td style={{ padding: "1.1rem 1.25rem", textAlign: "right" }}>
                        <div style={{ fontWeight: 700, color: "#334155" }}>
                          {Number(trip.loaded_miles || 0) + Number(trip.empty_miles || 0)} mi
                        </div>
                        <div style={{ fontSize: "0.75rem", color: "#94a3b8", marginTop: "2px" }}>
                          {trip.loaded_miles || 0} loaded • {trip.empty_miles || 0} empty
                        </div>
                      </td>
                      <td style={{ padding: "1.1rem 1.25rem" }}>
                        <span
                          style={{
                            padding: "0.25rem 0.6rem",
                            borderRadius: "4px",
                            fontSize: "0.75rem",
                            fontWeight: 700,
                            background: trip.payroll_status === "Approved" ? "#d1fae5" : "#f1f5f9",
                            color: trip.payroll_status === "Approved" ? "#047857" : "#475569"
                          }}
                        >
                          {trip.payroll_status || "Draft"}
                        </span>
                      </td>
                      <td style={{ padding: "1.1rem 1.25rem" }}>
                        <span style={getStatusBadgeStyle(trip.status)}>{trip.status}</span>
                      </td>
                      <td style={{ padding: "1.1rem 1.25rem", textAlign: "center" }} onClick={e => e.stopPropagation()}>
                        <div style={{ display: "flex", gap: "0.35rem", justifyContent: "center" }}>
                          <button
                            onClick={() => navigate(`/loads/${trip.load_id}/trips/${trip.id}`)}
                            style={{
                              background: "linear-gradient(180deg, #6366f1 0%, #4f46e5 100%)",
                              color: "#fff",
                              border: "none",
                              borderRadius: "6px",
                              padding: "0.4rem 0.8rem",
                              fontSize: "0.78rem",
                              cursor: "pointer",
                              fontWeight: 600,
                              boxShadow: "0 1px 2px rgba(99, 102, 241, 0.15)"
                            }}
                          >
                            Workspace
                          </button>
                          <button
                            onClick={() => handleDeleteTripClick(trip.id, trip.trip_number)}
                            style={{
                              background: "transparent",
                              color: "#ef4444",
                              border: "1px solid #fee2e2",
                              borderRadius: "6px",
                              padding: "0.4rem 0.6rem",
                              fontSize: "0.78rem",
                              cursor: "pointer",
                              fontWeight: 600,
                              transition: "all 0.15s ease"
                            }}
                            onMouseEnter={e => { e.currentTarget.style.background = "#fee2e2"; }}
                            onMouseLeave={e => { e.currentTarget.style.background = "transparent"; }}
                          >
                            🗑️
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* Pagination Footer */}
          {tripPages > 1 && (
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "1rem 1.25rem", background: "#f8fafc", borderTop: "1px solid var(--line)" }}>
              <div style={{ fontSize: "0.82rem", color: "#64748b" }}>
                Showing page <strong>{tripPage}</strong> of <strong>{tripPages}</strong> (Total <strong>{tripTotal}</strong> dispatches)
              </div>
              <div style={{ display: "flex", gap: "0.35rem" }}>
                <button
                  disabled={tripPage <= 1}
                  onClick={() => setTripPage(p => Math.max(p - 1, 1))}
                  className="btn-secondary"
                  style={{ padding: "0.35rem 0.75rem", fontSize: "0.8rem" }}
                >
                  ◀ Previous
                </button>
                <button
                  disabled={tripPage >= tripPages}
                  onClick={() => setTripPage(p => Math.min(p + 1, tripPages))}
                  className="btn-secondary"
                  style={{ padding: "0.35rem 0.75rem", fontSize: "0.8rem" }}
                >
                  Next ▶
                </button>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
