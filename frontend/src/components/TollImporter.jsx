import React, { useState, useEffect, useRef } from "react";
import { useAppContext } from "../context/AppContext";
import { apiRequest, buildApiUrl } from "../api";

export default function TollImporter() {
  const { token, showToast, fleet, loadTabSpecificData } = useAppContext();

  // Exchange rate (default 1.40)
  const [exchangeRate, setExchangeRate] = useState(1.40);
  const [activeView, setActiveView] = useState("import"); // 'import' or 'history'

  // Import state
  const [csvContent, setCsvContent] = useState("");
  const [previewData, setPreviewData] = useState(null);
  const [previewLoading, setPreviewLoading] = useState(false);
  const [importing, setImporting] = useState(false);
  const [fileName, setFileName] = useState("");

  // History / View state
  const [historyList, setHistoryList] = useState([]);
  const [historySummary, setHistorySummary] = useState({ total_count: 0, total_usd: 0, total_cad: 0, unassigned_count: 0 });
  const now = new Date();
  const firstDayThisMonth = new Date(now.getFullYear(), now.getMonth(), 1).toISOString().slice(0, 10);
  const todayStr = now.toISOString().slice(0, 10);

  const [filterStartDate, setFilterStartDate] = useState(firstDayThisMonth);
  const [filterEndDate, setFilterEndDate] = useState(todayStr);
  const [filterTruck, setFilterTruck] = useState("");
  const [filterUnassigned, setFilterUnassigned] = useState(false);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [exportingPdf, setExportingPdf] = useState(false);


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

  // Unassigned tags state
  const [unassignedTags, setUnassignedTags] = useState([]);
  const [syncingTag, setSyncingTag] = useState(false);

  const fileInputRef = useRef(null);

  // Fetch past tolls
  const fetchTollsHistory = async () => {
    setHistoryLoading(true);
    try {
      let url = `/tolls?`;
      if (filterStartDate) url += `start_date=${filterStartDate}&`;
      if (filterEndDate) url += `end_date=${filterEndDate}&`;
      if (filterTruck) url += `truck_id=${filterTruck}&`;
      if (filterUnassigned) url += `unassigned_only=true&`;
      const data = await apiRequest(url, { method: "GET" }, token);
      setHistoryList(Array.isArray(data?.rows) ? data.rows : []);
      setHistorySummary(data?.summary || { total_count: 0, total_usd: 0, total_cad: 0, unassigned_count: 0 });
    } catch (err) {
      console.error("Failed to load tolls history:", err);
    } finally {
      setHistoryLoading(false);
    }
  };

  const fetchUnassignedSummary = async () => {
    try {
      const data = await apiRequest("/tolls/unassigned", { method: "GET" }, token);
      setUnassignedTags(Array.isArray(data) ? data : []);

    } catch (err) {
      console.error("Failed to load unassigned tags:", err);
    }
  };

  useEffect(() => {
    if (token) {
      fetchTollsHistory();
      fetchUnassignedSummary();
    }
  }, [token, filterStartDate, filterEndDate, filterTruck, filterUnassigned]);


  // Handle file select
  const handleFileChange = (e) => {
    const file = e.target.files[0];
    if (!file) return;
    setFileName(file.name);
    const reader = new FileReader();
    reader.onload = (event) => {
      const text = event.target.result;
      setCsvContent(text);
      handleParsePreview(text, exchangeRate);
    };
    reader.readAsText(file);
  };

  // Preview CSV
  const handleParsePreview = async (textToParse = csvContent, rate = exchangeRate) => {
    if (!textToParse || !textToParse.trim()) {
      showToast("Please select or paste a CSV first.", "error");
      return;
    }
    setPreviewLoading(true);
    try {
      const res = await apiRequest("/tolls/preview", {
        method: "POST",
        body: JSON.stringify({
          csv_content: textToParse,
          exchange_rate: Number(rate) || 1.40
        })
      }, token);
      setPreviewData(res);
      showToast(`Parsed ${res.summary.total_transactions} tolls successfully.`);
    } catch (err) {
      showToast("Error parsing toll CSV: " + err.message, "error");
      setPreviewData(null);
    } finally {
      setPreviewLoading(false);
    }
  };

  // Re-run preview when exchange rate changes
  const handleRateChange = (newRate) => {
    setExchangeRate(newRate);
    if (csvContent) {
      handleParsePreview(csvContent, newRate);
    }
  };

  // Execute Import
  const handleConfirmImport = async () => {
    if (!previewData || !previewData.transactions || previewData.transactions.length === 0) return;
    setImporting(true);
    try {
      const res = await apiRequest("/tolls/import", {
        method: "POST",
        body: JSON.stringify({
          transactions: previewData.transactions,
          exchange_rate: Number(exchangeRate) || 1.40
        })
      }, token);

      showToast(`Import complete! ${res.imported_count} tolls added (${res.duplicate_skipped} duplicates skipped).`);
      setPreviewData(null);
      setCsvContent("");
      setFileName("");
      if (fileInputRef.current) fileInputRef.current.value = "";
      setActiveView("history");
      fetchTollsHistory();
      fetchUnassignedSummary();
      loadTabSpecificData("Reports");
    } catch (err) {
      showToast("Failed to import tolls: " + err.message, "error");
    } finally {
      setImporting(false);
    }
  };

  // One-click sync unassigned tag
  const handleSyncTag = async (tagNumber, truckId, unitNumber) => {
    setSyncingTag(true);
    try {
      const res = await apiRequest("/tolls/sync", {
        method: "POST",
        body: JSON.stringify({
          tag_number: tagNumber,
          truck_id: truckId,
          unit_number: unitNumber
        })
      }, token);
      showToast(`Re-linked ${res.updated_count} tolls to Truck ${unitNumber}!`);
      fetchTollsHistory();
      fetchUnassignedSummary();
      loadTabSpecificData("Reports");
    } catch (err) {
      showToast("Failed to re-link tag: " + err.message, "error");
    } finally {
      setSyncingTag(false);
    }
  };

  // Export Unit Tolls PDF
  const handleExportUnitPdf = async () => {
    setExportingPdf(true);
    try {
      let url = buildApiUrl(`/tolls/export/pdf?`);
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

      const selectedTruckObj = (fleet.trucks || []).find(t => String(t.id) === String(filterTruck));
      const unitLabel = selectedTruckObj ? `unit_${selectedTruckObj.unit_number}` : "fleet_all_units";
      const dateRangeTag = filterStartDate && filterEndDate ? `${filterStartDate}_to_${filterEndDate}` : (filterStartDate || filterEndDate || "all_dates");
      a.download = `toll_statement_${unitLabel}_${dateRangeTag}.pdf`;

      document.body.appendChild(a);
      a.click();
      window.URL.revokeObjectURL(downloadUrl);
      document.body.removeChild(a);

      showToast("Unit Toll PDF Statement downloaded successfully!");
    } catch (err) {
      showToast("Failed to download Toll PDF: " + err.message, "error");
    } finally {
      setExportingPdf(false);
    }
  };

  // Export Tolls CSV
  const handleExportCsv = () => {
    if (historyList.length === 0) {
      showToast("No data to export.", "error");
      return;
    }

    const headers = [
      "Date", "Time", "Txn ID", "Truck Unit", "Tag #", "Agency",
      "Plaza Route", "USD Amount", "Exchange Rate", "CAD Amount"
    ];

    const rows = historyList.map(r => [
      `"${r.toll_date || ""}"`,
      `"${r.exit_time || ""}"`,
      `"${r.unit_number || ""}"`,
      `"${r.tag_number || ""}"`,
      `"${(r.agency || "").replace(/"/g, '""')}"`,
      `"${(r.entry_plaza ? `${r.entry_plaza} -> ${r.exit_plaza}` : (r.exit_plaza || "")).replace(/"/g, '""')}"`,
      r.amount_usd || 0,
      r.exchange_rate || exchangeRate || 1.40,
      r.amount_cad || 0
    ]);

    const csvContent = "data:text/csv;charset=utf-8," + [headers.join(","), ...rows.map(e => e.join(","))].join("\n");
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement("a");
    link.setAttribute("href", encodedUri);
    const dateRangeTag = filterStartDate && filterEndDate ? `${filterStartDate}_to_${filterEndDate}` : (filterStartDate || filterEndDate || "all_dates");
    link.setAttribute("download", `tolls-export-${filterTruck ? `truck-${filterTruck}` : "all"}-${dateRangeTag}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };


  const trucksList = fleet.trucks || [];


  return (
    <div style={{ display: "grid", gap: "1.25rem" }}>
      {/* Top Controls & Navigation */}
      <div style={{
        display: "flex", justifyContent: "space-between", alignItems: "center",
        padding: "1rem", background: "var(--panel)", border: "1px solid var(--line)", borderRadius: "var(--radius-lg)"
      }}>
        <div style={{ display: "flex", alignItems: "center", gap: "1rem" }}>
          <h2 style={{ fontSize: "1.1rem", fontWeight: 700, margin: 0, display: "flex", alignItems: "center", gap: "0.5rem" }}>
            🛣️ Tolls Importer & Analytics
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
              📥 Import Tolls
            </button>
            <button
              onClick={() => setActiveView("history")}
              style={{
                border: "none", padding: "0.4rem 0.85rem", borderRadius: "var(--radius-md)", cursor: "pointer", fontSize: "0.82rem", fontWeight: 600,
                background: activeView === "history" ? "var(--clr-primary)" : "transparent",
                color: activeView === "history" ? "#fff" : "var(--ink)"
              }}
            >
              📜 Tolls History & Reports
            </button>
          </div>
        </div>

        <div style={{ display: "flex", alignItems: "center", gap: "0.75rem" }}>
          <label style={{ fontSize: "0.82rem", fontWeight: 600, color: "var(--ink)", display: "flex", alignItems: "center", gap: "0.4rem" }}>
            <span>USD ➔ CAD Rate:</span>
            <input
              type="number"
              step="0.01"
              value={exchangeRate}
              onChange={(e) => handleRateChange(e.target.value)}
              style={{
                width: "75px", padding: "0.35rem 0.5rem", borderRadius: "var(--radius-md)",
                border: "1px solid var(--line-strong)", fontWeight: 700, textAlign: "center", background: "var(--bg)"
              }}
            />
          </label>
        </div>
      </div>

      {/* Unassigned Tags Notification Banner */}
      {unassignedTags.length > 0 && (
        <div style={{
          background: "rgba(245, 158, 11, 0.08)", border: "1px solid rgba(245, 158, 11, 0.3)",
          borderRadius: "var(--radius-md)", padding: "0.85rem 1.2rem", display: "flex", justifyContent: "space-between", alignItems: "center"
        }}>
          <div>
            <span style={{ fontWeight: 700, color: "#d97706", fontSize: "0.88rem" }}>
              ⚠️ {unassignedTags.reduce((sum, t) => sum + t.count, 0)} Toll Transactions Pending Truck Assignment
            </span>
            <div style={{ fontSize: "0.8rem", color: "var(--ink-muted)", marginTop: "2px" }}>
              Toll transactions exist for tags or plates not yet registered in Fleet. Whenever you add tag or plate numbers to trucks in Fleet, they will auto-sync here.
            </div>
          </div>
          <button
            onClick={() => setActiveView("history")}
            style={{
              padding: "0.4rem 0.8rem", background: "#f59e0b", color: "#fff", border: "none",
              borderRadius: "var(--radius-md)", fontSize: "0.78rem", fontWeight: 600, cursor: "pointer"
            }}
          >
            Review Pending Tags / Plates
          </button>
        </div>
      )}

      {/* ═══ TAB 1: IMPORT CSV ═══ */}
      {activeView === "import" && (
        <div style={{ display: "grid", gap: "1.25rem" }}>
          {/* File Upload Box */}
          <div style={{
            background: "var(--panel)", border: "2px dashed var(--line-strong)", borderRadius: "var(--radius-lg)",
            padding: "2rem", textAlign: "center", cursor: "pointer", transition: "all 0.15s ease"
          }}
            onClick={() => fileInputRef.current?.click()}
          >
            <input
              type="file"
              ref={fileInputRef}
              accept=".csv,text/csv,.tsv,text/tab-separated-values,.txt"
              onChange={handleFileChange}
              style={{ display: "none" }}
            />
            <div style={{ fontSize: "2.5rem", marginBottom: "0.5rem" }}>📄</div>
            <h3 style={{ margin: "0 0 0.4rem 0", fontSize: "1.05rem" }}>
              {fileName ? `Selected: ${fileName}` : "Click or drag & drop toll report file here (CSV, TSV, TXT)"}
            </h3>
            <p style={{ margin: 0, fontSize: "0.82rem", color: "var(--ink-muted)" }}>
              Accepts NY Tolls / E-ZPass exports (Tag#) and Detroit Border / Ambassador Bridge invoices (Plate#).
            </p>
          </div>

          {/* Paste CSV Toggle option */}
          <details style={{ background: "var(--panel)", border: "1px solid var(--line)", borderRadius: "var(--radius-md)", padding: "0.75rem 1rem" }}>
            <summary style={{ fontSize: "0.82rem", fontWeight: 600, cursor: "pointer", color: "var(--clr-primary)" }}>
              Or paste toll data / spreadsheet text directly
            </summary>
            <div style={{ marginTop: "0.75rem", display: "grid", gap: "0.5rem" }}>
              <textarea
                rows={6}
                value={csvContent}
                onChange={(e) => setCsvContent(e.target.value)}
                placeholder="Paste CSV rows or Detroit plate report (with headers) here..."
                style={{
                  width: "100%", padding: "0.75rem", borderRadius: "var(--radius-md)",
                  border: "1px solid var(--line-strong)", fontFamily: "monospace", fontSize: "0.8rem", background: "var(--bg)"
                }}
              />
              <button
                type="button"
                onClick={() => handleParsePreview(csvContent, exchangeRate)}
                disabled={previewLoading}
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
                  <p>Total Original (USD)</p>
                  <h3 style={{ color: "var(--clr-indigo)" }}>${previewData.summary.total_usd.toLocaleString(undefined, { minimumFractionDigits: 2 })}</h3>
                  <span style={{ fontSize: "0.75rem", color: "var(--ink-muted)" }}>USD from NY Tolls</span>
                </div>
                <div className="stat-card">
                  <p>Converted Total (CAD)</p>
                  <h3 style={{ color: "var(--clr-green)" }}>${previewData.summary.total_cad.toLocaleString(undefined, { minimumFractionDigits: 2 })}</h3>
                  <span style={{ fontSize: "0.75rem", color: "var(--ink-muted)" }}>Multiplied by {exchangeRate}</span>
                </div>
                <div className="stat-card">
                  <p>Truck Matching</p>
                  <h3 style={{ color: previewData.summary.unmatched_count > 0 ? "#f59e0b" : "var(--clr-green)" }}>
                    {previewData.summary.matched_count} Matched
                  </h3>
                  <span style={{ fontSize: "0.75rem", color: "var(--ink-muted)" }}>
                    {previewData.summary.unmatched_count} unassigned tag(s)
                  </span>
                </div>
              </div>

              {/* Breakdown by Truck / Tag */}
              <div className="panel">
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "0.75rem" }}>
                  <h3 style={{ margin: 0, fontSize: "0.95rem" }}>🚛 Breakdown by Truck & Tag</h3>
                  <button
                    onClick={handleConfirmImport}
                    disabled={importing}
                    style={{
                      background: "linear-gradient(180deg, #10b981 0%, #059669 100%)", color: "#fff",
                      border: "none", borderRadius: "var(--radius-md)", padding: "0.55rem 1.25rem", fontWeight: 700,
                      cursor: "pointer", fontSize: "0.85rem", boxShadow: "0 2px 8px rgba(16,185,129,0.25)"
                    }}
                  >
                    {importing ? "Saving to Database..." : `Confirm & Import ${previewData.summary.total_transactions} Tolls`}
                  </button>
                </div>

                <div className="table-wrap">
                  <table>
                    <thead>
                      <tr>
                        <th>Truck Unit #</th>
                        <th>Tag / Plate #</th>
                        <th>Status</th>
                        <th>Toll Count</th>
                        <th>Total USD</th>
                        <th>Converted CAD (@ {exchangeRate})</th>
                      </tr>
                    </thead>
                    <tbody>
                      {previewData.truck_breakdown.map((item, idx) => (
                        <tr key={idx} style={{ background: !item.is_matched ? "rgba(245,158,11,0.04)" : "transparent" }}>
                          <td>
                            {item.is_matched ? (
                              <strong style={{ color: "var(--clr-primary)" }}>Unit {item.unit_number}</strong>
                            ) : (
                              <span style={{ color: "var(--ink-muted)", fontStyle: "italic" }}>Unassigned</span>
                            )}
                          </td>
                          <td style={{ fontFamily: "monospace" }}>{item.tag_number}</td>
                          <td>
                            {item.is_matched ? (
                              <span style={{ color: "var(--clr-green)", fontWeight: 600 }}>✓ Matched in Fleet</span>
                            ) : (
                              <span style={{
                                background: "rgba(245,158,11,0.15)", color: "#d97706",
                                padding: "0.15rem 0.5rem", borderRadius: "var(--radius-pill)", fontSize: "0.75rem", fontWeight: 600
                              }}>
                                ⚠️ Pending Fleet Tag
                              </span>
                            )}
                          </td>
                          <td>{item.count}</td>
                          <td>${item.total_usd.toFixed(2)}</td>
                          <td style={{ fontWeight: 700, color: "var(--clr-green)" }}>${item.total_cad.toFixed(2)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Sample Individual Transactions Preview */}
              <details className="panel" style={{ padding: "0.75rem 1rem" }}>
                <summary style={{ cursor: "pointer", fontWeight: 600, fontSize: "0.85rem", color: "var(--ink-muted)" }}>
                  Preview Individual Transactions ({previewData.transactions.length} rows)
                </summary>
                <div className="table-wrap" style={{ marginTop: "0.75rem", maxHeight: "350px", overflowY: "auto" }}>
                  <table>
                    <thead>
                      <tr>
                        <th>Date & Time</th>
                        <th>Txn ID</th>
                        <th>Agency</th>
                        <th>Plaza Route</th>
                        <th>Truck Unit</th>
                        <th>Tag #</th>
                        <th>USD</th>
                        <th>CAD (@ {exchangeRate})</th>
                      </tr>
                    </thead>
                    <tbody>
                      {previewData.transactions.slice(0, 100).map((t, idx) => (
                        <tr key={idx}>
                          <td>{t.toll_date} {t.exit_time}</td>
                          <td style={{ fontFamily: "monospace", fontSize: "0.75rem" }}>{t.lane_txn_id}</td>
                          <td>{t.agency || "-"}</td>
                          <td>{t.entry_plaza ? `${t.entry_plaza} ➔ ${t.exit_plaza}` : t.exit_plaza || "-"}</td>
                          <td><strong>{t.unit_number}</strong></td>
                          <td style={{ fontFamily: "monospace" }}>{t.tag_number}</td>
                          <td>${t.amount_usd.toFixed(2)}</td>
                          <td style={{ fontWeight: 700, color: "var(--clr-green)" }}>${t.amount_cad.toFixed(2)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                  {previewData.transactions.length > 100 && (
                    <div style={{ textAlign: "center", padding: "0.5rem", fontSize: "0.78rem", color: "var(--ink-muted)" }}>
                      Showing first 100 of {previewData.transactions.length} transactions. All will be imported.
                    </div>
                  )}
                </div>
              </details>
            </div>
          )}
        </div>
      )}

      {/* ═══ TAB 2: HISTORY & UNASSIGNED SYNC ═══ */}
      {activeView === "history" && (
        <div style={{ display: "grid", gap: "1.25rem" }}>
          {/* Filters Bar */}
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
              Truck:
              <select
                value={filterTruck}
                onChange={(e) => setFilterTruck(e.target.value)}
                style={{ padding: "0.35rem 0.5rem", borderRadius: "var(--radius-md)", border: "1px solid var(--line)" }}
              >
                <option value="">All Trucks</option>
                {trucksList.map(t => <option key={t.id} value={t.id}>{t.unit_number}</option>)}
              </select>
            </label>


            <label style={{ fontSize: "0.82rem", fontWeight: 600, display: "flex", alignItems: "center", gap: "0.3rem", cursor: "pointer" }}>
              <input
                type="checkbox"
                checked={filterUnassigned}
                onChange={(e) => setFilterUnassigned(e.target.checked)}
              />
              Show Unassigned Only
            </label>

            <button
              onClick={fetchTollsHistory}
              style={{
                marginLeft: "auto", padding: "0.35rem 0.75rem", background: "var(--panel)",
                border: "1px solid var(--line)", borderRadius: "var(--radius-md)", cursor: "pointer", fontSize: "0.82rem"
              }}
            >
              🔄 Refresh
            </button>

            <button
              type="button"
              onClick={handleExportCsv}
              disabled={historyList.length === 0}
              style={{
                padding: "0.35rem 0.75rem", background: "var(--panel)",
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
                padding: "0.35rem 0.85rem",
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


          {/* KPI Summary */}
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: "0.75rem" }}>
            <div className="stat-card">
              <p>Total Recorded Tolls</p>
              <h3>{historySummary?.total_count || 0}</h3>
            </div>
            <div className="stat-card">
              <p>Total Toll Expenses (USD)</p>
              <h3 style={{ color: "var(--clr-indigo)" }}>
                ${Number(historySummary?.total_usd || 0).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
              </h3>
            </div>
            <div className="stat-card">
              <p>Total Toll Expenses (CAD)</p>
              <h3 style={{ color: "var(--clr-green)" }}>
                ${Number(historySummary?.total_cad || 0).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
              </h3>
            </div>
            <div className="stat-card">
              <p>Unassigned Tolls</p>
              <h3 style={{ color: (historySummary?.unassigned_count || 0) > 0 ? "#f59e0b" : "var(--clr-green)" }}>
                {historySummary?.unassigned_count || 0}
              </h3>
            </div>
          </div>

          {/* Pending Tags Auto-Reassign Card */}
          {Array.isArray(unassignedTags) && unassignedTags.length > 0 && (
            <div className="panel" style={{ border: "1.5px solid rgba(245,158,11,0.4)" }}>
              <h3 style={{ margin: "0 0 0.5rem 0", fontSize: "0.95rem", color: "#d97706" }}>
                ⚡ Re-Link Unassigned Toll Tags to Trucks
              </h3>
              <p style={{ margin: "0 0 0.75rem 0", fontSize: "0.82rem", color: "var(--ink-muted)" }}>
                Select the truck unit to assign all transactions for each tag. This immediately re-attaches them and updates the truck's P&L.
              </p>
              <div className="table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>Unassigned Tag #</th>
                      <th>Transactions</th>
                      <th>Total USD</th>
                      <th>Total CAD</th>
                      <th>Date Range</th>
                      <th>Assign to Truck</th>
                    </tr>
                  </thead>
                  <tbody>
                    {unassignedTags.map((tagItem, idx) => (
                      <tr key={idx}>
                        <td style={{ fontFamily: "monospace", fontWeight: 700 }}>{tagItem.tag_number}</td>
                        <td>{tagItem.count}</td>
                        <td>${Number(tagItem.total_usd || 0).toFixed(2)}</td>
                        <td style={{ color: "var(--clr-green)", fontWeight: 700 }}>${Number(tagItem.total_cad || 0).toFixed(2)}</td>

                        <td style={{ fontSize: "0.78rem" }}>{tagItem.first_date} ➔ {tagItem.last_date}</td>
                        <td>
                          <div style={{ display: "flex", gap: "0.4rem", alignItems: "center" }}>
                            <select
                              id={`select-truck-${idx}`}
                              defaultValue=""
                              style={{ padding: "0.3rem 0.5rem", borderRadius: "var(--radius-md)", border: "1px solid var(--line)", fontSize: "0.82rem" }}
                            >
                              <option value="">Select Truck...</option>
                              {trucksList.map(t => (
                                <option key={t.id} value={t.id} data-unit={t.unit_number}>{t.unit_number}</option>
                              ))}
                            </select>
                            <button
                              type="button"
                              disabled={syncingTag}
                              onClick={() => {
                                const select = document.getElementById(`select-truck-${idx}`);
                                const truckId = select.value;
                                const unitNumber = select.options[select.selectedIndex]?.getAttribute("data-unit");
                                if (!truckId) {
                                  showToast("Please select a truck first.", "error");
                                  return;
                                }
                                handleSyncTag(tagItem.tag_number, truckId, unitNumber);
                              }}
                              style={{
                                padding: "0.3rem 0.65rem", background: "var(--clr-primary)", color: "#fff",
                                border: "none", borderRadius: "var(--radius-md)", cursor: "pointer", fontSize: "0.78rem", fontWeight: 600
                              }}
                            >
                              Link & Sync
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* Transactions List */}
          <div className="panel">
            <h3 style={{ margin: "0 0 0.75rem 0", fontSize: "0.95rem" }}>
              Toll Transactions ({historyList.length})
            </h3>
            {historyLoading ? (
              <div style={{ textAlign: "center", padding: "2rem", color: "var(--ink-muted)" }}>Loading tolls...</div>
            ) : historyList.length === 0 ? (
              <div style={{ textAlign: "center", padding: "2rem", color: "var(--ink-muted)" }}>
                No tolls found for the selected filter. Click **Import CSV** to upload NY Tolls records.
              </div>
            ) : (
              <div className="table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>Date</th>
                      <th>Time</th>
                      <th>Txn ID</th>
                      <th>Truck</th>
                      <th>Tag #</th>
                      <th>Agency</th>
                      <th>Route / Plaza</th>
                      <th>USD</th>
                      <th>CAD</th>
                    </tr>
                  </thead>
                  <tbody>
                    {historyList.map((row) => (
                      <tr key={row.id}>
                        <td>{row.toll_date}</td>
                        <td style={{ color: "var(--ink-muted)", fontSize: "0.8rem" }}>{row.exit_time || "-"}</td>
                        <td style={{ fontFamily: "monospace", fontSize: "0.75rem" }}>{row.lane_txn_id}</td>
                        <td>
                          {row.unit_number && row.unit_number !== "Unassigned" ? (
                            <strong style={{ color: "var(--clr-primary)" }}>Unit {row.unit_number}</strong>
                          ) : (
                            <span style={{ color: "#d97706", fontSize: "0.75rem", fontWeight: 600 }}>Unassigned</span>
                          )}
                        </td>
                        <td style={{ fontFamily: "monospace" }}>{row.tag_number}</td>
                        <td>{row.agency || "-"}</td>
                        <td>{row.entry_plaza ? `${row.entry_plaza} ➔ ${row.exit_plaza}` : row.exit_plaza || "-"}</td>
                        <td>${row.amount_usd.toFixed(2)}</td>
                        <td style={{ fontWeight: 700, color: "var(--clr-green)" }}>${row.amount_cad.toFixed(2)}</td>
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
