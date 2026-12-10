import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  useAppContext, loadStages, formatWindow, formatCompactDateTime,
  formatCompactWindow, LOAD_SEARCH_RESULT_LIMIT, formatInternalLoadNumber,
  DateTime30Field, ET_OPTS, currencies, Icon
} from "../context/AppContext";
import QuickNotesDrawer from "../components/QuickNotesDrawer";

export default function LoadsPage() {
  const navigate = useNavigate();
  const [activeNotesLoad, setActiveNotesLoad] = useState(null);

  const {
    loadSearch, setLoadSearch, debouncedLoadSearch, loadLimit, setLoadLimit,
    loadPage, setLoadPage, loadTotal, loadPages,
    loadSort, setLoadSort, loadStageFilters, setLoadStageFilters,
    loadStagePresets, invoiceLimitOptions,
    visibleLoads, sortedLoads, loadTableRows,
    setLoads, setLoadTableRows,
    deferredSearchPending,
    token, fleet, customers,
    drawerDraft, selectedLoad, activeLoadId,
    loadHistory, showAssignmentHistory, setShowAssignmentHistory,
    loadNotes, newLoadNote, setNewLoadNote,
    editingNoteId, setEditingNoteId,
    editingNoteMessage, setEditingNoteMessage,
    relayDraft, setRelayDraft,
    drawerTrailerSuggestions, drawerSuggestionsLoading,
    showDriversTable, showTrucksTable, showTrailersTable,
    openLoadDrawer, closeLoadDrawer,
    handleDrawerDriverChange, handleDrawerStageChange,
    handleCalculateDrawerMiles, isCalculatingMiles,
    saveDrawerAssignment, saveDrawerStage, saveDrawerDetails,
    setDrawerDraft, startEditLoad, deleteLoad,
    addLoadNote, saveLoadNoteEdit, deleteLoadNote,
    displayedLoadNotes, assignmentHistoryEntries,
    assignmentHistoryCount, stageHistoryCount,
    hasPermission, canManageLoads, canDeleteLoads,
    handleRelayHandoff, handleTrailerSwitch,
    loadTabSpecificData, openCreateLoadForm
  } = useAppContext();

  function handleNoteUpdate({ loadId, count, latest }) {
    const updateItem = (l) =>
      Number(l.id) === Number(loadId) || l.load_id === loadId
        ? { ...l, note_count: count, latest_note: latest }
        : l;

    if (setLoads) {
      setLoads((prev) => prev.map(updateItem));
    }
    if (setLoadTableRows) {
      setLoadTableRows((prev) => prev.map(updateItem));
    }
    if (activeNotesLoad && (Number(activeNotesLoad.id) === Number(loadId) || activeNotesLoad.load_id === loadId)) {
      setActiveNotesLoad((prev) => ({ ...prev, note_count: count, latest_note: latest }));
    }
  }

  useEffect(() => {
    if (token) {
      loadTabSpecificData("Loads");
    }
  }, [token, loadPage, loadLimit, debouncedLoadSearch, loadSort, loadStageFilters]);

  useEffect(() => {
    setLoadPage(1);
  }, [debouncedLoadSearch, loadLimit, loadSort, loadStageFilters]);

  return (
    <>
      <section className="panel load-tools">
        <div className="load-tools-row">
          <label>
            Search Loads
            <input type="text" value={loadSearch} onChange={(e) => setLoadSearch(e.target.value)}
              placeholder="Search by load ID, broker, city, truck, trailer, driver, stage, currency..." />
          </label>
          <label>
            Rows
            <select value={loadLimit} onChange={(e) => setLoadLimit(e.target.value)}>
              {invoiceLimitOptions.map((option) => (
                <option key={option} value={option}>{option === "all" ? "All" : option}</option>
              ))}
            </select>
          </label>
          <label>
            Sort Loads
            <select value={loadSort} onChange={(e) => setLoadSort(e.target.value)}>
              <option value="created_desc">Created (Newest)</option>
              <option value="created_asc">Created (Oldest)</option>
              <option value="pickup_asc">Pickup Date (Earliest)</option>
              <option value="pickup_desc">Pickup Date (Latest)</option>
              <option value="delivery_asc">Delivery Date (Earliest)</option>
              <option value="delivery_desc">Delivery Date (Latest)</option>
              <option value="stage_asc">Status (Pipeline Order)</option>
              <option value="stage_desc">Status (Reverse Order)</option>
            </select>
          </label>
          {canManageLoads && (
            <button type="button" onClick={openCreateLoadForm} style={{ marginLeft: "auto", display: "inline-flex", alignItems: "center", gap: "0.5rem" }}>
              <Icon name="create" />
              <span>Create Load</span>
            </button>
          )}
        </div>
        <div className="load-filter-row">
          <button type="button" className="action-button" onClick={() => setLoadStageFilters(loadStagePresets.active)}>Active</button>
          <button type="button" className="action-button" onClick={() => setLoadStageFilters(loadStagePresets.billing)}>Billing</button>
          <button type="button" className="action-button" onClick={() => setLoadStageFilters(loadStagePresets.closed)}>Closed</button>
          {loadStages.map((stage) => {
            const checked = loadStageFilters.includes(stage);
            return (
              <label key={stage} className={`stage-filter-chip${checked ? " active" : ""}`}>
                <input type="checkbox" checked={checked}
                  onChange={() => setLoadStageFilters((current) => checked ? current.filter((item) => item !== stage) : [...current, stage])} />
                <span>{stage}</span>
              </label>
            );
          })}
          {loadStageFilters.length > 0 && (
            <button type="button" className="action-button" onClick={() => setLoadStageFilters([])}>Clear Status Filters</button>
          )}
        </div>
        <p className="note load-count-note">
          {deferredSearchPending ? "Searching... " : ""}
          Showing {visibleLoads.length} of {sortedLoads.length} matching loads from {loadTableRows.length} loaded
          {loadLimit === "all" ? "." : ` (latest ${loadLimit}).`}
          {sortedLoads.length > visibleLoads.length ? ` First ${LOAD_SEARCH_RESULT_LIMIT} are displayed to keep the table fast.` : ""}
        </p>
      </section>

      <section className="panel">
        <h1 className="section-title">Active Loads</h1>
        <div className="table-wrap">
          <table className="loads-table">
            <thead>
              <tr>
                <th>Load</th>
                <th>Route</th>
                <th>Window</th>
                <th>Assignment</th>
                <th>Status</th>
                <th>Finance</th>
                <th>Manage</th>
              </tr>
            </thead>
            <tbody>
              {visibleLoads.length === 0 ? (
                <tr><td colSpan={7}>No records</td></tr>
              ) : (
                visibleLoads.map((load, index) => (
                  <tr key={load.id} className={`row-clickable springy-load-row ${activeLoadId === load.id ? "row-active" : ""}`}
                    onClick={() => navigate(`/loads/${load.id}`)}
                    style={{ animationDelay: `${index * 0.04}s` }}>
                    <td>
                      <div className="load-cell-stack">
                        <strong>{load.load_id}</strong>
                        <span>{load.internal_load_number ? `Internal #${formatInternalLoadNumber(load.internal_load_number)}` : "No internal #"}</span>
                        {load.pu_number && <span>PU#: <strong>{load.pu_number}</strong></span>}
                        <span>{load.broker_name}</span>
                        <button
                          type="button"
                          className={`quick-notes-trigger-btn ${Number(load.note_count || 0) > 0 ? "has-notes" : ""}`}
                          onClick={(e) => {
                            e.stopPropagation();
                            setActiveNotesLoad(load);
                          }}
                          title={Number(load.note_count || 0) > 0 ? "Click to view notes" : "Click to add note"}
                        >
                          <span className="notes-icon">📝</span>
                          <span>Notes</span>
                          <span className="notes-pill">{Number(load.note_count || 0)}</span>
                        </button>
                      </div>
                    </td>
                    <td>
                      <div className="load-cell-stack load-route-cell">
                        <span><strong>PU:</strong> {load.pickup_city}</span>
                        <span><strong>DEL:</strong> {load.delivery_city}</span>
                        <span><strong>Customs:</strong> {load.customs_broker || "-"}</span>
                      </div>
                    </td>
                    <td>
                      <div className="load-cell-stack load-window-cell">
                        <span><strong>PU:</strong> {formatCompactWindow(load.pickup_datetime, load.pickup_window_end)}</span>
                        <span><strong>DEL:</strong> {formatCompactWindow(load.delivery_datetime, load.delivery_window_end)}</span>
                      </div>
                    </td>
                    <td>
                      <div className="load-cell-stack">
                        <span><strong>Truck:</strong> {load.truck_unit || "-"}</span>
                        <span><strong>Trailer:</strong> {load.trailer_number || "-"}</span>
                        <span><strong>Driver:</strong> {load.driver_name || "-"}</span>
                      </div>
                    </td>
                    <td>
                      <div className="load-cell-stack">
                        <strong>{load.stage}</strong>
                        <span><strong>Created:</strong> {formatCompactDateTime(load.created_at)}</span>
                      </div>
                    </td>
                    <td>
                      <div className="load-cell-stack">
                        {hasPermission("loads.view-financials") ? (
                          <>
                            <strong>{load.currency || "USD"} {Number(load.rate || 0).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</strong>
                            <span>
                              <strong>Miles:</strong> {Number(load.miles || 0).toLocaleString()}
                              {Number(load.empty_miles || 0) > 0 ? ` (+${Number(load.empty_miles).toLocaleString()} empty)` : ""}
                            </span>
                            {(() => {
                              const loaded = Number(load.miles) || 0;
                              const empty = Number(load.empty_miles) || 0;
                              const total = loaded + empty;
                              const rate = Number(load.rate) || 0;
                              const curr = load.currency === "CAD" ? "CAD " : "$";
                              if (total > 0 && rate > 0) {
                                const allInRpm = (rate / total).toFixed(2);
                                if (empty > 0 && loaded > 0) {
                                  const loadedRpm = (rate / loaded).toFixed(2);
                                  return (
                                    <span style={{ color: "var(--clr-primary, #2563eb)", fontWeight: 600, fontSize: "0.82rem" }} title={`Loaded RPM: ${curr}${loadedRpm}/mi across ${loaded} loaded miles. Total miles: ${total}`}>
                                      <strong>RPM:</strong> {curr}{allInRpm}/mi <small style={{ fontWeight: 400, color: "var(--ink-muted)" }}>(all-in)</small>
                                    </span>
                                  );
                                }
                                return (
                                  <span style={{ color: "var(--clr-primary, #2563eb)", fontWeight: 600 }}>
                                    <strong>RPM:</strong> {curr}{allInRpm}/mi
                                  </span>
                                );
                              }
                              return <span><strong>RPM:</strong> -</span>;
                            })()}
                          </>
                        ) : (
                          <>
                            <strong style={{ color: "var(--ink-muted)", fontSize: "0.82rem" }}>[Hidden]</strong>
                            <span>
                              <strong>Miles:</strong> {Number(load.miles || 0).toLocaleString()}
                              {Number(load.empty_miles || 0) > 0 ? ` (+${Number(load.empty_miles).toLocaleString()} empty)` : ""}
                            </span>
                          </>
                        )}
                      </div>
                    </td>
                    <td>
                      <div className="inline-action">
                        <button
                          type="button"
                          className="btn-notes-quick-action"
                          title="Quick Notes"
                          onClick={(e) => {
                            e.stopPropagation();
                            setActiveNotesLoad(load);
                          }}
                        >
                          📝 Note
                        </button>
                        <button type="button" onClick={(e) => { e.stopPropagation(); navigate(`/loads/${load.id}`); }}>Manage</button>
                        {canDeleteLoads && (
                          <button
                            type="button"
                            className="danger-button"
                            style={{ padding: "0.25rem 0.5rem" }}
                            onClick={(e) => { e.stopPropagation(); deleteLoad(load); }}
                          >
                            Delete
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
        {loadLimit !== "all" && loadPages > 1 && (
          <div className="pagination-bar" style={{ display: "flex", justifyContent: "flex-end", alignItems: "center", gap: "1rem", padding: "1rem 0.5rem 0 0.5rem", borderTop: "1px solid var(--border-color)" }}>
            <span style={{ fontWeight: "500", marginRight: "auto" }}>Page {loadPage} of {loadPages} ({loadTotal} total loads)</span>
            <button type="button" className="action-button" disabled={loadPage <= 1}
              onClick={() => setLoadPage((p) => Math.max(1, p - 1))}>◀ Previous</button>
            <button type="button" className="action-button" disabled={loadPage >= loadPages}
              onClick={() => setLoadPage((p) => Math.min(loadPages, p + 1))}>Next ▶</button>
          </div>
        )}
      </section>

      {activeNotesLoad && (
        <QuickNotesDrawer
          load={activeNotesLoad}
          isOpen={Boolean(activeNotesLoad)}
          onClose={() => setActiveNotesLoad(null)}
          onNoteUpdate={handleNoteUpdate}
        />
      )}
    </>
  );
}
