import { useEffect, useState } from "react";
import { useAppContext, formatCurrencyAmount, formatDueInDays, formatDateOnly, formatInternalLoadNumber } from "../context/AppContext";

const SERVICE_TYPES = ["Repair", "Maintenance", "Towing", "Storage", "Other"];
const INVOICE_STATUS_STYLES = {
  Draft: { background: "#e2e8f0", color: "#334155" },
  Submitted: { background: "#dbeafe", color: "#1d4ed8" },
  Paid: { background: "#dcfce7", color: "#15803d" }
};

function formatTitleCase(str) {
  if (!str) return "-";
  if (str === str.toUpperCase() && str.length > 3) {
    return str.toLowerCase().replace(/\b\w/g, (c) => c.toUpperCase());
  }
  return str;
}

export default function InvoicesPage() {
  const {
    invoices, filteredInvoices, arSummary,
    invoiceSearch, setInvoiceSearch, debouncedInvoiceSearch,
    invoiceStatusFilter, setInvoiceStatusFilter,
    invoiceLimit, setInvoiceLimit,
    invoicePage, setInvoicePage,
    invoiceTotal, invoicePages,
    showArDashboard, setShowArDashboard,
    editingInvoiceId, newInvoice, setNewInvoice,
    showInvoiceModal, setShowInvoiceModal,
    canManageInvoices, canDeleteInvoices, hasPermission, token,
    editInvoiceRecord, saveInvoice, deleteInvoice,
    downloadInvoicePdf, downloadLoadPreviewPdf,
    resetInvoiceForm, loadTabSpecificData, isSavingInvoice,
    customers
  } = useAppContext();

  const [invoiceTypeTab, setInvoiceTypeTab] = useState("all");

  useEffect(() => {
    if (token) {
      loadTabSpecificData("Invoices");
    }
  }, [token, invoicePage, invoiceLimit, debouncedInvoiceSearch, invoiceStatusFilter]);

  useEffect(() => {
    setInvoicePage(1);
  }, [debouncedInvoiceSearch, invoiceLimit, invoiceStatusFilter]);

  // Filter invoices by type tab
  const displayedInvoices = filteredInvoices.filter(inv => {
    if (invoiceTypeTab === "all") return true;
    return (inv.invoice_type || "broker") === invoiceTypeTab;
  });

  // Line item helpers
  function addLineItem(category = "labour") {
    setNewInvoice(prev => ({
      ...prev,
      items: [...prev.items, { category, description: "", quantity: 1, unit_price: 0, sort_order: prev.items.length }]
    }));
  }

  function removeLineItem(index) {
    setNewInvoice(prev => ({
      ...prev,
      items: prev.items.filter((_, i) => i !== index)
    }));
  }

  function updateLineItem(index, field, value) {
    setNewInvoice(prev => ({
      ...prev,
      items: prev.items.map((item, i) => i === index ? { ...item, [field]: value } : item)
    }));
  }

  // Calculate totals for service invoice
  const lineItemSubtotal = (newInvoice.items || []).reduce((sum, item) => {
    return sum + (Number(item.quantity) || 0) * (Number(item.unit_price) || 0);
  }, 0);
  const taxAmt = lineItemSubtotal * ((Number(newInvoice.tax_rate) || 0) / 100);
  const discountAmt = Number(newInvoice.discount_amount) || 0;
  const grandTotal = lineItemSubtotal + taxAmt - discountAmt;

  return (
    <>
      <div className="dashboard-toolbar">
        <div className="inline-action">
          <button type="button" className={!showArDashboard ? "active" : ""} onClick={() => setShowArDashboard(false)}>Invoice Records</button>
          <button type="button" className={showArDashboard ? "active" : ""} onClick={() => setShowArDashboard(true)}>AR Dashboard & Aging</button>
        </div>
      </div>

      {showArDashboard ? (
        <>
          {arSummary && (
            <div className="kpi-grid">
              <div className="stat-card"><div className="stat-header">Outstanding AR (USD)</div><div className="stat-content">{formatCurrencyAmount(arSummary.total_outstanding_usd, "USD")}</div></div>
              <div className="stat-card"><div className="stat-header">Outstanding AR (CAD)</div><div className="stat-content">{formatCurrencyAmount(arSummary.total_outstanding_cad, "CAD")}</div></div>
            </div>
          )}
          {arSummary?.aging_buckets && (
            <div className="kpi-grid" style={{ gridTemplateColumns: "repeat(5, 1fr)" }}>
              {arSummary.aging_buckets.map((bucket, i) => (
                <div key={i} className="stat-card">
                  <div className="stat-header">{bucket.label}</div>
                  <div className="stat-content">
                    {formatCurrencyAmount(bucket.total_usd, "USD")}
                    {bucket.total_cad > 0 && <> / {formatCurrencyAmount(bucket.total_cad, "CAD")}</>}
                  </div>
                </div>
              ))}
            </div>
          )}
          {arSummary?.top_customers?.length > 0 && (
            <div className="panel">
              <h3>Top Customers Owing Money</h3>
              <div className="table-wrap">
                <table>
                  <thead>
                    <tr><th>Customer</th><th>Outstanding (USD)</th><th>Outstanding (CAD)</th></tr>
                  </thead>
                  <tbody>
                    {arSummary.top_customers.map((c, i) => (
                      <tr key={i}>
                        <td>{c.name || "-"}</td>
                        <td>{formatCurrencyAmount(c.total_usd, "USD")}</td>
                        <td>{formatCurrencyAmount(c.total_cad, "CAD")}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </>
      ) : (
        <>
          {/* Search & Filters */}
          <div className="panel load-tools">
            <div className="load-tools-row" style={{ display: "flex", justifyContent: "flex-start", alignItems: "center", flexWrap: "wrap", gap: "1rem" }}>
              <div style={{ display: "flex", gap: "1.2rem", alignItems: "center", flexWrap: "wrap" }}>
                <label style={{ margin: 0 }}>Search Invoices
                  <input type="text" value={invoiceSearch} onChange={(e) => setInvoiceSearch(e.target.value)} placeholder="Search by load #, broker, amount..." />
                </label>

                {/* Type Tabs */}
                <div style={{ display: "flex", alignItems: "center", gap: "0.5rem" }}>
                  <span style={{ fontSize: "0.78rem", fontWeight: 700, color: "var(--ink-muted, #64748b)", textTransform: "uppercase" }}>Type:</span>
                  {["all", "broker", "service"].map(t => (
                    <button key={t} type="button" 
                      className={`stage-filter-chip${invoiceTypeTab === t ? " active" : ""}`}
                      onClick={() => setInvoiceTypeTab(t)}
                    >
                      {t === "all" ? "All" : t === "broker" ? "Freight" : "Service"}
                    </button>
                  ))}
                </div>

                {/* Status Filter */}
                <div style={{ display: "flex", alignItems: "center", gap: "0.5rem", flexWrap: "wrap" }}>
                  <span style={{ fontSize: "0.78rem", fontWeight: 700, color: "var(--ink-muted, #64748b)", textTransform: "uppercase" }}>Status:</span>
                  {["all", "Draft", "Submitted", "Paid"].map(s => (
                    <button key={s} type="button" 
                      className={`stage-filter-chip${invoiceStatusFilter === s ? " active" : ""}`}
                      onClick={() => setInvoiceStatusFilter(s)}
                    >
                      {s === "all" ? "All" : s}
                    </button>
                  ))}
                </div>

                {/* Rows Selector grouped left */}
                <label style={{ margin: 0 }}>Rows
                  <select value={invoiceLimit} onChange={(e) => setInvoiceLimit(e.target.value)}>
                    <option value="10">10</option><option value="20">20</option><option value="50">50</option><option value="all">All</option>
                  </select>
                </label>
              </div>
            </div>
          </div>

          {/* Invoice Table */}
          <div className="panel">
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "0.75rem" }}>
              <h1 className="section-title" style={{ margin: 0 }}>Invoice Records</h1>
              {canManageInvoices && (
                <button type="button" onClick={() => { resetInvoiceForm(); setShowInvoiceModal(true); }} style={{ display: "inline-flex", alignItems: "center", gap: "0.5rem" }}>
                  <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style={{ flexShrink: 0 }}><line x1="12" y1="5" x2="12" y2="19"></line><line x1="5" y1="12" x2="19" y2="12"></line></svg>
                  <span>Create Invoice</span>
                </button>
              )}
            </div>
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Load #</th><th>Customer/Broker</th><th>USD</th><th>CAD</th>
                    <th>Submitted To</th><th>Type</th><th>Status</th><th>Due Date</th><th>Source</th><th>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {displayedInvoices.length === 0 ? (
                    <tr><td colSpan={10}>No invoices</td></tr>
                  ) : (
                    displayedInvoices.map((inv) => (
                      <tr key={inv.id ? `inv-${inv.id}` : `load-${inv.load_row_id}`}>
                        <td>{formatInternalLoadNumber(inv.internal_load_number)}</td>
                        <td>{formatTitleCase(inv.broker_name || inv.customer_name)}</td>
                        <td>{inv.amount_usd ? formatCurrencyAmount(inv.amount_usd, "USD") : "-"}</td>
                        <td>{inv.amount_cad ? formatCurrencyAmount(inv.amount_cad, "CAD") : "-"}</td>
                        <td>{inv.submitted_to_name || "-"}</td>
                        <td>
                          {(inv.invoice_type || "broker") === "service" ? (
                            <span style={{ fontSize: "0.72rem", padding: "2px 8px", borderRadius: "12px", background: "rgba(139,92,246,0.1)", color: "#7c3aed", fontWeight: 600 }}>
                              {inv.service_type || "Service"}
                            </span>
                          ) : (
                            inv.submission_target || "-"
                          )}
                        </td>
                        <td>
                          {inv.status ? (
                            <span style={{
                              display: "inline-block",
                              padding: "2px 8px",
                              borderRadius: "12px",
                              fontSize: "0.72rem",
                              fontWeight: 600,
                              ...INVOICE_STATUS_STYLES[inv.status]
                            }}>
                              {inv.status}
                            </span>
                          ) : "-"}
                        </td>
                        <td>{inv.due_date ? formatDateOnly(inv.due_date) : "-"}</td>
                        <td>{inv.source || "-"}</td>
                        <td>
                          <div className="inline-action">
                            {inv.id ? (
                              <button type="button" onClick={() => downloadInvoicePdf(inv.id)}>PDF</button>
                            ) : inv.load_row_id ? (
                              <button type="button" onClick={() => downloadLoadPreviewPdf(inv.load_row_id)}>PDF</button>
                            ) : null}
                            {canManageInvoices && <button type="button" onClick={() => editInvoiceRecord(inv)}>Edit</button>}
                            {canDeleteInvoices && <button type="button" className="danger-button" onClick={() => deleteInvoice(inv)}>Delete</button>}
                          </div>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
            {invoiceLimit !== "all" && invoicePages > 1 && (
              <div className="pagination-bar" style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "1rem 0.5rem 0 0.5rem" }}>
                <button type="button" className="action-button" disabled={invoicePage <= 1}
                  onClick={() => setInvoicePage((p) => Math.max(1, p - 1))}>◀ Previous</button>
                <span>Page {invoicePage} of {invoicePages} ({invoiceTotal} total)</span>
                <button type="button" className="action-button" disabled={invoicePage >= invoicePages}
                  onClick={() => setInvoicePage((p) => Math.min(invoicePages, p + 1))}>Next ▶</button>
              </div>
            )}
          </div>
        </>
      )}

      {/* ═══════════════════════════════════════════════════════════════════ */}
      {/* Invoice Edit/Create Modal */}
      {/* ═══════════════════════════════════════════════════════════════════ */}
      {showInvoiceModal && (
        <div className="load-drawer-backdrop" onClick={() => setShowInvoiceModal(false)} style={{ display: "flex", justifyContent: "center", alignItems: "center", zIndex: 100 }}>
          <aside className="load-drawer" onClick={(e) => e.stopPropagation()} style={{ width: "min(900px, 95vw)", height: "auto", maxHeight: "92vh", borderRadius: "16px", margin: "auto", display: "flex", flexDirection: "column", overflow: "hidden", boxShadow: "var(--shadow-lg)" }}>
            <div className="load-drawer-header" style={{ flexShrink: 0, padding: "1.25rem 1.5rem", borderBottom: "1px solid var(--line)", display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <h3 style={{ margin: 0, fontSize: "1.20rem", fontWeight: 700 }}>{editingInvoiceId ? "Edit" : "New"} Invoice</h3>
              <button type="button" onClick={() => setShowInvoiceModal(false)}
                style={{ background: "var(--panel-soft)", color: "var(--ink)", border: "1px solid var(--line-strong)", borderRadius: "50%", width: "36px", height: "36px", display: "flex", alignItems: "center", justifyContent: "center", fontSize: "1.1rem", cursor: "pointer" }}>
                ✕
              </button>
            </div>

            <form onSubmit={saveInvoice} style={{ flex: 1, overflowY: "auto", padding: "1.5rem 2rem", display: "flex", flexDirection: "column", gap: "1.5rem" }}>

              {/* ── Invoice Type Selector ── */}
              <div style={{ display: "flex", gap: "0.5rem", background: "var(--panel-soft)", padding: "4px", borderRadius: "10px" }}>
                {[
                  { key: "broker", label: "🚛 Freight Invoice" },
                  { key: "service", label: "🔧 Service Invoice" }
                ].map(opt => (
                  <button key={opt.key} type="button" onClick={() => setNewInvoice(s => ({ ...s, invoice_type: opt.key, items: opt.key === "broker" ? [] : s.items }))}
                    style={{
                      flex: 1, padding: "0.6rem 1rem", borderRadius: "8px", fontSize: "0.85rem", fontWeight: 600, cursor: "pointer", border: "none",
                      background: newInvoice.invoice_type === opt.key ? "var(--clr-primary, #2563eb)" : "transparent",
                      color: newInvoice.invoice_type === opt.key ? "#fff" : "var(--ink-muted)",
                      transition: "all 0.15s"
                    }}>
                    {opt.label}
                  </button>
                ))}
              </div>

              {/* ── Shared Fields ── */}
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "1.25rem" }}>
                <label style={{ display: "flex", flexDirection: "column", gap: "0.4rem", fontWeight: 600, fontSize: "0.85rem" }}>
                  Invoice / Load Number
                  <input type="text" value={newInvoice.internal_load_number} onChange={(e) => setNewInvoice(s => ({ ...s, internal_load_number: e.target.value }))}
                    style={{ padding: "0.6rem 0.8rem", borderRadius: "var(--radius-md)", border: "1px solid var(--line)", background: "var(--panel)" }} />
                </label>
                <label style={{ display: "flex", flexDirection: "column", gap: "0.4rem", fontWeight: 600, fontSize: "0.85rem" }}>
                  Customer
                  <select value={newInvoice.customer_id} onChange={(e) => setNewInvoice(s => ({ ...s, customer_id: e.target.value }))}
                    style={{ padding: "0.6rem 0.8rem", borderRadius: "var(--radius-md)", border: "1px solid var(--line)", background: "var(--panel)", height: "42px" }}>
                    <option value="">Select customer...</option>
                    {(customers || []).map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
                  </select>
                </label>
              </div>

              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: "1.25rem" }}>
                <label style={{ display: "flex", flexDirection: "column", gap: "0.4rem", fontWeight: 600, fontSize: "0.85rem" }}>
                  Status
                  <select value={newInvoice.status} onChange={(e) => setNewInvoice(s => ({ ...s, status: e.target.value }))}
                    style={{ padding: "0.6rem 0.8rem", borderRadius: "var(--radius-md)", border: "1px solid var(--line)", background: "var(--panel)", height: "42px" }}>
                    <option value="Draft">Draft</option><option value="Submitted">Submitted</option><option value="Paid">Paid</option>
                  </select>
                </label>
                <label style={{ display: "flex", flexDirection: "column", gap: "0.4rem", fontWeight: 600, fontSize: "0.85rem" }}>
                  Submitted At
                  <input type="date" value={newInvoice.submitted_at} onChange={(e) => setNewInvoice(s => ({ ...s, submitted_at: e.target.value }))}
                    style={{ padding: "0.6rem 0.8rem", borderRadius: "var(--radius-md)", border: "1px solid var(--line)", background: "var(--panel)" }} />
                </label>
                <label style={{ display: "flex", flexDirection: "column", gap: "0.4rem", fontWeight: 600, fontSize: "0.85rem" }}>
                  Due Date
                  <input type="date" value={newInvoice.due_date} onChange={(e) => setNewInvoice(s => ({ ...s, due_date: e.target.value }))}
                    style={{ padding: "0.6rem 0.8rem", borderRadius: "var(--radius-md)", border: "1px solid var(--line)", background: "var(--panel)" }} />
                </label>
              </div>

              {/* ── Broker-only fields ── */}
              {newInvoice.invoice_type === "broker" && (
                <>
                  <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "1.25rem" }}>
                    <label style={{ display: "flex", flexDirection: "column", gap: "0.4rem", fontWeight: 600, fontSize: "0.85rem" }}>
                      Broker Name
                      <input type="text" value={newInvoice.broker_name} onChange={(e) => setNewInvoice(s => ({ ...s, broker_name: e.target.value }))}
                        style={{ padding: "0.6rem 0.8rem", borderRadius: "var(--radius-md)", border: "1px solid var(--line)", background: "var(--panel)" }} />
                    </label>
                    <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "1rem" }}>
                      <label style={{ display: "flex", flexDirection: "column", gap: "0.4rem", fontWeight: 600, fontSize: "0.85rem" }}>
                        Amount USD
                        <input type="number" step="0.01" value={newInvoice.amount_usd} onChange={(e) => setNewInvoice(s => ({ ...s, amount_usd: e.target.value }))}
                          style={{ padding: "0.6rem 0.8rem", borderRadius: "var(--radius-md)", border: "1px solid var(--line)", background: "var(--panel)" }} />
                      </label>
                      <label style={{ display: "flex", flexDirection: "column", gap: "0.4rem", fontWeight: 600, fontSize: "0.85rem" }}>
                        Amount CAD
                        <input type="number" step="0.01" value={newInvoice.amount_cad} onChange={(e) => setNewInvoice(s => ({ ...s, amount_cad: e.target.value }))}
                          style={{ padding: "0.6rem 0.8rem", borderRadius: "var(--radius-md)", border: "1px solid var(--line)", background: "var(--panel)" }} />
                      </label>
                    </div>
                  </div>
                  <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "1.25rem" }}>
                    <label style={{ display: "flex", flexDirection: "column", gap: "0.4rem", fontWeight: 600, fontSize: "0.85rem" }}>
                      Submission Target
                      <select value={newInvoice.submission_target} onChange={(e) => {
                        const target = e.target.value;
                        setNewInvoice(s => ({ ...s, submission_target: target, submitted_to_name: target === "factoring" ? "IPS" : target === "broker" ? "Broker" : "" }));
                      }} style={{ padding: "0.6rem 0.8rem", borderRadius: "var(--radius-md)", border: "1px solid var(--line)", background: "var(--panel)", height: "42px" }}>
                        <option value="">None</option><option value="broker">Broker</option><option value="factoring">Factoring</option>
                      </select>
                    </label>
                    <label style={{ display: "flex", flexDirection: "column", gap: "0.4rem", fontWeight: 600, fontSize: "0.85rem" }}>
                      Submitted To
                      <input type="text" value={newInvoice.submitted_to_name} onChange={(e) => setNewInvoice(s => ({ ...s, submitted_to_name: e.target.value }))}
                        style={{ padding: "0.6rem 0.8rem", borderRadius: "var(--radius-md)", border: "1px solid var(--line)", background: "var(--panel)" }} />
                    </label>
                  </div>
                </>
              )}

              {/* ── Service-only fields ── */}
              {newInvoice.invoice_type === "service" && (
                <>
                  <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: "1.25rem" }}>
                    <label style={{ display: "flex", flexDirection: "column", gap: "0.4rem", fontWeight: 600, fontSize: "0.85rem" }}>
                      Service Type
                      <select value={newInvoice.service_type} onChange={(e) => setNewInvoice(s => ({ ...s, service_type: e.target.value }))}
                        style={{ padding: "0.6rem 0.8rem", borderRadius: "var(--radius-md)", border: "1px solid var(--line)", background: "var(--panel)", height: "42px" }}>
                        {SERVICE_TYPES.map(st => <option key={st} value={st}>{st}</option>)}
                      </select>
                    </label>
                    <label style={{ display: "flex", flexDirection: "column", gap: "0.4rem", fontWeight: 600, fontSize: "0.85rem" }}>
                      Vehicle Unit #
                      <input type="text" value={newInvoice.vehicle_unit} onChange={(e) => setNewInvoice(s => ({ ...s, vehicle_unit: e.target.value }))}
                        placeholder="e.g. 1207" style={{ padding: "0.6rem 0.8rem", borderRadius: "var(--radius-md)", border: "1px solid var(--line)", background: "var(--panel)" }} />
                    </label>
                    <label style={{ display: "flex", flexDirection: "column", gap: "0.4rem", fontWeight: 600, fontSize: "0.85rem" }}>
                      Currency
                      <select value={newInvoice.currency} onChange={(e) => setNewInvoice(s => ({ ...s, currency: e.target.value }))}
                        style={{ padding: "0.6rem 0.8rem", borderRadius: "var(--radius-md)", border: "1px solid var(--line)", background: "var(--panel)", height: "42px" }}>
                        <option value="CAD">CAD</option><option value="USD">USD</option>
                      </select>
                    </label>
                  </div>

                  <label style={{ display: "flex", flexDirection: "column", gap: "0.4rem", fontWeight: 600, fontSize: "0.85rem" }}>
                    Service Description / Job Notes
                    <textarea rows={2} value={newInvoice.service_description} onChange={(e) => setNewInvoice(s => ({ ...s, service_description: e.target.value }))}
                      placeholder="Describe the work performed..."
                      style={{ padding: "0.6rem 0.8rem", borderRadius: "var(--radius-md)", border: "1px solid var(--line)", background: "var(--panel)", resize: "vertical" }} />
                  </label>

                  {/* ── LINE ITEMS TABLE ── */}
                  <div>
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "0.5rem" }}>
                      <h4 style={{ margin: 0, fontSize: "0.9rem", fontWeight: 700 }}>Line Items</h4>
                      <div style={{ display: "flex", gap: "0.4rem" }}>
                        <button type="button" onClick={() => addLineItem("parts")}
                          style={{ fontSize: "0.75rem", padding: "0.3rem 0.7rem", borderRadius: "6px", background: "rgba(34,197,94,0.1)", color: "#16a34a", border: "1px solid #16a34a", cursor: "pointer", fontWeight: 600 }}>
                          + Part
                        </button>
                        <button type="button" onClick={() => addLineItem("labour")}
                          style={{ fontSize: "0.75rem", padding: "0.3rem 0.7rem", borderRadius: "6px", background: "rgba(37,99,235,0.1)", color: "#2563eb", border: "1px solid #2563eb", cursor: "pointer", fontWeight: 600 }}>
                          + Labour
                        </button>
                        <button type="button" onClick={() => addLineItem("other")}
                          style={{ fontSize: "0.75rem", padding: "0.3rem 0.7rem", borderRadius: "6px", background: "rgba(234,179,8,0.1)", color: "#ca8a04", border: "1px solid #ca8a04", cursor: "pointer", fontWeight: 600 }}>
                          + Other
                        </button>
                      </div>
                    </div>

                    {newInvoice.items.length > 0 ? (
                      <div style={{ border: "1px solid var(--line)", borderRadius: "8px", overflow: "hidden" }}>
                        {/* Header */}
                        <div style={{ display: "grid", gridTemplateColumns: "100px 1fr 80px 120px 120px 40px", background: "var(--panel-soft)", padding: "0.5rem 0.75rem", fontWeight: 700, fontSize: "0.75rem", textTransform: "uppercase", letterSpacing: "0.03em", color: "var(--ink-muted)", gap: "0.5rem", borderBottom: "1px solid var(--line)" }}>
                          <span>Category</span><span>Description</span><span style={{ textAlign: "center" }}>Qty</span><span style={{ textAlign: "center" }}>Unit Price</span><span style={{ textAlign: "right" }}>Amount</span><span></span>
                        </div>
                        {/* Rows */}
                        {newInvoice.items.map((item, idx) => {
                          const amt = (Number(item.quantity) || 0) * (Number(item.unit_price) || 0);
                          const catColors = { parts: { bg: "rgba(34,197,94,0.08)", fg: "#16a34a", border: "#16a34a" }, labour: { bg: "rgba(37,99,235,0.08)", fg: "#2563eb", border: "#2563eb" }, other: { bg: "rgba(234,179,8,0.08)", fg: "#ca8a04", border: "#ca8a04" } };
                          const c = catColors[item.category] || catColors.labour;
                          return (
                            <div key={idx} style={{ display: "grid", gridTemplateColumns: "100px 1fr 80px 120px 120px 40px", padding: "0.5rem 0.75rem", gap: "0.5rem", alignItems: "center", borderTop: "1px solid var(--line)", fontSize: "0.85rem" }}>
                              <select value={item.category} onChange={(e) => updateLineItem(idx, "category", e.target.value)}
                                style={{ padding: "0.3rem 0.4rem", borderRadius: "6px", border: `1px solid ${c.border}`, background: c.bg, color: c.fg, fontWeight: 600, fontSize: "0.75rem", cursor: "pointer" }}>
                                <option value="parts">Parts</option><option value="labour">Labour</option><option value="other">Other</option>
                              </select>
                              <input type="text" value={item.description} onChange={(e) => updateLineItem(idx, "description", e.target.value)} placeholder="Description"
                                style={{ padding: "0.35rem 0.5rem", borderRadius: "6px", border: "1px solid var(--line)", background: "var(--panel)", fontSize: "0.85rem" }} />
                              <input type="number" step="0.01" min="0" value={item.quantity} onChange={(e) => updateLineItem(idx, "quantity", e.target.value)}
                                style={{ padding: "0.35rem 0.5rem", borderRadius: "6px", border: "1px solid var(--line)", background: "var(--panel)", textAlign: "center", fontSize: "0.85rem" }} />
                              <input type="number" step="0.01" min="0" value={item.unit_price} onChange={(e) => updateLineItem(idx, "unit_price", e.target.value)}
                                style={{ padding: "0.35rem 0.5rem", borderRadius: "6px", border: "1px solid var(--line)", background: "var(--panel)", textAlign: "center", fontSize: "0.85rem" }} />
                              <span style={{ textAlign: "right", fontWeight: 600, fontSize: "0.85rem" }}>{formatCurrencyAmount(amt, newInvoice.currency || "CAD")}</span>
                              <button type="button" onClick={() => removeLineItem(idx)}
                                style={{ background: "none", border: "none", color: "#dc2626", cursor: "pointer", fontSize: "1.1rem", padding: "0.2rem", borderRadius: "4px", lineHeight: 1 }}
                                title="Remove item">✕</button>
                            </div>
                          );
                        })}
                      </div>
                    ) : (
                      <div style={{ padding: "1.5rem", textAlign: "center", color: "var(--ink-muted)", fontSize: "0.85rem", border: "1px dashed var(--line)", borderRadius: "8px" }}>
                        No line items yet. Click + Part, + Labour, or + Other to add items.
                      </div>
                    )}
                  </div>

                  {/* ── Tax, Discount, Notes ── */}
                  <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: "1.25rem" }}>
                    <label style={{ display: "flex", flexDirection: "column", gap: "0.4rem", fontWeight: 600, fontSize: "0.85rem" }}>
                      Tax Rate (%)
                      <input type="number" step="0.01" min="0" value={newInvoice.tax_rate} onChange={(e) => setNewInvoice(s => ({ ...s, tax_rate: e.target.value }))}
                        style={{ padding: "0.6rem 0.8rem", borderRadius: "var(--radius-md)", border: "1px solid var(--line)", background: "var(--panel)" }} />
                    </label>
                    <label style={{ display: "flex", flexDirection: "column", gap: "0.4rem", fontWeight: 600, fontSize: "0.85rem" }}>
                      Discount
                      <input type="number" step="0.01" min="0" value={newInvoice.discount_amount} onChange={(e) => setNewInvoice(s => ({ ...s, discount_amount: e.target.value }))}
                        style={{ padding: "0.6rem 0.8rem", borderRadius: "var(--radius-md)", border: "1px solid var(--line)", background: "var(--panel)" }} />
                    </label>
                    <div style={{ display: "flex", flexDirection: "column", justifyContent: "flex-end" }}>
                      <div style={{ padding: "0.6rem 0.8rem", borderRadius: "var(--radius-md)", border: "2px solid var(--clr-primary, #2563eb)", background: "rgba(37,99,235,0.05)", fontWeight: 700, fontSize: "1.05rem", color: "var(--clr-primary, #2563eb)", textAlign: "right" }}>
                        Total: {formatCurrencyAmount(grandTotal, newInvoice.currency || "CAD")}
                      </div>
                    </div>
                  </div>

                  <label style={{ display: "flex", flexDirection: "column", gap: "0.4rem", fontWeight: 600, fontSize: "0.85rem" }}>
                    Notes
                    <textarea rows={2} value={newInvoice.notes} onChange={(e) => setNewInvoice(s => ({ ...s, notes: e.target.value }))}
                      placeholder="Internal notes or payment terms..."
                      style={{ padding: "0.6rem 0.8rem", borderRadius: "var(--radius-md)", border: "1px solid var(--line)", background: "var(--panel)", resize: "vertical" }} />
                  </label>
                </>
              )}

              {/* ── Actions ── */}
              <div style={{ display: "flex", justifyContent: "flex-end", gap: "0.75rem", marginTop: "0.5rem" }}>
                <button type="button" onClick={() => setShowInvoiceModal(false)}
                  style={{ background: "var(--panel-soft)", color: "var(--ink)", border: "1px solid var(--line-strong)", padding: "0.6rem 1.25rem", borderRadius: "var(--radius-md)", cursor: "pointer", fontWeight: 600 }}>
                  Cancel
                </button>
                <button type="submit" disabled={isSavingInvoice} style={{ padding: "0.6rem 1.5rem" }}>
                  {isSavingInvoice ? (<><span className="button-spinner" /> Saving...</>) : (`${editingInvoiceId ? "Update" : "Create"} Invoice`)}
                </button>
              </div>
            </form>
          </aside>
        </div>
      )}
    </>
  );
}
