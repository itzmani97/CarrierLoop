import { useEffect } from "react";
import { useAppContext, loadStages, currencies } from "../context/AppContext";

export default function ReportsPage() {
  const {
    reportDraft, setReportDraft,
    reportLoading, setReportLoading,
    reportPreviewLoading, setReportPreviewLoading,
    reportPreview, setReportPreview,
    truckProfitabilityData, profitabilityMonth, setProfitabilityMonth,
    loadTabSpecificData, fetchReportPreview, generateReport,
    token, fleet
  } = useAppContext();

  useEffect(() => {
    loadTabSpecificData("Reports");
  }, []);

  const downloadProfitabilityCSV = () => {
    if (!Array.isArray(truckProfitabilityData) || truckProfitabilityData.length === 0) return;
    const headers = [
      "Truck",
      "Month",
      "Revenue (USD)",
      "Revenue (CAD)",
      "Total Revenue (USD Equiv)",
      "Driver Pay",
      "Fuel Cost",
      "Maintenance Cost",
      "Tolls (CAD)",
      "Total Expenses",
      "Net Profit",
      "Load Count",
      "Total Miles"
    ];
    const rows = truckProfitabilityData.map(row => {
      let monthStr = profitabilityMonth || "All";
      if (row.month) {
        try {
          monthStr = new Date(row.month).toISOString().slice(0, 7);
        } catch (_) {
          monthStr = String(row.month).slice(0, 7);
        }
      }
      return [
        row.unit_number || "Unknown",
        monthStr,
        row.revenue_usd || 0,
        row.revenue_cad || 0,
        row.total_revenue || 0,
        row.driver_pay || 0,
        row.fuel || 0,
        row.maintenance || 0,
        row.tolls || 0,
        row.total_expenses || 0,
        row.net_profit || 0,
        row.load_count || 0,
        row.total_miles || 0
      ];
    });
    const csvContent = "data:text/csv;charset=utf-8," 
      + [headers.join(","), ...rows.map(e => e.join(","))].join("\n");
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement("a");
    link.setAttribute("href", encodedUri);
    link.setAttribute("download", `truck-profitability-${profitabilityMonth || "all"}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };


  return (
    <section className="panel">
      <h3>PDF Reports</h3>
      <div className="form-grid">
        <label>
          Date Window
          <select value={reportDraft.window} onChange={(e) => setReportDraft((s) => ({ ...s, window: e.target.value }))}>
            <option value="today">Today</option>
            <option value="tomorrow">Tomorrow</option>
            <option value="7d">7 Days</option>
            <option value="all">All</option>
            <option value="custom">Custom</option>
          </select>
        </label>
        {reportDraft.window === "custom" && (
          <>
            <label>Date From <input type="date" value={reportDraft.date_from} onChange={(e) => setReportDraft((s) => ({ ...s, date_from: e.target.value }))} /></label>
            <label>Date To <input type="date" value={reportDraft.date_to} onChange={(e) => setReportDraft((s) => ({ ...s, date_to: e.target.value }))} /></label>
          </>
        )}
        <label>Stage <select value={reportDraft.stage} onChange={(e) => setReportDraft((s) => ({ ...s, stage: e.target.value }))}><option value="">All</option>{loadStages.map((s) => <option key={s} value={s}>{s}</option>)}</select></label>
        <label>Currency <select value={reportDraft.currency} onChange={(e) => setReportDraft((s) => ({ ...s, currency: e.target.value }))}><option value="">All</option>{currencies.map((c) => <option key={c} value={c}>{c}</option>)}</select></label>
        <label>Broker Name <input type="text" value={reportDraft.broker_name} onChange={(e) => setReportDraft((s) => ({ ...s, broker_name: e.target.value }))} /></label>
        <label>Pickup City <input type="text" value={reportDraft.pickup_city} onChange={(e) => setReportDraft((s) => ({ ...s, pickup_city: e.target.value }))} /></label>
        <label>Delivery City <input type="text" value={reportDraft.delivery_city} onChange={(e) => setReportDraft((s) => ({ ...s, delivery_city: e.target.value }))} /></label>
        <label>Driver <select value={reportDraft.driver_id} onChange={(e) => setReportDraft((s) => ({ ...s, driver_id: e.target.value }))}><option value="">All</option>{(fleet?.drivers || []).map((d) => <option key={d.id} value={d.id}>{d.full_name}</option>)}</select></label>
        <label>Truck <select value={reportDraft.truck_id} onChange={(e) => setReportDraft((s) => ({ ...s, truck_id: e.target.value }))}><option value="">All</option>{(fleet?.trucks || []).map((t) => <option key={t.id} value={t.id}>{t.unit_number}</option>)}</select></label>
        <label>Trailer <select value={reportDraft.trailer_id} onChange={(e) => setReportDraft((s) => ({ ...s, trailer_id: e.target.value }))}><option value="">All</option>{(fleet?.trailers || []).map((tr) => <option key={tr.id} value={tr.id}>{tr.trailer_number}</option>)}</select></label>
      </div>
      <div className="inline-action" style={{ marginTop: "0.5rem" }}>
        <button type="button" onClick={fetchReportPreview} disabled={reportPreviewLoading}>{reportPreviewLoading ? "Loading..." : "Preview"}</button>
        <button type="button" onClick={generateReport} disabled={reportLoading}>{reportLoading ? "Generating..." : "Generate PDF Report"}</button>
      </div>
      {reportPreview && (
        <div style={{ marginTop: "1rem" }}>
          <h4>Preview ({reportPreview.length} loads)</h4>
          <div className="table-wrap">
            <table>
              <thead>
                <tr><th>Load</th><th>Broker</th><th>Pickup</th><th>Delivery</th><th>Rate</th><th>Stage</th></tr>
              </thead>
              <tbody>
                {reportPreview.map((load, i) => (
                  <tr key={i}>
                    <td>{load.load_id || load.internal_load_number}</td>
                    <td>{load.broker_name}</td>
                    <td>{load.pickup_city}</td>
                    <td>{load.delivery_city}</td>
                    <td>{load.rate ? `${load.currency || "USD"} ${Number(load.rate).toLocaleString()}` : "-"}</td>
                    <td>{load.stage}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <h3 style={{ marginTop: "2rem" }}>Monthly Truck Profitability</h3>
      <div className="inline-action">
        <label>Month <input type="month" value={profitabilityMonth} onChange={(e) => setProfitabilityMonth(e.target.value)} /></label>
        <button type="button" onClick={() => loadTabSpecificData("Reports")}>Load</button>
        {Array.isArray(truckProfitabilityData) && truckProfitabilityData.length > 0 && (
          <button type="button" onClick={downloadProfitabilityCSV}>Download CSV</button>
        )}
      </div>
      {Array.isArray(truckProfitabilityData) && truckProfitabilityData.length > 0 ? (

        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Truck</th>
                <th>Revenue</th>
                <th>Fuel</th>
                <th>Maintenance</th>
                <th>Tolls</th>
                <th>Expenses</th>
                <th>Net Profit</th>
                <th>Load Count</th>
                <th>Miles</th>
              </tr>
            </thead>
            <tbody>
              {truckProfitabilityData.map((row, i) => (
                <tr key={i}>
                  <td><strong>{row.unit_number || "Unknown"}</strong></td>
                  <td>${Number(row.total_revenue || 0).toLocaleString()}</td>
                  <td style={{ color: "var(--ink-muted)" }}>${Number(row.fuel || 0).toLocaleString()}</td>
                  <td style={{ color: "var(--ink-muted)" }}>${Number(row.maintenance || 0).toLocaleString()}</td>
                  <td style={{ color: Number(row.tolls || 0) > 0 ? "var(--clr-primary)" : "var(--ink-muted)" }}>
                    ${Number(row.tolls || 0).toLocaleString()}
                  </td>
                  <td>${Number(row.total_expenses || 0).toLocaleString()}</td>
                  <td style={{ color: Number(row.net_profit || 0) >= 0 ? "var(--clr-green)" : "var(--clr-danger)", fontWeight: 700 }}>
                    ${Number(row.net_profit || 0).toLocaleString()}
                  </td>
                  <td>{row.load_count || 0}</td>
                  <td>{Number(row.total_miles || 0).toLocaleString()}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <p className="note">No profitability data available for the selected month.</p>
      )}
    </section>
  );
}
