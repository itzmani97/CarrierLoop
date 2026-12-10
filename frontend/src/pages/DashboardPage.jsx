import { useEffect, useState, useMemo } from "react";
import { useAppContext, loadStages, DASHBOARD_AUTO_REFRESH_SECONDS, formatWindow, formatCompactDateTime, formatCompactWindow, ET_OPTS, detectLoadCountry } from "../context/AppContext";
import StatCard from "../components/StatCard";
import TableCard from "../components/TableCard";
import LoadsByStage from "../components/LoadsByStage";
import QuickNotesDrawer from "../components/QuickNotesDrawer";
import { Icon } from "../context/AppContext";
import { apiRequest } from "../api";

const formatBytes = (bytes) => {
  if (!bytes) return "0 B";
  const num = Number(bytes);
  if (num < 1024) return `${num} B`;
  if (num < 1024 * 1024) return `${(num / 1024).toFixed(1)} KB`;
  return `${(num / (1024 * 1024)).toFixed(2)} MB`;
};

export default function DashboardPage() {
  const [dashboardStatusFilter, setDashboardStatusFilter] = useState("all");
  const [dashboardPickupCountryFilter, setDashboardPickupCountryFilter] = useState("all");
  const [dashboardDeliveryCountryFilter, setDashboardDeliveryCountryFilter] = useState("all");
  const [tickerPaused, setTickerPaused] = useState(false);
  const [activeNotesLoad, setActiveNotesLoad] = useState(null);

  const getStageColorTheme = (stage) => {
    switch (stage) {
      case "Booked":
        return { bg: "rgba(99, 102, 241, 0.08)", color: "#6366f1", border: "#6366f1" };
      case "Going to pickup":
        return { bg: "rgba(217, 119, 6, 0.08)", color: "#d97706", border: "#d97706" };
      case "at pickup":
        return { bg: "rgba(234, 88, 12, 0.08)", color: "#ea580c", border: "#ea580c" };
      case "Manifest pending":
        return { bg: "rgba(139, 92, 246, 0.08)", color: "#8b5cf6", border: "#8b5cf6" };
      case "Entry pending":
        return { bg: "rgba(217, 70, 239, 0.08)", color: "#d946ef", border: "#d946ef" };
      case "in yard":
        return { bg: "rgba(6, 182, 212, 0.08)", color: "#06b6d4", border: "#06b6d4" };
      case "Going to delivery":
        return { bg: "rgba(59, 130, 246, 0.08)", color: "#3b82f6", border: "#3b82f6" };
      case "At Delivery":
        return { bg: "rgba(13, 148, 136, 0.08)", color: "#0d9488", border: "#0d9488" };
      case "Delivered":
        return { bg: "rgba(16, 185, 129, 0.08)", color: "#10b981", border: "#10b981" };
      case "invoiced":
        return { bg: "rgba(4, 120, 87, 0.08)", color: "#047857", border: "#047857" };
      case "Cancelled":
        return { bg: "rgba(239, 68, 68, 0.08)", color: "#ef4444", border: "#ef4444" };
      default:
        return { bg: "rgba(71, 85, 105, 0.08)", color: "#475569", border: "#475569" };
    }
  };

  const {
    token, activeTab, setActiveTab, dashboard, setDashboard,
    dashboardWindow, setDashboardWindow, dashboardDate, setDashboardDate,
    handleDashboardWindowChange, handleDashboardDateChange,
    dashboardViewMode, setDashboardViewMode,
    dashboardRefreshing, setDashboardRefreshing,
    dashboardRefreshCountdown, setDashboardRefreshCountdown,
    dashboardRoleView, setDashboardRoleView,
    hasPermission, availableTabs, loads, fleet,
    ownerSummaryData, accountantSummaryData,
    egressStats, isFetchingEgress,
    scheduleData, scheduleDateMode, setScheduleDateMode,
    scheduleCustomDate, setScheduleCustomDate,
    scheduleLoading, scheduleSearch, setScheduleSearch,
    scheduleFilterBroker, setScheduleFilterBroker,
    scheduleFilterDriver, setScheduleFilterDriver,
    scheduleFilterStatus, setScheduleFilterStatus,
    scheduleFilterCountry, setScheduleFilterCountry,
    scheduleFilterTimeRange, setScheduleFilterTimeRange,
    scheduleGrouping, setScheduleGrouping,
    scheduleRefreshCountdown,
    filteredScheduleLists, exportScheduleToExcel, renderScheduleSection,
    handleCopySchedule, getSelectedDateForSchedule,
    getFleetCounts, fetchDashboardData, loadTabSpecificData,
    openDashboardLoadDetails, updateDashboardLoadStage,
    fetchEgressStats, handleClearEgressStats,
    user, error, setError, refreshing, setRefreshing,
    dashboardStageDrafts, setDashboardStageDrafts,
    showToast, loadData, openCreateLoadForm,
    canManageLoads, startEditLoad, updatingStageLoadId
  } = useAppContext();

  function handleDashboardNoteUpdate({ loadId, count, latest }) {
    if (setDashboard) {
      setDashboard((prev) => {
        if (!prev) return prev;
        const updateItem = (l) =>
          Number(l.id) === Number(loadId) || l.load_id === loadId
            ? { ...l, note_count: count, latest_note: latest }
            : l;
        return {
          ...prev,
          pickups_today: (prev.pickups_today || []).map(updateItem),
          deliveries_today: (prev.deliveries_today || []).map(updateItem),
          active_transit_loads: (prev.active_transit_loads || []).map(updateItem),
        };
      });
    }
    if (activeNotesLoad && (Number(activeNotesLoad.id) === Number(loadId) || activeNotesLoad.load_id === loadId)) {
      setActiveNotesLoad((prev) => ({ ...prev, note_count: count, latest_note: latest }));
    }
  }

  const allDashboardLoads = useMemo(() => {
    if (!dashboard) return [];
    const map = new Map();
    [
      ...(dashboard.pickups_today || []),
      ...(dashboard.deliveries_today || []),
      ...(dashboard.active_transit_loads || [])
    ].forEach(l => map.set(l.id, l));
    return Array.from(map.values());
  }, [dashboard]);

  const statusKeys = ["Going to pickup", "at pickup", "Manifest pending", "Entry pending", "Going to delivery", "At Delivery", "Delivered"];

  const sortLoadsByCountryAndTime = (loads, type = "pickup") => {
    const isPickup = type === "pickup";
    const getCountryRank = (c) => (c === "canada" ? 0 : c === "usa" ? 1 : 2);
    const getIsoTime = (iso) => {
      if (!iso) return Infinity;
      const t = new Date(iso).getTime();
      return Number.isNaN(t) ? Infinity : t;
    };

    return [...loads].sort((a, b) => {
      const aCity = isPickup ? a.pickup_city : a.delivery_city;
      const aAddr = isPickup ? a.pickup_address : a.delivery_address;
      const bCity = isPickup ? b.pickup_city : b.delivery_city;
      const bAddr = isPickup ? b.pickup_address : b.delivery_address;

      const aCountry = detectLoadCountry(aCity, aAddr);
      const bCountry = detectLoadCountry(bCity, bAddr);
      const rankDiff = getCountryRank(aCountry) - getCountryRank(bCountry);
      if (rankDiff !== 0) return rankDiff;

      const aTime = getIsoTime(isPickup ? a.pickup_datetime : a.delivery_datetime);
      const bTime = getIsoTime(isPickup ? b.pickup_datetime : b.delivery_datetime);
      if (aTime !== bTime) return aTime - bTime;

      const aWindow = getIsoTime(isPickup ? a.pickup_window_end : a.delivery_window_end);
      const bWindow = getIsoTime(isPickup ? b.pickup_window_end : b.delivery_window_end);
      if (aWindow !== bWindow) return aWindow - bWindow;

      return String(a.load_id || "").localeCompare(String(b.load_id || ""));
    });
  };

  const filteredPickups = useMemo(() => {
    const list = (dashboard?.pickups_today || []).filter(
      (load) => dashboardStatusFilter === "all" || load.stage === dashboardStatusFilter
    );
    return sortLoadsByCountryAndTime(list, "pickup");
  }, [dashboard?.pickups_today, dashboardStatusFilter]);

  const filteredDeliveries = useMemo(() => {
    const list = (dashboard?.deliveries_today || []).filter(
      (load) => dashboardStatusFilter === "all" || load.stage === dashboardStatusFilter
    );
    return sortLoadsByCountryAndTime(list, "delivery");
  }, [dashboard?.deliveries_today, dashboardStatusFilter]);

  const filteredActiveTransit = useMemo(() => {
    return (dashboard?.active_transit_loads || []).filter(
      (load) => dashboardStatusFilter === "all" || load.stage === dashboardStatusFilter
    );
  }, [dashboard?.active_transit_loads, dashboardStatusFilter]);


  const activeTransitMeta = useMemo(() => {
    return filteredActiveTransit.map((_, index) => ({
      className: "springy-load-row",
      style: { animationDelay: `${index * 0.04}s` }
    }));
  }, [filteredActiveTransit]);

  useEffect(() => {
    if (token) {
      loadTabSpecificData("Dashboard");
    }
  }, [token, dashboardWindow, dashboardDate, dashboardRoleView]);

  const renderLoadCell = (load) => {
    return (
      <div style={{ display: "flex", flexDirection: "column", gap: "2px" }}>
        <span style={{ fontWeight: "600", color: "inherit", userSelect: "text" }}>
          {load.load_id}
        </span>
        {(load.internal_load_number || load.trailer_number) && (
          <span style={{ fontSize: "0.8em", color: "var(--text-muted)" }}>
            {load.internal_load_number ? `re${load.internal_load_number}` : ""}
            {load.internal_load_number && load.trailer_number ? " • " : ""}
            {load.trailer_number ? `Trlr: ${load.trailer_number}` : ""}
          </span>
        )}
      </div>
    );
  };

  const renderNotesActionButton = (load) => {
    const hasNotes = Number(load.note_count || 0) > 0;
    return (
      <button
        type="button"
        className={`btn-notes-quick-action ${hasNotes ? "has-notes" : ""}`}
        title={hasNotes ? "Click to view notes" : "Click to add note"}
        onClick={(e) => {
          e.stopPropagation();
          setActiveNotesLoad(load);
        }}
      >
        📝 Notes {hasNotes ? `(${load.note_count})` : ""}
      </button>
    );
  };
  const handleCopySingleLoadDispatch = (load) => {
    try {
      const parseAddress = (addr) => {
        if (!addr) return { name: "", street: "" };
        const parts = addr.split("|");
        if (parts.length > 1) {
          return { name: parts[0].trim(), street: parts[1].trim() };
        }
        return { name: "", street: addr.trim() };
      };

      const formatAddressBlock = (label, name, street, city, datetime, windowEnd) => {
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
        const streetAndCity = [cleanStr, city].filter(Boolean).join(", ");

        const formatDateLong = (dtStr) => {
          if (!dtStr) return "";
          const d = new Date(dtStr);
          if (isNaN(d.getTime())) return "";
          return d.toLocaleDateString("en-US", {
            month: "long",
            day: "numeric",
            year: "numeric"
          });
        };

        const formatTimeOnly = (dtStr) => {
          if (!dtStr) return "";
          const d = new Date(dtStr);
          if (isNaN(d.getTime())) return "";
          let timeStr = d.toLocaleTimeString("en-US", {
            hour: "numeric",
            minute: "2-digit"
          }).toLowerCase();
          return timeStr.replace("am", "a.m.").replace("pm", "p.m.");
        };

        const dateLine = formatDateLong(datetime);
        const startTime = formatTimeOnly(datetime);
        const endTime = formatTimeOnly(windowEnd);

        let timeRange = "FCFS (No Appointment)";
        if (startTime) {
          timeRange = endTime && endTime !== startTime
            ? `${startTime} - ${endTime}`
            : startTime;
        }

        const lines = [
          `📍 ${label}`,
          name ? `${name}` : null,
          streetAndCity ? `${streetAndCity}` : null,
          dateLine ? `${dateLine}` : null,
          "",
          `⏰ ${timeRange}`
        ].filter(v => v !== null);

        return lines.join("\n");
      };

      const pu = parseAddress(load.pickup_address);
      const del = parseAddress(load.delivery_address);

      const pickupBlock = formatAddressBlock("Pickup", pu.name, pu.street, load.pickup_city, load.pickup_datetime, load.pickup_window_end);
      const deliveryBlock = formatAddressBlock("Delivery", del.name, del.street, load.delivery_city, load.delivery_datetime, load.delivery_window_end);

      const loadNum = load.internal_load_number 
        ? (String(load.internal_load_number).toLowerCase().startsWith("re") ? load.internal_load_number : `re${load.internal_load_number}`)
        : load.load_id;
      
      const refLine = load.pu_number
        ? `pickup no#${load.pu_number}\npu: ${loadNum}`
        : `pickup no#${loadNum}`;

      const text = [
        pickupBlock,
        deliveryBlock,
        refLine
      ].join("\n\n");

      navigator.clipboard.writeText(text);
      showToast("Dispatch details copied to clipboard!");
    } catch (err) {
      showToast("Failed to copy: " + err.message);
    }
  };

  const renderPickupRowCells = (load) => [
    renderLoadCell(load),
    <div style={{ 
      display: "flex", 
      flexDirection: "column",
      backgroundColor: "var(--clr-primary-xsoft)",
      padding: "0.25rem 0.5rem",
      borderRadius: "var(--radius-xs)"
    }}>
      <span style={{ fontWeight: 700, color: "var(--clr-primary-dark)" }}>{load.pickup_city}</span>
      <span style={{ fontSize: "0.80em", color: "var(--ink-muted)", fontWeight: 500 }}>
        {formatCompactWindow(load.pickup_datetime, load.pickup_window_end)}
      </span>
    </div>,
    <div style={{ display: "flex", flexDirection: "column" }}>
      <span>{load.delivery_city}</span>
      <span style={{ fontSize: "0.8em", color: "var(--text-muted)" }}>
        {formatCompactWindow(load.delivery_datetime, load.delivery_window_end)}
      </span>
    </div>,
    load.driver_name || "-",
    load.truck_unit || "-",
    load.trailer_number || "-",
    <div style={{ display: "flex", alignItems: "center", gap: "0.25rem" }}>
      {(() => {
        const theme = getStageColorTheme(load.stage);
        return (
          <select
            value={load.stage}
            onChange={(e) => updateDashboardLoadStage(load.id, e.target.value)}
            disabled={updatingStageLoadId === load.id}
            style={{
              background: theme.bg,
              color: theme.color,
              border: `1px solid ${theme.border}`,
              borderRadius: "4px",
              padding: "0.15rem 0.35rem",
              fontWeight: 600,
              fontSize: "0.75rem",
              cursor: "pointer",
              outline: "none"
            }}
          >
            {loadStages.map((s) => <option key={s} value={s} style={{ background: "#fff", color: "#000" }}>{s}</option>)}
          </select>
        );
      })()}
      {updatingStageLoadId === load.id && <span className="inline-spinner" />}
    </div>,
    <div style={{ display: "flex", gap: "0.4rem", alignItems: "center" }}>
      {renderNotesActionButton(load)}
      <button type="button" className="text-button" style={{ padding: "0.25rem 0.5rem" }} onClick={() => handleCopySingleLoadDispatch(load)}>
        Copy
      </button>
      <button type="button" className="text-button" style={{ padding: "0.25rem 0.5rem" }} onClick={() => openDashboardLoadDetails(load)}>
        Manage
      </button>
    </div>
  ];

  const renderDeliveryRowCells = (load) => [
    renderLoadCell(load),
    <div style={{ display: "flex", flexDirection: "column" }}>
      <span>{load.pickup_city}</span>
      <span style={{ fontSize: "0.8em", color: "var(--text-muted)" }}>
        {formatCompactWindow(load.pickup_datetime, load.pickup_window_end)}
      </span>
    </div>,
    <div style={{ 
      display: "flex", 
      flexDirection: "column",
      backgroundColor: "var(--clr-primary-xsoft)",
      padding: "0.25rem 0.5rem",
      borderRadius: "var(--radius-xs)"
    }}>
      <span style={{ fontWeight: 700, color: "var(--clr-primary-dark)" }}>{load.delivery_city}</span>
      <span style={{ fontSize: "0.80em", color: "var(--ink-muted)", fontWeight: 500 }}>
        {formatCompactWindow(load.delivery_datetime, load.delivery_window_end)}
      </span>
    </div>,
    load.driver_name || "-",
    load.truck_unit || "-",
    load.trailer_number || "-",
    <div style={{ display: "flex", alignItems: "center", gap: "0.25rem" }}>
      {(() => {
        const theme = getStageColorTheme(load.stage);
        return (
          <select
            value={load.stage}
            onChange={(e) => updateDashboardLoadStage(load.id, e.target.value)}
            disabled={updatingStageLoadId === load.id}
            style={{
              background: theme.bg,
              color: theme.color,
              border: `1px solid ${theme.border}`,
              borderRadius: "4px",
              padding: "0.15rem 0.35rem",
              fontWeight: 600,
              fontSize: "0.75rem",
              cursor: "pointer",
              outline: "none"
            }}
          >
            {loadStages.map((s) => <option key={s} value={s} style={{ background: "#fff", color: "#000" }}>{s}</option>)}
          </select>
        );
      })()}
      {updatingStageLoadId === load.id && <span className="inline-spinner" />}
    </div>,
    <div style={{ display: "flex", gap: "0.4rem", alignItems: "center" }}>
      {renderNotesActionButton(load)}
      <button type="button" className="text-button" style={{ padding: "0.25rem 0.5rem" }} onClick={() => handleCopySingleLoadDispatch(load)}>
        Copy
      </button>
      <button type="button" className="text-button" style={{ padding: "0.25rem 0.5rem" }} onClick={() => openDashboardLoadDetails(load)}>
        Manage
      </button>
    </div>
  ];

  const renderCountrySectionHeader = (label, icon, badgeBg, count, subtitle) => (
    <div style={{
      display: "flex",
      alignItems: "center",
      justifyContent: "space-between",
      padding: "0.5rem 0.85rem",
      background: "linear-gradient(90deg, var(--panel-soft, #f8fafc) 0%, var(--panel, #ffffff) 100%)",
      borderLeft: `4px solid ${badgeBg}`,
      borderBottom: "1px solid var(--line, #e2e8f0)",
      borderTop: "1px solid var(--line, #e2e8f0)",
      userSelect: "none"
    }}>
      <div style={{ display: "flex", alignItems: "center", gap: "0.55rem" }}>
        <span style={{ fontSize: "1.1rem", lineHeight: 1 }}>{icon}</span>
        <span style={{ fontWeight: 700, fontSize: "0.84rem", color: "var(--ink-strong)", letterSpacing: "0.02em" }}>
          {label}
        </span>
        <span style={{
          background: badgeBg,
          color: "#fff",
          padding: "0.08rem 0.45rem",
          borderRadius: "10px",
          fontSize: "0.72rem",
          fontWeight: 700
        }}>
          {count}
        </span>
      </div>
      <span style={{ fontSize: "0.74rem", color: "var(--text-muted)", fontWeight: 500 }}>
        {subtitle}
      </span>
    </div>
  );

  const renderCardTitle = (baseTitle, totalCount, caCount, usCount, currentFilter, setFilter) => {
    return (
      <div style={{
        display: "flex",
        alignItems: "center",
        justifyContent: "space-between",
        width: "100%",
        flexWrap: "wrap",
        gap: "0.5rem"
      }}>
        <span>{baseTitle} ({totalCount})</span>
        <div style={{ display: "inline-flex", alignItems: "center", gap: "0.35rem", fontSize: "0.75rem" }}>
          <button
            type="button"
            onClick={(e) => { e.stopPropagation(); setFilter("all"); }}
            style={{
              padding: "0.2rem 0.55rem",
              borderRadius: "14px",
              border: currentFilter === "all" ? "1px solid var(--clr-primary, #2563eb)" : "1px solid var(--line, #e2e8f0)",
              background: currentFilter === "all" ? "rgba(37, 99, 235, 0.08)" : "var(--panel-soft, #f8fafc)",
              color: currentFilter === "all" ? "var(--clr-primary, #2563eb)" : "var(--ink-muted, #64748b)",
              fontWeight: 600,
              cursor: "pointer",
              transition: "all 0.15s ease"
            }}
          >
            All ({totalCount})
          </button>
          <button
            type="button"
            onClick={(e) => { e.stopPropagation(); setFilter(currentFilter === "canada" ? "all" : "canada"); }}
            style={{
              padding: "0.2rem 0.55rem",
              borderRadius: "14px",
              border: currentFilter === "canada" ? "1px solid #c2410c" : "1px solid var(--line, #e2e8f0)",
              background: currentFilter === "canada" ? "rgba(194, 65, 12, 0.12)" : "var(--panel-soft, #f8fafc)",
              color: currentFilter === "canada" ? "#c2410c" : "var(--ink-muted, #64748b)",
              fontWeight: 600,
              cursor: "pointer",
              display: "inline-flex",
              alignItems: "center",
              gap: "0.25rem",
              transition: "all 0.15s ease"
            }}
            title="Filter to Canada"
          >
            <span>🇨🇦</span>
            <span>Canada</span>
            <span style={{
              background: currentFilter === "canada" ? "#c2410c" : "var(--line-strong, #cbd5e1)",
              color: "#fff",
              padding: "0.02rem 0.35rem",
              borderRadius: "10px",
              fontSize: "0.68rem"
            }}>
              {caCount}
            </span>
          </button>
          <button
            type="button"
            onClick={(e) => { e.stopPropagation(); setFilter(currentFilter === "usa" ? "all" : "usa"); }}
            style={{
              padding: "0.2rem 0.55rem",
              borderRadius: "14px",
              border: currentFilter === "usa" ? "1px solid #1e3a8a" : "1px solid var(--line, #e2e8f0)",
              background: currentFilter === "usa" ? "rgba(30, 58, 138, 0.12)" : "var(--panel-soft, #f8fafc)",
              color: currentFilter === "usa" ? "#1e3a8a" : "var(--ink-muted, #64748b)",
              fontWeight: 600,
              cursor: "pointer",
              display: "inline-flex",
              alignItems: "center",
              gap: "0.25rem",
              transition: "all 0.15s ease"
            }}
            title="Filter to USA"
          >
            <span>🇺🇸</span>
            <span>USA</span>
            <span style={{
              background: currentFilter === "usa" ? "#1e3a8a" : "var(--line-strong, #cbd5e1)",
              color: "#fff",
              padding: "0.02rem 0.35rem",
              borderRadius: "10px",
              fontSize: "0.68rem"
            }}>
              {usCount}
            </span>
          </button>
        </div>
      </div>
    );
  };

  const pickupsTableData = useMemo(() => {
    const list = filteredPickups;
    if (list.length === 0) {
      return { rows: [], meta: [], total: 0, caCount: 0, usCount: 0 };
    }

    const canadaLoads = list.filter((l) => detectLoadCountry(l.pickup_city, l.pickup_address) === "canada");
    const usaLoads = list.filter((l) => detectLoadCountry(l.pickup_city, l.pickup_address) === "usa");
    const otherLoads = list.filter((l) => {
      const c = detectLoadCountry(l.pickup_city, l.pickup_address);
      return c !== "canada" && c !== "usa";
    });

    const caCount = canadaLoads.length;
    const usCount = usaLoads.length;

    let displayCanada = canadaLoads;
    let displayUsa = usaLoads;
    let displayOther = otherLoads;

    if (dashboardPickupCountryFilter === "canada") {
      displayUsa = [];
      displayOther = [];
    } else if (dashboardPickupCountryFilter === "usa") {
      displayCanada = [];
      displayOther = [];
    }

    const rows = [];
    const meta = [];

    const addSection = (label, icon, badgeBg, loads, totalForSection) => {
      if (loads.length === 0) return;
      rows.push([renderCountrySectionHeader(label, icon, badgeBg, totalForSection, "Sorted by pickup time")]);
      meta.push({
        isGroupHeader: true,
        className: "table-country-header-row",
        style: {
          background: "var(--panel-soft, #f8fafc)",
          borderTop: rows.length > 1 ? "2px solid var(--line-strong, #cbd5e1)" : "none",
          borderBottom: "1px solid var(--line, #e2e8f0)"
        }
      });
      loads.forEach((load, idx) => {
        rows.push(renderPickupRowCells(load));
        meta.push({
          className: "springy-load-row",
          style: { animationDelay: `${idx * 0.04}s` }
        });
      });
    };

    addSection("Canada Pickups", "🇨🇦", "#c2410c", displayCanada, caCount);
    addSection("USA Pickups", "🇺🇸", "#1e3a8a", displayUsa, usCount);
    addSection("Other Pickups", "🌐", "#475569", displayOther, otherLoads.length);

    return { rows, meta, total: list.length, caCount, usCount };
  }, [filteredPickups, dashboardPickupCountryFilter, updatingStageLoadId]);

  const deliveriesTableData = useMemo(() => {
    const list = filteredDeliveries;
    if (list.length === 0) {
      return { rows: [], meta: [], total: 0, caCount: 0, usCount: 0 };
    }

    const canadaLoads = list.filter((l) => detectLoadCountry(l.delivery_city, l.delivery_address) === "canada");
    const usaLoads = list.filter((l) => detectLoadCountry(l.delivery_city, l.delivery_address) === "usa");
    const otherLoads = list.filter((l) => {
      const c = detectLoadCountry(l.delivery_city, l.delivery_address);
      return c !== "canada" && c !== "usa";
    });

    const caCount = canadaLoads.length;
    const usCount = usaLoads.length;

    let displayCanada = canadaLoads;
    let displayUsa = usaLoads;
    let displayOther = otherLoads;

    if (dashboardDeliveryCountryFilter === "canada") {
      displayUsa = [];
      displayOther = [];
    } else if (dashboardDeliveryCountryFilter === "usa") {
      displayCanada = [];
      displayOther = [];
    }

    const rows = [];
    const meta = [];

    const addSection = (label, icon, badgeBg, loads, totalForSection) => {
      if (loads.length === 0) return;
      rows.push([renderCountrySectionHeader(label, icon, badgeBg, totalForSection, "Sorted by delivery time")]);
      meta.push({
        isGroupHeader: true,
        className: "table-country-header-row",
        style: {
          background: "var(--panel-soft, #f8fafc)",
          borderTop: rows.length > 1 ? "2px solid var(--line-strong, #cbd5e1)" : "none",
          borderBottom: "1px solid var(--line, #e2e8f0)"
        }
      });
      loads.forEach((load, idx) => {
        rows.push(renderDeliveryRowCells(load));
        meta.push({
          className: "springy-load-row",
          style: { animationDelay: `${idx * 0.04}s` }
        });
      });
    };

    addSection("Canada Deliveries", "🇨🇦", "#c2410c", displayCanada, caCount);
    addSection("USA Deliveries", "🇺🇸", "#1e3a8a", displayUsa, usCount);
    addSection("Other Deliveries", "🌐", "#475569", displayOther, otherLoads.length);

    return { rows, meta, total: list.length, caCount, usCount };
  }, [filteredDeliveries, dashboardDeliveryCountryFilter, updatingStageLoadId]);

  useEffect(() => {
    if (!token) return;
    const interval = setInterval(async () => {
      if (dashboardRoleView !== "Egress") {
        await fetchDashboardData({ silent: true });
      }
    }, DASHBOARD_AUTO_REFRESH_SECONDS * 1000);
    const ticker = setInterval(() => {
      setDashboardRefreshCountdown((prev) => (prev <= 1 ? DASHBOARD_AUTO_REFRESH_SECONDS : prev - 1));
    }, 1000);
    return () => { clearInterval(interval); clearInterval(ticker); };
  }, [token, dashboardRoleView, fetchDashboardData]);

  const counts = getFleetCounts();

  const stageCounts = (loads || []).reduce((acc, load) => {
    acc[load.stage] = (acc[load.stage] || 0) + 1;
    return acc;
  }, {});

  const usaLanes = (loads || []).filter((l) => {
    const stages = ["Going to delivery", "At Delivery", "Going to pickup", "at pickup"];
    return stages.includes(l.stage) && l.stage;
  });

  const canadaLanes = (loads || []).filter((l) => {
    const stages = ["Manifest pending", "Entry pending", "in yard"];
    return stages.includes(l.stage);
  });

  const activeTransitLoads = (loads || []).filter((l) => {
    const active = ["Booked", "Going to pickup", "at pickup", "Manifest pending", "Entry pending", "in yard", "Going to delivery", "At Delivery"];
    return active.includes(l.stage);
  });

  const tickerItems = useMemo(() => {
    const activeStages = [
      "Booked",
      "Going to pickup",
      "at pickup",
      "Manifest pending",
      "Entry pending",
      "in yard",
      "Going to delivery",
      "At Delivery"
    ];

    const active = allDashboardLoads.filter((l) => activeStages.includes(l.stage));
    
    if (active.length === 0) {
      return [{
        id: "default-info",
        text: "All systems operating normally • No active dispatches at the moment",
        icon: "🟢",
        type: "info",
        loadNum: "",
        load: null
      }];
    }

    return active.map((l) => {
      const driver = l.driver_name ? l.driver_name.trim() : "";
      const truck = l.truck_number || l.truck_unit || "";
      const loadNum = l.internal_load_number 
        ? `re${l.internal_load_number}` 
        : l.load_id;
      const pickup = l.pickup_city || "pickup location";
      const delivery = l.delivery_city || "delivery location";

      const subject = driver || (truck ? `Truck ${truck}` : `Load ${loadNum}`);

      let text = "";
      let icon = "🚛";
      let type = "info";

      switch (l.stage) {
        case "Booked":
          text = `${subject} is booked (${pickup} ➔ ${delivery})`;
          icon = "📅";
          type = "booked";
          break;
        case "Going to pickup":
          text = `${subject} is going to pickup in ${pickup}`;
          icon = "🚛";
          type = "pickup";
          break;
        case "at pickup":
          text = `${subject} is at pickup in ${pickup}`;
          icon = "📍";
          type = "at-pickup";
          break;
        case "Manifest pending":
          text = `${subject}'s manifest is still pending`;
          icon = "📄";
          type = "warning";
          break;
        case "Entry pending":
          text = `${subject}'s entry is still pending`;
          icon = "🛂";
          type = "warning";
          break;
        case "in yard":
          text = `${subject} is in yard in ${pickup}`;
          icon = "🏢";
          type = "in-yard";
          break;
        case "Going to delivery":
          text = `${subject} is going to delivery in ${delivery}`;
          icon = "🚚";
          type = "delivery";
          break;
        case "At Delivery":
          text = `${subject} is at delivery in ${delivery}`;
          icon = "🏁";
          type = "at-delivery";
          break;
        default:
          text = `${subject} is currently in stage ${l.stage}`;
          icon = "ℹ️";
          type = "info";
      }

      return {
        id: l.id,
        text,
        icon,
        type,
        loadNum,
        load: l
      };
    });
  }, [allDashboardLoads]);

  return (
    <>
      {/* Animated Hero Banner */}
      {dashboardRoleView === "Standard" && dashboardViewMode === "standard" && (
        <div className="dashboard-hero-banner" style={{ padding: "1.5rem 2rem" }}>
          <div className="hero-text-content">
            <h1>{user?.organization_name || "TMS"} Control Center</h1>
            <p>Real-time dispatching, active fleet logistics, and route tracking</p>
          </div>
        </div>
      )}

      <div className="dashboard-toolbar" style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "1rem" }}>
        <div className="inline-action" style={{ flexWrap: "wrap", gap: "0.5rem" }}>
          <label>View:
            <select value={dashboardRoleView} onChange={(e) => setDashboardRoleView(e.target.value)}>
              <option value="Standard">Standard</option>
              <option value="Egress">Egress</option>
            </select>
          </label>
          {dashboardRoleView === "Standard" && (
            <>
              <label>Window:
                <select value={dashboardWindow} onChange={(e) => handleDashboardWindowChange(e.target.value)}>
                  <option value="today">Today</option>
                  <option value="tomorrow">Tomorrow</option>
                  <option value="7d">7 Days</option>
                  <option value="custom">Custom</option>
                  <option value="all">All</option>
                </select>
              </label>
              {dashboardWindow === "custom" && (
                <input type="date" value={dashboardDate} onChange={(e) => handleDashboardDateChange(e.target.value)} />
              )}
              <label>Mode:
                <select value={dashboardViewMode} onChange={(e) => setDashboardViewMode(e.target.value)}>
                  <option value="standard">Standard Overview</option>
                  <option value="schedule">Daily Work Schedule</option>
                </select>
              </label>
              {dashboardViewMode === "standard" && (
                <>
                  <button type="button" className="action-button" onClick={() => fetchDashboardData()} disabled={dashboardRefreshing}>
                    {dashboardRefreshing ? "Refreshing..." : `Refresh (${dashboardRefreshCountdown}s)`}
                  </button>
                  <span className="note">Auto-refreshes every {DASHBOARD_AUTO_REFRESH_SECONDS}s</span>
                </>
              )}
            </>
          )}
          {canManageLoads && (
            <button
              type="button"
              className="action-button"
              onClick={openCreateLoadForm}
              style={{ display: "inline-flex", alignItems: "center", gap: "0.35rem" }}
            >
              <span className="action-badge"><Icon name="create" /></span>
              <span>Create Load</span>
            </button>
          )}
        </div>

        {/* STATUS FILTER CHIPS IN THE MARKED AREA */}
        {dashboardRoleView === "Standard" && dashboardViewMode === "standard" && (
          <div style={{ display: "flex", alignItems: "center", gap: "0.5rem", flexWrap: "wrap" }}>
            <span style={{ fontSize: "0.75rem", fontWeight: 700, color: "var(--text-muted, #64748b)", textTransform: "uppercase", marginRight: "0.25rem" }}>Status Filter:</span>
            
            {/* All */}
            <button
              type="button"
              onClick={() => setDashboardStatusFilter("all")}
              style={{
                padding: "0.35rem 0.75rem",
                borderRadius: "20px",
                fontSize: "0.78rem",
                fontWeight: 600,
                cursor: "pointer",
                border: dashboardStatusFilter === "all" ? "1px solid var(--clr-primary, #2563eb)" : "1px solid var(--line, #e2e8f0)",
                background: dashboardStatusFilter === "all" ? "rgba(37, 99, 235, 0.08)" : "var(--panel-soft, #f8fafc)",
                color: dashboardStatusFilter === "all" ? "var(--clr-primary, #2563eb)" : "var(--ink-muted, #64748b)",
                display: "flex",
                alignItems: "center",
                gap: "0.35rem",
                transition: "all 0.15s ease"
              }}
            >
              <span>All</span>
              <span style={{
                background: dashboardStatusFilter === "all" ? "var(--clr-primary, #2563eb)" : "var(--line-strong, #cbd5e1)",
                color: "#fff",
                padding: "0.05rem 0.35rem",
                borderRadius: "10px",
                fontSize: "0.7rem",
                fontWeight: 700
              }}>
                {allDashboardLoads.length}
              </span>
            </button>

            {/* Stage Chips */}
            {statusKeys.map(stage => {
              const count = allDashboardLoads.filter(l => l.stage === stage).length;
              if (count === 0) return null;
              
              const isActive = dashboardStatusFilter === stage;
              const badgeStyle = getStageColorTheme(stage);
              
              return (
                <button
                  key={stage}
                  type="button"
                  onClick={() => setDashboardStatusFilter(isActive ? "all" : stage)}
                  style={{
                    padding: "0.35rem 0.75rem",
                    borderRadius: "20px",
                    fontSize: "0.78rem",
                    fontWeight: 600,
                    cursor: "pointer",
                    border: `1px solid ${badgeStyle.border}`,
                    background: isActive ? badgeStyle.bg : "var(--panel-soft, #f8fafc)",
                    color: isActive ? badgeStyle.color : "var(--ink-muted, #64748b)",
                    display: "flex",
                    alignItems: "center",
                    gap: "0.35rem",
                    transition: "all 0.15s ease",
                    opacity: isActive ? 1 : 0.85
                  }}
                >
                  <span>{stage}</span>
                  <span style={{
                    background: isActive ? badgeStyle.color : "var(--line-strong, #cbd5e1)",
                    color: "#fff",
                    padding: "0.05rem 0.35rem",
                    borderRadius: "10px",
                    fontSize: "0.7rem",
                    fontWeight: 700
                  }}>
                    {count}
                  </span>
                </button>
              );
            })}
          </div>
        )}
      </div>

      {dashboardRoleView === "Standard" && (
        <>

          {dashboardViewMode === "schedule" ? (
            <div className="schedule-view">
              <div className="schedule-controls">
                <label>Date:
                  <select value={scheduleDateMode} onChange={(e) => setScheduleDateMode(e.target.value)}>
                    <option value="today">Today</option>
                    <option value="tomorrow">Tomorrow</option>
                    <option value="custom">Custom</option>
                  </select>
                </label>
                {scheduleDateMode === "custom" && (
                  <input type="date" value={scheduleCustomDate} onChange={(e) => setScheduleCustomDate(e.target.value)} />
                )}
                <label>Search:
                  <input type="text" value={scheduleSearch} onChange={(e) => setScheduleSearch(e.target.value)} placeholder="Search loads..." />
                </label>
                <label>Broker:
                  <input type="text" value={scheduleFilterBroker} onChange={(e) => setScheduleFilterBroker(e.target.value)} placeholder="Filter broker" />
                </label>
                <label>Driver:
                  <input type="text" value={scheduleFilterDriver} onChange={(e) => setScheduleFilterDriver(e.target.value)} placeholder="Filter driver" />
                </label>
                <label>Status:
                  <select value={scheduleFilterStatus} onChange={(e) => setScheduleFilterStatus(e.target.value)}>
                    <option value="">All</option>
                    {loadStages.map((s) => <option key={s} value={s}>{s}</option>)}
                  </select>
                </label>
                <label>Country:
                  <select value={scheduleFilterCountry} onChange={(e) => setScheduleFilterCountry(e.target.value)}>
                    <option value="all">All Countries</option>
                    <option value="usa">USA</option>
                    <option value="canada">Canada</option>
                  </select>
                </label>
                <label>Time:
                  <select value={scheduleFilterTimeRange} onChange={(e) => setScheduleFilterTimeRange(e.target.value)}>
                    <option value="all">All Times</option>
                    <option value="morning">Morning</option>
                    <option value="afternoon">Afternoon</option>
                    <option value="evening">Evening/Night</option>
                  </select>
                </label>
                <label>Group by:
                  <select value={scheduleGrouping} onChange={(e) => setScheduleGrouping(e.target.value)}>
                    <option value="time">Time</option>
                    <option value="driver">Driver</option>
                    <option value="broker">Broker</option>
                  </select>
                </label>
                <button type="button" className="action-button" onClick={() => handleCopySchedule("pickups")} title="Copy pickups to clipboard">
                  📋 Copy Pickups
                </button>
                <button type="button" className="action-button" onClick={() => handleCopySchedule("deliveries")} title="Copy deliveries to clipboard">
                  📋 Copy Deliveries
                </button>
                <button type="button" className="action-button" onClick={() => handleCopySchedule("full")} title="Copy full schedule to clipboard">
                  📋 Copy Full Schedule
                </button>
                <button type="button" className="action-button" onClick={exportScheduleToExcel} title="Export schedule to CSV">
                  📊 Export CSV
                </button>
                <span className="note">Updates in {scheduleRefreshCountdown}s</span>
              </div>
              {scheduleLoading ? (
                <p className="note">Loading schedule...</p>
              ) : (
                <>
                  {renderScheduleSection("🇨🇦 Canada Operations", filteredScheduleLists.canadaPickups, filteredScheduleLists.canadaDeliveries)}
                  {renderScheduleSection("🇺🇸 USA Operations", filteredScheduleLists.usaPickups, filteredScheduleLists.usaDeliveries)}
                  {filteredScheduleLists.canadaPickups.length === 0 && filteredScheduleLists.canadaDeliveries.length === 0 &&
                   filteredScheduleLists.usaPickups.length === 0 && filteredScheduleLists.usaDeliveries.length === 0 && (
                    <p className="note">No loads scheduled for the selected date and filters.</p>
                  )}
                </>
              )}
            </div>
          ) : dashboard ? (
            <>
              <div className="dashboard-tables">
                <TableCard
                  title={renderCardTitle(
                    "Pickups",
                    pickupsTableData.total,
                    pickupsTableData.caCount,
                    pickupsTableData.usCount,
                    dashboardPickupCountryFilter,
                    setDashboardPickupCountryFilter
                  )}
                  headers={["Load", "Pickup", "Delivery", "Driver", "Truck", "Trailer", "Status", "Actions"]}
                  rows={pickupsTableData.rows}
                  rowMeta={pickupsTableData.meta}
                />
                <TableCard
                  title={renderCardTitle(
                    "Deliveries",
                    deliveriesTableData.total,
                    deliveriesTableData.caCount,
                    deliveriesTableData.usCount,
                    dashboardDeliveryCountryFilter,
                    setDashboardDeliveryCountryFilter
                  )}
                  headers={["Load", "Pickup", "Delivery", "Driver", "Truck", "Trailer", "Status", "Actions"]}
                  rows={deliveriesTableData.rows}
                  rowMeta={deliveriesTableData.meta}
                />
                <TableCard
                  title={`Active In Transit (${filteredActiveTransit.length})`}
                  headers={["Load ID", "Pickup", "Delivery", "Driver", "Status", "Actions"]}
                  rows={filteredActiveTransit.map((load) => [
                    renderLoadCell(load),
                    <div style={{ display: "flex", flexDirection: "column" }}>
                      <span>{load.pickup_city}</span>
                      <span style={{ fontSize: "0.8em", color: "var(--text-muted)" }}>
                        {formatCompactWindow(load.pickup_datetime, load.pickup_window_end)}
                      </span>
                    </div>,
                    <div style={{ display: "flex", flexDirection: "column" }}>
                      <span>{load.delivery_city}</span>
                      <span style={{ fontSize: "0.8em", color: "var(--text-muted)" }}>
                        {formatCompactWindow(load.delivery_datetime, load.delivery_window_end)}
                      </span>
                    </div>,
                    load.driver_name || "-",
                    (() => {
                      const theme = getStageColorTheme(load.stage);
                      return (
                        <span style={{
                          background: theme.bg,
                          color: theme.color,
                          border: `1px solid ${theme.border}`,
                          borderRadius: "4px",
                          padding: "0.15rem 0.45rem",
                          fontWeight: 700,
                          fontSize: "0.72rem",
                          textTransform: "uppercase",
                          display: "inline-block"
                        }}>
                          {load.stage}
                        </span>
                      );
                    })(),
                    <div style={{ display: "flex", gap: "0.4rem", alignItems: "center" }}>
                      {renderNotesActionButton(load)}
                      <button type="button" className="text-button" style={{ padding: "0.25rem 0.5rem" }} onClick={() => handleCopySingleLoadDispatch(load)}>
                        Copy
                      </button>
                      <button type="button" className="text-button" style={{ padding: "0.25rem 0.5rem" }} onClick={() => openDashboardLoadDetails(load)}>
                        Manage
                      </button>
                    </div>
                  ])}
                  rowMeta={activeTransitMeta}
                />
              </div>
            </>
          ) : (
            <p className="note">Loading dashboard...</p>
          )}
        </>
      )}

      {dashboardRoleView === "Egress" && (
        <div className="egress-panel">
          <div className="egress-header" style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
            <h3>Egress Monitoring</h3>
            <button type="button" className="action-button" onClick={handleClearEgressStats}>Clear Stats</button>
          </div>
          {isFetchingEgress ? (
            <p className="note">Fetching egress stats...</p>
          ) : egressStats.length === 0 ? (
            <p className="note">No egress data available yet.</p>
          ) : (
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Method</th>
                    <th>Route</th>
                    <th>Count</th>
                    <th>Avg Latency</th>
                    <th>Avg API Payload</th>
                    <th>Total API Egress</th>
                    <th>DB Queries</th>
                    <th>Avg DB Egress</th>
                    <th>Total DB Egress</th>
                  </tr>
                </thead>
                <tbody>
                  {egressStats.map((stat, i) => (
                    <tr key={i}>
                      <td>{stat.method}</td>
                      <td>{stat.path}</td>
                      <td>{stat.requestCount}</td>
                      <td>{stat.requestCount ? `${Math.round(stat.totalDurationMs / stat.requestCount)}ms` : "-"}</td>
                      <td>{formatBytes(stat.avgBytes)}</td>
                      <td>{formatBytes(stat.totalBytes)}</td>
                      <td>{stat.dbQueryCount || 0}</td>
                      <td>{formatBytes(stat.avgDbBytes || 0)}</td>
                      <td>{formatBytes(stat.totalDbBytes || 0)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {activeNotesLoad && (
        <QuickNotesDrawer
          load={activeNotesLoad}
          isOpen={Boolean(activeNotesLoad)}
          onClose={() => setActiveNotesLoad(null)}
          onNoteUpdate={handleDashboardNoteUpdate}
        />
      )}
    </>
  );
}
