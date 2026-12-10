import React, { useState, useEffect, useRef } from "react";
import { useAppContext } from "../context/AppContext";
import { apiRequest, buildApiUrl } from "../api";

export default function FuelRateComparator() {
  const { token, showToast } = useAppContext();

  // Selected date range & simulation parameters
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [fillVolume, setFillVolume] = useState(500);
  const [activeFilter, setActiveFilter] = useState("all"); // 'all', 'hubs', or city name

  // Comparison data state
  const [comparisonData, setComparisonData] = useState(null);
  const [loading, setLoading] = useState(false);
  const [exportingPdf, setExportingPdf] = useState(false);

  // Upload state for AVAAL
  const [avaalFile, setAvaalFile] = useState(null);
  const [avaalPreview, setAvaalPreview] = useState(null);
  const [avaalParsing, setAvaalParsing] = useState(false);
  const [avaalSaving, setAvaalSaving] = useState(false);
  const avaalInputRef = useRef(null);

  // Upload state for Harnois
  const [harnoisFile, setHarnoisFile] = useState(null);
  const [harnoisPreview, setHarnoisPreview] = useState(null);
  const [harnoisParsing, setHarnoisParsing] = useState(false);
  const [harnoisSaving, setHarnoisSaving] = useState(false);
  const harnoisInputRef = useRef(null);

  // Station mappings modal
  const [showMappingModal, setShowMappingModal] = useState(false);
  const [stationsList, setStationsList] = useState([]);
  const [editingStation, setEditingStation] = useState(null);
  const [savingMapping, setSavingMapping] = useState(false);

  // Fetch comparison data for the selected date / range
  const fetchComparison = async (rangeOverride = null) => {
    setLoading(true);
    try {
      const from = rangeOverride ? rangeOverride.from : dateFrom;
      const to = rangeOverride ? rangeOverride.to : dateTo;
      let url = `/fuel-rates/compare?fill_volume=${fillVolume}`;
      if (from) url += `&date_from=${from}`;
      if (to) url += `&date_to=${to}`;
      const data = await apiRequest(url, { method: "GET" }, token);
      setComparisonData(data);
      if (data?.date_from && !dateFrom) {
        setDateFrom(data.date_from);
      }
      if (data?.date_to && !dateTo) {
        setDateTo(data.date_to);
      }
    } catch (err) {
      console.error("Failed to load fuel comparison:", err);
      showToast("Error loading fuel comparison: " + err.message, "error");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (token) {
      fetchComparison();
    }
  }, [token, dateFrom, dateTo, fillVolume]);

  // Handle AVAAL PDF Upload
  const handleAvaalUpload = (e) => {
    const file = e.target.files[0];
    if (!file) return;
    setAvaalFile(file);
    setAvaalParsing(true);

    const reader = new FileReader();
    reader.onload = async (event) => {
      const base64 = event.target.result.split(",")[1];
      try {
        const preview = await apiRequest("/fuel-rates/preview/avaal", {
          method: "POST",
          body: JSON.stringify({
            file_base64: base64,
            file_name: file.name
          })
        }, token);
        setAvaalPreview(preview);
        showToast(`Parsed AVAAL feed: ${preview.ontario_stations_count} Ontario stations found across ${preview.dates.length} date(s).`);
      } catch (err) {
        showToast("Error parsing AVAAL PDF: " + err.message, "error");
        setAvaalPreview(null);
      } finally {
        setAvaalParsing(false);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleConfirmAvaalSave = async () => {
    if (!avaalPreview) return;
    setAvaalSaving(true);
    try {
      const res = await apiRequest("/fuel-rates/save", {
        method: "POST",
        body: JSON.stringify({
          provider: avaalPreview.provider,
          dates: avaalPreview.dates,
          stations: avaalPreview.stations,
          filename: avaalPreview.filename
        })
      }, token);
      showToast(`Saved ${res.insertedCount} AVAAL daily rate entries successfully!`);
      const newTarget = avaalPreview.dates[avaalPreview.dates.length - 1];
      setDateFrom(newTarget);
      setDateTo(newTarget);
      setAvaalPreview(null);
      setAvaalFile(null);
      if (avaalInputRef.current) avaalInputRef.current.value = "";
      fetchComparison({ from: newTarget, to: newTarget });
    } catch (err) {
      showToast("Failed to save AVAAL rates: " + err.message, "error");
    } finally {
      setAvaalSaving(false);
    }
  };

  // Handle Harnois PDF Upload
  const handleHarnoisUpload = (e) => {
    const file = e.target.files[0];
    if (!file) return;
    setHarnoisFile(file);
    setHarnoisParsing(true);

    const reader = new FileReader();
    reader.onload = async (event) => {
      const base64 = event.target.result.split(",")[1];
      try {
        const preview = await apiRequest("/fuel-rates/preview/harnois", {
          method: "POST",
          body: JSON.stringify({
            file_base64: base64,
            file_name: file.name
          })
        }, token);
        setHarnoisPreview(preview);
        showToast(`Parsed Harnois feed: ${preview.ontario_stations_count} Ontario stations found for effective date ${preview.effective_date}.`);
      } catch (err) {
        showToast("Error parsing Harnois PDF: " + err.message, "error");
        setHarnoisPreview(null);
      } finally {
        setHarnoisParsing(false);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleConfirmHarnoisSave = async () => {
    if (!harnoisPreview) return;
    setHarnoisSaving(true);
    try {
      const res = await apiRequest("/fuel-rates/save", {
        method: "POST",
        body: JSON.stringify({
          provider: harnoisPreview.provider,
          dates: harnoisPreview.dates,
          stations: harnoisPreview.stations,
          filename: harnoisPreview.filename
        })
      }, token);
      showToast(`Saved ${res.insertedCount} Harnois daily rate entries successfully!`);
      const newTarget = harnoisPreview.dates[0];
      setDateFrom(newTarget);
      setDateTo(newTarget);
      setHarnoisPreview(null);
      setHarnoisFile(null);
      if (harnoisInputRef.current) harnoisInputRef.current.value = "";
      fetchComparison({ from: newTarget, to: newTarget });
    } catch (err) {
      showToast("Failed to save Harnois rates: " + err.message, "error");
    } finally {
      setHarnoisSaving(false);
    }
  };

  // Export Comparison PDF
  const handleExportPdf = async () => {
    setExportingPdf(true);
    try {
      let url = buildApiUrl(`/fuel-rates/export/pdf?fill_volume=${fillVolume}`);
      if (dateFrom) url += `&date_from=${dateFrom}`;
      if (dateTo) url += `&date_to=${dateTo}`;
      // Export exactly the stations currently on screen
      const visibleIds = [...new Set(filteredRows.map(r => r.station_id))].join(",");
      if (visibleIds) url += `&station_ids=${visibleIds}`;

      const res = await fetch(url, {
        headers: { Authorization: `Bearer ${token}` }
      });
      if (!res.ok) throw new Error(`Server returned ${res.status}`);

      const blob = await res.blob();
      const downloadUrl = window.URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = downloadUrl;
      const scopeTag = activeFilter === "all" ? "" : `_${activeFilter}`;
      a.download = `ontario_fuel_rate_comparison${scopeTag}_${dateFrom || "latest"}${dateTo && dateTo !== dateFrom ? `_to_${dateTo}` : ""}.pdf`;
      document.body.appendChild(a);
      a.click();
      window.URL.revokeObjectURL(downloadUrl);
      document.body.removeChild(a);
      showToast("Comparison PDF downloaded successfully!");
    } catch (err) {
      showToast("Failed to export PDF: " + err.message, "error");
    } finally {
      setExportingPdf(false);
    }
  };

  // Export CSV
  const handleExportCsv = () => {
    if (filteredRows.length === 0) {
      showToast("No data to export.", "error");
      return;
    }

    const headers = [
      "Rate Date", "Station Name", "City", "AVAAL Site ID", "Harnois Site Code",
      "AVAAL Gross ($/L)", "Harnois Gross ($/L)", "Spread (¢/L)",
      `${fillVolume}L Fill Savings ($)`, "Recommended Best Card"
    ];

    const rows = filteredRows.map(r => [
      r.rate_date || "",
      `"${r.canonical_name}"`,
      `"${r.city}"`,
      `"${r.avaal_site_id || ""}"`,
      `"${r.harnois_site_code || ""}"`,
      r.avaal_gross !== null ? r.avaal_gross.toFixed(4) : "",
      r.harnois_gross !== null ? r.harnois_gross.toFixed(4) : "",
      r.diff_cents !== null ? r.diff_cents.toFixed(2) : "",
      r.fill_savings ? r.fill_savings.toFixed(2) : "0.00",
      `"${r.winner}"`
    ]);

    const csvContent = "data:text/csv;charset=utf-8," + [headers.join(","), ...rows.map(e => e.join(","))].join("\n");
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement("a");
    link.setAttribute("href", encodedUri);
    const scopeTag = activeFilter === "all" ? "" : `_${activeFilter}`;
    link.setAttribute("download", `ontario_fuel_compare${scopeTag}_${dateFrom || "latest"}${dateTo && dateTo !== dateFrom ? `_to_${dateTo}` : ""}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  // Station Mapping Modal Handlers
  const openMappingModal = async () => {
    try {
      const data = await apiRequest("/fuel-rates/stations", {}, token);
      setStationsList(data || []);
      setShowMappingModal(true);
    } catch (err) {
      showToast("Failed to load stations: " + err.message, "error");
    }
  };

  const handleSaveMapping = async (st) => {
    setSavingMapping(true);
    try {
      const updated = await apiRequest(`/fuel-rates/stations/${st.id}`, {
        method: "PUT",
        body: JSON.stringify(st)
      }, token);
      showToast(`Updated station: ${updated.canonical_name}`);
      setEditingStation(null);
      const data = await apiRequest("/fuel-rates/stations", {}, token);
      setStationsList(data || []);
      fetchComparison();
    } catch (err) {
      showToast("Failed to update station: " + err.message, "error");
    } finally {
      setSavingMapping(false);
    }
  };

  // Filter rows based on active filter button
  const filteredRows = (comparisonData?.rows || []).filter(r => {
    if (activeFilter === "all") return true;
    if (activeFilter === "hubs") return r.is_fleet_hub;
    return r.city?.toLowerCase() === activeFilter.toLowerCase() || r.canonical_name?.toLowerCase().includes(activeFilter.toLowerCase());
  });

  const summary = comparisonData?.summary || {};
  const isRangeView = comparisonData?.is_range === true;
  const rangeDays = comparisonData?.days_count || 1;

  return (
    <div style={{ display: "grid", gap: "1.25rem" }}>
      {/* ═══ 1. DUAL PDF INGESTION PANEL ═══ */}
      <div style={{
        display: "grid",
        gridTemplateColumns: "repeat(auto-fit, minmax(360px, 1fr))",
        gap: "1rem"
      }}>
        {/* AVAAL Dropzone */}
        <div style={{
          background: "var(--panel)",
          border: "1px solid var(--line)",
          borderRadius: "var(--radius-lg)",
          padding: "1.25rem",
          display: "flex",
          flexDirection: "column",
          gap: "0.75rem"
        }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
            <h3 style={{ margin: 0, fontSize: "0.95rem", display: "flex", alignItems: "center", gap: "0.5rem" }}>
              <span style={{ fontSize: "1.2rem" }}>🔵</span> AVAAL Blue Price Feed PDF
            </h3>
            <span style={{ fontSize: "0.75rem", background: "rgba(37,99,235,0.1)", color: "var(--clr-primary)", padding: "0.2rem 0.6rem", borderRadius: "var(--radius-pill)", fontWeight: 600 }}>
              1 to 3-Day Lock
            </span>
          </div>

          <div
            onClick={() => avaalInputRef.current?.click()}
            style={{
              border: "2px dashed var(--line-strong)",
              borderRadius: "var(--radius-md)",
              padding: "1rem",
              textAlign: "center",
              cursor: "pointer",
              background: "var(--panel-soft)"
            }}
          >
            <input
              type="file"
              ref={avaalInputRef}
              accept=".pdf,application/pdf"
              onChange={handleAvaalUpload}
              style={{ display: "none" }}
            />
            <div style={{ fontSize: "1.5rem", marginBottom: "0.25rem" }}>📄</div>
            <div style={{ fontSize: "0.85rem", fontWeight: 600 }}>
              {avaalFile ? avaalFile.name : "Click to select AVAAL Blue PDF"}
            </div>
            <div style={{ fontSize: "0.72rem", color: "var(--ink-muted)", marginTop: "2px" }}>
              Supports standard "Price Feed Canada - AVAAL Blue Esso" format
            </div>
          </div>

          {avaalParsing && (
            <div style={{ fontSize: "0.8rem", color: "var(--clr-primary)", textAlign: "center" }}>
              Parsing AVAAL feed and extracting Ontario rates...
            </div>
          )}

          {avaalPreview && (
            <div style={{
              background: "rgba(37,99,235,0.05)",
              border: "1px solid rgba(37,99,235,0.2)",
              borderRadius: "var(--radius-md)",
              padding: "0.75rem",
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center"
            }}>
              <div>
                <div style={{ fontSize: "0.82rem", fontWeight: 700, color: "var(--clr-primary)" }}>
                  ✓ {avaalPreview.ontario_stations_count} Ontario Stations Detected
                </div>
                <div style={{ fontSize: "0.75rem", color: "var(--ink-muted)" }}>
                  Period: <strong>{avaalPreview.start_date}</strong> {avaalPreview.start_date !== avaalPreview.end_date && `➔ ${avaalPreview.end_date}`} ({avaalPreview.dates.length} days expanded)
                </div>
              </div>
              <button
                type="button"
                onClick={handleConfirmAvaalSave}
                disabled={avaalSaving}
                style={{
                  padding: "0.4rem 0.9rem",
                  background: "var(--clr-primary)",
                  color: "#fff",
                  border: "none",
                  borderRadius: "var(--radius-md)",
                  fontWeight: 600,
                  fontSize: "0.8rem",
                  cursor: "pointer"
                }}
              >
                {avaalSaving ? "Saving..." : "Save AVAAL Rates"}
              </button>
            </div>
          )}
        </div>

        {/* Harnois Dropzone */}
        <div style={{
          background: "var(--panel)",
          border: "1px solid var(--line)",
          borderRadius: "var(--radius-lg)",
          padding: "1.25rem",
          display: "flex",
          flexDirection: "column",
          gap: "0.75rem"
        }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
            <h3 style={{ margin: 0, fontSize: "0.95rem", display: "flex", alignItems: "center", gap: "0.5rem" }}>
              <span style={{ fontSize: "1.2rem" }}>🔴</span> Harnois ("Hermis") Price Notice PDF
            </h3>
            <span style={{ fontSize: "0.75rem", background: "rgba(220,38,38,0.1)", color: "#dc2626", padding: "0.2rem 0.6rem", borderRadius: "var(--radius-pill)", fontWeight: 600 }}>
              Daily Notice
            </span>
          </div>

          <div
            onClick={() => harnoisInputRef.current?.click()}
            style={{
              border: "2px dashed var(--line-strong)",
              borderRadius: "var(--radius-md)",
              padding: "1rem",
              textAlign: "center",
              cursor: "pointer",
              background: "var(--panel-soft)"
            }}
          >
            <input
              type="file"
              ref={harnoisInputRef}
              accept=".pdf,application/pdf"
              onChange={handleHarnoisUpload}
              style={{ display: "none" }}
            />
            <div style={{ fontSize: "1.5rem", marginBottom: "0.25rem" }}>📄</div>
            <div style={{ fontSize: "0.85rem", fontWeight: 600 }}>
              {harnoisFile ? harnoisFile.name : "Click to select Harnois Énergies PDF"}
            </div>
            <div style={{ fontSize: "0.72rem", color: "var(--ink-muted)", marginTop: "2px" }}>
              Supports standard "Harnois Énergies Price Change Notice" format
            </div>
          </div>

          {harnoisParsing && (
            <div style={{ fontSize: "0.8rem", color: "#dc2626", textAlign: "center" }}>
              Parsing Harnois feed and calculating gross $/L with Ontario taxes...
            </div>
          )}

          {harnoisPreview && (
            <div style={{
              background: "rgba(220,38,38,0.05)",
              border: "1px solid rgba(220,38,38,0.2)",
              borderRadius: "var(--radius-md)",
              padding: "0.75rem",
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center"
            }}>
              <div>
                <div style={{ fontSize: "0.82rem", fontWeight: 700, color: "#dc2626" }}>
                  ✓ {harnoisPreview.ontario_stations_count} Ontario Stations Detected
                </div>
                <div style={{ fontSize: "0.75rem", color: "var(--ink-muted)" }}>
                  Effective Date: <strong>{harnoisPreview.effective_date}</strong>
                </div>
              </div>
              <button
                type="button"
                onClick={handleConfirmHarnoisSave}
                disabled={harnoisSaving}
                style={{
                  padding: "0.4rem 0.9rem",
                  background: "#dc2626",
                  color: "#fff",
                  border: "none",
                  borderRadius: "var(--radius-md)",
                  fontWeight: 600,
                  fontSize: "0.8rem",
                  cursor: "pointer"
                }}
              >
                {harnoisSaving ? "Saving..." : "Save Harnois Rates"}
              </button>
            </div>
          )}
        </div>
      </div>

      {/* ═══ 2. DAY-WISE CONTROLS & REPORT ACTIONS BAR ═══ */}
      <div style={{
        background: "var(--panel)",
        border: "1px solid var(--line)",
        borderRadius: "var(--radius-lg)",
        padding: "0.85rem 1.25rem",
        display: "flex",
        flexWrap: "wrap",
        justifyContent: "space-between",
        alignItems: "center",
        gap: "1rem"
      }}>
        <div style={{ display: "flex", alignItems: "center", flexWrap: "wrap", gap: "1rem" }}>
          {/* Date Range Selector (same day on both = single-day view) */}
          <div style={{ display: "flex", alignItems: "center", gap: "0.5rem" }}>
            <label style={{ fontSize: "0.82rem", fontWeight: 600, color: "var(--ink-muted)" }}>
              📅 From:
            </label>
            <input
              type="date"
              value={dateFrom}
              onChange={(e) => {
                const v = e.target.value;
                setDateFrom(v);
                if (dateTo && v && v > dateTo) setDateTo(v);
              }}
              style={{
                padding: "0.35rem 0.65rem",
                borderRadius: "var(--radius-md)",
                border: "1px solid var(--line-strong)",
                background: "var(--bg)",
                fontSize: "0.85rem",
                fontWeight: 600
              }}
            />
            <label style={{ fontSize: "0.82rem", fontWeight: 600, color: "var(--ink-muted)" }}>
              To:
            </label>
            <input
              type="date"
              value={dateTo}
              onChange={(e) => {
                const v = e.target.value;
                setDateTo(v);
                if (dateFrom && v && v < dateFrom) setDateFrom(v);
              }}
              style={{
                padding: "0.35rem 0.65rem",
                borderRadius: "var(--radius-md)",
                border: "1px solid var(--line-strong)",
                background: "var(--bg)",
                fontSize: "0.85rem",
                fontWeight: 600
              }}
            />
            {isRangeView && (
              <span style={{
                fontSize: "0.72rem",
                fontWeight: 700,
                background: "rgba(37,99,235,0.1)",
                color: "var(--clr-primary)",
                padding: "0.2rem 0.6rem",
                borderRadius: "var(--radius-pill)"
              }}>
                {comparisonData?.days_count || 0}-Day Range
              </span>
            )}
          </div>

          {/* Quick Date Shortcuts */}
          {comparisonData?.available_dates?.length > 0 && (
            <div style={{ display: "flex", alignItems: "center", gap: "0.35rem" }}>
              <span style={{ fontSize: "0.75rem", color: "var(--ink-muted)" }}>Recent:</span>
              {comparisonData.available_dates.slice(0, 3).map((d) => (
                <button
                  key={d}
                  type="button"
                  onClick={() => { setDateFrom(d); setDateTo(d); }}
                  style={{
                    border: "1px solid var(--line)",
                    background: dateFrom === d && dateTo === d ? "var(--clr-primary)" : "var(--panel-soft)",
                    color: dateFrom === d && dateTo === d ? "#fff" : "var(--ink)",
                    padding: "0.2rem 0.55rem",
                    borderRadius: "var(--radius-sm)",
                    fontSize: "0.75rem",
                    cursor: "pointer",
                    fontWeight: dateFrom === d && dateTo === d ? 700 : 500
                  }}
                >
                  {d}
                </button>
              ))}
            </div>
          )}

          {/* Tank Fill Volume Simulator */}
          <div style={{ display: "flex", alignItems: "center", gap: "0.5rem", borderLeft: "1px solid var(--line)", paddingLeft: "1rem" }}>
            <label style={{ fontSize: "0.82rem", fontWeight: 600, color: "var(--ink-muted)" }}>
              ⛽ Fill Volume:
            </label>
            <input
              type="number"
              min="100"
              max="2000"
              step="50"
              value={fillVolume}
              onChange={(e) => setFillVolume(parseInt(e.target.value, 10) || 500)}
              style={{
                width: "80px",
                padding: "0.35rem 0.5rem",
                borderRadius: "var(--radius-md)",
                border: "1px solid var(--line-strong)",
                background: "var(--bg)",
                fontSize: "0.85rem",
                fontWeight: 700,
                textAlign: "right"
              }}
            />
            <span style={{ fontSize: "0.82rem", fontWeight: 600 }}>Litres</span>
          </div>
        </div>

        {/* Action Buttons: Export & Settings */}
        <div style={{ display: "flex", alignItems: "center", gap: "0.5rem" }}>
          <button
            type="button"
            onClick={openMappingModal}
            style={{
              padding: "0.4rem 0.8rem",
              background: "var(--panel)",
              border: "1px solid var(--line)",
              borderRadius: "var(--radius-md)",
              cursor: "pointer",
              fontSize: "0.82rem",
              fontWeight: 600
            }}
          >
            ⚙️ Station Directory ({comparisonData?.rows?.length || 28})
          </button>
          <button
            type="button"
            onClick={handleExportCsv}
            disabled={filteredRows.length === 0}
            style={{
              padding: "0.4rem 0.8rem",
              background: "var(--panel)",
              border: "1px solid var(--line-strong)",
              borderRadius: "var(--radius-md)",
              cursor: "pointer",
              fontSize: "0.82rem",
              fontWeight: 600
            }}
          >
            📊 CSV Export
          </button>
          <button
            type="button"
            onClick={handleExportPdf}
            disabled={exportingPdf || filteredRows.length === 0}
            style={{
              padding: "0.4rem 1rem",
              background: "linear-gradient(180deg, var(--clr-primary) 0%, var(--clr-primary-dark) 100%)",
              color: "#fff",
              border: "none",
              borderRadius: "var(--radius-md)",
              cursor: "pointer",
              fontSize: "0.82rem",
              fontWeight: 700,
              boxShadow: "0 2px 6px rgba(37,99,235,0.25)"
            }}
          >
            {exportingPdf ? "Generating PDF..." : "📄 Export Comparison Report"}
          </button>
        </div>
      </div>

      {/* ═══ 3. EXECUTIVE KPI METRICS STRIP ═══ */}
      <div style={{
        display: "grid",
        gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))",
        gap: "0.75rem"
      }}>
        <div className="stat-card">
          <p>{isRangeView ? "Matched Station-Days" : "Matched Ontario Stations"}</p>
          <h3>
            {isRangeView
              ? (summary.matched_stations || 0)
              : `${summary.matched_stations || 0} / ${summary.total_stations || 0}`}
          </h3>
          <span style={{ fontSize: "0.75rem", color: "var(--ink-muted)" }}>
            {isRangeView
              ? `${rangeDays} days x ${summary.total_stations || 0} Ontario cardlocks`
              : "Cardlocks with active pricing"}
          </span>
        </div>

        <div className="stat-card" style={{ borderLeft: "4px solid var(--clr-green)" }}>
          <p>AVAAL Cheaper</p>
          <h3 style={{ color: "var(--clr-green)" }}>
            {summary.avaal_cheaper_count || 0} {isRangeView ? "Day-Sites" : "Sites"}
          </h3>
          <span style={{ fontSize: "0.75rem", color: "var(--ink-muted)" }}>
            Recommend using AVAAL card
          </span>
        </div>

        <div className="stat-card" style={{ borderLeft: "4px solid #0284c7" }}>
          <p>Harnois Cheaper</p>
          <h3 style={{ color: "#0284c7" }}>
            {summary.harnois_cheaper_count || 0} {isRangeView ? "Day-Sites" : "Sites"}
          </h3>
          <span style={{ fontSize: "0.75rem", color: "var(--ink-muted)" }}>
            Recommend using Harnois card
          </span>
        </div>

        <div className="stat-card" style={{ border: "1.5px solid var(--clr-green)" }}>
          <p>Highest Fill Savings ({fillVolume}L)</p>
          <h3 style={{ color: "var(--clr-green)" }}>
            {summary.max_savings_station ? `$${summary.max_savings_station.savings.toFixed(2)}` : "$0.00"}
          </h3>
          <span style={{ fontSize: "0.75rem", color: "var(--ink-muted)", fontWeight: 600 }}>
            {summary.max_savings_station
              ? `${summary.max_savings_station.city} (on ${summary.max_savings_station.winner}${isRangeView && summary.max_savings_station.rate_date ? `, ${summary.max_savings_station.rate_date}` : ""})`
              : "Identical rates"}
          </span>
        </div>
      </div>

      {/* ═══ 4. FLEET HUB QUICK FILTERS ═══ */}
      <div style={{
        display: "flex",
        alignItems: "center",
        gap: "0.5rem",
        flexWrap: "wrap",
        background: "var(--panel)",
        border: "1px solid var(--line)",
        borderRadius: "var(--radius-md)",
        padding: "0.5rem 0.75rem"
      }}>
        <span style={{ fontSize: "0.8rem", fontWeight: 700, color: "var(--ink-muted)", marginRight: "0.25rem" }}>
          📍 Filter Stations:
        </span>
        {[
          { id: "all", label: `All Ontario (${comparisonData?.rows?.length || 0})` },
          { id: "hubs", label: "⭐️ Primary Fleet Hubs" },
          { id: "hamilton", label: "Hamilton" },
          { id: "woodstock", label: "Woodstock" },
          { id: "mississauga", label: "Mississauga" },
          { id: "london", label: "London" },
          { id: "chatham", label: "Chatham" },
          { id: "belleville", label: "Belleville" },
          { id: "tilbury", label: "Tilbury" },
          { id: "sarnia", label: "Sarnia" }
        ].map(btn => (
          <button
            key={btn.id}
            type="button"
            onClick={() => setActiveFilter(btn.id)}
            style={{
              padding: "0.25rem 0.65rem",
              borderRadius: "var(--radius-pill)",
              border: activeFilter === btn.id ? "1px solid var(--clr-primary)" : "1px solid var(--line)",
              background: activeFilter === btn.id ? "rgba(37,99,235,0.1)" : "var(--panel-soft)",
              color: activeFilter === btn.id ? "var(--clr-primary)" : "var(--ink)",
              fontSize: "0.78rem",
              fontWeight: activeFilter === btn.id ? 700 : 500,
              cursor: "pointer"
            }}
          >
            {btn.label}
          </button>
        ))}
      </div>

      {/* ═══ 5. COMPARISON TABLE ═══ */}
      <div className="panel" style={{ padding: 0, overflow: "hidden" }}>
        <div style={{ padding: "0.85rem 1.25rem", borderBottom: "1px solid var(--line)", display: "flex", justifyContent: "space-between", alignItems: "center" }}>
          <h3 style={{ margin: 0, fontSize: "0.95rem" }}>
            ⛽ Ontario Cardlock {isRangeView ? `${rangeDays}-Day` : "Day-Wise"} Price Comparison ({filteredRows.length} Rows{isRangeView ? ` across ${rangeDays} Days` : ""})
          </h3>
          <span style={{ fontSize: "0.75rem", color: "var(--ink-muted)" }}>
            All rates in Gross CAD $/L including Ontario Provincial Fuel Tax (9.0¢) and 13% HST
          </span>
        </div>

        {loading ? (
          <div style={{ padding: "3rem", textAlign: "center", color: "var(--ink-muted)" }}>
            Loading comparison data...
          </div>
        ) : filteredRows.length === 0 ? (
          <div style={{ padding: "3rem", textAlign: "center", color: "var(--ink-muted)" }}>
            No pricing records found for this date. Please upload today's AVAAL and Harnois PDFs above.
          </div>
        ) : (
          <div className="table-wrap">
            <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "0.82rem" }}>
              <thead>
                <tr style={{ background: "var(--panel-soft)", borderBottom: "1.5px solid var(--line)" }}>
                  {isRangeView && <th style={{ textAlign: "left", padding: "0.6rem 0.85rem" }}>Date</th>}
                  <th style={{ textAlign: "left", padding: "0.6rem 0.85rem" }}>Station Location</th>
                  <th style={{ textAlign: "left", padding: "0.6rem 0.85rem" }}>City & Hub</th>
                  <th style={{ textAlign: "right", padding: "0.6rem 0.85rem" }}>AVAAL Gross ($/L)</th>
                  <th style={{ textAlign: "right", padding: "0.6rem 0.85rem" }}>Harnois Gross ($/L)</th>
                  <th style={{ textAlign: "right", padding: "0.6rem 0.85rem" }}>Spread (¢/L)</th>
                  <th style={{ textAlign: "right", padding: "0.6rem 0.85rem" }}>{fillVolume}L Savings</th>
                  <th style={{ textAlign: "center", padding: "0.6rem 0.85rem" }}>Optimal Fleet Card</th>
                </tr>
              </thead>
              <tbody>
                {filteredRows.map((r, idx) => {
                  const hasBoth = r.avaal_gross !== null && r.harnois_gross !== null;
                  return (
                    <tr
                      key={idx}
                      style={{
                        borderBottom: "1px solid var(--line)",
                        background: r.is_fleet_hub ? "rgba(37,99,235,0.02)" : "transparent"
                      }}                     >
                      {/* Date (range view only) */}
                      {isRangeView && (
                        <td style={{ padding: "0.65rem 0.85rem", fontFamily: "monospace", fontSize: "0.78rem", fontWeight: 700, whiteSpace: "nowrap" }}>
                          {r.rate_date}
                        </td>
                      )}

                      {/* Station Name */}
                      <td style={{ padding: "0.65rem 0.85rem" }}>
                        <div style={{ fontWeight: 700, color: "var(--ink)" }}>
                          {r.canonical_name}
                        </div>
                        <div style={{ fontSize: "0.72rem", color: "var(--ink-muted)" }}>
                          {r.address || "Cardlock Site"}
                        </div>
                      </td>

                      {/* City & Hub Badge */}
                      <td style={{ padding: "0.65rem 0.85rem" }}>
                        <span style={{ fontWeight: 600 }}>{r.city}</span>
                        {r.is_fleet_hub && (
                          <span style={{
                            marginLeft: "6px",
                            fontSize: "0.68rem",
                            background: "rgba(37,99,235,0.12)",
                            color: "var(--clr-primary)",
                            padding: "0.1rem 0.4rem",
                            borderRadius: "var(--radius-pill)",
                            fontWeight: 700
                          }}>
                            HUB
                          </span>
                        )}
                      </td>

                      {/* AVAAL Gross */}
                      <td style={{ padding: "0.65rem 0.85rem", textAlign: "right", fontFamily: "monospace", fontSize: "0.85rem" }}>
                        {r.avaal_gross !== null ? (
                          <strong>${r.avaal_gross.toFixed(4)}</strong>
                        ) : (
                          <span style={{ color: "var(--ink-muted)" }}>No Rate</span>
                        )}
                      </td>

                      {/* Harnois Gross */}
                      <td style={{ padding: "0.65rem 0.85rem", textAlign: "right", fontFamily: "monospace", fontSize: "0.85rem" }}>
                        {r.harnois_gross !== null ? (
                          <strong>${r.harnois_gross.toFixed(4)}</strong>
                        ) : (
                          <span style={{ color: "var(--ink-muted)" }}>No Rate</span>
                        )}
                      </td>

                      {/* Spread (Difference in ¢/L) */}
                      <td style={{ padding: "0.65rem 0.85rem", textAlign: "right", fontFamily: "monospace", fontWeight: 700 }}>
                        {r.diff_cents !== null ? (
                          <span style={{ color: r.diff_cents < 0 ? "var(--clr-green)" : (r.diff_cents > 0 ? "#0284c7" : "var(--ink-muted)") }}>
                            {r.diff_cents > 0 ? `+${r.diff_cents.toFixed(2)}¢` : `${r.diff_cents.toFixed(2)}¢`}
                          </span>
                        ) : (
                          <span style={{ color: "var(--ink-muted)" }}>-</span>
                        )}
                      </td>

                      {/* Savings on Fill */}
                      <td style={{ padding: "0.65rem 0.85rem", textAlign: "right" }}>
                        {r.fill_savings > 0 ? (
                          <span style={{
                            background: "rgba(22,163,74,0.1)",
                            color: "var(--clr-green)",
                            padding: "0.2rem 0.55rem",
                            borderRadius: "var(--radius-pill)",
                            fontWeight: 700,
                            fontSize: "0.8rem"
                          }}>
                            Save ${r.fill_savings.toFixed(2)}
                          </span>
                        ) : (
                          <span style={{ color: "var(--ink-muted)", fontSize: "0.78rem" }}>$0.00</span>
                        )}
                      </td>

                      {/* Optimal Fleet Card Recommendation */}
                      <td style={{ padding: "0.65rem 0.85rem", textAlign: "center" }}>
                        {r.winner === "AVAAL" ? (
                          <span style={{
                            background: "rgba(22,163,74,0.15)",
                            color: "var(--clr-green)",
                            border: "1px solid rgba(22,163,74,0.3)",
                            padding: "0.2rem 0.65rem",
                            borderRadius: "var(--radius-md)",
                            fontWeight: 800,
                            fontSize: "0.75rem",
                            display: "inline-block"
                          }}>
                            🟢 AVAAL
                          </span>
                        ) : r.winner === "HARNOIS" ? (
                          <span style={{
                            background: "rgba(2,132,199,0.15)",
                            color: "#0284c7",
                            border: "1px solid rgba(2,132,199,0.3)",
                            padding: "0.2rem 0.65rem",
                            borderRadius: "var(--radius-md)",
                            fontWeight: 800,
                            fontSize: "0.75rem",
                            display: "inline-block"
                          }}>
                            🔵 HARNOIS
                          </span>
                        ) : r.winner === "EQUAL" ? (
                          <span style={{
                            background: "var(--panel-soft)",
                            color: "var(--ink-muted)",
                            padding: "0.2rem 0.5rem",
                            borderRadius: "var(--radius-md)",
                            fontSize: "0.75rem"
                          }}>
                            ⚪ EQUAL
                          </span>
                        ) : (
                          <span style={{ color: "var(--ink-muted)", fontSize: "0.75rem" }}>Incomplete Data</span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* ═══ 6. STATION DIRECTORY / MAPPING MODAL ═══ */}
      {showMappingModal && (
        <div style={{
          position: "fixed", top: 0, left: 0, right: 0, bottom: 0,
          background: "rgba(0,0,0,0.55)", display: "flex", alignItems: "center", justifyContent: "center",
          zIndex: 9999, padding: "1.5rem"
        }}>
          <div style={{
            background: "var(--panel)", borderRadius: "var(--radius-lg)", width: "100%", maxWidth: "800px",
            maxHeight: "85vh", overflow: "hidden", display: "flex", flexDirection: "column",
            boxShadow: "0 10px 30px rgba(0,0,0,0.3)"
          }}>
            <div style={{ padding: "1rem 1.25rem", borderBottom: "1px solid var(--line)", display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <h3 style={{ margin: 0, fontSize: "1rem" }}>
                📍 Ontario Esso Cardlock Directory & Site Code Mappings
              </h3>
              <button
                type="button"
                onClick={() => setShowMappingModal(false)}
                style={{ background: "none", border: "none", fontSize: "1.2rem", cursor: "pointer", color: "var(--ink-muted)" }}
              >
                ✕
              </button>
            </div>

            <div style={{ padding: "1rem", overflowY: "auto", flex: 1 }}>
              <p style={{ fontSize: "0.8rem", color: "var(--ink-muted)", marginTop: 0 }}>
                This directory links AVAAL's 5-digit numeric Site IDs to Harnois's alphanumeric Site Codes so both feeds match accurately.
              </p>

              <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "0.8rem" }}>
                <thead>
                  <tr style={{ background: "var(--panel-soft)", borderBottom: "1px solid var(--line)" }}>
                    <th style={{ textAlign: "left", padding: "0.5rem" }}>Station Name</th>
                    <th style={{ textAlign: "left", padding: "0.5rem" }}>City</th>
                    <th style={{ textAlign: "left", padding: "0.5rem" }}>AVAAL ID</th>
                    <th style={{ textAlign: "left", padding: "0.5rem" }}>Harnois Code</th>
                    <th style={{ textAlign: "center", padding: "0.5rem" }}>Fleet Hub</th>
                    <th style={{ textAlign: "right", padding: "0.5rem" }}>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {stationsList.map((st) => (
                    <tr key={st.id} style={{ borderBottom: "1px solid var(--line)" }}>
                      <td style={{ padding: "0.5rem", fontWeight: 600 }}>{st.canonical_name}</td>
                      <td style={{ padding: "0.5rem" }}>{st.city}</td>
                      <td style={{ padding: "0.5rem", fontFamily: "monospace" }}>{st.avaal_site_id || "-"}</td>
                      <td style={{ padding: "0.5rem", fontFamily: "monospace" }}>{st.harnois_site_code || "-"}</td>
                      <td style={{ padding: "0.5rem", textAlign: "center" }}>
                        {st.is_fleet_hub ? "⭐️ Yes" : "No"}
                      </td>
                      <td style={{ padding: "0.5rem", textAlign: "right" }}>
                        <button
                          type="button"
                          onClick={() => setEditingStation({ ...st })}
                          style={{
                            padding: "0.2rem 0.5rem",
                            background: "var(--panel-soft)",
                            border: "1px solid var(--line)",
                            borderRadius: "var(--radius-sm)",
                            cursor: "pointer",
                            fontSize: "0.75rem"
                          }}
                        >
                          Edit
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>

              {/* Editing sub-form */}
              {editingStation && (
                <div style={{
                  marginTop: "1rem",
                  padding: "1rem",
                  background: "var(--panel-soft)",
                  border: "1px solid var(--line-strong)",
                  borderRadius: "var(--radius-md)"
                }}>
                  <h4 style={{ margin: "0 0 0.5rem 0", fontSize: "0.9rem" }}>
                    Edit Station Mapping: {editingStation.canonical_name}
                  </h4>
                  <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "0.75rem" }}>
                    <div>
                      <label style={{ fontSize: "0.75rem", fontWeight: 600 }}>Station Name</label>
                      <input
                        type="text"
                        value={editingStation.canonical_name}
                        onChange={(e) => setEditingStation({ ...editingStation, canonical_name: e.target.value })}
                        style={{ width: "100%", padding: "0.4rem", borderRadius: "var(--radius-sm)", border: "1px solid var(--line)" }}
                      />
                    </div>
                    <div>
                      <label style={{ fontSize: "0.75rem", fontWeight: 600 }}>City</label>
                      <input
                        type="text"
                        value={editingStation.city}
                        onChange={(e) => setEditingStation({ ...editingStation, city: e.target.value })}
                        style={{ width: "100%", padding: "0.4rem", borderRadius: "var(--radius-sm)", border: "1px solid var(--line)" }}
                      />
                    </div>
                    <div>
                      <label style={{ fontSize: "0.75rem", fontWeight: 600 }}>AVAAL 5-Digit Site ID</label>
                      <input
                        type="text"
                        value={editingStation.avaal_site_id || ""}
                        onChange={(e) => setEditingStation({ ...editingStation, avaal_site_id: e.target.value })}
                        style={{ width: "100%", padding: "0.4rem", borderRadius: "var(--radius-sm)", border: "1px solid var(--line)", fontFamily: "monospace" }}
                      />
                    </div>
                    <div>
                      <label style={{ fontSize: "0.75rem", fontWeight: 600 }}>Harnois Site Code</label>
                      <input
                        type="text"
                        value={editingStation.harnois_site_code || ""}
                        onChange={(e) => setEditingStation({ ...editingStation, harnois_site_code: e.target.value })}
                        style={{ width: "100%", padding: "0.4rem", borderRadius: "var(--radius-sm)", border: "1px solid var(--line)", fontFamily: "monospace" }}
                      />
                    </div>
                  </div>
                  <div style={{ marginTop: "0.75rem", display: "flex", justifyContent: "flex-end", gap: "0.5rem" }}>
                    <button
                      type="button"
                      onClick={() => setEditingStation(null)}
                      style={{ padding: "0.35rem 0.8rem", border: "1px solid var(--line)", background: "transparent", borderRadius: "var(--radius-sm)", cursor: "pointer" }}
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      onClick={() => handleSaveMapping(editingStation)}
                      disabled={savingMapping}
                      style={{ padding: "0.35rem 0.8rem", background: "var(--clr-primary)", color: "#fff", border: "none", borderRadius: "var(--radius-sm)", cursor: "pointer", fontWeight: 600 }}
                    >
                      {savingMapping ? "Saving..." : "Save Mapping"}
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
