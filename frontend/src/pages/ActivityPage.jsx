import { useEffect, useState, useTransition } from "react";
import { useAppContext } from "../context/AppContext";
import { apiRequest } from "../api";

export default function ActivityPage() {
  const { token, hasPermission } = useAppContext();
  const [logs, setLogs] = useState([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [pages, setPages] = useState(1);
  const [loading, setLoading] = useState(false);
  const [search, setSearch] = useState("");
  const [expandedLogId, setExpandedLogId] = useState(null);
  const [isPending, startTransition] = useTransition();

  const fetchLogs = async (currentPage = 1, currentSearch = "") => {
    if (!token) return;
    setLoading(true);
    try {
      const data = await apiRequest(
        `/activity?page=${currentPage}&limit=30&search=${encodeURIComponent(currentSearch)}`,
        {},
        token
      );
      if (data) {
        setLogs(data.rows || []);
        setTotal(data.total || 0);
        setPage(data.page || 1);
        setPages(data.pages || 1);
      }
    } catch (err) {
      console.error("Failed to load activity logs:", err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchLogs(1, "");
  }, [token]);

  const handleSearchChange = (e) => {
    const value = e.target.value;
    setSearch(value);
    startTransition(() => {
      fetchLogs(1, value);
    });
  };

  const formatTimeAgo = (dateString) => {
    const date = new Date(dateString);
    const now = new Date();
    const diffMs = now - date;
    const diffMins = Math.floor(diffMs / 60000);
    if (diffMins < 1) return "Just now";
    if (diffMins < 60) return `${diffMins}m ago`;
    const diffHours = Math.floor(diffMins / 60);
    if (diffHours < 24) return `${diffHours}h ago`;
    const diffDays = Math.floor(diffHours / 24);
    if (diffDays === 1) return "Yesterday";
    if (diffDays < 7) return `${diffDays}d ago`;
    return "";
  };

  const formatExactTime = (dateString) => {
    const date = new Date(dateString);
    return date.toLocaleString("en-US", {
      month: "short",
      day: "numeric",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
    });
  };

  const getInitials = (name) => {
    if (!name) return "??";
    return name
      .split(" ")
      .map((n) => n[0])
      .join("")
      .substring(0, 2)
      .toUpperCase();
  };

  const renderDetails = (detailsStr) => {
    if (!detailsStr) return null;
    try {
      const parsed = JSON.parse(detailsStr);
      if (typeof parsed !== "object" || parsed === null) {
        return <pre style={{ margin: 0, fontFamily: "monospace" }}>{detailsStr}</pre>;
      }

      const hasMeta = parsed.ip || parsed.device || parsed.old_value !== undefined || parsed.new_value !== undefined;
      if (!hasMeta) {
        return <pre style={{ margin: 0, fontFamily: "monospace" }}>{JSON.stringify(parsed, null, 2)}</pre>;
      }

      return (
        <div style={{ display: "flex", flexDirection: "column", gap: "0.5rem", fontSize: "0.78rem" }}>
          {(parsed.ip || parsed.device) && (
            <div style={{ display: "flex", gap: "1rem", color: "var(--ink-muted)", borderBottom: "1px solid var(--line-strong)", paddingBottom: "0.4rem" }}>
              {parsed.ip && <div><strong>IP:</strong> {parsed.ip}</div>}
              {parsed.device && <div style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", maxWidth: "450px" }}><strong>Device:</strong> {parsed.device}</div>}
            </div>
          )}
          {parsed.old_value !== undefined && (
            <div>
              <strong style={{ color: "#ef4444" }}>Old Value:</strong>
              <pre style={{
                marginTop: "0.2rem",
                padding: "0.4rem",
                background: "#27272a",
                color: "#f4f4f5",
                borderRadius: "var(--radius-md)",
                overflowX: "auto",
                fontFamily: "monospace",
                whiteSpace: "pre-wrap"
              }}>
                {typeof parsed.old_value === "object" ? JSON.stringify(parsed.old_value, null, 2) : String(parsed.old_value)}
              </pre>
            </div>
          )}
          {parsed.new_value !== undefined && (
            <div>
              <strong style={{ color: "#22c55e" }}>New Value:</strong>
              <pre style={{
                marginTop: "0.2rem",
                padding: "0.4rem",
                background: "#27272a",
                color: "#f4f4f5",
                borderRadius: "var(--radius-md)",
                overflowX: "auto",
                fontFamily: "monospace",
                whiteSpace: "pre-wrap"
              }}>
                {typeof parsed.new_value === "object" ? JSON.stringify(parsed.new_value, null, 2) : String(parsed.new_value)}
              </pre>
            </div>
          )}
          {Object.keys(parsed).filter(k => !["ip", "device", "old_value", "new_value"].includes(k)).map(k => (
            <div key={k} style={{ marginTop: "0.2rem" }}>
              <strong>{k}:</strong> {typeof parsed[k] === "object" ? JSON.stringify(parsed[k]) : String(parsed[k])}
            </div>
          ))}
        </div>
      );
    } catch (e) {
      return <pre style={{ margin: 0, fontFamily: "monospace" }}>{detailsStr}</pre>;
    }
  };

  // Timeline Badge color helper based on entity_type
  const getBadgeStyle = (entityType) => {
    const base = {
      display: "inline-block",
      padding: "0.15rem 0.45rem",
      borderRadius: "var(--radius-md)",
      fontSize: "0.72rem",
      fontWeight: 700,
      textTransform: "uppercase",
      letterSpacing: "0.03em",
      marginLeft: "0.5rem"
    };

    switch (entityType) {
      case "load":
        return { ...base, background: "var(--clr-primary-soft, #f0f4ff)", color: "var(--clr-primary, #0e52b9)" };
      case "payment":
      case "vendor_payment":
        return { ...base, background: "#e1f5fe", color: "#0288d1" };
      case "payable":
        return { ...base, background: "#ffebee", color: "#c62828" };
      case "user":
      case "role":
        return { ...base, background: "#ede7f6", color: "#5e35b1" };
      default:
        return { ...base, background: "#f5f5f5", color: "#616161" };
    }
  };

  if (!hasPermission("activity.view")) {
    return <p className="note" style={{ padding: "2rem" }}>You do not have permission to view Activity Logs.</p>;
  }

  return (
    <div style={{ maxWidth: "900px", margin: "0 auto", padding: "1rem" }}>
      {/* Search Header */}
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "1.5rem", gap: "1rem", flexWrap: "wrap" }}>
        <h3 style={{ margin: 0, fontSize: "1.1rem", fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.05em" }}>
          System Audit Trail & Activity Log
        </h3>
        <div style={{ display: "flex", gap: "0.5rem", alignItems: "center" }}>
          <input
            type="text"
            placeholder="Search by user, action, type..."
            value={search}
            onChange={handleSearchChange}
            style={{
              padding: "0.4rem 0.8rem",
              borderRadius: "var(--radius-md)",
              border: "1px solid var(--line-strong)",
              background: "var(--panel)",
              color: "var(--ink)",
              fontSize: "0.85rem",
              width: "250px"
            }}
          />
          {loading && <span style={{ fontSize: "0.8rem", color: "var(--ink-muted)" }}>Loading...</span>}
        </div>
      </div>

      {/* KPI Stats summary */}
      <div className="kpi-grid" style={{ gridTemplateColumns: "1fr 1fr", gap: "1rem", marginBottom: "1.5rem" }}>
        <div className="stat-card" style={{ padding: "0.75rem 1rem" }}>
          <div className="stat-header" style={{ fontSize: "0.75rem", color: "var(--ink-muted)", textTransform: "uppercase" }}>Total Events Tracked</div>
          <div className="stat-content" style={{ fontSize: "1.4rem", fontWeight: 800, color: "var(--ink)" }}>{total}</div>
        </div>
        <div className="stat-card" style={{ padding: "0.75rem 1rem" }}>
          <div className="stat-header" style={{ fontSize: "0.75rem", color: "var(--ink-muted)", textTransform: "uppercase" }}>Logging Status</div>
          <div className="stat-content" style={{ fontSize: "0.9rem", fontWeight: 700, color: "var(--clr-green, #16a34a)", display: "flex", alignItems: "center", gap: "0.3rem", marginTop: "0.4rem" }}>
            <span style={{ display: "inline-block", width: 8, height: 8, borderRadius: "50%", background: "var(--clr-green, #16a34a)" }}></span>
            Active & Recording
          </div>
        </div>
      </div>

      {/* Timeline Component */}
      <div style={{ position: "relative", paddingLeft: "2.2rem", marginTop: "1rem" }}>
        {/* Vertical Line */}
        <div style={{
          position: "absolute",
          top: 8,
          bottom: 8,
          left: "0.85rem",
          width: "2px",
          background: "var(--line, #d0cfca)"
        }}></div>

        {logs.map((log) => {
          const initials = getInitials(log.user_name);
          const isExpanded = expandedLogId === log.id;

          return (
            <div key={log.id} style={{ position: "relative", marginBottom: "1.5rem" }}>
              {/* Avatar Circle on line */}
              <div style={{
                position: "absolute",
                left: "-2.2rem",
                top: "2px",
                width: "1.8rem",
                height: "1.8rem",
                borderRadius: "50%",
                background: "var(--panel, #f3f2ee)",
                border: "2px solid var(--line-strong, #d0cfca)",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                fontWeight: 700,
                fontSize: "0.7rem",
                color: "var(--ink, #000)",
                zIndex: 2
              }}>
                {initials}
              </div>

              {/* Box Panel */}
              <div className="panel" style={{ padding: "0.6rem 0.8rem", border: "1px solid var(--line)", background: "var(--panel)" }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: "1rem" }}>
                  <div>
                    <span style={{ fontWeight: 700, color: "var(--ink)", marginRight: "0.4rem" }}>
                      {log.user_name}
                    </span>
                    <span style={{ color: "var(--ink-dim, #1a1a1a)" }}>
                      {log.action}
                    </span>
                    {log.entity_type && (
                      <span style={getBadgeStyle(log.entity_type)}>
                        {log.entity_type}
                      </span>
                    )}
                  </div>
                  <span style={{ fontSize: "0.75rem", color: "var(--ink-muted)", whiteSpace: "nowrap" }}>
                    {formatExactTime(log.created_at)}
                    {formatTimeAgo(log.created_at) ? ` (${formatTimeAgo(log.created_at)})` : ""}
                  </span>
                </div>

                {/* Details toggle */}
                {log.details && (
                  <div style={{ marginTop: "0.4rem" }}>
                    <button
                      onClick={() => setExpandedLogId(isExpanded ? null : log.id)}
                      style={{
                        background: "none",
                        border: "none",
                        padding: 0,
                        color: "var(--clr-primary, #0e52b9)",
                        fontSize: "0.75rem",
                        fontWeight: 600,
                        cursor: "pointer",
                        display: "flex",
                        alignItems: "center",
                        gap: "0.2rem"
                      }}
                    >
                      {isExpanded ? "▼ Hide Details" : "▶ Show Details"}
                    </button>
                    {isExpanded && (
                      <div style={{
                        marginTop: "0.5rem",
                        padding: "0.5rem",
                        background: "#18181b",
                        color: "#a1a1aa",
                        borderRadius: "var(--radius-md)",
                        overflowX: "auto",
                        maxHeight: "250px"
                      }}>
                        {renderDetails(log.details)}
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>
          );
        })}

        {logs.length === 0 && !loading && (
          <div style={{ textAlign: "center", padding: "3rem 1rem", color: "var(--ink-muted)" }}>
            No activity records found matching your filters.
          </div>
        )}
      </div>

      {/* Pagination controls */}
      {pages > 1 && (
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginTop: "1.5rem" }}>
          <button
            onClick={() => { const p = Math.max(1, page - 1); fetchLogs(p, search); }}
            disabled={page === 1}
            className="action-button"
            style={{ padding: "0.3rem 0.8rem", fontSize: "0.8rem" }}
          >
            ← Previous
          </button>
          <span style={{ fontSize: "0.8rem", color: "var(--ink-muted)" }}>
            Page {page} of {pages}
          </span>
          <button
            onClick={() => { const p = Math.min(pages, page + 1); fetchLogs(p, search); }}
            disabled={page === pages}
            className="action-button"
            style={{ padding: "0.3rem 0.8rem", fontSize: "0.8rem" }}
          >
            Next →
          </button>
        </div>
      )}
    </div>
  );
}
