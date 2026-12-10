import { useEffect, useState, useMemo, useRef } from "react";
import { useParams, useNavigate, useSearchParams, Link } from "react-router-dom";
import {
  useAppContext, DateTime30Field, currencies, loadStages, ET_OPTS,
  formatCompactWindow, formatInternalLoadNumber, formatCompactDateTime, Icon
} from "../context/AppContext";
import { AddressAutocompleteInput } from "../App";
import { apiRequest } from "../api";

export default function LoadManagementPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const activeSubTab = searchParams.get("tab") || "overview";

  const {
    token, loads, openLoadDrawer, selectedLoad, refreshSingleLoad, fetchLoadHistory, fetchLoadNotes, fetchLoadWorkspace,
    activeLoadInvoice,
    drawerDraft, setDrawerDraft, saveDrawerDetails, handleDrawerStageChange, handleDrawerDriverChange,
    drawerTrailerSuggestions, drawerSuggestionsLoading, displayedLoadNotes,
    addLoadNote, newLoadNote, setNewLoadNote, editingNoteId, setEditingNoteId, editingNoteMessage,
    setEditingNoteMessage, saveLoadNoteEdit, deleteLoadNote, assignmentHistoryEntries, stageHistoryEntries,
    showToast, fleet, customers, invoices, loadTabSpecificData,
    downloadInvoicePdf, downloadLoadPreviewPdf, hasPermission,
    updatingStageLoadId, isSavingDetails,
    canDeleteLoads, deleteLoad
  } = useAppContext();

  const loadId = Number(id);
  const lastInitializedIdRef = useRef(null);

  const handleCopyTrackingLink = () => {
    if (!selectedLoad?.tracking_token) {
      showToast("No tracking token available for this load", "error");
      return;
    }
    const trackingUrl = `${window.location.origin}/track/${selectedLoad.tracking_token}`;
    navigator.clipboard.writeText(trackingUrl)
      .then(() => showToast("Tracking link copied to clipboard!"))
      .catch((err) => showToast("Failed to copy link: " + err.message, "error"));
  };

  // Initialize load data on mount or ID change
  useEffect(() => {
    async function initLoad() {
      if (!token) return;
      if (lastInitializedIdRef.current === loadId && selectedLoad && selectedLoad.id === loadId) return;

      let found = loads.find(l => l.id === loadId);
      if (!found) {
        try {
          found = await refreshSingleLoad(loadId);
        } catch (err) {
          showToast("Failed to load details: " + err.message);
          return;
        }
      }
      if (found) {
        lastInitializedIdRef.current = loadId;
        openLoadDrawer(found);
        await fetchLoadWorkspace(found.id);
      }
    }
    initLoad();
  }, [loadId, selectedLoad, loads, token]);

  // Local invoice draft state
  const loadInvoice = useMemo(() => {
    if (!selectedLoad) return null;
    if (activeLoadInvoice && (activeLoadInvoice.load_row_id === selectedLoad.id || (selectedLoad.internal_load_number && String(activeLoadInvoice.internal_load_number) === String(selectedLoad.internal_load_number)))) {
      return activeLoadInvoice;
    }
    return invoices.find(
      (inv) =>
        inv.load_row_id === selectedLoad.id ||
        (selectedLoad.internal_load_number &&
          String(inv.internal_load_number) === String(selectedLoad.internal_load_number))
    );
  }, [invoices, selectedLoad, activeLoadInvoice]);

  const [invoiceDraft, setInvoiceDraft] = useState({
    id: null, internal_load_number: "", broker_name: "", amount_usd: "", amount_cad: "",
    submitted_to_name: "", submission_target: "", status: "Draft", customer_id: "",
    due_date: "", submitted_at: ""
  });

  useEffect(() => {
    if (loadInvoice) {
      setInvoiceDraft({
        id: loadInvoice.id || null,
        internal_load_number: loadInvoice.internal_load_number || "",
        broker_name: loadInvoice.broker_name || "",
        amount_usd: loadInvoice.amount_usd ?? "",
        amount_cad: loadInvoice.amount_cad ?? "",
        submitted_to_name: loadInvoice.submitted_to_name || "",
        submission_target: loadInvoice.submission_target || "",
        status: loadInvoice.status || "Draft",
        customer_id: loadInvoice.customer_id || "",
        due_date: loadInvoice.due_date ? String(loadInvoice.due_date).slice(0, 10) : "",
        submitted_at: loadInvoice.submitted_at ? String(loadInvoice.submitted_at).slice(0, 10) : ""
      });
    } else if (selectedLoad) {
      setInvoiceDraft({
        id: null,
        internal_load_number: selectedLoad.internal_load_number || "",
        broker_name: selectedLoad.broker_name || "",
        amount_usd: selectedLoad.currency === "USD" ? selectedLoad.rate : "",
        amount_cad: selectedLoad.currency === "CAD" ? selectedLoad.rate : "",
        submitted_to_name: "",
        submission_target: "",
        status: "Draft",
        customer_id: selectedLoad.customer_id || "",
        due_date: "",
        submitted_at: ""
      });
    }
  }, [loadInvoice, selectedLoad]);

  const [isSavingInvoice, setIsSavingInvoice] = useState(false);

  const handleSaveInvoice = async (e) => {
    e.preventDefault();
    setIsSavingInvoice(true);
    try {
      const payload = {
        ...invoiceDraft,
        amount_usd: invoiceDraft.amount_usd === "" ? null : Number(invoiceDraft.amount_usd),
        amount_cad: invoiceDraft.amount_cad === "" ? null : Number(invoiceDraft.amount_cad),
        customer_id: invoiceDraft.customer_id ? Number(invoiceDraft.customer_id) : null
      };
      const result = await apiRequest(invoiceDraft.id ? `/invoices/${invoiceDraft.id}` : "/invoices", {
        method: invoiceDraft.id ? "PUT" : "POST",
        body: JSON.stringify(payload)
      }, token);
      showToast("Invoice saved successfully!");
      await loadTabSpecificData("Invoices");
      await refreshSingleLoad(loadId);
    } catch (err) {
      showToast("Error saving invoice: " + err.message);
    } finally {
      setIsSavingInvoice(false);
    }
  };

  if (!selectedLoad || !drawerDraft || selectedLoad.id !== loadId) {
    return <LoadManagementSkeleton />;
  }

  const loadTrips = [];

  // Address helper
  const combineAddress = (addr, city) => {
    const cleanAddr = addr ? addr.trim() : "";
    const cleanCity = city ? city.trim() : "";
    if (!cleanAddr) return cleanCity;
    if (!cleanCity) return cleanAddr;
    
    const lowerAddr = cleanAddr.toLowerCase();
    const lowerCity = cleanCity.toLowerCase();
    
    if (lowerAddr.includes(lowerCity)) {
      return cleanAddr;
    }
    
    return `${cleanAddr}, ${cleanCity}`;
  };

  const parseHeaderAddress = (addr, city) => {
    if (!addr) return city || "";
    const parts = addr.split("|");
    const name = parts.length > 1 ? parts[0].trim() : "";
    const street = parts.length > 1 ? parts[1].trim() : parts[0].trim();

    const cleanStreet = (str, nm) => {
      if (!str || !nm) return str;
      const sLower = str.toLowerCase().trim();
      const nLower = nm.toLowerCase().trim();
      if (sLower.startsWith(nLower)) {
        const rest = str.slice(nm.length).trim();
        if (rest.startsWith("-") || rest.startsWith(",") || rest.startsWith("/")) {
          return rest.slice(1).trim();
        }
        return rest || str;
      }
      return str;
    };

    const cleanStr = cleanStreet(street, name);
    const displayAddr = [name, cleanStr].filter(Boolean).join(" - ");
    const cleanCity = city ? city.trim() : "";
    
    if (!displayAddr) return cleanCity;
    if (!cleanCity) return displayAddr;
    
    if (displayAddr.toLowerCase().includes(cleanCity.toLowerCase())) {
      return displayAddr;
    }
    return `${displayAddr}, ${cleanCity}`;
  };

  const autoCalculateDrawerMiles = async (pAddr, dAddr) => {
    if (!pAddr || !dAddr) return;
    try {
      const miles = await calculateOSRMiles(pAddr, dAddr, token);
      if (miles != null) {
        setDrawerDraft(s => ({ ...s, miles: String(miles) }));
      }
    } catch (e) {
      console.error("Auto calculation failed:", e);
    }
  };

  const handleCalculateDrawerMiles = async () => {
    const pStreet = drawerDraft.pickup_street_address || drawerDraft.pickup_address;
    const dStreet = drawerDraft.delivery_street_address || drawerDraft.delivery_address;
    const p = combineAddress(pStreet, drawerDraft.pickup_city);
    const d = combineAddress(dStreet, drawerDraft.delivery_city);
    if (!p || !d) return;
    await autoCalculateDrawerMiles(p, d);
  };

  const getStatusBadgeStyle = (status) => {
    const defaultStyle = { padding: "0.3rem 0.75rem", borderRadius: "12px", fontSize: "0.78rem", fontWeight: 700 };
    switch (status) {
      case "Booked":
        return { ...defaultStyle, background: "#f3f4f6", color: "#374151" };
      case "Going to pickup":
      case "at pickup":
        return { ...defaultStyle, background: "#e0f2fe", color: "#0369a1" };
      case "in yard":
      case "Going to delivery":
        return { ...defaultStyle, background: "#dbeafe", color: "#1d4ed8" };
      case "At Delivery":
      case "Delivered":
        return { ...defaultStyle, background: "#d1fae5", color: "#047857" };
      case "invoiced":
        return { ...defaultStyle, background: "#ecfdf5", color: "#065f46", border: "1px solid #047857" };
      case "Cancelled":
        return { ...defaultStyle, background: "#fee2e2", color: "#b91c1c" };
      default:
        return defaultStyle;
    }
  };

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "1rem" }}>
      {/* CRM persistent summary header */}
      <div className="panel" style={{ marginTop: 0, padding: "1.25rem", borderLeft: "4px solid var(--clr-primary)" }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", flexWrap: "wrap", gap: "1rem" }}>
          <div>
            <div style={{ display: "flex", alignItems: "center", gap: "0.75rem", marginBottom: "0.3rem" }}>
              <h2 style={{ margin: 0, fontSize: "1.5rem", fontWeight: 800 }}>Load #{selectedLoad.load_id}</h2>
              <span style={getStatusBadgeStyle(selectedLoad.stage)}>{selectedLoad.stage}</span>
            </div>
            <div style={{ display: "flex", gap: "1rem", flexWrap: "wrap", fontSize: "0.85rem", color: "var(--ink-muted)" }}>
              <span>Internal #: <strong>{selectedLoad.internal_load_number ? formatInternalLoadNumber(selectedLoad.internal_load_number) : "None"}</strong></span>
              <span>PU#: <strong>{selectedLoad.pu_number || "None"}</strong></span>
              <span>Broker: <strong>{selectedLoad.broker_name || "-"}</strong></span>
              <span>Customer: <strong>{customers.find(c => String(c.id) === String(selectedLoad.customer_id))?.name || "Unassigned"}</strong></span>
            </div>
          </div>
          <div style={{ textAlign: "right" }}>
            {hasPermission("loads.view-financials") && (
              <>
                <div style={{ fontSize: "1.4rem", fontWeight: 800, color: "var(--clr-primary-dark)" }}>
                  {selectedLoad.currency || "USD"} {Number(selectedLoad.rate || 0).toLocaleString(undefined, { minimumFractionDigits: 2 })}
                </div>
                {(() => {
                  const loaded = Number(selectedLoad.miles) || 0;
                  const empty = Number(selectedLoad.empty_miles) || 0;
                  const total = loaded + empty;
                  const rate = Number(selectedLoad.rate) || 0;
                  if (total <= 0 || rate <= 0) return null;
                  const allInRpm = (rate / total).toFixed(2);
                  const curr = selectedLoad.currency === "CAD" ? "CAD " : "$";
                  return (
                    <div style={{ fontSize: "0.82rem", fontWeight: 600, color: "var(--clr-primary, #2563eb)" }}>
                      RPM: {curr}{allInRpm}/mi {empty > 0 && <span style={{ color: "var(--ink-muted)", fontWeight: 400 }}>({loaded} loaded + {empty} empty)</span>}
                    </div>
                  );
                })()}
              </>
            )}
            <div style={{ fontSize: "0.8rem", color: "var(--ink-dim)" }}>
              Created on {new Date(selectedLoad.created_at).toLocaleDateString()}
            </div>
            <div style={{ display: "flex", gap: "0.5rem", justifyContent: "flex-end", marginTop: "0.5rem" }}>
              {selectedLoad.tracking_token && (
                <button
                  type="button"
                  style={{
                    padding: "0.25rem 0.6rem",
                    fontSize: "0.78rem",
                    background: "none",
                    border: "1px solid var(--clr-primary, #6366f1)",
                    color: "var(--clr-primary, #6366f1)",
                    borderRadius: "4px",
                    cursor: "pointer",
                    display: "flex",
                    alignItems: "center",
                    gap: "0.3rem"
                  }}
                  onClick={handleCopyTrackingLink}
                >
                  <span>🔗</span> Copy Tracking
                </button>
              )}
              {canDeleteLoads && (
                <button
                  type="button"
                  className="danger-button"
                  style={{ padding: "0.25rem 0.6rem", fontSize: "0.78rem" }}
                  onClick={async () => {
                    await deleteLoad(selectedLoad);
                    navigate("/loads");
                  }}
                >
                  🗑️ Delete Load
                </button>
              )}
            </div>
          </div>
        </div>

        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginTop: "1rem", paddingTop: "0.85rem", borderTop: "1px solid var(--line)", flexWrap: "wrap", gap: "1rem" }}>
          <div style={{ display: "flex", gap: "1.5rem", fontSize: "0.88rem" }}>
            <div>📍 <strong>Pickup:</strong> {parseHeaderAddress(selectedLoad.pickup_address, selectedLoad.pickup_city)} ({new Date(selectedLoad.pickup_datetime).toLocaleDateString()})</div>
            <div>🏁 <strong>Delivery:</strong> {parseHeaderAddress(selectedLoad.delivery_address, selectedLoad.delivery_city)} ({new Date(selectedLoad.delivery_datetime).toLocaleDateString()})</div>
          </div>
          <div style={{ display: "flex", alignItems: "center", gap: "0.5rem" }}>
            <span style={{ fontSize: "0.78rem", fontWeight: 600, color: "var(--ink-muted)", textTransform: "uppercase" }}>Update Stage:</span>
            <div style={{ display: "flex", alignItems: "center" }}>
              <select
                value={drawerDraft.stage}
                onChange={(e) => handleDrawerStageChange(e.target.value)}
                disabled={updatingStageLoadId === selectedLoad.id}
                style={{ width: "auto", padding: "0.3rem 0.5rem", fontSize: "0.85rem" }}
              >
                {loadStages.map((stage) => (
                  <option key={stage} value={stage}>{stage}</option>
                ))}
              </select>
              {updatingStageLoadId === selectedLoad.id && <span className="inline-spinner" />}
            </div>
          </div>
        </div>
      </div>

      {/* Dynamic Tab Navigation */}
      <div className="tab-row" style={{ display: "flex", gap: "0.25rem", borderBottom: "1px solid var(--line)", paddingBottom: "0.5rem" }}>
        <button className={activeSubTab === "overview" ? "active" : ""} onClick={() => setSearchParams({ tab: "overview" })}>
          Overview
        </button>
        
        <button className={activeSubTab === "invoice" ? "active" : ""} onClick={() => setSearchParams({ tab: "invoice" })}>
          Invoice
        </button>
        <button className={activeSubTab === "timeline" ? "active" : ""} onClick={() => setSearchParams({ tab: "timeline" })}>
          Timeline
        </button>
        <button className={activeSubTab === "notes" ? "active" : ""} onClick={() => setSearchParams({ tab: "notes" })}>
          Notes <span className="nav-badge">{displayedLoadNotes.length}</span>
        </button>
      </div>

      {/* Tab Contents */}
      <div className="tab-content" style={{ marginTop: "0.5rem" }}>
        {activeSubTab === "overview" && (
          <section className="panel" style={{ marginTop: 0 }}>
            <h3 className="section-title">Load Specifications & Assignment</h3>
            <form className="form-grid" onSubmit={(e) => { e.preventDefault(); saveDrawerDetails(); }}>
              <label>
                Load ID
                <input type="text" value={drawerDraft.load_id} onChange={(e) => setDrawerDraft(s => ({ ...s, load_id: e.target.value }))} required />
              </label>
              <label>
                Internal Load Number
                <input type="text" value={drawerDraft.internal_load_number} onChange={(e) => setDrawerDraft(s => ({ ...s, internal_load_number: e.target.value }))} />
              </label>
              <label>
                PU#
                <input type="text" value={drawerDraft.pu_number || ""} onChange={(e) => setDrawerDraft(s => ({ ...s, pu_number: e.target.value }))} />
              </label>
              <label>
                Customer
                <select
                  value={drawerDraft.customer_id || ""}
                  onChange={(e) => {
                    const cid = e.target.value;
                    const cust = customers.find(c => String(c.id) === cid);
                    setDrawerDraft(s => ({
                      ...s,
                      customer_id: cid,
                      broker_name: cust ? cust.name : s.broker_name
                    }));
                  }}
                >
                  <option value="">Select Customer</option>
                  {customers.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
                </select>
              </label>
              <label>
                Broker Name
                <input type="text" value={drawerDraft.broker_name} onChange={(e) => setDrawerDraft(s => ({ ...s, broker_name: e.target.value }))} required />
              </label>

              <label>
                Pickup Location Name
                <input
                  type="text"
                  value={drawerDraft.pickup_location_name || ""}
                  onChange={(e) => setDrawerDraft(s => ({ ...s, pickup_location_name: e.target.value }))}
                  placeholder="Location name (e.g. Walmart DC)"
                />
              </label>
              <label>
                Pickup Street Address
                <AddressAutocompleteInput
                  value={drawerDraft.pickup_street_address || ""}
                  onChange={(e) => setDrawerDraft(s => ({ ...s, pickup_street_address: e.target.value }))}
                  onSelectAddress={addr => {
                    setDrawerDraft(s => ({
                      ...s,
                      pickup_location_name: addr.name || s.pickup_location_name || "",
                      pickup_street_address: addr.address || "",
                      pickup_city: addr.city || s.pickup_city || ""
                    }));
                    autoCalculateDrawerMiles(
                      combineAddress(addr.address, addr.city),
                      combineAddress(drawerDraft.delivery_street_address || drawerDraft.delivery_address, drawerDraft.delivery_city)
                    );
                  }}
                  placeholder="Street address (e.g. 123 Main St)"
                />
              </label>
              <label>
                Pickup City, State
                <input
                  type="text"
                  value={drawerDraft.pickup_city || ""}
                  onChange={(e) => setDrawerDraft(s => ({ ...s, pickup_city: e.target.value }))}
                  placeholder="City, State (e.g. Brantford, ON)"
                  required
                />
              </label>
              <label>
                Pickup Window Start
                <DateTime30Field value={drawerDraft.pickup_datetime} onChange={val => setDrawerDraft(s => ({ ...s, pickup_datetime: val }))} required />
              </label>
              <label>
                Pickup Window End
                <DateTime30Field value={drawerDraft.pickup_window_end} onChange={val => setDrawerDraft(s => ({ ...s, pickup_window_end: val }))} />
              </label>

              <label>
                Delivery Location Name
                <input
                  type="text"
                  value={drawerDraft.delivery_location_name || ""}
                  onChange={(e) => setDrawerDraft(s => ({ ...s, delivery_location_name: e.target.value }))}
                  placeholder="Location name (e.g. Walmart DC)"
                />
              </label>
              <label>
                Delivery Street Address
                <AddressAutocompleteInput
                  value={drawerDraft.delivery_street_address || ""}
                  onChange={(e) => setDrawerDraft(s => ({ ...s, delivery_street_address: e.target.value }))}
                  onSelectAddress={addr => {
                    setDrawerDraft(s => ({
                      ...s,
                      delivery_location_name: addr.name || s.delivery_location_name || "",
                      delivery_street_address: addr.address || "",
                      delivery_city: addr.city || s.delivery_city || ""
                    }));
                    autoCalculateDrawerMiles(
                      combineAddress(drawerDraft.pickup_street_address || drawerDraft.pickup_address, drawerDraft.pickup_city),
                      combineAddress(addr.address, addr.city)
                    );
                  }}
                  placeholder="Street address (e.g. 123 Main St)"
                />
              </label>
              <label>
                Delivery City, State
                <input
                  type="text"
                  value={drawerDraft.delivery_city || ""}
                  onChange={(e) => setDrawerDraft(s => ({ ...s, delivery_city: e.target.value }))}
                  placeholder="City, State (e.g. Lititz, PA)"
                  required
                />
              </label>
              <label>
                Delivery Window Start
                <DateTime30Field value={drawerDraft.delivery_datetime} onChange={val => setDrawerDraft(s => ({ ...s, delivery_datetime: val }))} required />
              </label>
              <label>
                Delivery Window End
                <DateTime30Field value={drawerDraft.delivery_window_end} onChange={val => setDrawerDraft(s => ({ ...s, delivery_window_end: val }))} />
              </label>

              {hasPermission("loads.view-financials") && (
                <>
                  <label>
                    Rate
                    <input type="number" step="0.01" value={drawerDraft.rate} onChange={(e) => setDrawerDraft(s => ({ ...s, rate: e.target.value }))} required />
                  </label>
                  <label>
                    Currency
                    <select value={drawerDraft.currency} onChange={(e) => setDrawerDraft(s => ({ ...s, currency: e.target.value }))}>
                      {currencies.map(c => <option key={c} value={c}>{c}</option>)}
                    </select>
                  </label>
                </>
              )}
              <label>
                <div style={{ display: "flex", justifyContent: "space-between" }}>
                  <span>Loaded Miles</span>
                  <button type="button" className="text-button" style={{ padding: 0, fontSize: "0.8em" }} onClick={handleCalculateDrawerMiles}>
                    📍 Auto-Calc
                  </button>
                </div>
                <input type="number" step="0.01" value={drawerDraft.miles} onChange={(e) => setDrawerDraft(s => ({ ...s, miles: e.target.value }))} />
              </label>
              <label>
                <span>Empty Miles</span>
                <input type="number" step="0.01" placeholder="0" value={drawerDraft.empty_miles ?? ""} onChange={(e) => setDrawerDraft(s => ({ ...s, empty_miles: e.target.value }))} />
              </label>

              {hasPermission("loads.view-financials") && (
                <label>
                  <span>Rate Per Mile (RPM)</span>
                  <div style={{
                    padding: "0.45rem 0.65rem",
                    background: "var(--clr-primary-xsoft, #eff6ff)",
                    border: "1px solid var(--clr-primary, #3b82f6)",
                    borderRadius: "6px",
                    fontWeight: 700,
                    color: "var(--clr-primary-dark, #1d4ed8)",
                    fontSize: "0.9rem",
                    minHeight: "36px",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "space-between",
                    boxSizing: "border-box"
                  }}>
                    {(() => {
                      const loaded = Number(drawerDraft.miles) || 0;
                      const empty = Number(drawerDraft.empty_miles) || 0;
                      const total = loaded + empty;
                      const rate = Number(drawerDraft.rate) || 0;
                      const curr = drawerDraft.currency === "CAD" ? "CAD " : "$";
                      if (total <= 0 || rate <= 0) return <span style={{ color: "var(--ink-muted)" }}>-</span>;
                      const allInRpm = (rate / total).toFixed(2);
                      const loadedRpm = loaded > 0 ? (rate / loaded).toFixed(2) : null;
                      return (
                        <>
                          <span>{curr}{allInRpm}/mi</span>
                          {empty > 0 && (
                            <span style={{ fontSize: "0.72rem", fontWeight: 400, color: "var(--ink-muted)" }}>
                              (Loaded: {curr}{loadedRpm})
                            </span>
                          )}
                        </>
                      );
                    })()}
                  </div>
                </label>
              )}

              <label>
                PARS/PAPS
                <input type="text" value={drawerDraft.pars_paps || ""} onChange={(e) => setDrawerDraft(s => ({ ...s, pars_paps: e.target.value }))} />
              </label>

              <label>
                Customs Broker
                <input type="text" value={drawerDraft.customs_broker || ""} onChange={(e) => setDrawerDraft(s => ({ ...s, customs_broker: e.target.value }))} />
              </label>
              <label>
                Assigned Truck
                <select value={drawerDraft.assigned_truck || ""} onChange={(e) => setDrawerDraft(s => ({ ...s, assigned_truck: e.target.value }))}>
                  <option value="">Unassigned</option>
                  {(fleet.trucks || [])
                    .filter(t => (t.status !== "maintenance" && t.effective_status !== "maintenance") || String(t.id) === String(drawerDraft.assigned_truck))
                    .map(t => (
                      <option key={t.id} value={t.id}>
                        {t.unit_number}{(t.status === "maintenance" || t.effective_status === "maintenance") ? " (In Maintenance)" : ""}
                      </option>
                    ))}
                </select>
              </label>
              <label>
                Assigned Trailer
                <select value={drawerDraft.assigned_trailer || ""} onChange={(e) => setDrawerDraft(s => ({ ...s, assigned_trailer: e.target.value }))}>
                  <option value="">Unassigned</option>
                  {(fleet.trailers || [])
                    .filter(t => (t.status !== "maintenance" && t.effective_status !== "maintenance") || String(t.id) === String(drawerDraft.assigned_trailer))
                    .map(t => (
                      <option key={t.id} value={t.id}>
                        {t.trailer_number}{(t.status === "maintenance" || t.effective_status === "maintenance") ? " (In Maintenance)" : ""}
                      </option>
                    ))}
                </select>
              </label>
              <label>
                Assigned Driver
                <select value={drawerDraft.assigned_driver || ""} onChange={(e) => handleDrawerDriverChange(e.target.value)}>
                  <option value="">Unassigned</option>
                  {(fleet.drivers || [])
                    .filter(d => (!["resigned", "left_company", "terminated"].includes(d.status) && !["resigned", "left_company", "terminated"].includes(d.effective_status)) || String(d.id) === String(drawerDraft.assigned_driver))
                    .map(d => {
                      const isInactive = ["resigned", "left_company", "terminated"].includes(d.status) || ["resigned", "left_company", "terminated"].includes(d.effective_status);
                      return (
                        <option key={d.id} value={d.id}>
                          {d.full_name}{isInactive ? ` (${(d.status || d.effective_status).replace(/_/g, " ")})` : ""}
                        </option>
                      );
                    })}
                </select>
              </label>

              {/* Trailer Suggestions for Driver */}
              {drawerDraft.assigned_driver && (
                <div className="trailer-suggestions" style={{ gridColumn: "span 2", padding: "0.75rem", background: "var(--panel-soft)", borderRadius: "8px", border: "1px solid var(--line)" }}>
                  <strong style={{ fontSize: "0.85rem", color: "var(--clr-primary-dark)" }}>📦 Trailer Suggestions (Driver Last Loads)</strong>
                  {drawerSuggestionsLoading ? (
                    <p className="note" style={{ margin: "0.5rem 0 0 0", fontSize: "0.82rem" }}>Loading trailer history...</p>
                  ) : drawerTrailerSuggestions.length === 0 ? (
                    <p className="note" style={{ margin: "0.5rem 0 0 0", fontSize: "0.82rem" }}>No recent trailer history. You can assign manually.</p>
                  ) : (
                    <div className="suggestion-list" style={{ marginTop: "0.5rem", display: "flex", flexDirection: "column", gap: "0.35rem" }}>
                      {drawerTrailerSuggestions.map((item) => (
                        <button
                          type="button"
                          key={item.trailer_id}
                          className={String(drawerDraft.assigned_trailer) === String(item.trailer_id) ? "active-suggestion" : ""}
                          style={{
                            padding: "0.4rem 0.6rem", fontSize: "0.8rem", textAlign: "left", borderRadius: "4px",
                            border: String(drawerDraft.assigned_trailer) === String(item.trailer_id) ? "2px solid var(--clr-primary)" : "1px solid var(--line)",
                            background: String(drawerDraft.assigned_trailer) === String(item.trailer_id) ? "var(--clr-primary-xsoft)" : "var(--panel)",
                            cursor: "pointer", transition: "all 0.15s ease"
                          }}
                          onClick={() => setDrawerDraft(s => ({ ...s, assigned_trailer: String(item.trailer_id) }))}
                        >
                          Use {item.trailer_number} | Last: {item.last_load_id || "-"} | {item.last_pickup_city || "-"} to {item.last_delivery_city || "-"} | {new Date(item.last_used_at).toLocaleString("en-CA", ET_OPTS)} | {item.use_count} uses
                          {item.active_load_row_id ? ` | ⚠️ In use on active load ${item.active_load_id} (${item.active_stage})` : ""}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )}

              <div className="form-checkbox-group" style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(130px, 1fr))", gap: "0.5rem", gridColumn: "span 2", margin: "0.5rem 0" }}>
                <label className="checkbox-label" style={{ cursor: "pointer" }}>
                  <input type="checkbox" checked={!!drawerDraft.is_reefer} onChange={(e) => setDrawerDraft(s => ({ ...s, is_reefer: e.target.checked }))} />
                  <span>Reefer ❄️</span>
                </label>
                <label className="checkbox-label" style={{ cursor: "pointer" }}>
                  <input type="checkbox" checked={!!drawerDraft.is_hazmat} onChange={(e) => setDrawerDraft(s => ({ ...s, is_hazmat: e.target.checked }))} />
                  <span>Hazmat ☣️</span>
                </label>
                <label className="checkbox-label" style={{ cursor: "pointer" }}>
                  <input type="checkbox" checked={!!drawerDraft.is_team} onChange={(e) => setDrawerDraft(s => ({ ...s, is_team: e.target.checked }))} />
                  <span>Team Driver 👥</span>
                </label>
                <label className="checkbox-label" style={{ cursor: "pointer" }}>
                  <input type="checkbox" checked={!!drawerDraft.is_high_priority} onChange={(e) => setDrawerDraft(s => ({ ...s, is_high_priority: e.target.checked }))} />
                  <span>High Priority 🚨</span>
                </label>
                <label className="checkbox-label" style={{ cursor: "pointer" }}>
                  <input type="checkbox" checked={!!drawerDraft.is_border_crossing} onChange={(e) => setDrawerDraft(s => ({ ...s, is_border_crossing: e.target.checked }))} />
                  <span>Border Crossing 🛃</span>
                </label>
              </div>

              <div style={{ gridColumn: "1 / -1", display: "flex", gap: "1rem", marginTop: "1rem", alignItems: "center", flexWrap: "wrap", justifyContent: "space-between" }}>
                <div style={{ display: "flex", gap: "1rem", alignItems: "center" }}>
                  <button type="submit" disabled={isSavingDetails}>
                    {isSavingDetails ? (
                      <>
                        <span className="button-spinner" /> Saving Details...
                      </>
                    ) : (
                      "Save Details & Assignment"
                    )}
                  </button>

                  {selectedLoad?.tracking_token && (
                    <button
                      type="button"
                      onClick={handleCopyTrackingLink}
                      style={{
                        background: "none",
                        border: "1px solid var(--clr-primary, #6366f1)",
                        color: "var(--clr-primary, #6366f1)",
                        padding: "0.55rem 1.25rem",
                        borderRadius: "6px",
                        cursor: "pointer",
                        fontSize: "0.88rem",
                        fontWeight: 600,
                        display: "flex",
                        alignItems: "center",
                        gap: "0.4rem"
                      }}
                    >
                      <span>🔗</span> Copy Tracking Link
                    </button>
                  )}
                </div>

                {hasPermission("loads.view-financials") && Number(drawerDraft.rate) > 0 && (Number(drawerDraft.miles) > 0 || Number(drawerDraft.empty_miles) > 0) && (() => {
                  const loaded = Number(drawerDraft.miles) || 0;
                  const empty = Number(drawerDraft.empty_miles) || 0;
                  const total = loaded + empty;
                  const rate = Number(drawerDraft.rate) || 0;
                  const allInRpm = total > 0 ? (rate / total).toFixed(2) : "0.00";
                  const loadedRpm = loaded > 0 ? (rate / loaded).toFixed(2) : null;
                  const curr = drawerDraft.currency === "CAD" ? "CAD " : "$";
                  return (
                    <div style={{
                      display: "inline-flex",
                      alignItems: "center",
                      gap: "0.6rem",
                      background: "#f0fdf4",
                      border: "1px solid #86efac",
                      padding: "0.45rem 0.85rem",
                      borderRadius: "6px",
                      color: "#166534",
                      fontSize: "0.85rem",
                      fontWeight: 600
                    }}>
                      <span>Rate: <strong>{curr}{rate.toLocaleString(undefined, { minimumFractionDigits: 2 })}</strong></span>
                      <span>•</span>
                      <span>Total: <strong>{total.toLocaleString()} mi</strong>{empty > 0 ? ` (${loaded} loaded + ${empty} empty)` : ""}</span>
                      <span>•</span>
                      <span style={{ fontSize: "0.92rem", color: "#15803d" }}>RPM: <strong>{curr}{allInRpm}/mi</strong></span>
                      {empty > 0 && loadedRpm && (
                        <span style={{ fontSize: "0.78rem", color: "#4b5563", fontWeight: 400 }}>
                          (Loaded: {curr}{loadedRpm}/mi)
                        </span>
                      )}
                    </div>
                  );
                })()}
              </div>
            </form>
          </section>
        )}

        

        {activeSubTab === "invoice" && (
          <section className="panel" style={{ marginTop: 0 }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "1rem" }}>
              <h3 className="section-title" style={{ margin: 0 }}>Billing & Invoice Information</h3>
              {loadInvoice && (
                <div style={{ display: "flex", gap: "0.5rem" }}>
                  <button type="button" className="action-button" onClick={() => downloadInvoicePdf(loadInvoice.id)}>
                    📥 Download Invoice PDF
                  </button>
                  <button type="button" className="action-button" onClick={() => downloadLoadPreviewPdf(selectedLoad.id)}>
                    📄 Preview Load PDF
                  </button>
                </div>
              )}
            </div>

            <form className="form-grid" onSubmit={handleSaveInvoice}>
              <label>
                Load Number (Internal)
                <input
                  type="text"
                  value={invoiceDraft.internal_load_number}
                  onChange={(e) => setInvoiceDraft(s => ({ ...s, internal_load_number: e.target.value }))}
                  required
                />
              </label>
              <label>
                Broker Name
                <input
                  type="text"
                  value={invoiceDraft.broker_name}
                  onChange={(e) => setInvoiceDraft(s => ({ ...s, broker_name: e.target.value }))}
                  required
                />
              </label>
              <label>
                Amount USD
                <input
                  type="number"
                  step="0.01"
                  value={invoiceDraft.amount_usd}
                  onChange={(e) => setInvoiceDraft(s => ({ ...s, amount_usd: e.target.value }))}
                />
              </label>
              <label>
                Amount CAD
                <input
                  type="number"
                  step="0.01"
                  value={invoiceDraft.amount_cad}
                  onChange={(e) => setInvoiceDraft(s => ({ ...s, amount_cad: e.target.value }))}
                />
              </label>

              <label>
                Submission Target
                <select
                  value={invoiceDraft.submission_target}
                  onChange={(e) => {
                    const target = e.target.value;
                    setInvoiceDraft(s => ({
                      ...s,
                      submission_target: target,
                      submitted_to_name: target === "factoring" ? "IPS" : target === "broker" ? "Broker" : ""
                    }));
                  }}
                >
                  <option value="">None</option>
                  <option value="broker">Broker</option>
                  <option value="factoring">Factoring</option>
                </select>
              </label>
              <label>
                Submitted To
                <input
                  type="text"
                  value={invoiceDraft.submitted_to_name}
                  onChange={(e) => setInvoiceDraft(s => ({ ...s, submitted_to_name: e.target.value }))}
                />
              </label>
              <label>
                Invoice Status
                <select
                  value={invoiceDraft.status}
                  onChange={(e) => setInvoiceDraft(s => ({ ...s, status: e.target.value }))}
                >
                  <option value="Draft">Draft</option>
                  <option value="Submitted">Submitted</option>
                  <option value="Paid">Paid</option>
                </select>
              </label>
              <label>
                Due Date
                <input
                  type="date"
                  value={invoiceDraft.due_date}
                  onChange={(e) => setInvoiceDraft(s => ({ ...s, due_date: e.target.value }))}
                />
              </label>

              <label>
                Submitted At
                <input
                  type="date"
                  value={invoiceDraft.submitted_at}
                  onChange={(e) => setInvoiceDraft(s => ({ ...s, submitted_at: e.target.value }))}
                />
              </label>

              <div style={{ gridColumn: "1 / -1", marginTop: "1rem" }}>
                <button type="submit" disabled={isSavingInvoice}>
                  {isSavingInvoice ? (
                    <>
                      <span className="button-spinner" /> Saving Invoice...
                    </>
                  ) : (
                    invoiceDraft.id ? "Update Billing Info" : "Create Invoice Record"
                  )}
                </button>
              </div>
            </form>
          </section>
        )}

        {activeSubTab === "timeline" && (
          <section className="panel" style={{ marginTop: 0 }}>
            <h3 className="section-title">Operational History Log</h3>
            <div className="history-list" style={{ display: "flex", flexDirection: "column", gap: "1rem", position: "relative" }}>
              {/* Combine and sort history logs */}
              {assignmentHistoryEntries.length === 0 && stageHistoryEntries.length === 0 ? (
                <p style={{ fontStyle: "italic", color: "var(--ink-muted)", textAlign: "center" }}>No logs recorded yet for this load.</p>
              ) : (
                [...assignmentHistoryEntries, ...stageHistoryEntries]
                  .sort((a, b) => new Date(b.changed_at) - new Date(a.changed_at))
                  .map((log) => (
                    <div
                      key={`${log.history_type || "assignment"}-${log.id}`}
                      style={{
                        borderLeft: log.history_type === "stage" ? "2px solid var(--clr-amber)" : "2px solid var(--clr-primary)",
                        paddingLeft: "1.1rem",
                        position: "relative",
                        paddingBottom: "0.5rem"
                      }}
                    >
                      <div
                        style={{
                          position: "absolute", left: "-6px", top: "4px", width: "10px", height: "10px",
                          borderRadius: "50%", background: log.history_type === "stage" ? "var(--clr-amber)" : "var(--clr-primary)"
                        }}
                      />
                      <div style={{ fontSize: "0.85rem", display: "flex", justifyContent: "space-between", flexWrap: "wrap", marginBottom: "0.25rem" }}>
                        <strong>{log.history_type === "stage" ? "🔄 Stage Transition" : "📋 Crew/Unit Assignment Update"}</strong>
                        <span style={{ color: "var(--ink-dim)", fontSize: "0.75rem" }}>
                          {log.changed_at ? new Date(log.changed_at).toLocaleString("en-CA", ET_OPTS) : "Unknown Date"}
                        </span>
                      </div>
                      
                      <div style={{ fontSize: "0.83rem", color: "var(--ink-muted)", display: "flex", flexDirection: "column", gap: "2px" }}>
                        {log.history_type === "stage" ? (
                          <>
                            <div>Stage: <strong>{log.old_stage || "-"}</strong> ➡️ <strong>{log.new_stage || "-"}</strong></div>
                            <div>Changed by: <strong>{log.changed_by_name || "System"}</strong></div>
                          </>
                        ) : (
                          <>
                            <div>Driver: <strong>{log.old_driver_name || "-"}</strong> ➡️ <strong>{log.new_driver_name || "-"}</strong></div>
                            <div>Truck: <strong>{log.old_truck_unit || "-"}</strong> ➡️ <strong>{log.new_truck_unit || "-"}</strong></div>
                            <div>Trailer: <strong>{log.old_trailer_number || "-"}</strong> ➡️ <strong>{log.new_trailer_number || "-"}</strong></div>
                            <div>Reason: <strong>{log.reason || "Dispatch update"}</strong></div>
                            <div>Changed by: <strong>{log.changed_by_name || "System"}</strong></div>
                          </>
                        )}
                      </div>
                    </div>
                  ))
              )}
            </div>
          </section>
        )}


        {activeSubTab === "notes" && (
          <section className="panel" style={{ marginTop: 0 }}>
            <h3 className="section-title">Operational Notes</h3>
            <div className="history-list" style={{ gap: "1rem" }}>
              <div style={{ display: "flex", flexDirection: "column", gap: "0.5rem" }}>
                <textarea
                  value={newLoadNote}
                  onChange={(e) => setNewLoadNote(e.target.value)}
                  placeholder="Enter operational note details..."
                  style={{ minHeight: "80px" }}
                />
                <button type="button" style={{ alignSelf: "flex-end" }} onClick={addLoadNote}>
                  ➕ Add Operational Note
                </button>
              </div>

              {displayedLoadNotes.length === 0 ? (
                <p style={{ fontStyle: "italic", color: "var(--ink-muted)", textAlign: "center", marginTop: "1rem" }}>No notes added yet.</p>
              ) : (
                <div style={{ display: "grid", gap: "0.75rem", marginTop: "1rem" }}>
                  {displayedLoadNotes.map((note) => (
                    <div
                      key={note.id}
                      style={{
                        border: "1px solid var(--line)", borderRadius: "6px", padding: "0.85rem",
                        background: "var(--panel-soft)"
                      }}
                    >
                      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "0.3rem" }}>
                        <span style={{ fontSize: "0.75rem", fontWeight: 700, color: "var(--clr-primary-dark)" }}>
                          👤 {note.created_by_name || "User"}
                        </span>
                        <span style={{ fontSize: "0.72rem", color: "var(--ink-dim)" }}>
                          {new Date(note.created_at).toLocaleString("en-CA", ET_OPTS)}
                        </span>
                      </div>

                      {editingNoteId === note.id ? (
                        <div style={{ display: "grid", gap: "0.5rem", marginTop: "0.3rem" }}>
                          <textarea
                            value={editingNoteMessage}
                            onChange={(e) => setEditingNoteMessage(e.target.value)}
                          />
                          <div style={{ display: "flex", gap: "0.5rem", justifyContent: "flex-end" }}>
                            <button type="button" className="action-button" onClick={() => saveLoadNoteEdit(note.id)}>
                              Save
                            </button>
                            <button
                              type="button"
                              className="action-button"
                              onClick={() => {
                                setEditingNoteId(null);
                                setEditingNoteMessage("");
                              }}
                            >
                              Cancel
                            </button>
                          </div>
                        </div>
                      ) : (
                        <div style={{ display: "flex", justifyContent: "space-between", gap: "1rem", alignItems: "flex-start" }}>
                          <p style={{ margin: 0, fontSize: "0.85rem", color: "var(--ink)" }}>{note.message}</p>
                          {!note.readOnly && (
                            <div style={{ display: "flex", gap: "0.25rem" }}>
                              <button
                                type="button"
                                className="text-button"
                                style={{ padding: "2px" }}
                                onClick={() => {
                                  setEditingNoteId(note.id);
                                  setEditingNoteMessage(note.message);
                                }}
                              >
                                ✏️
                              </button>
                              <button
                                type="button"
                                className="text-button"
                                style={{ padding: "2px", color: "var(--clr-danger)" }}
                                onClick={() => deleteLoadNote(note)}
                              >
                                ✕
                              </button>
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          </section>
        )}
      </div>
    </div>
  );
}

function LoadManagementSkeleton() {
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "1rem" }}>
      <style>{`
        @keyframes skeleton-pulse {
          0% { opacity: 0.6; }
          50% { opacity: 0.35; }
          100% { opacity: 0.6; }
        }
        .skeleton-shimmer {
          animation: skeleton-pulse 1.5s infinite ease-in-out;
        }
        .skeleton-box {
          background: var(--line);
          border-radius: 6px;
        }
      `}</style>

      {/* Skeleton Header Panel */}
      <div className="panel skeleton-shimmer" style={{ marginTop: 0, padding: "1.25rem", borderLeft: "4px solid var(--line)" }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", flexWrap: "wrap", gap: "1rem" }}>
          <div>
            <div className="skeleton-box" style={{ width: "180px", height: "1.8rem", marginBottom: "0.5rem" }} />
            <div style={{ display: "flex", gap: "1rem" }}>
              <div className="skeleton-box" style={{ width: "100px", height: "1rem" }} />
              <div className="skeleton-box" style={{ width: "120px", height: "1rem" }} />
            </div>
          </div>
          <div style={{ display: "flex", flexDirection: "column", alignItems: "flex-end", gap: "0.25rem" }}>
            <div className="skeleton-box" style={{ width: "120px", height: "1.6rem" }} />
            <div className="skeleton-box" style={{ width: "80px", height: "0.8rem" }} />
          </div>
        </div>
        <div style={{ display: "flex", justifyContent: "space-between", marginTop: "1rem", paddingTop: "0.85rem", borderTop: "1px solid var(--line)", flexWrap: "wrap", gap: "1rem" }}>
          <div style={{ display: "flex", gap: "1.5rem" }}>
            <div className="skeleton-box" style={{ width: "200px", height: "1rem" }} />
            <div className="skeleton-box" style={{ width: "200px", height: "1rem" }} />
          </div>
          <div className="skeleton-box" style={{ width: "150px", height: "1.5rem" }} />
        </div>
      </div>

      {/* Skeleton Tabs */}
      <div style={{ display: "flex", gap: "0.5rem", borderBottom: "1px solid var(--line)", paddingBottom: "0.5rem" }} className="skeleton-shimmer">
        <div className="skeleton-box" style={{ width: "80px", height: "2rem" }} />
        <div className="skeleton-box" style={{ width: "80px", height: "2rem" }} />
        <div className="skeleton-box" style={{ width: "80px", height: "2rem" }} />
        <div className="skeleton-box" style={{ width: "80px", height: "2rem" }} />
      </div>

      {/* Skeleton Form Panel */}
      <div className="panel skeleton-shimmer" style={{ marginTop: 0 }}>
        <div className="skeleton-box" style={{ width: "180px", height: "1.2rem", marginBottom: "1.5rem" }} />
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(240px, 1fr))", gap: "1rem" }}>
          {Array.from({ length: 8 }).map((_, idx) => (
            <div key={idx} style={{ display: "flex", flexDirection: "column", gap: "0.35rem" }}>
              <div className="skeleton-box" style={{ width: "80px", height: "0.8rem" }} />
              <div className="skeleton-box" style={{ width: "100%", height: "2rem" }} />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
