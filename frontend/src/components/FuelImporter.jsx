import React, { useState, useEffect, useRef } from "react";
import { useAppContext } from "../context/AppContext";
import { apiRequest, buildApiUrl } from "../api";

export default function FuelImporter() {
  const { token, showToast, fleet, loadTabSpecificData } = useAppContext();

  const [activeView, setActiveView] = useState("import"); // 'import' or 'history'

  // Import state
  const [fileContent, setFileContent] = useState("");
  const [fileBase64, setFileBase64] = useState("");
  const [fileName, setFileName] = useState("");
  const [previewData, setPreviewData] = useState(null);
  const [previewLoading, setPreviewLoading] = useState(false);
  const [importing, setImporting] = useState(false);

  // History state
  const [historyList, setHistoryList] = useState([]);
  const [historySummary, setHistorySummary] = useState({
    total_count: 0,
    total_fuel_amount: 0,
    total_fees: 0,
    grand_total: 0,
    total_litres: 0,
    ulsd_litres: 0,
    def_litres: 0
  });
  const now = new Date();
  const firstDayThisMonth = new Date(now.getFullYear(), now.getMonth(), 1).toISOString().slice(0, 10);
  const todayStr = now.toISOString().slice(0, 10);

  const [filterStartDate, setFilterStartDate] = useState(firstDayThisMonth);
  const [filterEndDate, setFilterEndDate] = useState(todayStr);
  const [filterTruck, setFilterTruck] = useState("");
  const [historyLoading, setHistoryLoading] = useState(false);
  const [exportingPdf, setExportingPdf] = useState(false);


  const fileInputRef = useRef(null);
  const trucksList = fleet?.trucks || [];

  const setDatePreset = (preset) => {
    const d = new Date();
    if (preset === "this_month") {
      setFilterStartDate(new Date(d.getFullYear(), d.getMonth(), 1).toISOString().slice(0, 10));
      setFilterEndDate(d.toISOString().slice(0, 10));
    } else if (preset === "last_month") {
      const firstLast = new Date(d.getFullYear(), d.getMonth() - 1, 1).toISOString().slice(0, 10);
      const lastLast = new Date(d.getFullYear(), d.getMonth(), 0).toISOString().slice(0, 10);
      setFilterStartDate(firstLast);
      setFilterEndDate(lastLast);
    } else if (preset === "last_90_days") {
      const d90 = new Date(Date.now() - 90 * 86400000).toISOString().slice(0, 10);
      setFilterStartDate(d90);
      setFilterEndDate(d.toISOString().slice(0, 10));
    } else if (preset === "all") {
      setFilterStartDate("");
      setFilterEndDate("");
    }
  };

  // Fetch fuel history
  const fetchFuelHistory = async () => {
    setHistoryLoading(true);
    try {
      let url = `/fuel?`;
      if (filterStartDate) url += `start_date=${filterStartDate}&`;
      if (filterEndDate) url += `end_date=${filterEndDate}&`;
      if (filterTruck) url += `truck_id=${filterTruck}&`;
      const data = await apiRequest(url, { method: "GET" }, token);
      setHistoryList(Array.isArray(data?.rows) ? data.rows : []);
      setHistorySummary(data?.summary || {
        total_count: 0,
        total_fuel_amount: 0,
        total_fees: 0,
        grand_total: 0,
        total_litres: 0,
        ulsd_litres: 0,
        def_litres: 0
      });

    } catch (err) {
      console.error("Failed to load fuel history:", err);
      showToast("Failed to load fuel history: " + err.message, "error");
    } finally {
      setHistoryLoading(false);
    }
  };

  useEffect(() => {
    if (token) {
      fetchFuelHistory();
    }
  }, [token, filterStartDate, filterEndDate, filterTruck]);


  // Handle file select (supports PDF, CSV, TXT)
  const handleFileChange = (e) => {
    const file = e.target.files[0];
    if (!file) return;
    setFileName(file.name);

    const isPdf = file.name.toLowerCase().endsWith(".pdf") || file.type === "application/pdf";
    const reader = new FileReader();

    if (isPdf) {
      reader.onload = (event) => {
        const base64 = event.target.result.split(",")[1];
        setFileBase64(base64);
        setFileContent("");
        handleParsePreview({ file_base64: base64, file_name: file.name });
      };
      reader.readAsDataURL(file);
    } else {
      reader.onload = (event) => {
        const text = event.target.result;
        setFileContent(text);
        setFileBase64("");
        handleParsePreview({ csv_content: text, file_name: file.name });
      };
      reader.readAsText(file);
    }
  };

  // Preview Fuel Report
  const handleParsePreview = async (payload) => {
    setPreviewLoading(true);
    try {
      const res = await apiRequest("/fuel/preview", {
        method: "POST",
        body: JSON.stringify(payload)
      }, token);
      setPreviewData(res);
      showToast(`Parsed ${res.summary.total_transactions} fuel transactions (${res.summary.total_litres.toLocaleString()} L) successfully!`);
    } catch (err) {
      showToast("Error parsing fuel report: " + err.message, "error");
      setPreviewData(null);
    } finally {
      setPreviewLoading(false);
    }
  };

  // Execute Database Import
  const handleConfirmImport = async () => {
    if (!previewData || !previewData.transactions || previewData.transactions.length === 0) return;
    setImporting(true);
    try {
      const res = await apiRequest("/fuel/import", {
        method: "POST",
        body: JSON.stringify({
          transactions: previewData.transactions
        })
      }, token);

      showToast(`Fuel import complete! ${res.imported_count} records added (${res.duplicate_skipped} duplicates skipped).`);
      setPreviewData(null);
      setFileContent("");
      setFileBase64("");
      setFileName("");
      if (fileInputRef.current) fileInputRef.current.value = "";
      setActiveView("history");
      fetchFuelHistory();
      loadTabSpecificData("Reports");
    } catch (err) {
      showToast("Failed to import fuel records: " + err.message, "error");
    } finally {
      setImporting(false);
    }
  };

  // Delete Individual Fuel Record
  const handleDeleteRow = async (id) => {
    if (!window.confirm("Are you sure you want to delete this fuel transaction record?")) return;
    try {
      await apiRequest(`/fuel/${id}`, { method: "DELETE" }, token);
      showToast("Fuel transaction deleted successfully.");
      fetchFuelHistory();
      if (typeof loadTabSpecificData === "function") {
        loadTabSpecificData("Reports");
      }
    } catch (err) {
      showToast("Failed to delete fuel record: " + err.message, "error");
    }
  };

  // Export Unit PDF Statement
  const handleExportUnitPdf = async () => {
    setExportingPdf(true);
    try {
      let url = buildApiUrl(`/fuel/export/pdf?`);
      if (filterStartDate) url += `start_date=${filterStartDate}&`;
      if (filterEndDate) url += `end_date=${filterEndDate}&`;
      if (filterTruck) url += `truck_id=${filterTruck}&`;

      const response = await fetch(url, {
        headers: {
          Authorization: `Bearer ${token}`
        }
      });

      if (!response.ok) {
        throw new Error(`Server returned status ${response.status}`);
      }

      const blob = await response.blob();
      const downloadUrl = window.URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = downloadUrl;

      const selectedTruckObj = trucksList.find(t => String(t.id) === String(filterTruck));
      const unitLabel = selectedTruckObj ? `unit_${selectedTruckObj.unit_number}` : "fleet_all_units";
      const dateRangeTag = filterStartDate && filterEndDate ? `${filterStartDate}_to_${filterEndDate}` : (filterStartDate || filterEndDate || "all_dates");
      a.download = `fuel_statement_${unitLabel}_${dateRangeTag}.pdf`;

      document.body.appendChild(a);
      a.click();
      window.URL.revokeObjectURL(downloadUrl);
      document.body.removeChild(a);

      showToast("Unit Fuel PDF Statement downloaded successfully!");
    } catch (err) {
      showToast("Failed to download Fuel PDF: " + err.message, "error");
    } finally {
      setExportingPdf(false);
    }
  };

  // Export CSV
  const handleExportCsv = () => {
    if (historyList.length === 0) {
      showToast("No data to export.", "error");
      return;
    }

    const headers = [
      "Date", "Invoice #", "Unit #", "Card #", "Location", "City",
      "Prov", "Item Type", "Litres", "Unit Price", "Fuel Amount", "Fee", "Total (Fuel+Fee)", "Currency"
    ];

    const rows = historyList.map(r => [
      `"${r.transaction_date || ""}"`,
      `"${r.invoice_number || ""}"`,
      `"${r.unit_number || ""}"`,
      `"${r.card_number || ""}"`,
      `"${(r.location_name || "").replace(/"/g, '""')}"`,
      `"${(r.city || "").replace(/"/g, '""')}"`,
      `"${r.state_province || ""}"`,
      `"${r.item_type || ""}"`,
      r.quantity || 0,
      r.unit_price || 0,
      r.amount || 0,
      r.fee || 0,
      r.total_amount || (Number(r.amount || 0) + Number(r.fee || 0)),
      `"${r.currency || "CAD"}"`
    ]);

    const csvContent = "data:text/csv;charset=utf-8," + [headers.join(","), ...rows.map(e => e.join(","))].join("\n");
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement("a");
    link.setAttribute("href", encodedUri);
    const dateRangeTag = filterStartDate && filterEndDate ? `${filterStartDate}_to_${filterEndDate}` : (filterStartDate || filterEndDate || "all_dates");
    link.setAttribute("download", `fuel-export-${filterTruck ? `truck-${filterTruck}` : "all"}-${dateRangeTag}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };


  return (
    <div style={{ display: "grid", gap: "1.25rem" }}>
      {/* Top Controls & Navigation */}
      <div style={{
        display: "flex", justifyContent: "space-between", alignItems: "center",
        padding: "1rem", background: "var(--panel)", border: "1px solid var(--line)", borderRadius: "var(--radius-lg)"
      }}>
        <div style={{ display: "flex", alignItems: "center", gap: "1rem" }}>
          <h2 style={{ fontSize: "1.1rem", fontWeight: 700, margin: 0, display: "flex", alignItems: "center", gap: "0.5rem" }}>
            ⛽ Fuel Importer & Analytics
          </h2>
          <div style={{ display: "flex", background: "var(--panel-soft)", borderRadius: "var(--radius-md)", padding: "2px", border: "1px solid var(--line)" }}>
            <button
              onClick={() => setActiveView("import")}
              style={{
                border: "none", padding: "0.4rem 0.85rem", borderRadius: "var(--radius-md)", cursor: "pointer", fontSize: "0.82rem", fontWeight: 600,
                background: activeView === "import" ? "var(--clr-primary)" : "transparent",
                color: activeView === "import" ? "#fff" : "var(--ink)"
              }}
            >
              📥 Import Fuel Report
            </button>
            <button
              onClick={() => setActiveView("history")}
              style={{
                border: "none", padding: "0.4rem 0.85rem", borderRadius: "var(--radius-md)", cursor: "pointer", fontSize: "0.82rem", fontWeight: 600,
                background: activeView === "history" ? "var(--clr-primary)" : "transparent",
                color: activeView === "history" ? "#fff" : "var(--ink)"
              }}
            >
              📜 Fuel History & PDF Export
            </button>
          </div>
        </div>
      </div>

      {/* ═══ TAB 1: IMPORT FUEL ═══ */}
      {activeView === "import" && (
        <div style={{ display: "grid", gap: "1.25rem" }}>
          {/* File Upload Box */}
          <div
            style={{
              background: "var(--panel)", border: "2px dashed var(--line-strong)", borderRadius: "var(--radius-lg)",
              padding: "2.25rem", textAlign: "center", cursor: "pointer", transition: "all 0.15s ease"
            }}
            onClick={() => fileInputRef.current?.click()}
          >
            <input
              type="file"
              ref={fileInputRef}
              accept=".pdf,application/pdf,.csv,text/csv,.tsv,text/tab-separated-values,.txt"
              onChange={handleFileChange}
              style={{ display: "none" }}
            />
            <div style={{ fontSize: "2.5rem", marginBottom: "0.5rem" }}>📄</div>
            <h3 style={{ margin: "0 0 0.4rem 0", fontSize: "1.05rem" }}>
              {fileName ? `Selected: ${fileName}` : "Click or drag & drop Fuel Transaction Report here (PDF, CSV, TXT)"}
            </h3>
            <p style={{ margin: 0, fontSize: "0.82rem", color: "var(--ink-muted)" }}>
              Directly parses Esso / Commercial Fuel Card <strong>Transaction Report PDFs</strong>, Comdata/FleetOne CSVs, and Excel exports.
            </p>
          </div>

          {/* Paste Raw Text Option */}
          <details style={{ background: "var(--panel)", border: "1px solid var(--line)", borderRadius: "var(--radius-md)", padding: "0.75rem 1rem" }}>
            <summary style={{ fontSize: "0.82rem", fontWeight: 600, cursor: "pointer", color: "var(--clr-primary)" }}>
              Or paste fuel report text / spreadsheet rows directly
            </summary>
            <div style={{ marginTop: "0.75rem", display: "grid", gap: "0.5rem" }}>
              <textarea
                rows={6}
                value={fileContent}
                onChange={(e) => setFileContent(e.target.value)}
                placeholder="Paste transaction report lines (Card #, Date, Invoice, Unit #, Item, Qty, Amt, Fees...)"
                style={{
                  width: "100%", padding: "0.75rem", borderRadius: "var(--radius-md)",
                  border: "1px solid var(--line-strong)", fontFamily: "monospace", fontSize: "0.8rem", background: "var(--bg)"
                }}
              />
              <button
                type="button"
                onClick={() => handleParsePreview({ csv_content: fileContent, file_name: "pasted_text.txt" })}
                disabled={previewLoading || !fileContent.trim()}
                style={{
                  alignSelf: "flex-start", padding: "0.45rem 1rem", background: "var(--clr-primary)",
                  color: "#fff", border: "none", borderRadius: "var(--radius-md)", fontWeight: 600, cursor: "pointer", fontSize: "0.82rem"
                }}
              >
                {previewLoading ? "Parsing..." : "Parse & Preview"}
              </button>
            </div>
          </details>

          {/* Preview Results */}
          {previewData && (
            <div style={{ display: "grid", gap: "1rem" }}>
              {/* Summary KPIs */}
              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))", gap: "0.75rem" }}>
                <div className="stat-card">
                  <p>Total Transactions</p>
                  <h3>{previewData.summary.total_transactions}</h3>
                  <span style={{ fontSize: "0.75rem", color: "var(--ink-muted)" }}>
                    {previewData.summary.date_from} ➔ {previewData.summary.date_to}
                  </span>
                </div>
                <div className="stat-card">
                  <p>Total Litres</p>
                  <h3 style={{ color: "var(--clr-indigo)" }}>
                    {previewData.summary.total_litres.toLocaleString(undefined, { minimumFractionDigits: 2 })} L
                  </h3>
                  <span style={{ fontSize: "0.75rem", color: "var(--ink-muted)" }}>Fuel & DEF Volume</span>
                </div>
                <div className="stat-card">
                  <p>Fuel & DEF Cost</p>
                  <h3 style={{ color: "var(--ink)" }}>
                    ${previewData.summary.total_fuel_amount.toLocaleString(undefined, { minimumFractionDigits: 2 })}
                  </h3>
                  <span style={{ fontSize: "0.75rem", color: "var(--ink-muted)" }}>Before card fees</span>
                </div>
                <div className="stat-card">
                  <p>Card Swipe Fees</p>
                  <h3 style={{ color: "var(--clr-amber, #d97706)" }}>
                    ${previewData.summary.total_fees.toLocaleString(undefined, { minimumFractionDigits: 2 })}
                  </h3>
                  <span style={{ fontSize: "0.75rem", color: "var(--ink-muted)" }}>Included in totals</span>
                </div>
                <div className="stat-card" style={{ border: "1.5px solid var(--clr-green)" }}>
                  <p>GRAND TOTAL (CAD)</p>
                  <h3 style={{ color: "var(--clr-green)" }}>
                    ${previewData.summary.grand_total.toLocaleString(undefined, { minimumFractionDigits: 2 })}
                  </h3>
                  <span style={{ fontSize: "0.75rem", color: "var(--clr-green)", fontWeight: 600 }}>Fuel + Fees Total</span>
                </div>
              </div>

              {/* Unit-Wise Breakdown Table */}
              <div className="panel">
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "0.75rem" }}>
                  <h3 style={{ margin: 0, fontSize: "0.95rem" }}>🚛 Unit-Wise Breakdown ({previewData.unit_breakdown.length} Trucks)</h3>
                  <button
                    onClick={handleConfirmImport}
                    disabled={importing}
                    style={{
                      background: "linear-gradient(180deg, #10b981 0%, #059669 100%)", color: "#fff",
                      border: "none", borderRadius: "var(--radius-md)", padding: "0.55rem 1.25rem", fontWeight: 700,
                      cursor: "pointer", fontSize: "0.85rem", boxShadow: "0 2px 8px rgba(16,185,129,0.25)"
                    }}
                  >
                    {importing ? "Saving to Database..." : `Confirm & Import ${previewData.summary.total_transactions} Fuel Records`}
                  </button>
                </div>

                <div className="table-wrap">
                  <table>
                    <thead>
                      <tr>
                        <th>Truck Unit #</th>
                        <th>Card #(s)</th>
                        <th>Status</th>
                        <th>Fills</th>
                        <th>Diesel (ULSD / ULSR)</th>
                        <th>DEF Fluid</th>
                        <th>Card Fees</th>
                        <th>Grand Total (Fuel + Fees)</th>
                      </tr>
                    </thead>
                    <tbody>
                      {previewData.unit_breakdown.map((item, idx) => (
                        <tr key={idx} style={{ background: !item.is_matched ? "rgba(245,158,11,0.04)" : "transparent" }}>
                          <td>
                            {item.is_matched ? (
                              <strong style={{ color: "var(--clr-primary)" }}>Unit {item.unit_number}</strong>
                            ) : (
                              <strong style={{ color: "#d97706" }}>Unit {item.unit_number} (Unassigned)</strong>
                            )}
                          </td>
                          <td style={{ fontFamily: "monospace", fontSize: "0.8rem" }}>{item.card_numbers || "-"}</td>
                          <td>
                            {item.is_matched ? (
                              <span style={{ color: "var(--clr-green)", fontWeight: 600 }}>✓ Matched in Fleet</span>
                            ) : (
                              <span style={{
                                background: "rgba(245,158,11,0.15)", color: "#d97706",
                                padding: "0.15rem 0.5rem", borderRadius: "var(--radius-pill)", fontSize: "0.75rem", fontWeight: 600
                              }}>
                                Pending Fleet Unit
                              </span>
                            )}
                          </td>
                          <td>{item.count}</td>
                          <td>
                            {item.ulsd_litres.toLocaleString()} L
                            <div style={{ fontSize: "0.75rem", color: "var(--ink-muted)" }}>${item.ulsd_amount.toFixed(2)}</div>
                          </td>
                          <td>
                            {item.def_litres.toLocaleString()} L
                            <div style={{ fontSize: "0.75rem", color: "var(--ink-muted)" }}>${item.def_amount.toFixed(2)}</div>
                          </td>
                          <td style={{ color: "var(--clr-amber, #d97706)" }}>${item.fees_amount.toFixed(2)}</td>
                          <td style={{ fontWeight: 700, color: "var(--clr-green)" }}>${item.grand_total.toFixed(2)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Sample Individual Transactions Preview */}
              <details className="panel" style={{ padding: "0.75rem 1rem" }}>
                <summary style={{ cursor: "pointer", fontWeight: 600, fontSize: "0.85rem", color: "var(--ink-muted)" }}>
                  Preview Individual Fuel Transactions ({previewData.transactions.length} rows)
                </summary>
                <div className="table-wrap" style={{ marginTop: "0.75rem", maxHeight: "350px", overflowY: "auto" }}>
                  <table>
                    <thead>
                      <tr>
                        <th>Date</th>
                        <th>Invoice #</th>
                        <th>Truck Unit</th>
                        <th>Card #</th>
                        <th>Location</th>
                        <th>Type</th>
                        <th>Litres</th>
                        <th>Price/L</th>
                        <th>Fuel ($)</th>
                        <th>Fee ($)</th>
                        <th>Total ($)</th>
                      </tr>
                    </thead>
                    <tbody>
                      {previewData.transactions.slice(0, 100).map((t, idx) => (
                        <tr key={idx}>
                          <td>{t.transaction_date}</td>
                          <td style={{ fontFamily: "monospace", fontSize: "0.75rem" }}>{t.invoice_number}</td>
                          <td><strong>Unit {t.unit_number}</strong></td>
                          <td style={{ fontFamily: "monospace" }}>{t.card_number}</td>
                          <td>{t.location_name} ({t.state_province})</td>
                          <td><span style={{ fontWeight: 600 }}>{t.item_type}</span></td>
                          <td>{t.quantity.toFixed(2)} L</td>
                          <td>${t.unit_price.toFixed(3)}</td>
                          <td>${t.amount.toFixed(2)}</td>
                          <td style={{ color: "#d97706" }}>${t.fee.toFixed(2)}</td>
                          <td style={{ fontWeight: 700, color: "var(--clr-green)" }}>${t.total_amount.toFixed(2)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                  {previewData.transactions.length > 100 && (
                    <div style={{ textAlign: "center", padding: "0.5rem", fontSize: "0.78rem", color: "var(--ink-muted)" }}>
                      Showing first 100 of {previewData.transactions.length} rows. All will be imported.
                    </div>
                  )}
                </div>
              </details>
            </div>
          )}
        </div>
      )}

      {/* ═══ TAB 2: FUEL HISTORY & UNIT PDF EXPORT ═══ */}
      {activeView === "history" && (
        <div style={{ display: "grid", gap: "1.25rem" }}>
          {/* Filters Bar & PDF Export */}
          <div style={{
            display: "flex", gap: "0.75rem", flexWrap: "wrap", alignItems: "center",
            padding: "0.75rem 1rem", background: "var(--panel)", border: "1px solid var(--line)", borderRadius: "var(--radius-md)"
          }}>
            <label style={{ fontSize: "0.82rem", fontWeight: 600, display: "flex", alignItems: "center", gap: "0.4rem" }}>
              From:
              <input
                type="date"
                value={filterStartDate}
                onChange={(e) => setFilterStartDate(e.target.value)}
                style={{ padding: "0.35rem 0.5rem", borderRadius: "var(--radius-md)", border: "1px solid var(--line)" }}
              />
            </label>

            <label style={{ fontSize: "0.82rem", fontWeight: 600, display: "flex", alignItems: "center", gap: "0.4rem" }}>
              To:
              <input
                type="date"
                value={filterEndDate}
                onChange={(e) => setFilterEndDate(e.target.value)}
                style={{ padding: "0.35rem 0.5rem", borderRadius: "var(--radius-md)", border: "1px solid var(--line)" }}
              />
            </label>

            {/* Quick date presets */}
            <div style={{ display: "flex", gap: "0.3rem" }}>
              <button
                type="button"
                onClick={() => setDatePreset("this_month")}
                style={{ padding: "0.3rem 0.55rem", fontSize: "0.75rem", background: "var(--panel-soft)", border: "1px solid var(--line)", borderRadius: "var(--radius-sm)", cursor: "pointer" }}
              >
                This Month
              </button>
              <button
                type="button"
                onClick={() => setDatePreset("last_month")}
                style={{ padding: "0.3rem 0.55rem", fontSize: "0.75rem", background: "var(--panel-soft)", border: "1px solid var(--line)", borderRadius: "var(--radius-sm)", cursor: "pointer" }}
              >
                Last Month
              </button>
              <button
                type="button"
                onClick={() => setDatePreset("last_90_days")}
                style={{ padding: "0.3rem 0.55rem", fontSize: "0.75rem", background: "var(--panel-soft)", border: "1px solid var(--line)", borderRadius: "var(--radius-sm)", cursor: "pointer" }}
              >
                90 Days
              </button>
              <button
                type="button"
                onClick={() => setDatePreset("all")}
                style={{ padding: "0.3rem 0.55rem", fontSize: "0.75rem", background: "var(--panel-soft)", border: "1px solid var(--line)", borderRadius: "var(--radius-sm)", cursor: "pointer" }}
              >
                All
              </button>
            </div>

            <label style={{ fontSize: "0.82rem", fontWeight: 600, display: "flex", alignItems: "center", gap: "0.4rem" }}>
              Truck Unit:
              <select
                value={filterTruck}
                onChange={(e) => setFilterTruck(e.target.value)}
                style={{ padding: "0.35rem 0.5rem", borderRadius: "var(--radius-md)", border: "1px solid var(--line)" }}
              >
                <option value="">All Trucks</option>
                {trucksList.map(t => <option key={t.id} value={t.id}>Unit {t.unit_number}</option>)}
              </select>
            </label>


            <button
              onClick={fetchFuelHistory}
              style={{
                padding: "0.35rem 0.75rem", background: "var(--panel)",
                border: "1px solid var(--line)", borderRadius: "var(--radius-md)", cursor: "pointer", fontSize: "0.82rem"
              }}
            >
              🔄 Refresh
            </button>

            {/* Export Buttons */}
            <div style={{ marginLeft: "auto", display: "flex", gap: "0.5rem" }}>
              <button
                type="button"
                onClick={handleExportCsv}
                disabled={historyList.length === 0}
                style={{
                  padding: "0.4rem 0.8rem", background: "var(--panel)",
                  border: "1px solid var(--line-strong)", borderRadius: "var(--radius-md)",
                  cursor: "pointer", fontSize: "0.82rem", fontWeight: 600
                }}
              >
                📊 Export CSV
              </button>

              <button
                type="button"
                onClick={handleExportUnitPdf}
                disabled={exportingPdf || historyList.length === 0}
                style={{
                  padding: "0.4rem 0.95rem",
                  background: "linear-gradient(180deg, var(--clr-primary) 0%, var(--clr-primary-dark) 100%)",
                  color: "#fff", border: "none", borderRadius: "var(--radius-md)",
                  cursor: "pointer", fontSize: "0.82rem", fontWeight: 700,
                  display: "flex", alignItems: "center", gap: "0.4rem",
                  boxShadow: "0 2px 6px rgba(79,70,229,0.25)"
                }}
              >
                📄 {exportingPdf ? "Generating PDF..." : "Export Unit PDF"}
              </button>
            </div>
          </div>

          {/* KPI Summary Cards */}
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))", gap: "0.75rem" }}>
            <div className="stat-card">
              <p>Transactions</p>
              <h3>{historySummary?.total_count || 0}</h3>
            </div>
            <div className="stat-card">
              <p>Total Volume (Litres)</p>
              <h3 style={{ color: "var(--clr-indigo)" }}>
                {Number(historySummary?.total_litres || 0).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })} L
              </h3>
            </div>
            <div className="stat-card">
              <p>Fuel & DEF Subtotal</p>
              <h3>${Number(historySummary?.total_fuel_amount || 0).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</h3>
            </div>
            <div className="stat-card">
              <p>Network Fees</p>
              <h3 style={{ color: "#d97706" }}>${Number(historySummary?.total_fees || 0).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</h3>
            </div>
            <div className="stat-card" style={{ border: "1.5px solid var(--clr-green)" }}>
              <p>GRAND TOTAL (CAD)</p>
              <h3 style={{ color: "var(--clr-green)" }}>
                ${Number(historySummary?.grand_total || 0).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
              </h3>
            </div>
          </div>

          {/* Diesel vs DEF Breakdown Pill */}
          <div style={{
            display: "flex",
            alignItems: "center",
            gap: "1.5rem",
            background: "var(--panel-soft, #f8fafc)",
            border: "1px solid var(--line, #e2e8f0)",
            borderRadius: "var(--radius-md, 8px)",
            padding: "0.55rem 1rem",
            fontSize: "0.82rem",
            color: "var(--ink-muted, #64748b)"
          }}>
            <span>
              ⛽ <strong>Diesel (ULSD / ULSR):</strong> {Number(historySummary?.ulsd_litres || 0).toLocaleString(undefined, { minimumFractionDigits: 2 })} L (${Number(historySummary?.ulsd_amount || 0).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })})
            </span>
            <span style={{ opacity: 0.3 }}>|</span>
            <span>
              💧 <strong>DEF Fluid:</strong> {Number(historySummary?.def_litres || 0).toLocaleString(undefined, { minimumFractionDigits: 2 })} L (${Number(historySummary?.def_amount || 0).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })})
            </span>
          </div>

          {/* Transactions List */}
          <div className="panel">
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "0.75rem" }}>
              <h3 style={{ margin: 0, fontSize: "0.95rem" }}>
                Fuel Transactions ({historyList.length})
              </h3>
              {filterTruck && (
                <span style={{ fontSize: "0.82rem", fontWeight: 600, color: "var(--clr-primary)" }}>
                  Filtered to Unit {trucksList.find(t => String(t.id) === String(filterTruck))?.unit_number}
                </span>
              )}
            </div>

            {historyLoading ? (
              <div style={{ textAlign: "center", padding: "2rem", color: "var(--ink-muted)" }}>Loading fuel records...</div>
            ) : historyList.length === 0 ? (
              <div style={{ textAlign: "center", padding: "2rem", color: "var(--ink-muted)" }}>
                No fuel transactions found for the selected filter. Click **Import Fuel Report** to upload your statement.
              </div>
            ) : (
              <div className="table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>Date</th>
                      <th>Invoice #</th>
                      <th>Truck Unit</th>
                      <th>Card #</th>
                      <th>Location & Merchant</th>
                      <th>Prov</th>
                      <th>Type</th>
                      <th>Litres</th>
                      <th>Price/L</th>
                      <th>Fuel / DEF ($)</th>
                      <th>Fee ($)</th>
                      <th>Total ($)</th>
                      <th style={{ width: "50px", textAlign: "center" }}>Action</th>
                    </tr>
                  </thead>
                  <tbody>
                    {historyList.map((row) => (
                      <tr key={row.id}>
                        <td>{row.transaction_date}</td>
                        <td style={{ fontFamily: "monospace", fontSize: "0.75rem" }}>{row.invoice_number}</td>
                        <td>
                          {row.unit_number ? (
                            <strong style={{ color: "var(--clr-primary)" }}>Unit {row.unit_number}</strong>
                          ) : (
                            <span style={{ color: "#d97706", fontSize: "0.75rem" }}>Unassigned</span>
                          )}
                        </td>
                        <td style={{ fontFamily: "monospace" }}>{row.card_number}</td>
                        <td>{row.location_name}</td>
                        <td>{row.state_province || "-"}</td>
                        <td><span style={{ fontWeight: 600 }}>{row.item_type}</span></td>
                        <td>{Number(row.quantity || 0).toFixed(2)} L</td>
                        <td>${Number(row.unit_price || 0).toFixed(3)}</td>
                        <td>${Number(row.amount || 0).toFixed(2)}</td>
                        <td style={{ color: "#d97706" }}>${Number(row.fee || 0).toFixed(2)}</td>
                        <td style={{ fontWeight: 700, color: "var(--clr-green)" }}>
                          ${Number(row.total_amount || (Number(row.amount || 0) + Number(row.fee || 0))).toFixed(2)}
                        </td>
                        <td style={{ textAlign: "center" }}>
                          <button
                            type="button"
                            className="btn btn-ghost"
                            style={{ padding: "0.2rem 0.4rem", color: "#ef4444", fontSize: "0.85rem", cursor: "pointer" }}
                            title="Delete transaction"
                            onClick={() => handleDeleteRow(row.id)}
                          >
                            🗑️
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
