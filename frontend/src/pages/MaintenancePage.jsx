import { useEffect, useState, useRef } from "react";
import { useAppContext } from "../context/AppContext";
import { apiRequest } from "../api";

function formatDateOnly(dateVal) {
  if (!dateVal) return "-";
  const dateStr = String(dateVal);
  const match = dateStr.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (match) {
    const [_, year, month, day] = match;
    return `${parseInt(month, 10)}/${parseInt(day, 10)}/${year}`;
  }
  const dt = new Date(dateVal);
  if (isNaN(dt.getTime())) return dateVal;
  return `${dt.getUTCMonth() + 1}/${dt.getUTCDate()}/${dt.getUTCFullYear()}`;
}

export default function MaintenancePage() {
  const {
    maintenanceSubTab, setMaintenanceSubTab,
    filteredMaintenance, maintenanceSearch, setMaintenanceSearch,
    maintenanceReminders, filteredExpenses, expenseSearch, setExpenseSearch,
    newMaintenance, setNewMaintenance,
    newExpense, setNewExpense, newReminder, setNewReminder,
    editingMaintenanceId, editingExpenseId,
    showMaintenanceModal, setShowMaintenanceModal,
    showReminderModal, setShowReminderModal,
    showExpenseModal, setShowExpenseModal,
    canManageMaintenance, canManageFleet,
    editMaintenanceRecord, createMaintenanceRecord, deleteMaintenanceRecord,
    editExpenseRecord, saveExpenseRecord, deleteExpense,
    resetMaintenanceForm, resetExpenseForm,
    createReminder, completeReminder, deleteReminder,
    loadTabSpecificData, token,
    vendorsList, setVendorsList, vendorSearch, setVendorSearch,
    showToast
  } = useAppContext();

  const [vendorNames, setVendorNames] = useState([]);
  const [vendorSuggestions, setVendorSuggestions] = useState([]);
  const [showVendorDropdown, setShowVendorDropdown] = useState(false);
  const [expenseVendorSuggestions, setExpenseVendorSuggestions] = useState([]);
  const [showExpenseVendorDropdown, setShowExpenseVendorDropdown] = useState(false);
  const vendorRef = useRef(null);
  const expenseVendorRef = useRef(null);

  // ── Vendor Management local state ──
  const [showVendorModal, setShowVendorModal] = useState(false);
  const [editingVendorId, setEditingVendorId] = useState(null);
  const [vendorForm, setVendorForm] = useState({ name: "", contact_info: "", phone: "", email: "", address: "", notes: "", is_active: true });
  const [showStatementModal, setShowStatementModal] = useState(false);
  const [statementVendor, setStatementVendor] = useState("");
  const [statementData, setStatementData] = useState(null);
  const [statementLoading, setStatementLoading] = useState(false);

  useEffect(() => {
    loadTabSpecificData("Maintenance");
    fetchVendorNames();
  }, []);

  async function fetchVendorNames() {
    try {
      const names = await apiRequest("/accounting/vendor-names", {}, token);
      setVendorNames(Array.isArray(names) ? names : []);
    } catch (err) { /* ignore */ }
  }

  function handleVendorChange(value) {
    setNewMaintenance((s) => ({ ...s, vendor_name: value }));
    if (value.trim()) {
      const filtered = vendorNames.filter((v) => v.toLowerCase().includes(value.toLowerCase()));
      setVendorSuggestions(filtered);
      setShowVendorDropdown(filtered.length > 0);
    } else {
      setVendorSuggestions([]);
      setShowVendorDropdown(false);
    }
  }

  function selectVendor(name) {
    setNewMaintenance((s) => ({ ...s, vendor_name: name }));
    setShowVendorDropdown(false);
  }

  function handleExpenseVendorChange(value) {
    setNewExpense((s) => ({ ...s, vendor_name: value }));
    if (value.trim()) {
      const filtered = vendorNames.filter((v) => v.toLowerCase().includes(value.toLowerCase()));
      setExpenseVendorSuggestions(filtered);
      setShowExpenseVendorDropdown(filtered.length > 0);
    } else {
      setExpenseVendorSuggestions([]);
      setShowExpenseVendorDropdown(false);
    }
  }

  function selectExpenseVendor(name) {
    setNewExpense((s) => ({ ...s, vendor_name: name }));
    setShowExpenseVendorDropdown(false);
  }

  useEffect(() => {
    function handleClickOutside(e) {
      if (vendorRef.current && !vendorRef.current.contains(e.target)) setShowVendorDropdown(false);
      if (expenseVendorRef.current && !expenseVendorRef.current.contains(e.target)) setShowExpenseVendorDropdown(false);
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  // ── Vendor CRUD ──
  function resetVendorForm() {
    setEditingVendorId(null);
    setVendorForm({ name: "", contact_info: "", phone: "", email: "", address: "", notes: "", is_active: true });
  }

  function openAddVendor() {
    resetVendorForm();
    setShowVendorModal(true);
  }

  function openEditVendor(vendor) {
    setEditingVendorId(vendor.id);
    setVendorForm({ name: vendor.name || "", contact_info: vendor.contact_info || "", phone: vendor.phone || "", email: vendor.email || "", address: vendor.address || "", notes: vendor.notes || "", is_active: vendor.is_active !== false });
    setShowVendorModal(true);
  }

  async function saveVendor(e) {
    e.preventDefault();
    try {
      const payload = { ...vendorForm, name: vendorForm.name.trim() };
      if (editingVendorId) {
        const updated = await apiRequest(`/maintenance/vendors/${editingVendorId}`, { method: "PUT", body: JSON.stringify(payload) }, token);
        setVendorsList((prev) => prev.map((v) => v.id === editingVendorId ? updated : v));
      } else {
        const created = await apiRequest("/maintenance/vendors", { method: "POST", body: JSON.stringify(payload) }, token);
        setVendorsList((prev) => [...prev, created].sort((a, b) => a.name.localeCompare(b.name)));
      }
      fetchVendorNames();
      setShowVendorModal(false);
      resetVendorForm();
    } catch (err) {
      if (err.message?.includes("unique") || err.message?.includes("duplicate") || err.message?.includes("already exists")) {
        showToast("A vendor with that name already exists.");
      } else {
        showToast(err.message);
      }
    }
  }

  async function deleteVendor(vendor) {
    if (!window.confirm(`Delete vendor "${vendor.name}"? This is permanent.`)) return;
    try {
      await apiRequest(`/maintenance/vendors/${vendor.id}`, { method: "DELETE" }, token);
      setVendorsList((prev) => prev.filter((v) => v.id !== vendor.id));
      fetchVendorNames();
    } catch (err) { showToast(err.message); }
  }

  async function openVendorStatement(vendor) {
    setStatementVendor(vendor.name);
    setStatementData(null);
    setShowStatementModal(true);
    setStatementLoading(true);
    try {
      const data = await apiRequest(`/accounting/vendor-statement?vendor_name=${encodeURIComponent(vendor.name)}`, {}, token);
      setStatementData(data);
    } catch (err) {
      setStatementData({ error: err.message });
    } finally {
      setStatementLoading(false);
    }
  }

  const filteredVendors = (vendorsList || []).filter((v) => {
    if (!vendorSearch.trim()) return true;
    const q = vendorSearch.toLowerCase();
    return [v.name, v.contact_info, v.phone, v.email, v.address, v.notes].some((f) => String(f || "").toLowerCase().includes(q));
  });

  return (
    <section className="fleet-grid">
      <nav className="tab-row app-tabs" style={{ marginBottom: "0.25rem" }}>
        <button className={maintenanceSubTab === "reminders" ? "active" : ""} onClick={() => setMaintenanceSubTab("reminders")}>Upcoming Reminders</button>
        <button className={maintenanceSubTab === "records" ? "active" : ""} onClick={() => setMaintenanceSubTab("records")}>Maintenance Records</button>
        <button className={maintenanceSubTab === "expenses" ? "active" : ""} onClick={() => setMaintenanceSubTab("expenses")}>General Expenses</button>
        <button className={maintenanceSubTab === "vendors" ? "active" : ""} onClick={() => setMaintenanceSubTab("vendors")}>Vendors</button>
      </nav>

      {maintenanceSubTab === "reminders" && (
        <section className="panel">
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
            <h3>Upcoming Reminders</h3>
            {canManageFleet && <button type="button" onClick={() => setShowReminderModal(true)}>Add Reminder</button>}
          </div>
          {maintenanceReminders.length === 0 ? (
            <p className="note">No maintenance reminders configured.</p>
          ) : (
            <div className="table-wrap">
              <table>
                <thead>
                  <tr><th>Unit</th><th>Service</th><th>Due Date</th><th>Due Odometer</th><th>Notes</th><th>Status</th><th>Actions</th></tr>
                </thead>
                <tbody>
                  {maintenanceReminders.map((rem, index) => (
                    <tr key={rem.id} className="springy-load-row" style={{ animationDelay: `${index * 0.03}s` }}>
                      <td>{rem.unit_number}</td>
                      <td>{rem.service_type}</td>
                      <td>{formatDateOnly(rem.due_date)}</td>
                      <td>{rem.due_odometer || "-"}</td>
                      <td>{rem.notes || "-"}</td>
                      <td>{rem.is_completed ? "✅ Done" : "⏳ Pending"}</td>
                      <td>
                        <div className="inline-action">
                          {!rem.is_completed && <button type="button" onClick={() => completeReminder(rem)}>Complete</button>}
                          <button type="button" className="danger-button" onClick={() => deleteReminder(rem)}>Delete</button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}

      {maintenanceSubTab === "records" && (
        <section className="panel">
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "1rem" }}>
            <h3>Maintenance Records</h3>
            <div className="inline-action">
              <label>Search
                <input type="text" value={maintenanceSearch} onChange={(e) => setMaintenanceSearch(e.target.value)} placeholder="Search records..." style={{ width: "200px" }} />
              </label>
              {canManageMaintenance && <button type="button" onClick={() => { resetMaintenanceForm(); setShowMaintenanceModal(true); }}>Add Record</button>}
            </div>
          </div>
          {filteredMaintenance.length === 0 ? (
            <p className="note">No maintenance records found.</p>
          ) : (
            <div className="table-wrap">
              <table>
                <thead>
                  <tr><th>Date</th><th>Unit</th><th>Vendor</th><th>Amount</th><th>Description</th><th>Odometer</th><th>Actions</th></tr>
                </thead>
                <tbody>
                  {filteredMaintenance.map((rec, index) => (
                    <tr key={rec.id} className="springy-load-row" style={{ animationDelay: `${index * 0.03}s` }}>
                      <td>{formatDateOnly(rec.service_date)}</td>
                      <td>{rec.unit_number}</td>
                      <td>{rec.vendor_name || "-"}</td>
                      <td>{rec.currency === "CAD" ? "C$" : "$"}{Number(rec.total_amount || 0).toLocaleString(undefined, { minimumFractionDigits: 2 })}</td>
                      <td>{rec.description || "-"}</td>
                      <td>{rec.odometer ? Number(rec.odometer).toLocaleString() : "-"}</td>
                      <td>
                        <div className="inline-action">
                          {canManageMaintenance && <button type="button" onClick={() => editMaintenanceRecord(rec)}>Edit</button>}
                          {canManageMaintenance && <button type="button" className="danger-button" onClick={() => deleteMaintenanceRecord(rec)}>Delete</button>}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}

      {maintenanceSubTab === "expenses" && (
        <section className="panel">
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "1rem" }}>
            <h3>General Expenses</h3>
            <div className="inline-action">
              <label>Search
                <input type="text" value={expenseSearch} onChange={(e) => setExpenseSearch(e.target.value)} placeholder="Search expenses..." style={{ width: "200px" }} />
              </label>
              <button type="button" onClick={() => { resetExpenseForm(); setShowExpenseModal(true); }}>Add Expense</button>
            </div>
          </div>
          {filteredExpenses.length === 0 ? (
            <p className="note">No expenses recorded.</p>
          ) : (
            <div className="table-wrap">
              <table>
                <thead>
                  <tr><th>Date</th><th>Category</th><th>Amount</th><th>Unit</th><th>Description</th><th>Actions</th></tr>
                </thead>
                <tbody>
                  {filteredExpenses.map((exp, index) => (
                    <tr key={exp.id} className="springy-load-row" style={{ animationDelay: `${index * 0.03}s` }}>
                      <td>{formatDateOnly(exp.date)}</td>
                      <td>{exp.category}</td>
                      <td>${Number(exp.amount || 0).toLocaleString(undefined, { minimumFractionDigits: 2 })}</td>
                      <td>{exp.unit_number || "-"}</td>
                      <td>{exp.description || "-"}</td>
                      <td>
                        <div className="inline-action">
                          <button type="button" onClick={() => editExpenseRecord(exp)}>Edit</button>
                          <button type="button" className="danger-button" onClick={() => deleteExpense(exp)}>Delete</button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}

      {maintenanceSubTab === "vendors" && (
        <section className="panel">
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "1rem" }}>
            <h3>Vendors ({(filteredVendors || []).length})</h3>
            <div className="inline-action">
              <label>Search
                <input type="text" value={vendorSearch} onChange={(e) => setVendorSearch(e.target.value)} placeholder="Search vendors..." style={{ width: "200px" }} />
              </label>
              {canManageMaintenance && <button type="button" onClick={openAddVendor}>Add Vendor</button>}
            </div>
          </div>
          {filteredVendors.length === 0 ? (
            <p className="note">No vendors found.</p>
          ) : (
            <div className="table-wrap">
              <table>
                <thead>
                  <tr><th>Name</th><th>Contact</th><th>Phone</th><th>Email</th><th>Address</th><th>Notes</th><th>Status</th><th>Actions</th></tr>
                </thead>
                <tbody>
                  {filteredVendors.map((v, index) => (
                    <tr key={v.id} className="springy-load-row" style={{ animationDelay: `${index * 0.03}s` }}>
                      <td style={{ fontWeight: 600 }}>{v.name}</td>
                      <td>{v.contact_info || "-"}</td>
                      <td>{v.phone || "-"}</td>
                      <td>{v.email || "-"}</td>
                      <td>{v.address || "-"}</td>
                      <td>{v.notes || "-"}</td>
                      <td>{v.is_active ? "✅ Active" : "⏸ Inactive"}</td>
                      <td>
                        <div className="inline-action">
                          <button type="button" onClick={() => openVendorStatement(v)}>Statement</button>
                          {canManageMaintenance && <button type="button" onClick={() => openEditVendor(v)}>Edit</button>}
                          {canManageMaintenance && <button type="button" className="danger-button" onClick={() => deleteVendor(v)}>Delete</button>}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}

      {/* Vendor Modal */}
      {showVendorModal && (
        <div className="load-drawer-backdrop" onClick={() => setShowVendorModal(false)} style={{ display: "flex", justifyContent: "center", alignItems: "center", zIndex: 100 }}>
          <aside className="load-drawer" onClick={(e) => e.stopPropagation()} style={{ width: "min(860px, 95vw)", height: "auto", maxHeight: "90vh", borderRadius: "16px", margin: "auto", display: "flex", flexDirection: "column", overflow: "hidden", boxShadow: "var(--shadow-lg)" }}>
            <div className="load-drawer-header" style={{ flexShrink: 0, padding: "1.25rem 1.5rem", borderBottom: "1px solid var(--line)" }}>
              <h3 style={{ margin: 0, fontSize: "1.20rem", fontWeight: 700 }}>{editingVendorId ? "Edit Vendor" : "Add Vendor"}</h3>
              <button 
                type="button" 
                onClick={() => setShowVendorModal(false)} 
                style={{ 
                  background: "var(--panel-soft)", 
                  color: "var(--ink)", 
                  border: "1px solid var(--line-strong)",
                  borderRadius: "50%",
                  width: "36px",
                  height: "36px",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  fontSize: "1.1rem",
                  cursor: "pointer",
                  transition: "all 0.2s"
                }}
              >
                ✕
              </button>
            </div>
            <form onSubmit={saveVendor} style={{ flex: 1, overflowY: "auto", padding: "1.5rem 2rem", display: "flex", flexDirection: "column", gap: "1.5rem" }}>
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "1.25rem" }}>
                <label style={{ display: "flex", flexDirection: "column", gap: "0.4rem", fontWeight: 600, fontSize: "0.85rem" }}>
                  Name <span style={{ color: "#ef4444" }}>*</span>
                  <input type="text" value={vendorForm.name} onChange={(e) => setVendorForm((s) => ({ ...s, name: e.target.value }))} required placeholder="Vendor name" style={{ padding: "0.6rem 0.8rem", borderRadius: "var(--radius-md)", border: "1px solid var(--line)", background: "var(--panel)" }} />
                </label>
                <label style={{ display: "flex", flexDirection: "column", gap: "0.4rem", fontWeight: 600, fontSize: "0.85rem" }}>
                  Contact Info
                  <input type="text" value={vendorForm.contact_info} onChange={(e) => setVendorForm((s) => ({ ...s, contact_info: e.target.value }))} placeholder="Contact person" style={{ padding: "0.6rem 0.8rem", borderRadius: "var(--radius-md)", border: "1px solid var(--line)", background: "var(--panel)" }} />
                </label>
              </div>

              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "1.25rem" }}>
                <label style={{ display: "flex", flexDirection: "column", gap: "0.4rem", fontWeight: 600, fontSize: "0.85rem" }}>
                  Phone
                  <input type="text" value={vendorForm.phone} onChange={(e) => setVendorForm((s) => ({ ...s, phone: e.target.value }))} placeholder="Phone number" style={{ padding: "0.6rem 0.8rem", borderRadius: "var(--radius-md)", border: "1px solid var(--line)", background: "var(--panel)" }} />
                </label>
                <label style={{ display: "flex", flexDirection: "column", gap: "0.4rem", fontWeight: 600, fontSize: "0.85rem" }}>
                  Email
                  <input type="email" value={vendorForm.email} onChange={(e) => setVendorForm((s) => ({ ...s, email: e.target.value }))} placeholder="Email address" style={{ padding: "0.6rem 0.8rem", borderRadius: "var(--radius-md)", border: "1px solid var(--line)", background: "var(--panel)" }} />
                </label>
              </div>

              <div style={{ display: "grid", gridTemplateColumns: "1fr", gap: "1.25rem" }}>
                <label style={{ display: "flex", flexDirection: "column", gap: "0.4rem", fontWeight: 600, fontSize: "0.85rem" }}>
                  Address
                  <input type="text" value={vendorForm.address} onChange={(e) => setVendorForm((s) => ({ ...s, address: e.target.value }))} placeholder="Address" style={{ padding: "0.6rem 0.8rem", borderRadius: "var(--radius-md)", border: "1px solid var(--line)", background: "var(--panel)" }} />
                </label>
              </div>

              <div style={{ display: "grid", gridTemplateColumns: "1fr", gap: "1.25rem" }}>
                <label style={{ display: "flex", flexDirection: "column", gap: "0.4rem", fontWeight: 600, fontSize: "0.85rem" }}>
                  Notes
                  <textarea value={vendorForm.notes} onChange={(e) => setVendorForm((s) => ({ ...s, notes: e.target.value }))} placeholder="Additional notes" style={{ padding: "0.6rem 0.8rem", borderRadius: "var(--radius-md)", border: "1px solid var(--line)", background: "var(--panel)", minHeight: "100px", resize: "vertical" }} />
                </label>
              </div>

              <label style={{ display: "flex", alignItems: "center", gap: "0.5rem", fontSize: "0.85rem", fontWeight: 600, cursor: "pointer" }}>
                <input type="checkbox" checked={vendorForm.is_active !== false} onChange={(e) => setVendorForm((s) => ({ ...s, is_active: e.target.checked }))} style={{ width: "16px", height: "16px", cursor: "pointer" }} />
                Active Vendor
              </label>

              <div style={{ display: "flex", justifyContent: "flex-end", gap: "0.75rem", marginTop: "0.5rem" }}>
                <button type="button" onClick={() => setShowVendorModal(false)} style={{ background: "var(--panel-soft)", color: "var(--ink)", border: "1px solid var(--line-strong)", padding: "0.6rem 1.25rem", borderRadius: "var(--radius-md)", cursor: "pointer", fontWeight: 600 }}>
                  Cancel
                </button>
                <button type="submit" style={{ padding: "0.6rem 1.5rem" }}>
                  {editingVendorId ? "Update" : "Add"} Vendor
                </button>
              </div>
            </form>
          </aside>
        </div>
      )}

      {/* Vendor Statement Modal */}
      {showStatementModal && (
        <div className="load-drawer-backdrop" onClick={() => setShowStatementModal(false)}>
          <aside className="load-drawer floating-drawer" onClick={(e) => e.stopPropagation()} style={{ width: "min(900px, 96%)", borderRadius: "12px", margin: "1rem" }}>
            <div className="load-drawer-header">
              <h3>Vendor Statement — {statementVendor}</h3>
              <button type="button" onClick={() => setShowStatementModal(false)}>Close</button>
            </div>
            {statementLoading ? (
              <p style={{ padding: "1rem" }}>Loading...</p>
            ) : statementData?.error ? (
              <p className="note" style={{ padding: "1rem" }}>Error: {statementData.error}</p>
            ) : statementData ? (
              <div style={{ padding: "1rem" }}>
                {/* Summary */}
                <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(160px, 1fr))", gap: "0.75rem", marginBottom: "1.5rem" }}>
                  <div style={{ background: "var(--clr-blue-soft)", padding: "0.75rem", borderRadius: "var(--radius)" }}>
                    <div style={{ fontSize: "0.75rem", color: "var(--ink-muted)" }}>Total Owed (USD)</div>
                    <div style={{ fontWeight: 700 }}>${Number(statementData.summary?.total_owed_usd || 0).toLocaleString(undefined, { minimumFractionDigits: 2 })}</div>
                  </div>
                  <div style={{ background: "var(--clr-blue-soft)", padding: "0.75rem", borderRadius: "var(--radius)" }}>
                    <div style={{ fontSize: "0.75rem", color: "var(--ink-muted)" }}>Total Owed (CAD)</div>
                    <div style={{ fontWeight: 700 }}>C${Number(statementData.summary?.total_owed_cad || 0).toLocaleString(undefined, { minimumFractionDigits: 2 })}</div>
                  </div>
                  <div style={{ background: "var(--clr-green-soft)", padding: "0.75rem", borderRadius: "var(--radius)" }}>
                    <div style={{ fontSize: "0.75rem", color: "var(--ink-muted)" }}>Total Paid (USD)</div>
                    <div style={{ fontWeight: 700 }}>${Number(statementData.summary?.total_paid_usd || 0).toLocaleString(undefined, { minimumFractionDigits: 2 })}</div>
                  </div>
                  <div style={{ background: "var(--clr-green-soft)", padding: "0.75rem", borderRadius: "var(--radius)" }}>
                    <div style={{ fontSize: "0.75rem", color: "var(--ink-muted)" }}>Total Paid (CAD)</div>
                    <div style={{ fontWeight: 700 }}>C${Number(statementData.summary?.total_paid_cad || 0).toLocaleString(undefined, { minimumFractionDigits: 2 })}</div>
                  </div>
                  <div style={{ background: "var(--clr-amber-soft)", padding: "0.75rem", borderRadius: "var(--radius)" }}>
                    <div style={{ fontSize: "0.75rem", color: "var(--ink-muted)" }}>Balance (USD)</div>
                    <div style={{ fontWeight: 700 }}>${Number(statementData.summary?.balance_usd || 0).toLocaleString(undefined, { minimumFractionDigits: 2 })}</div>
                  </div>
                  <div style={{ background: "var(--clr-amber-soft)", padding: "0.75rem", borderRadius: "var(--radius)" }}>
                    <div style={{ fontSize: "0.75rem", color: "var(--ink-muted)" }}>Balance (CAD)</div>
                    <div style={{ fontWeight: 700 }}>C${Number(statementData.summary?.balance_cad || 0).toLocaleString(undefined, { minimumFractionDigits: 2 })}</div>
                  </div>
                </div>

                {/* Payables */}
                <h4 style={{ marginBottom: "0.5rem" }}>Payables ({(statementData.payables || []).length})</h4>
                {(statementData.payables || []).length === 0 ? (
                  <p className="note">No payables found for this vendor.</p>
                ) : (
                  <div className="table-wrap" style={{ marginBottom: "1.5rem" }}>
                    <table>
                      <thead>
                        <tr><th>Date</th><th>Due</th><th>Description</th><th>Category</th><th>Owed (USD)</th><th>Owed (CAD)</th><th>Paid (USD)</th><th>Paid (CAD)</th><th>Balance</th><th>Status</th></tr>
                      </thead>
                      <tbody>
                        {statementData.payables.map((p, index) => (
                          <tr key={p.id} className="springy-load-row" style={{ animationDelay: `${index * 0.03}s` }}>
                            <td>{formatDateOnly(p.invoice_date)}</td>
                            <td>{formatDateOnly(p.due_date)}</td>
                            <td>{p.description || "-"}</td>
                            <td>{p.category || "-"}</td>
                            <td>{Number(p.amount_usd || 0) > 0 ? `$${Number(p.amount_usd).toLocaleString(undefined, { minimumFractionDigits: 2 })}` : "-"}</td>
                            <td>{Number(p.amount_cad || 0) > 0 ? `C$${Number(p.amount_cad).toLocaleString(undefined, { minimumFractionDigits: 2 })}` : "-"}</td>
                            <td>{Number(p.paid_usd || 0) > 0 ? `$${Number(p.paid_usd).toLocaleString(undefined, { minimumFractionDigits: 2 })}` : "-"}</td>
                            <td>{Number(p.paid_cad || 0) > 0 ? `C$${Number(p.paid_cad).toLocaleString(undefined, { minimumFractionDigits: 2 })}` : "-"}</td>
                            <td style={{ fontWeight: 600, color: (Number(p.balance_usd || 0) + Number(p.balance_cad || 0)) > 0 ? "var(--clr-danger)" : "var(--clr-green)" }}>
                              {Number(p.balance_usd || 0) > 0 ? `$${Number(p.balance_usd).toLocaleString(undefined, { minimumFractionDigits: 2 })}` : ""}
                              {Number(p.balance_cad || 0) > 0 ? ` C$${Number(p.balance_cad).toLocaleString(undefined, { minimumFractionDigits: 2 })}` : ""}
                              {(Number(p.balance_usd || 0) + Number(p.balance_cad || 0)) === 0 ? "✅" : ""}
                            </td>
                            <td><span style={{ padding: "0.15rem 0.5rem", borderRadius: "var(--radius-pill)", background: p.status === "Paid" ? "var(--clr-green-soft)" : p.status === "Overdue" ? "var(--clr-danger-soft)" : "var(--clr-amber-soft)", fontSize: "0.75rem", fontWeight: 600 }}>{p.status}</span></td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}

                {/* Payments */}
                <h4 style={{ marginBottom: "0.5rem" }}>Payments ({(statementData.payments || []).length})</h4>
                {(statementData.payments || []).length === 0 ? (
                  <p className="note">No payments found for this vendor.</p>
                ) : (
                  <div className="table-wrap">
                    <table>
                      <thead>
                        <tr><th>Date</th><th>Amount (USD)</th><th>Amount (CAD)</th><th>Method</th><th>Reference</th><th>Notes</th></tr>
                      </thead>
                      <tbody>
                        {statementData.payments.map((p, index) => (
                          <tr key={p.id || index} className="springy-load-row" style={{ animationDelay: `${index * 0.03}s` }}>
                            <td>{formatDateOnly(p.payment_date)}</td>
                            <td>{Number(p.amount_usd || 0) > 0 ? `$${Number(p.amount_usd).toLocaleString(undefined, { minimumFractionDigits: 2 })}` : "-"}</td>
                            <td>{Number(p.amount_cad || 0) > 0 ? `C$${Number(p.amount_cad).toLocaleString(undefined, { minimumFractionDigits: 2 })}` : "-"}</td>
                            <td>{p.method || "-"}</td>
                            <td>{p.reference || "-"}</td>
                            <td>{p.notes || "-"}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            ) : null}
          </aside>
        </div>
      )}

      {/* Maintenance Modal */}
      {showMaintenanceModal && (
        <div className="load-drawer-backdrop" onClick={() => setShowMaintenanceModal(false)} style={{ display: "flex", justifyContent: "center", alignItems: "center", zIndex: 100 }}>
          <aside className="load-drawer" onClick={(e) => e.stopPropagation()} style={{ width: "min(860px, 95vw)", height: "auto", maxHeight: "90vh", borderRadius: "16px", margin: "auto", display: "flex", flexDirection: "column", overflow: "hidden", boxShadow: "var(--shadow-lg)" }}>
            <div className="load-drawer-header" style={{ flexShrink: 0, padding: "1.25rem 1.5rem", borderBottom: "1px solid var(--line)" }}>
              <h3 style={{ margin: 0, fontSize: "1.20rem", fontWeight: 700 }}>{editingMaintenanceId ? "Edit Maintenance Record" : "Add Maintenance Record"}</h3>
              <button 
                type="button" 
                onClick={() => setShowMaintenanceModal(false)} 
                style={{ 
                  background: "var(--panel-soft)", 
                  color: "var(--ink)", 
                  border: "1px solid var(--line-strong)",
                  borderRadius: "50%",
                  width: "36px",
                  height: "36px",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  fontSize: "1.1rem",
                  cursor: "pointer",
                  transition: "all 0.2s"
                }}
              >
                ✕
              </button>
            </div>
            <form onSubmit={async (e) => { await createMaintenanceRecord(e); fetchVendorNames(); }} style={{ flex: 1, overflowY: "auto", padding: "1.5rem 2rem", display: "flex", flexDirection: "column", gap: "1.5rem" }}>
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "1.25rem" }}>
                <label style={{ display: "flex", flexDirection: "column", gap: "0.4rem", fontWeight: 600, fontSize: "0.85rem" }}>
                  Date 
                  <input type="date" value={newMaintenance.service_date} onChange={(e) => setNewMaintenance((s) => ({ ...s, service_date: e.target.value }))} required style={{ padding: "0.6rem 0.8rem", borderRadius: "var(--radius-md)", border: "1px solid var(--line)", background: "var(--panel)" }} />
                </label>
                <label style={{ display: "flex", flexDirection: "column", gap: "0.4rem", fontWeight: 600, fontSize: "0.85rem" }}>
                  Unit Number 
                  <input type="text" value={newMaintenance.unit_number} onChange={(e) => setNewMaintenance((s) => ({ ...s, unit_number: e.target.value }))} required placeholder="Unit #" style={{ padding: "0.6rem 0.8rem", borderRadius: "var(--radius-md)", border: "1px solid var(--line)", background: "var(--panel)" }} />
                </label>
              </div>

              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "1.25rem" }}>
                <div style={{ display: "grid", gridTemplateColumns: "1fr auto", gap: "0.5rem", alignItems: "end" }}>
                  <label style={{ display: "flex", flexDirection: "column", gap: "0.4rem", fontWeight: 600, fontSize: "0.85rem" }}>
                    Total Amount 
                    <input type="number" step="0.01" min="0" value={newMaintenance.total_amount} onChange={(e) => setNewMaintenance((s) => ({ ...s, total_amount: e.target.value }))} required placeholder="0.00" style={{ padding: "0.6rem 0.8rem", borderRadius: "var(--radius-md)", border: "1px solid var(--line)", background: "var(--panel)" }} />
                  </label>
                  <label style={{ display: "flex", flexDirection: "column", gap: "0.4rem", fontWeight: 600, fontSize: "0.85rem" }}>
                    Currency
                    <select value={newMaintenance.currency || "CAD"} onChange={(e) => setNewMaintenance((s) => ({ ...s, currency: e.target.value }))} style={{ height: "42px", minWidth: "90px", borderRadius: "var(--radius-md)", border: "1px solid var(--line)", background: "var(--panel)" }}>
                      <option value="USD">USD</option>
                      <option value="CAD">CAD</option>
                    </select>
                  </label>
                </div>
                <label style={{ display: "flex", flexDirection: "column", gap: "0.4rem", fontWeight: 600, fontSize: "0.85rem" }}>
                  Odometer 
                  <input type="number" value={newMaintenance.odometer} onChange={(e) => setNewMaintenance((s) => ({ ...s, odometer: e.target.value }))} placeholder="Odometer reading" style={{ padding: "0.6rem 0.8rem", borderRadius: "var(--radius-md)", border: "1px solid var(--line)", background: "var(--panel)" }} />
                </label>
              </div>

              <div style={{ display: "grid", gridTemplateColumns: "1fr", gap: "1.25rem" }}>
                <label style={{ display: "flex", flexDirection: "column", gap: "0.4rem", fontWeight: 600, fontSize: "0.85rem" }}>
                  Vendor Name
                  <div ref={vendorRef} style={{ position: "relative" }}>
                    <input
                      type="text"
                      value={newMaintenance.vendor_name}
                      onChange={(e) => handleVendorChange(e.target.value)}
                      onFocus={() => { if (newMaintenance.vendor_name && vendorSuggestions.length > 0) setShowVendorDropdown(true); }}
                      placeholder="Start typing vendor name..."
                      style={{ width: "100%", padding: "0.6rem 0.8rem", borderRadius: "var(--radius-md)", border: "1px solid var(--line)", background: "var(--panel)" }}
                    />
                    {showVendorDropdown && vendorSuggestions.length > 0 && (
                      <div style={{
                        position: "absolute",
                        top: "100%",
                        left: 0,
                        right: 0,
                        marginTop: "4px",
                        background: "var(--panel, #ffffff)",
                        border: "1px solid var(--line-strong, #cbd5e1)",
                        borderRadius: "var(--radius-md, 8px)",
                        maxHeight: "180px",
                        overflowY: "auto",
                        zIndex: 1000,
                        boxShadow: "0 10px 25px -5px rgba(0, 0, 0, 0.2), 0 8px 10px -6px rgba(0, 0, 0, 0.1)"
                      }}>
                        {vendorSuggestions.map((name, idx) => (
                          <div
                            key={name}
                            onClick={() => selectVendor(name)}
                            style={{
                              padding: "0.6rem 0.85rem",
                              cursor: "pointer",
                              fontSize: "0.85rem",
                              color: "var(--ink, #0f172a)",
                              background: "var(--panel, #ffffff)",
                              borderBottom: idx === vendorSuggestions.length - 1 ? "none" : "1px solid var(--line, #f1f5f9)",
                              transition: "background 0.12s ease"
                            }}
                            onMouseEnter={(e) => {
                              e.currentTarget.style.background = "var(--clr-primary-soft, #eff6ff)";
                              e.currentTarget.style.color = "var(--clr-primary, #2563eb)";
                            }}
                            onMouseLeave={(e) => {
                              e.currentTarget.style.background = "var(--panel, #ffffff)";
                              e.currentTarget.style.color = "var(--ink, #0f172a)";
                            }}
                          >
                            {name}
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </label>
              </div>

              <div style={{ display: "grid", gridTemplateColumns: "1fr", gap: "1.25rem" }}>
                <label style={{ display: "flex", flexDirection: "column", gap: "0.4rem", fontWeight: 600, fontSize: "0.85rem" }}>
                  Description 
                  <textarea value={newMaintenance.description} onChange={(e) => setNewMaintenance((s) => ({ ...s, description: e.target.value }))} required placeholder="Describe the maintenance work..." style={{ padding: "0.6rem 0.8rem", borderRadius: "var(--radius-md)", border: "1px solid var(--line)", background: "var(--panel)", minHeight: "100px", resize: "vertical" }} />
                </label>
              </div>

              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginTop: "1rem" }}>
                <small style={{ color: "var(--ink-muted)", fontSize: "0.82rem" }}>
                  {newMaintenance.vendor_name ? "✅ Vendor will be added to Accounts Payable automatically" : "💡 Add a vendor name to auto-create an Accounts Payable entry"}
                </small>
                <div style={{ display: "flex", gap: "0.75rem" }}>
                  <button type="button" onClick={() => setShowMaintenanceModal(false)} style={{ background: "var(--panel-soft)", color: "var(--ink)", border: "1px solid var(--line-strong)", padding: "0.6rem 1.25rem", borderRadius: "var(--radius-md)", cursor: "pointer", fontWeight: 600 }}>
                    Cancel
                  </button>
                  <button type="submit" style={{ padding: "0.6rem 1.5rem" }}>
                    {editingMaintenanceId ? "Update" : "Add"} Record
                  </button>
                </div>
              </div>
            </form>
          </aside>
        </div>
      )}

      {/* Reminder Modal */}
      {showReminderModal && (
        <div className="load-drawer-backdrop" onClick={() => setShowReminderModal(false)} style={{ display: "flex", justifyContent: "center", alignItems: "center", zIndex: 100 }}>
          <aside className="load-drawer" onClick={(e) => e.stopPropagation()} style={{ width: "min(860px, 95vw)", height: "auto", maxHeight: "90vh", borderRadius: "16px", margin: "auto", display: "flex", flexDirection: "column", overflow: "hidden", boxShadow: "var(--shadow-lg)" }}>
            <div className="load-drawer-header" style={{ flexShrink: 0, padding: "1.25rem 1.5rem", borderBottom: "1px solid var(--line)" }}>
              <h3 style={{ margin: 0, fontSize: "1.20rem", fontWeight: 700 }}>Add Maintenance Reminder</h3>
              <button 
                type="button" 
                onClick={() => setShowReminderModal(false)} 
                style={{ 
                  background: "var(--panel-soft)", 
                  color: "var(--ink)", 
                  border: "1px solid var(--line-strong)",
                  borderRadius: "50%",
                  width: "36px",
                  height: "36px",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  fontSize: "1.1rem",
                  cursor: "pointer",
                  transition: "all 0.2s"
                }}
              >
                ✕
              </button>
            </div>
            <form onSubmit={async (e) => {
              e.preventDefault();
              await createReminder(e);
              setShowReminderModal(false);
            }} style={{ flex: 1, overflowY: "auto", padding: "1.5rem 2rem", display: "flex", flexDirection: "column", gap: "1.5rem" }}>
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "1.25rem" }}>
                <label style={{ display: "flex", flexDirection: "column", gap: "0.4rem", fontWeight: 600, fontSize: "0.85rem" }}>
                  Unit Number 
                  <input type="text" value={newReminder.unit_number} onChange={(e) => setNewReminder((s) => ({ ...s, unit_number: e.target.value }))} required placeholder="Unit #" style={{ padding: "0.6rem 0.8rem", borderRadius: "var(--radius-md)", border: "1px solid var(--line)", background: "var(--panel)" }} />
                </label>
                <label style={{ display: "flex", flexDirection: "column", gap: "0.4rem", fontWeight: 600, fontSize: "0.85rem" }}>
                  Service Type 
                  <input type="text" value={newReminder.service_type} onChange={(e) => setNewReminder((s) => ({ ...s, service_type: e.target.value }))} required placeholder="e.g. Oil Change, Inspection" style={{ padding: "0.6rem 0.8rem", borderRadius: "var(--radius-md)", border: "1px solid var(--line)", background: "var(--panel)" }} />
                </label>
              </div>

              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "1.25rem" }}>
                <label style={{ display: "flex", flexDirection: "column", gap: "0.4rem", fontWeight: 600, fontSize: "0.85rem" }}>
                  Due Date 
                  <input type="date" value={newReminder.due_date} onChange={(e) => setNewReminder((s) => ({ ...s, due_date: e.target.value }))} style={{ padding: "0.6rem 0.8rem", borderRadius: "var(--radius-md)", border: "1px solid var(--line)", background: "var(--panel)" }} />
                </label>
                <label style={{ display: "flex", flexDirection: "column", gap: "0.4rem", fontWeight: 600, fontSize: "0.85rem" }}>
                  Due Odometer 
                  <input type="number" value={newReminder.due_odometer} onChange={(e) => setNewReminder((s) => ({ ...s, due_odometer: e.target.value }))} placeholder="Due odometer reading" style={{ padding: "0.6rem 0.8rem", borderRadius: "var(--radius-md)", border: "1px solid var(--line)", background: "var(--panel)" }} />
                </label>
              </div>

              <div style={{ display: "grid", gridTemplateColumns: "1fr", gap: "1.25rem" }}>
                <label style={{ display: "flex", flexDirection: "column", gap: "0.4rem", fontWeight: 600, fontSize: "0.85rem" }}>
                  Notes 
                  <textarea value={newReminder.notes} onChange={(e) => setNewReminder((s) => ({ ...s, notes: e.target.value }))} placeholder="Additional notes..." style={{ padding: "0.6rem 0.8rem", borderRadius: "var(--radius-md)", border: "1px solid var(--line)", background: "var(--panel)", minHeight: "100px", resize: "vertical" }} />
                </label>
              </div>

              <div style={{ display: "flex", justifyContent: "flex-end", gap: "0.75rem", marginTop: "1rem" }}>
                <button type="button" onClick={() => setShowReminderModal(false)} style={{ background: "var(--panel-soft)", color: "var(--ink)", border: "1px solid var(--line-strong)", padding: "0.6rem 1.25rem", borderRadius: "var(--radius-md)", cursor: "pointer", fontWeight: 600 }}>
                  Cancel
                </button>
                <button type="submit" style={{ padding: "0.6rem 1.5rem" }}>
                  Add Reminder
                </button>
              </div>
            </form>
          </aside>
        </div>
      )}

      {/* Expense Modal */}
      {showExpenseModal && (
        <div className="load-drawer-backdrop" onClick={() => setShowExpenseModal(false)} style={{ display: "flex", justifyContent: "center", alignItems: "center", zIndex: 100 }}>
          <aside className="load-drawer" onClick={(e) => e.stopPropagation()} style={{ width: "min(860px, 95vw)", height: "auto", maxHeight: "90vh", borderRadius: "16px", margin: "auto", display: "flex", flexDirection: "column", overflow: "hidden", boxShadow: "var(--shadow-lg)" }}>
            <div className="load-drawer-header" style={{ flexShrink: 0, padding: "1.25rem 1.5rem", borderBottom: "1px solid var(--line)" }}>
              <h3 style={{ margin: 0, fontSize: "1.20rem", fontWeight: 700 }}>{editingExpenseId ? "Edit Expense" : "Add Expense"}</h3>
              <button 
                type="button" 
                onClick={() => setShowExpenseModal(false)} 
                style={{ 
                  background: "var(--panel-soft)", 
                  color: "var(--ink)", 
                  border: "1px solid var(--line-strong)",
                  borderRadius: "50%",
                  width: "36px",
                  height: "36px",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  fontSize: "1.1rem",
                  cursor: "pointer",
                  transition: "all 0.2s"
                }}
              >
                ✕
              </button>
            </div>
            <form onSubmit={async (e) => { await saveExpenseRecord(e); fetchVendorNames(); }} style={{ flex: 1, overflowY: "auto", padding: "1.5rem 2rem", display: "flex", flexDirection: "column", gap: "1.5rem" }}>
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "1.25rem" }}>
                <label style={{ display: "flex", flexDirection: "column", gap: "0.4rem", fontWeight: 600, fontSize: "0.85rem" }}>
                  Category
                  <select value={newExpense.category} onChange={(e) => setNewExpense((s) => ({ ...s, category: e.target.value }))} style={{ padding: "0.6rem 0.8rem", borderRadius: "var(--radius-md)", border: "1px solid var(--line)", background: "var(--panel)", height: "42px" }}>
                    <option value="Fuel">Fuel</option>
                    <option value="Tolls">Tolls</option>
                    <option value="Parking">Parking</option>
                    <option value="Repairs">Repairs</option>
                    <option value="Insurance">Insurance</option>
                    <option value="Permits">Permits</option>
                    <option value="Other">Other</option>
                  </select>
                </label>
                <div style={{ display: "grid", gridTemplateColumns: newExpense.category === "Maintenance" ? "1fr auto" : "1fr", gap: "0.5rem", alignItems: "end" }}>
                  <label style={{ display: "flex", flexDirection: "column", gap: "0.4rem", fontWeight: 600, fontSize: "0.85rem" }}>
                    Amount 
                    <input type="number" step="0.01" min="0" value={newExpense.amount} onChange={(e) => setNewExpense((s) => ({ ...s, amount: e.target.value }))} required placeholder="0.00" style={{ padding: "0.6rem 0.8rem", borderRadius: "var(--radius-md)", border: "1px solid var(--line)", background: "var(--panel)" }} />
                  </label>
                  {newExpense.category === "Maintenance" && (
                    <label style={{ display: "flex", flexDirection: "column", gap: "0.4rem", fontWeight: 600, fontSize: "0.85rem" }}>
                      Currency
                      <select value={newExpense.currency || "CAD"} onChange={(e) => setNewExpense((s) => ({ ...s, currency: e.target.value }))} style={{ height: "42px", minWidth: "90px", borderRadius: "var(--radius-md)", border: "1px solid var(--line)", background: "var(--panel)" }}>
                        <option value="USD">USD</option>
                        <option value="CAD">CAD</option>
                      </select>
                    </label>
                  )}
                </div>
              </div>

              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "1.25rem" }}>
                <label style={{ display: "flex", flexDirection: "column", gap: "0.4rem", fontWeight: 600, fontSize: "0.85rem" }}>
                  Date 
                  <input type="date" value={newExpense.date} onChange={(e) => setNewExpense((s) => ({ ...s, date: e.target.value }))} required style={{ padding: "0.6rem 0.8rem", borderRadius: "var(--radius-md)", border: "1px solid var(--line)", background: "var(--panel)" }} />
                </label>
                <label style={{ display: "flex", flexDirection: "column", gap: "0.4rem", fontWeight: 600, fontSize: "0.85rem" }}>
                  Unit Number 
                  <input type="text" value={newExpense.unit_number} onChange={(e) => setNewExpense((s) => ({ ...s, unit_number: e.target.value }))} placeholder="Unit #" style={{ padding: "0.6rem 0.8rem", borderRadius: "var(--radius-md)", border: "1px solid var(--line)", background: "var(--panel)" }} />
                </label>
              </div>

              <div style={{ display: "grid", gridTemplateColumns: "1fr", gap: "1.25rem" }}>
                <label style={{ display: "flex", flexDirection: "column", gap: "0.4rem", fontWeight: 600, fontSize: "0.85rem" }}>
                  Vendor Name
                  <div ref={expenseVendorRef} style={{ position: "relative" }}>
                    <input
                      type="text"
                      value={newExpense.vendor_name || ""}
                      onChange={(e) => handleExpenseVendorChange(e.target.value)}
                      onFocus={() => { if (newExpense.vendor_name && expenseVendorSuggestions.length > 0) setShowExpenseVendorDropdown(true); }}
                      placeholder="Start typing vendor name..."
                      style={{ width: "100%", padding: "0.6rem 0.8rem", borderRadius: "var(--radius-md)", border: "1px solid var(--line)", background: "var(--panel)" }}
                    />
                    {showExpenseVendorDropdown && expenseVendorSuggestions.length > 0 && (
                      <div style={{
                        position: "absolute",
                        top: "100%",
                        left: 0,
                        right: 0,
                        marginTop: "4px",
                        background: "var(--panel, #ffffff)",
                        border: "1px solid var(--line-strong, #cbd5e1)",
                        borderRadius: "var(--radius-md, 8px)",
                        maxHeight: "180px",
                        overflowY: "auto",
                        zIndex: 1000,
                        boxShadow: "0 10px 25px -5px rgba(0, 0, 0, 0.2), 0 8px 10px -6px rgba(0, 0, 0, 0.1)"
                      }}>
                        {expenseVendorSuggestions.map((name, idx) => (
                          <div
                            key={name}
                            onClick={() => selectExpenseVendor(name)}
                            style={{
                              padding: "0.6rem 0.85rem",
                              cursor: "pointer",
                              fontSize: "0.85rem",
                              color: "var(--ink, #0f172a)",
                              background: "var(--panel, #ffffff)",
                              borderBottom: idx === expenseVendorSuggestions.length - 1 ? "none" : "1px solid var(--line, #f1f5f9)",
                              transition: "background 0.12s ease"
                            }}
                            onMouseEnter={(e) => {
                              e.currentTarget.style.background = "var(--clr-primary-soft, #eff6ff)";
                              e.currentTarget.style.color = "var(--clr-primary, #2563eb)";
                            }}
                            onMouseLeave={(e) => {
                              e.currentTarget.style.background = "var(--panel, #ffffff)";
                              e.currentTarget.style.color = "var(--ink, #0f172a)";
                            }}
                          >
                            {name}
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </label>
              </div>

              <div style={{ display: "grid", gridTemplateColumns: "1fr", gap: "1.25rem" }}>
                <label style={{ display: "flex", flexDirection: "column", gap: "0.4rem", fontWeight: 600, fontSize: "0.85rem" }}>
                  Description 
                  <textarea value={newExpense.description} onChange={(e) => setNewExpense((s) => ({ ...s, description: e.target.value }))} placeholder="Additional details..." style={{ padding: "0.6rem 0.8rem", borderRadius: "var(--radius-md)", border: "1px solid var(--line)", background: "var(--panel)", minHeight: "100px", resize: "vertical" }} />
                </label>
              </div>

              <div style={{ display: "flex", justifyContent: "flex-end", gap: "0.75rem", marginTop: "1rem" }}>
                <button type="button" onClick={() => setShowExpenseModal(false)} style={{ background: "var(--panel-soft)", color: "var(--ink)", border: "1px solid var(--line-strong)", padding: "0.6rem 1.25rem", borderRadius: "var(--radius-md)", cursor: "pointer", fontWeight: 600 }}>
                  Cancel
                </button>
                <button type="submit" style={{ padding: "0.6rem 1.5rem" }}>
                  {editingExpenseId ? "Update" : "Add"} Expense
                </button>
              </div>
            </form>
          </aside>
        </div>
      )}
    </section>
  );
}
