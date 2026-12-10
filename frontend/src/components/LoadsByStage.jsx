import React, { useMemo } from "react";
import "./LoadsByStage.css";

// Only active pipeline stages — no Booked, invoiced, or Cancelled
const STAGE_META = {
  "Going to pickup":  { icon: "🚛", color: "#f59e0b", label: "Going to Pickup" },
  "at pickup":        { icon: "📦", color: "#f97316", label: "At Pickup" },
  "Manifest pending": { icon: "📄", color: "#a78bfa", label: "Manifest Pending" },
  "Entry pending":    { icon: "🛃", color: "#e879f9", label: "Entry Pending" },
  "in yard":          { icon: "🏗️", color: "#22d3ee", label: "In Yard" },
  "Going to delivery":{ icon: "🚚", color: "#34d399", label: "Going to Delivery" },
  "At Delivery":      { icon: "📍", color: "#4ade80", label: "At Delivery" },
  "Delivered":        { icon: "✅", color: "#10b981", label: "Delivered" },
};

const ACTIVE_STAGES = new Set(Object.keys(STAGE_META));
const PIPELINE_ORDER = Object.keys(STAGE_META);

export default function LoadsByStage({ data }) {
  const enriched = useMemo(() => {
    const map = Object.fromEntries((data || []).map((d) => [d.stage, Number(d.count)]));

    return PIPELINE_ORDER
      .map((stage) => ({
        stage,
        count: map[stage] ?? 0,
        meta: STAGE_META[stage],
      }))
      .filter((item) => item.count > 0);
  }, [data]);

  const total = useMemo(() => enriched.reduce((a, b) => a + b.count, 0), [enriched]);

  return (
    <section className="lbs-section panel">
      <div className="lbs-header">
        <h3 className="lbs-title">Active Loads by Stage</h3>
        <span className="lbs-total-badge">{total} active</span>
      </div>

      {enriched.length === 0 ? (
        <p className="lbs-empty">No active loads in pipeline.</p>
      ) : (
        <div className="lbs-grid">
          {enriched.map(({ stage, count, meta }) => (
            <div
              key={stage}
              className="lbs-card"
              style={{ "--stage-color": meta.color }}
            >
              <div className="lbs-card-top">
                <span className="lbs-icon">{meta.icon}</span>
                <span className="lbs-count">{count}</span>
              </div>
              <div className="lbs-label">{meta.label}</div>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
