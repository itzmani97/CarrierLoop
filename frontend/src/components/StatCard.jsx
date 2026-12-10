import React from "react";

const METRIC_META = {
  // USA Operations
  "going to pickup":   { icon: "🚛", color: "#f59e0b", bg: "rgba(245, 158, 11, 0.08)" },
  "at pickup":         { icon: "📦", color: "#f97316", bg: "rgba(249, 115, 22, 0.08)" },
  "going to delivery": { icon: "🚚", color: "#3b82f6", bg: "rgba(59, 130, 246, 0.08)" },
  "at delivery":       { icon: "📍", color: "#10b981", bg: "rgba(16, 185, 129, 0.08)" },

  // Canada Operations
  "manifest pending":  { icon: "📄", color: "#8b5cf6", bg: "rgba(139, 92, 246, 0.08)" },
  "entry pending":     { icon: "🛃", color: "#ec4899", bg: "rgba(236, 72, 153, 0.08)" },
  "in yard":           { icon: "🏗️", color: "#06b6d4", bg: "rgba(6, 182, 212, 0.08)" },

  // Load Summary
  "total active":      { icon: "📊", color: "#3b82f6", bg: "rgba(59, 130, 246, 0.08)" },
  "booked":            { icon: "🔖", color: "#6366f1", bg: "rgba(99, 102, 241, 0.08)" },
  "delivered today":   { icon: "✅", color: "#10b981", bg: "rgba(16, 185, 129, 0.08)" },
  "billed":            { icon: "💳", color: "#14b8a6", bg: "rgba(20, 184, 166, 0.08)" },

  // Owner Summary
  "total revenue (mtd)":         { icon: "💰", color: "#10b981", bg: "rgba(16, 185, 129, 0.08)" },
  "outstanding invoices":        { icon: "⏳", color: "#f59e0b", bg: "rgba(245, 158, 11, 0.08)" },
  "cash expected (next 7 days)": { icon: "📈", color: "#3b82f6", bg: "rgba(59, 130, 246, 0.08)" },
  "fleet availability":          { icon: "🚛", color: "#14b8a6", bg: "rgba(20, 184, 166, 0.08)" },
  "maintenance due":             { icon: "🔧", color: "#f43f5e", bg: "rgba(244, 63, 94, 0.08)" },

  // Accountant Summary
  "total outstanding ar":      { icon: "💸", color: "#f43f5e", bg: "rgba(244, 63, 94, 0.08)" },
  "total paid ar (mtd)":       { icon: "🎉", color: "#10b981", bg: "rgba(16, 185, 129, 0.08)" },
  "overdue invoices":          { icon: "🚨", color: "#f43f5e", bg: "rgba(244, 63, 94, 0.08)" },
  "pending submission":        { icon: "⏳", color: "#f59e0b", bg: "rgba(245, 158, 11, 0.08)" },
};

export default function StatCard({ title, items }) {
  if (title === "Fleet Overview") {
    // Parse drivers, trucks, trailers available vs assigned
    const groups = {
      Drivers: { assigned: 0, available: 0, icon: "👤", color: "#6366f1" },
      Trucks: { assigned: 0, available: 0, icon: "🚛", color: "#3b82f6" },
      Trailers: { assigned: 0, available: 0, icon: "📦", color: "#14b8a6" }
    };

    (items || []).forEach((item) => {
      const labelLower = item.label.toLowerCase();
      if (labelLower.includes("driver")) {
        if (labelLower.includes("assign")) groups.Drivers.assigned = Number(item.value) || 0;
        else if (labelLower.includes("avail")) groups.Drivers.available = Number(item.value) || 0;
      } else if (labelLower.includes("truck")) {
        if (labelLower.includes("assign")) groups.Trucks.assigned = Number(item.value) || 0;
        else if (labelLower.includes("avail")) groups.Trucks.available = Number(item.value) || 0;
      } else if (labelLower.includes("trailer")) {
        if (labelLower.includes("assign")) groups.Trailers.assigned = Number(item.value) || 0;
        else if (labelLower.includes("avail")) groups.Trailers.available = Number(item.value) || 0;
      }
    });

    return (
      <div className="stat-card fleet-overview-card">
        <p className="stat-card-title">{title}</p>
        <div className="fleet-progress-container">
          {Object.entries(groups).map(([type, data]) => {
            const total = data.assigned + data.available;
            const pct = total > 0 ? Math.round((data.assigned / total) * 100) : 0;
            return (
              <div key={type} className="fleet-progress-item">
                <div className="fleet-progress-header">
                  <span className="fleet-type">
                    <span className="fleet-icon" style={{ background: `${data.color}15`, color: data.color }}>
                      {data.icon}
                    </span>
                    <strong>{type}</strong>
                  </span>
                  <span className="fleet-count">
                    <strong>{data.assigned}</strong> / {total} assigned
                  </span>
                </div>
                <div className="fleet-progress-bar-bg">
                  <div className="fleet-progress-bar-fill" style={{ width: `${pct}%`, background: data.color }} />
                </div>
                <div className="fleet-progress-footer">
                  <span>{data.available} available</span>
                  <span>{pct}% utilization</span>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    );
  }

  return (
    <div className="stat-card">
      <p className="stat-card-title">{title}</p>
      <div className="stat-card-grid">
        {(items || []).map((item, idx) => {
          const labelLower = item.label.toLowerCase();
          const meta = METRIC_META[labelLower] || { icon: "📈", color: "#6366f1", bg: "rgba(99, 102, 241, 0.08)" };
          const isZero = item.value === 0 || item.value === "0" || (typeof item.value === "string" && item.value.trim() === "0");

          return (
            <div key={idx} className={`stat-metric-card ${isZero ? "metric-zero" : "metric-active"}`}>
              <div className="metric-icon-wrap" style={{ backgroundColor: meta.bg, color: meta.color }}>
                {meta.icon}
              </div>
              <div className="metric-details">
                <span className="metric-label">{item.label}</span>
                <span className="metric-value" style={{ color: isZero ? "var(--text-muted, #94a3b8)" : "inherit" }}>
                  {item.value}
                </span>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
