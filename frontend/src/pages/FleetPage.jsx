import { useEffect, useState, useMemo } from "react";
import { useAppContext, truckTypes, truckTrailerStatuses, driverStatuses, driverPayTypes } from "../context/AppContext";

const fleetTabs = [
  { key: "drivers", label: "Drivers", icon: "👤" },
  { key: "trucks", label: "Trucks", icon: "🚛" },
  { key: "trailers", label: "Trailers", icon: "📦" }
];

const statusColors = {
  available: "#10b981",
  assigned: "#3b82f6",
  maintenance: "#f59e0b",
  in_transit: "#8b5cf6",
  idle: "#6b7280",
  off_duty: "#ef4444",
  resigned: "#94a3b8",
  left_company: "#64748b",
  terminated: "#e11d48"
};

function StatusBadge({ status }) {
  const color = statusColors[status] || "#6b7280";
  return (
    <span style={{
      display: "inline-flex", alignItems: "center", gap: "0.3rem",
      padding: "0.2rem 0.6rem", borderRadius: "999px", fontSize: "0.75rem",
      fontWeight: 600, background: `${color}18`, color, border: `1px solid ${color}30`,
      textTransform: "capitalize"
    }}>
      <span style={{ width: 6, height: 6, borderRadius: "50%", background: color }} />
      {status?.replace(/_/g, " ")}
    </span>
  );
}

function formatShortDate(dateVal) {
  if (!dateVal) return null;
  const d = new Date(dateVal);
  if (isNaN(d.getTime())) return null;
  return `${d.getUTCMonth() + 1}/${d.getUTCDate()}/${d.getUTCFullYear()}`;
}

function getComplianceItems(item) {
  if (!item) return [];
  const fields = [
    { key: "annual_inspection_expiry", label: "Safety" },
    { key: "registration_expiry", label: "Registration" },
    { key: "insurance_expiry", label: "Insurance" },
    { key: "service_due_date", label: "Service Due" },
    { key: "license_expiry", label: "License" }
  ];

  const now = new Date();
  now.setHours(0, 0, 0, 0);

  const results = [];
  for (const f of fields) {
    const val = item[f.key];
    if (val) {
      const dt = new Date(val);
      if (!isNaN(dt.getTime())) {
        dt.setHours(0, 0, 0, 0);
        const diffDays = Math.ceil((dt - now) / (1000 * 60 * 60 * 24));
        results.push({
          key: f.key,
          label: f.label,
          date: val,
          formatted: formatShortDate(val),
          diffDays,
          isExpired: diffDays < 0,
          isDueSoon: diffDays >= 0 && diffDays <= 30
        });
      }
    }
  }

  results.sort((a, b) => a.diffDays - b.diffDays);
  return results;
}

function getPrimaryComplianceBadge(complianceItems) {
  if (!complianceItems || complianceItems.length === 0) return null;
  const mostUrgent = complianceItems[0];
  if (mostUrgent.isExpired) {
    return {
      status: "expired",
      label: `🚨 ${mostUrgent.label} Expired (${Math.abs(mostUrgent.diffDays)}d ago)`,
      color: "#ef4444",
      bg: "#fef2f2",
      border: "#fecaca"
    };
  }
  if (mostUrgent.isDueSoon) {
    return {
      status: "due_soon",
      label: `⚠️ ${mostUrgent.label} Due in ${mostUrgent.diffDays}d`,
      color: "#d97706",
      bg: "#fffbeb",
      border: "#fde68a"
    };
  }
  return {
    status: "good",
    label: `🛡️ ${mostUrgent.label}: ${mostUrgent.formatted}`,
    color: "#059669",
    bg: "#ecfdf5",
    border: "#a7f3d0"
  };
}

function DriverCard({ driver, assignment, onClick, onCopy }) {
  const complianceItems = getComplianceItems(driver);
  const primaryBadge = getPrimaryComplianceBadge(complianceItems);
  const isInactive = ["resigned", "left_company", "terminated"].includes(driver.status) || ["resigned", "left_company", "terminated"].includes(driver.effective_status);

  return (
    <div onClick={onClick} style={{
      background: "var(--panel)", border: "1px solid var(--border)", borderRadius: "10px",
      borderLeft: isInactive ? "4px solid #94a3b8" : "1px solid var(--border)",
      opacity: isInactive ? 0.78 : 1,
      padding: "1rem 1.2rem", cursor: "pointer", transition: "all 0.15s ease",
      display: "grid", gridTemplateColumns: "1fr auto", gap: "0.5rem",
      boxShadow: "0 1px 3px rgba(0,0,0,0.04)"
    }}
      onMouseEnter={(e) => { e.currentTarget.style.borderColor = "var(--primary)"; e.currentTarget.style.boxShadow = "0 4px 12px rgba(79,70,229,0.1)"; }}
      onMouseLeave={(e) => { e.currentTarget.style.borderColor = isInactive ? "#94a3b8" : "var(--border)"; e.currentTarget.style.boxShadow = "0 1px 3px rgba(0,0,0,0.04)"; }}
    >
      <div>
        <div style={{ display: "flex", alignItems: "center", gap: "0.5rem", marginBottom: "0.3rem", flexWrap: "wrap" }}>
          <span style={{ fontSize: "1.1rem", fontWeight: 700, color: "var(--ink)" }}>{driver.full_name}</span>
          <StatusBadge status={driver.effective_status || driver.status} />
          {primaryBadge && (
            <span style={{
              fontSize: "0.72rem", fontWeight: 700, padding: "0.15rem 0.5rem",
              borderRadius: "999px", background: primaryBadge.bg, color: primaryBadge.color,
              border: `1px solid ${primaryBadge.border}`, display: "inline-flex", alignItems: "center"
            }}>
              {primaryBadge.label}
            </span>
          )}
        </div>
        <div style={{ fontSize: "0.82rem", color: "var(--ink-muted)", display: "flex", gap: "1rem", flexWrap: "wrap" }}>
          {driver.phone && <span>📞 {driver.phone}</span>}
          {driver.email && <span>✉️ {driver.email}</span>}
          {driver.tracker_id && <span>📡 {driver.tracker_id}</span>}
          {driver.pay_type && (
            <span>💰 {driver.pay_type === "per_mile" ? `$${driver.pay_value}/mi` : driver.pay_type === "percentage" ? `${driver.pay_value}%` : `$${driver.pay_value}`}</span>
          )}
        </div>
        <div style={{ fontSize: "0.78rem", color: "var(--ink-muted)", marginTop: "0.25rem", display: "flex", gap: "1rem", flexWrap: "wrap" }}>
          {assignment.truck && <span>🚛 {assignment.truck}</span>}
          {assignment.trailer && <span>📦 {assignment.trailer}</span>}
          {driver.corporation_name && <span>🏢 {driver.corporation_name}</span>}
          {driver.license_expiry && <span>🪪 Lic Exp: {formatShortDate(driver.license_expiry)}</span>}
        </div>
      </div>
      <div style={{ display: "flex", flexDirection: "column", alignItems: "flex-end", gap: "0.3rem" }}>
        <button type="button" onClick={(e) => { e.stopPropagation(); onCopy(driver); }} style={{ background: "none", border: "none", cursor: "pointer", fontSize: "1rem" }} title="Copy info">📋</button>
        <span style={{ fontSize: "0.75rem", color: "var(--ink-muted)" }}>→</span>
      </div>
    </div>
  );
}

function TruckCard({ truck, onClick }) {
  const complianceItems = getComplianceItems(truck);
  const primaryBadge = getPrimaryComplianceBadge(complianceItems);
  const isMaintenance = truck.status === "maintenance" || truck.effective_status === "maintenance";

  return (
    <div onClick={onClick} style={{
      background: "var(--panel)", border: "1px solid var(--border)", borderRadius: "10px",
      borderLeft: isMaintenance ? "4px solid #f59e0b" : "1px solid var(--border)",
      opacity: isMaintenance ? 0.82 : 1,
      padding: "1rem 1.2rem", cursor: "pointer", transition: "all 0.15s ease",
      display: "grid", gridTemplateColumns: "1fr auto", gap: "0.5rem",
      boxShadow: "0 1px 3px rgba(0,0,0,0.04)"
    }}
      onMouseEnter={(e) => { e.currentTarget.style.borderColor = "var(--primary)"; e.currentTarget.style.boxShadow = "0 4px 12px rgba(79,70,229,0.1)"; }}
      onMouseLeave={(e) => { e.currentTarget.style.borderColor = isMaintenance ? "#f59e0b" : "var(--border)"; e.currentTarget.style.boxShadow = "0 1px 3px rgba(0,0,0,0.04)"; }}
    >
      <div>
        <div style={{ display: "flex", alignItems: "center", gap: "0.5rem", marginBottom: "0.3rem", flexWrap: "wrap" }}>
          <span style={{ fontSize: "1.1rem", fontWeight: 700, color: "var(--ink)" }}>{truck.unit_number}</span>
          <StatusBadge status={truck.effective_status || truck.status} />
          {primaryBadge && (
            <span style={{
              fontSize: "0.72rem", fontWeight: 700, padding: "0.15rem 0.5rem",
              borderRadius: "999px", background: primaryBadge.bg, color: primaryBadge.color,
              border: `1px solid ${primaryBadge.border}`, display: "inline-flex", alignItems: "center"
            }}>
              {primaryBadge.label}
            </span>
          )}
        </div>
        <div style={{ fontSize: "0.82rem", color: "var(--ink-muted)", display: "flex", gap: "1rem", flexWrap: "wrap" }}>
          {truck.truck_type && <span>🏷️ {truck.truck_type.replace(/_/g, " ")}</span>}
          {truck.plate && <span>🔢 {truck.plate}</span>}
          {truck.tag_number && <span>🔖 Tag: {truck.tag_number}</span>}
          {truck.vin && <span style={{ fontFamily: "monospace", fontSize: "0.75rem" }}>VIN: {truck.vin}</span>}
        </div>
        {/* Important compliance dates row */}
        {complianceItems.length > 0 && (
          <div style={{ fontSize: "0.76rem", color: "var(--ink-muted)", marginTop: "0.35rem", display: "flex", gap: "0.8rem", flexWrap: "wrap", borderTop: "1px dashed var(--border)", paddingTop: "0.35rem" }}>
            {complianceItems.map((ci) => (
              <span key={ci.key} style={{ color: ci.isExpired ? "#dc2626" : ci.isDueSoon ? "#d97706" : "var(--ink-muted)", fontWeight: ci.isExpired || ci.isDueSoon ? 600 : 400 }}>
                {ci.label}: {ci.formatted}
              </span>
            ))}
          </div>
        )}
      </div>
      <span style={{ fontSize: "0.75rem", color: "var(--ink-muted)", alignSelf: "center" }}>→</span>
    </div>
  );
}

function TrailerCard({ trailer, onClick }) {
  const complianceItems = getComplianceItems(trailer);
  const primaryBadge = getPrimaryComplianceBadge(complianceItems);
  const isMaintenance = trailer.status === "maintenance" || trailer.effective_status === "maintenance";

  return (
    <div onClick={onClick} style={{
      background: "var(--panel)", border: "1px solid var(--border)", borderRadius: "10px",
      borderLeft: isMaintenance ? "4px solid #f59e0b" : "1px solid var(--border)",
      opacity: isMaintenance ? 0.82 : 1,
      padding: "1rem 1.2rem", cursor: "pointer", transition: "all 0.15s ease",
      display: "grid", gridTemplateColumns: "1fr auto", gap: "0.5rem",
      boxShadow: "0 1px 3px rgba(0,0,0,0.04)"
    }}
      onMouseEnter={(e) => { e.currentTarget.style.borderColor = "var(--primary)"; e.currentTarget.style.boxShadow = "0 4px 12px rgba(79,70,229,0.1)"; }}
      onMouseLeave={(e) => { e.currentTarget.style.borderColor = isMaintenance ? "#f59e0b" : "var(--border)"; e.currentTarget.style.boxShadow = "0 1px 3px rgba(0,0,0,0.04)"; }}
    >
      <div>
        <div style={{ display: "flex", alignItems: "center", gap: "0.5rem", marginBottom: "0.3rem", flexWrap: "wrap" }}>
          <span style={{ fontSize: "1.1rem", fontWeight: 700, color: "var(--ink)" }}>{trailer.trailer_number}</span>
          <StatusBadge status={trailer.effective_status || trailer.status} />
          {trailer.trailer_year && <span style={{ fontSize: "0.8rem", color: "var(--ink-muted)" }}>({trailer.trailer_year})</span>}
          {primaryBadge && (
            <span style={{
              fontSize: "0.72rem", fontWeight: 700, padding: "0.15rem 0.5rem",
              borderRadius: "999px", background: primaryBadge.bg, color: primaryBadge.color,
              border: `1px solid ${primaryBadge.border}`, display: "inline-flex", alignItems: "center"
            }}>
              {primaryBadge.label}
            </span>
          )}
        </div>
        <div style={{ fontSize: "0.82rem", color: "var(--ink-muted)", display: "flex", gap: "1rem", flexWrap: "wrap" }}>
          {trailer.plate && <span>🔢 {trailer.plate}</span>}
          {trailer.vin && <span style={{ fontFamily: "monospace", fontSize: "0.75rem" }}>VIN: {trailer.vin}</span>}
          {trailer.last_known_location && <span>📍 {trailer.last_known_location}</span>}
        </div>
        {/* Important compliance dates row */}
        {complianceItems.length > 0 && (
          <div style={{ fontSize: "0.76rem", color: "var(--ink-muted)", marginTop: "0.35rem", display: "flex", gap: "0.8rem", flexWrap: "wrap", borderTop: "1px dashed var(--border)", paddingTop: "0.35rem" }}>
            {complianceItems.map((ci) => (
              <span key={ci.key} style={{ color: ci.isExpired ? "#dc2626" : ci.isDueSoon ? "#d97706" : "var(--ink-muted)", fontWeight: ci.isExpired || ci.isDueSoon ? 600 : 400 }}>
                {ci.label}: {ci.formatted}
              </span>
            ))}
          </div>
        )}
      </div>
      <span style={{ fontSize: "0.75rem", color: "var(--ink-muted)", alignSelf: "center" }}>→</span>
    </div>
  );
}

function ProfileDrawer({ item, entityType, onClose, onSave, onDelete, canManage, canDelete, fleet }) {
  const [draft, setDraft] = useState({ ...item });
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setDraft({ ...item });
  }, [item]);

  const handleChange = (field, value) => setDraft((s) => ({ ...s, [field]: value }));

  const handleSave = async () => {
    setSaving(true);
    try { await onSave(draft); } finally { setSaving(false); }
  };

  const fieldStyle = { display: "grid", gap: "0.3rem" };
  const labelStyle = { fontSize: "0.78rem", fontWeight: 600, color: "var(--ink-muted)", textTransform: "uppercase", letterSpacing: "0.04em" };
  const inputStyle = { padding: "0.5rem 0.7rem", border: "1px solid var(--border)", borderRadius: "var(--radius-md)", background: "var(--panel)", fontSize: "0.88rem" };

  const renderField = (label, field, type = "text", options = null) => {
    let rawValue = draft[field] ?? "";
    if (type === "date" && rawValue) {
      if (typeof rawValue === "string") {
        rawValue = rawValue.substring(0, 10);
      } else if (rawValue instanceof Date) {
        rawValue = rawValue.toISOString().substring(0, 10);
      }
    }

    return (
      <div style={fieldStyle}>
        <label style={labelStyle}>{label}</label>
        {options ? (
          <select value={draft[field] || ""} onChange={(e) => handleChange(field, e.target.value)} style={inputStyle}>
            {options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
          </select>
        ) : (
          <input
            type={type}
            value={rawValue}
            onChange={(e) => handleChange(field, e.target.value)}
            style={inputStyle}
          />
        )}
      </div>
    );
  };

  return (
    <div style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,0.3)", zIndex: 1000, display: "flex", justifyContent: "flex-end" }} onClick={onClose}>
      <div onClick={(e) => e.stopPropagation()} style={{
        width: "min(600px, 95%)", height: "100vh", background: "var(--bg)", borderLeft: "1px solid var(--border)",
        overflowY: "auto", padding: "1.5rem", boxShadow: "-4px 0 20px rgba(0,0,0,0.1)"
      }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "1.5rem" }}>
          <h2 style={{ margin: 0, fontSize: "1.2rem", color: "var(--ink)" }}>
            {entityType === "drivers" ? "👤" : entityType === "trucks" ? "🚛" : "📦"} {item.full_name || item.unit_number || item.trailer_number}
          </h2>
          <div style={{ display: "flex", gap: "0.5rem" }}>
            {canManage && (
              <button onClick={handleSave} disabled={saving} style={{
                background: "linear-gradient(180deg, #5b52ed 0%, #4338ca 100%)", color: "#fff", border: "none",
                borderRadius: "var(--radius-md)", padding: "0.5rem 1rem", cursor: "pointer", fontWeight: 600, fontSize: "0.85rem"
              }}>{saving ? "Saving..." : "Save Changes"}</button>
            )}
            <button onClick={onClose} style={{
              background: "var(--panel)", color: "var(--ink)", border: "1px solid var(--border)",
              borderRadius: "var(--radius-md)", padding: "0.5rem 0.8rem", cursor: "pointer", fontWeight: 600, fontSize: "0.85rem"
            }}>Close</button>
          </div>
        </div>

        {entityType === "drivers" && (
          <>
            <section style={{ marginBottom: "1.5rem" }}>
              <h3 style={{ fontSize: "0.9rem", color: "var(--primary)", marginBottom: "0.75rem", textTransform: "uppercase", letterSpacing: "0.05em" }}>Personal Information</h3>
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "0.75rem" }}>
                {renderField("Full Name", "full_name")}
                {renderField("Email", "email", "email")}
                {renderField("Phone", "phone", "tel")}
                {renderField("Date of Birth", "date_of_birth", "date")}
                {renderField("Address", "address")}
              </div>
            </section>
            <section style={{ marginBottom: "1.5rem" }}>
              <h3 style={{ fontSize: "0.9rem", color: "var(--primary)", marginBottom: "0.75rem", textTransform: "uppercase", letterSpacing: "0.05em" }}>License & Employment</h3>
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "0.75rem" }}>
                {renderField("Driver's License #", "drivers_license")}
                {renderField("License Expiry", "license_expiry", "date")}
                {renderField("Joining Date", "joining_date", "date")}
                {renderField("Status", "status", null, driverStatuses.map((s) => ({ value: s, label: s.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase()) })))}
              </div>
            </section>
            <section style={{ marginBottom: "1.5rem" }}>
              <h3 style={{ fontSize: "0.9rem", color: "var(--primary)", marginBottom: "0.75rem", textTransform: "uppercase", letterSpacing: "0.05em" }}>Corporation</h3>
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "0.75rem" }}>
                {renderField("Corporation Name", "corporation_name")}
                {renderField("Corporation Number", "corporation_number")}
              </div>
            </section>
            <section style={{ marginBottom: "1.5rem" }}>
              <h3 style={{ fontSize: "0.9rem", color: "var(--primary)", marginBottom: "0.75rem", textTransform: "uppercase", letterSpacing: "0.05em" }}>Pay & Assignment</h3>
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "0.75rem" }}>
                {renderField("Pay Type", "pay_type", null, driverPayTypes.map((t) => ({ value: t, label: t.replace(/_/g, " ") })))}
                {renderField("Pay Rate", "pay_value", "number")}
                {renderField("Empty Pay Rate ($/mi)", "empty_pay_rate", "number")}
                {renderField("Traccar Tracker ID", "tracker_id")}
                {renderField("Default Truck", "default_truck_id", null, [
                  { value: "", label: "No default" },
                  ...(fleet.trucks || []).map((t) => ({ value: t.id, label: t.unit_number }))
                ])}
              </div>
            </section>
          </>
        )}

        {entityType === "trucks" && (
          <>
            <section style={{ marginBottom: "1.5rem" }}>
              <h3 style={{ fontSize: "0.9rem", color: "var(--primary)", marginBottom: "0.75rem", textTransform: "uppercase", letterSpacing: "0.05em" }}>Truck Details</h3>
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "0.75rem" }}>
                {renderField("Unit Number", "unit_number")}
                {renderField("VIN", "vin")}
                {renderField("Plate", "plate")}
                {renderField("Tag Number", "tag_number")}
                {renderField("Type", "truck_type", null, truckTypes.map((t) => ({ value: t, label: t.replace(/_/g, " ") })))}
                {renderField("Status", "status", null, truckTrailerStatuses.map((s) => ({ value: s, label: s.replace(/_/g, " ") })))}
              </div>
            </section>
            <section style={{ marginBottom: "1.5rem" }}>
              <h3 style={{ fontSize: "0.9rem", color: "var(--primary)", marginBottom: "0.75rem", textTransform: "uppercase", letterSpacing: "0.05em" }}>Compliance & Important Dates</h3>
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "0.75rem" }}>
                {renderField("Annual Safety Expiry", "annual_inspection_expiry", "date")}
                {renderField("Registration Expiry", "registration_expiry", "date")}
                {renderField("Insurance Expiry", "insurance_expiry", "date")}
                {renderField("Next Service / PM Due", "service_due_date", "date")}
              </div>
            </section>
          </>
        )}

        {entityType === "trailers" && (
          <>
            <section style={{ marginBottom: "1.5rem" }}>
              <h3 style={{ fontSize: "0.9rem", color: "var(--primary)", marginBottom: "0.75rem", textTransform: "uppercase", letterSpacing: "0.05em" }}>Trailer Details</h3>
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "0.75rem" }}>
                {renderField("Trailer Number", "trailer_number")}
                {renderField("VIN", "vin")}
                {renderField("Plate", "plate")}
                {renderField("Year", "trailer_year", "number")}
                {renderField("Status", "status", null, truckTrailerStatuses.map((s) => ({ value: s, label: s.replace(/_/g, " ") })))}
              </div>
            </section>
            <section style={{ marginBottom: "1.5rem" }}>
              <h3 style={{ fontSize: "0.9rem", color: "var(--primary)", marginBottom: "0.75rem", textTransform: "uppercase", letterSpacing: "0.05em" }}>Compliance & Important Dates</h3>
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "0.75rem" }}>
                {renderField("Annual Safety Expiry", "annual_inspection_expiry", "date")}
                {renderField("Registration Expiry", "registration_expiry", "date")}
                {renderField("Insurance Expiry", "insurance_expiry", "date")}
                {renderField("Next Service / PM Due", "service_due_date", "date")}
              </div>
            </section>
            {item.last_known_location && (
              <section style={{ marginBottom: "1.5rem" }}>
                <h3 style={{ fontSize: "0.9rem", color: "var(--primary)", marginBottom: "0.75rem", textTransform: "uppercase", letterSpacing: "0.05em" }}>Tracking</h3>
                <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "0.75rem" }}>
                  {renderField("Last Known Location", "last_known_location")}
                  {renderField("Event Source", "event_source")}
                </div>
              </section>
            )}
          </>
        )}

        {(canManage || canDelete) && (
          <div style={{ marginTop: "2rem", paddingTop: "1rem", borderTop: "1px solid var(--border)", display: "flex", justifyContent: "space-between", alignItems: "center" }}>
            {canManage ? (
              <button onClick={handleSave} disabled={saving} style={{
                background: "linear-gradient(180deg, #5b52ed 0%, #4338ca 100%)", color: "#fff", border: "none",
                borderRadius: "var(--radius-md)", padding: "0.6rem 1.5rem", cursor: "pointer", fontWeight: 600, fontSize: "0.85rem"
              }}>{saving ? "Saving..." : "Save Changes"}</button>
            ) : <div />}
            
            {canDelete && (
              <button onClick={() => onDelete(item)} style={{
                background: "none", color: "var(--red)", border: "1px solid var(--red)",
                borderRadius: "var(--radius-md)", padding: "0.6rem 1.2rem", cursor: "pointer", fontWeight: 600, fontSize: "0.85rem"
              }}>Delete {entityType === "drivers" ? "Driver" : entityType === "trucks" ? "Truck" : "Trailer"}</button>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

function QuickAddForm({ entityType, onSubmit, fleet }) {
  const getInitialForm = () => {
    if (entityType === "drivers") return { full_name: "", phone: "", email: "", status: "available", default_truck_id: "", pay_type: "per_mile", pay_value: "0.65", tracker_id: "" };
    if (entityType === "trucks") return { unit_number: "", vin: "", plate: "", tag_number: "", truck_type: "cross_border", status: "available" };
    return { trailer_number: "", vin: "", plate: "", trailer_year: "", status: "available" };
  };

  const [form, setForm] = useState(getInitialForm);
  const [expanded, setExpanded] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    const payload = { ...form };
    if (entityType === "drivers") {
      payload.pay_value = payload.pay_value !== undefined && payload.pay_value !== "" ? Number(payload.pay_value) : 0.65;
      payload.phone = payload.phone?.trim() || "";
      payload.email = payload.email?.trim() || null;
    }
    if (entityType === "trailers") {
      payload.trailer_year = payload.trailer_year ? Number(payload.trailer_year) : null;
    }
    setSubmitting(true);
    try {
      await onSubmit(payload);
      setForm(getInitialForm());
      setExpanded(false);
    } catch (err) {
      // Error handled and shown via context
    } finally {
      setSubmitting(false);
    }
  };

  const inputStyle = { padding: "0.45rem 0.65rem", border: "1px solid var(--border)", borderRadius: "var(--radius-md)", background: "var(--panel)", fontSize: "0.84rem" };
  const btnStyle = { background: "linear-gradient(180deg, #5b52ed 0%, #4338ca 100%)", color: "#fff", border: "none", borderRadius: "var(--radius-md)", padding: "0.45rem 1rem", cursor: "pointer", fontWeight: 600, fontSize: "0.84rem" };

  if (!expanded) {
    return (
      <button onClick={() => setExpanded(true)} style={{ ...btnStyle, marginTop: "0.75rem" }}>
        + Add {entityType === "drivers" ? "Driver" : entityType === "trucks" ? "Truck" : "Trailer"}
      </button>
    );
  }

  return (
    <form onSubmit={handleSubmit} style={{ marginTop: "0.75rem", padding: "1rem", background: "var(--panel)", border: "1px solid var(--border)", borderRadius: "10px", display: "flex", flexDirection: "column", gap: "0.6rem" }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
        <strong style={{ fontSize: "0.85rem" }}>Add New {entityType === "drivers" ? "Driver" : entityType === "trucks" ? "Truck" : "Trailer"}</strong>
        <button type="button" onClick={() => setExpanded(false)} style={{ background: "none", border: "none", cursor: "pointer", color: "var(--ink-muted)" }}>✕</button>
      </div>
      {entityType === "drivers" && (
        <div style={{ display: "grid", gridTemplateColumns: "repeat(4, 1fr)", gap: "0.5rem" }}>
          <input required placeholder="Full Name" value={form.full_name} onChange={(e) => setForm((s) => ({ ...s, full_name: e.target.value }))} style={inputStyle} />
          <input required placeholder="Phone" value={form.phone} onChange={(e) => setForm((s) => ({ ...s, phone: e.target.value }))} style={inputStyle} />
          <input placeholder="Email" value={form.email} onChange={(e) => setForm((s) => ({ ...s, email: e.target.value }))} style={inputStyle} />
          <select value={form.pay_type} onChange={(e) => setForm((s) => ({ ...s, pay_type: e.target.value }))} style={inputStyle}>
            {driverPayTypes.map((t) => <option key={t} value={t}>{t.replace(/_/g, " ")}</option>)}
          </select>
        </div>
      )}
      {entityType === "trucks" && (
        <div style={{ display: "grid", gridTemplateColumns: "repeat(5, 1fr)", gap: "0.5rem" }}>
          <input required placeholder="Unit#" value={form.unit_number} onChange={(e) => setForm((s) => ({ ...s, unit_number: e.target.value }))} style={inputStyle} />
          <input placeholder="VIN" value={form.vin} onChange={(e) => setForm((s) => ({ ...s, vin: e.target.value }))} style={inputStyle} />
          <input placeholder="Plate" value={form.plate} onChange={(e) => setForm((s) => ({ ...s, plate: e.target.value }))} style={inputStyle} />
          <input placeholder="Tag#" value={form.tag_number} onChange={(e) => setForm((s) => ({ ...s, tag_number: e.target.value }))} style={inputStyle} />
          <select value={form.truck_type} onChange={(e) => setForm((s) => ({ ...s, truck_type: e.target.value }))} style={inputStyle}>
            {truckTypes.map((t) => <option key={t} value={t}>{t.replace(/_/g, " ")}</option>)}
          </select>
        </div>
      )}
      {entityType === "trailers" && (
        <div style={{ display: "grid", gridTemplateColumns: "repeat(4, 1fr)", gap: "0.5rem" }}>
          <input required placeholder="Trailer#" value={form.trailer_number} onChange={(e) => setForm((s) => ({ ...s, trailer_number: e.target.value }))} style={inputStyle} />
          <input placeholder="VIN" value={form.vin} onChange={(e) => setForm((s) => ({ ...s, vin: e.target.value }))} style={inputStyle} />
          <input placeholder="Plate" value={form.plate} onChange={(e) => setForm((s) => ({ ...s, plate: e.target.value }))} style={inputStyle} />
          <input type="number" placeholder="Year" value={form.trailer_year} onChange={(e) => setForm((s) => ({ ...s, trailer_year: e.target.value }))} style={inputStyle} />
        </div>
      )}
      <div style={{ display: "flex", gap: "0.5rem" }}>
        <button type="submit" disabled={submitting} style={{ ...btnStyle, opacity: submitting ? 0.7 : 1 }}>
          {submitting ? "Adding..." : `Add ${entityType === "drivers" ? "Driver" : entityType === "trucks" ? "Truck" : "Trailer"}`}
        </button>
        <button type="button" onClick={() => setExpanded(false)} style={{ ...inputStyle, cursor: "pointer" }}>Cancel</button>
      </div>
    </form>
  );
}

export default function FleetPage() {
  const {
    fleet, token, error, setError,
    editingFleetItem, setEditingFleetItem,
    hasPermission,    canManageFleet, canDeleteFleet,
    getFleetCounts, getCurrentDriverAssignment,
    copyDriverInfo,
    loadTabSpecificData,
    createTruck, createTrailer, createDriver,
    deleteFleetItem, showToast
  } = useAppContext();

  const [activeTab, setActiveTab] = useState("drivers");
  const [search, setSearch] = useState("");
  const [showOnlyExpiring, setShowOnlyExpiring] = useState(false);
  const [drawerItem, setDrawerItem] = useState(null);

  useEffect(() => { loadTabSpecificData("Fleet"); }, []);

  const counts = getFleetCounts();

  const complianceStats = useMemo(() => {
    let expired = 0;
    let dueSoon = 0;
    const all = [
      ...(fleet.trucks || []),
      ...(fleet.trailers || []),
      ...(fleet.drivers || [])
    ];
    all.forEach((item) => {
      const items = getComplianceItems(item);
      if (items.some((c) => c.isExpired)) expired++;
      else if (items.some((c) => c.isDueSoon)) dueSoon++;
    });
    return { expired, dueSoon, totalIssues: expired + dueSoon };
  }, [fleet]);

  const filteredDrivers = useMemo(() => {
    let list = fleet.drivers || [];
    if (showOnlyExpiring) {
      list = list.filter((d) => getComplianceItems(d).some((c) => c.isExpired || c.isDueSoon));
    }
    if (search) {
      const q = search.toLowerCase();
      list = list.filter((d) => d.full_name?.toLowerCase().includes(q) || d.phone?.includes(q) || d.email?.toLowerCase().includes(q) || d.corporation_name?.toLowerCase().includes(q));
    }
    const inactiveStatuses = ["resigned", "left_company", "terminated"];
    return [...list].sort((a, b) => {
      const aInactive = inactiveStatuses.includes(a.status) || inactiveStatuses.includes(a.effective_status);
      const bInactive = inactiveStatuses.includes(b.status) || inactiveStatuses.includes(b.effective_status);
      if (aInactive && !bInactive) return 1;
      if (!aInactive && bInactive) return -1;
      return 0;
    });
  }, [fleet.drivers, search, showOnlyExpiring]);

  const filteredTrucks = useMemo(() => {
    let list = fleet.trucks || [];
    if (showOnlyExpiring) {
      list = list.filter((t) => getComplianceItems(t).some((c) => c.isExpired || c.isDueSoon));
    }
    if (search) {
      const q = search.toLowerCase();
      list = list.filter((t) => t.unit_number?.toLowerCase().includes(q) || t.plate?.toLowerCase().includes(q) || t.tag_number?.toLowerCase().includes(q) || t.vin?.toLowerCase().includes(q));
    }
    return [...list].sort((a, b) => {
      const aMaint = a.status === "maintenance" || a.effective_status === "maintenance";
      const bMaint = b.status === "maintenance" || b.effective_status === "maintenance";
      if (aMaint && !bMaint) return 1;
      if (!aMaint && bMaint) return -1;
      return 0;
    });
  }, [fleet.trucks, search, showOnlyExpiring]);

  const filteredTrailers = useMemo(() => {
    let list = fleet.trailers || [];
    if (showOnlyExpiring) {
      list = list.filter((t) => getComplianceItems(t).some((c) => c.isExpired || c.isDueSoon));
    }
    if (search) {
      const q = search.toLowerCase();
      list = list.filter((t) => t.trailer_number?.toLowerCase().includes(q) || t.plate?.toLowerCase().includes(q) || t.vin?.toLowerCase().includes(q));
    }
    return [...list].sort((a, b) => {
      const aMaint = a.status === "maintenance" || a.effective_status === "maintenance";
      const bMaint = b.status === "maintenance" || b.effective_status === "maintenance";
      if (aMaint && !bMaint) return 1;
      if (!aMaint && bMaint) return -1;
      return 0;
    });
  }, [fleet.trailers, search, showOnlyExpiring]);

  const handleSaveProfile = async (draft) => {
    try {
      const { apiRequest } = await import("../api");
      const entity = activeTab === "drivers" ? "drivers" : activeTab === "trucks" ? "trucks" : "trailers";
      
      const body = { ...draft };
      if (entity === "drivers") {
        body.default_truck_id = body.default_truck_id ? Number(body.default_truck_id) : null;
        body.pay_value = body.pay_value ? Number(body.pay_value) : 0;
        
        const nullableFields = [
          "email", "date_of_birth", "drivers_license", "license_expiry",
          "joining_date", "address", "corporation_name", "corporation_number"
        ];
        nullableFields.forEach((field) => {
          if (body[field] === undefined || body[field] === null || (typeof body[field] === "string" && !body[field].trim())) {
            body[field] = null;
          }
        });
      } else if (entity === "trucks") {
        body.vin = body.vin?.trim() ? body.vin.trim() : null;
        body.plate = body.plate?.trim() ? body.plate.trim() : null;
        body.tag_number = body.tag_number?.trim() ? body.tag_number.trim() : null;
        const dateFields = ["annual_inspection_expiry", "registration_expiry", "insurance_expiry", "service_due_date"];
        dateFields.forEach((f) => {
          if (!body[f] || (typeof body[f] === "string" && !body[f].trim())) {
            body[f] = null;
          }
        });
      } else if (entity === "trailers") {
        body.vin = body.vin?.trim() ? body.vin.trim() : null;
        body.plate = body.plate?.trim() ? body.plate.trim() : null;
        body.trailer_year = body.trailer_year ? Number(body.trailer_year) : null;
        const dateFields = ["annual_inspection_expiry", "registration_expiry", "insurance_expiry", "service_due_date"];
        dateFields.forEach((f) => {
          if (!body[f] || (typeof body[f] === "string" && !body[f].trim())) {
            body[f] = null;
          }
        });
      }

      await apiRequest(`/fleet/${entity}/${draft.id}`, { method: "PUT", body: JSON.stringify(body) }, token);
      showToast("Saved successfully!");
      setDrawerItem(null);
      loadTabSpecificData("Fleet");
    } catch (err) { setError(err.message); }
  };

  const handleDeleteProfile = async (item) => {
    const entity = activeTab === "drivers" ? "drivers" : activeTab === "trucks" ? "trucks" : "trailers";
    const name = item.full_name || item.unit_number || item.trailer_number;
    if (!confirm(`Delete ${name}? This cannot be undone.`)) return;
    try {
      await deleteFleetItem(entity, item.id, name);
      setDrawerItem(null);
    } catch (err) { setError(err.message); }
  };

  const tabCounts = { drivers: filteredDrivers.length, trucks: filteredTrucks.length, trailers: filteredTrailers.length };

  return (
    <>
      {/* KPI Cards */}
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: "0.75rem", marginBottom: "1rem" }}>
        <div className="stat-card">
          <div className="stat-header">👤 Drivers</div>
          <div className="stat-content">
            {counts.drivers.available} Available, {counts.drivers.assigned} Assigned
            <br />{counts.drivers.total} Total &bull; {counts.drivers.maintenance} Inactive / Off Duty
          </div>
        </div>
        <div className="stat-card">
          <div className="stat-header">🚛 Trucks</div>
          <div className="stat-content">
            {counts.trucks.available} Available, {counts.trucks.assigned} Assigned
            <br />{counts.trucks.total} Total &bull; {counts.trucks.maintenance} Maintenance
          </div>
        </div>
        <div className="stat-card">
          <div className="stat-header">📦 Trailers</div>
          <div className="stat-content">
            {counts.trailers.available} Available, {counts.trailers.assigned} Assigned
            <br />{counts.trailers.total} Total &bull; {counts.trailers.maintenance} Maintenance
          </div>
        </div>
        <div className="stat-card" style={{
          border: complianceStats.totalIssues > 0 ? "1px solid #fde68a" : "1px solid var(--border)",
          background: complianceStats.totalIssues > 0 ? "linear-gradient(180deg, var(--panel) 0%, rgba(254, 243, 199, 0.25) 100%)" : "var(--panel)"
        }}>
          <div className="stat-header" style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
            <span>⚠️ Compliance Alerts</span>
            {complianceStats.totalIssues > 0 && (
              <span style={{ fontSize: "0.7rem", fontWeight: 700, background: complianceStats.expired > 0 ? "#ef4444" : "#f59e0b", color: "#fff", padding: "1px 6px", borderRadius: "999px" }}>
                {complianceStats.totalIssues}
              </span>
            )}
          </div>
          <div className="stat-content">
            {complianceStats.expired > 0 ? (
              <span style={{ color: "#dc2626", fontWeight: 700 }}>🚨 {complianceStats.expired} Expired &bull; </span>
            ) : null}
            <span style={{ color: complianceStats.dueSoon > 0 ? "#d97706" : "var(--ink)", fontWeight: complianceStats.dueSoon > 0 ? 600 : 400 }}>
              {complianceStats.dueSoon} Due Soon (30d)
            </span>
            {complianceStats.totalIssues === 0 && (
              <div style={{ color: "#059669", fontSize: "0.82rem", marginTop: "0.1rem" }}>All units compliant ✅</div>
            )}
            <div style={{ marginTop: "0.35rem" }}>
              <button
                type="button"
                onClick={() => setShowOnlyExpiring((prev) => !prev)}
                style={{
                  padding: "0.2rem 0.55rem",
                  fontSize: "0.72rem",
                  fontWeight: 600,
                  borderRadius: "4px",
                  border: "1px solid var(--border)",
                  background: showOnlyExpiring ? "var(--primary)" : "var(--panel)",
                  color: showOnlyExpiring ? "#fff" : "var(--primary)",
                  cursor: "pointer",
                  transition: "all 0.15s ease"
                }}
              >
                {showOnlyExpiring ? "Showing Expiring (Clear)" : "Filter Expiring Units"}
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Sub-tabs */}
      <div style={{ display: "flex", gap: "0.5rem", marginBottom: "1rem", borderBottom: "2px solid var(--border)", paddingBottom: "0" }}>
        {fleetTabs.map((tab) => (
          <button key={tab.key} onClick={() => { setActiveTab(tab.key); setSearch(""); }}
            style={{
              padding: "0.6rem 1.2rem", border: "none", borderBottom: activeTab === tab.key ? "2px solid var(--primary)" : "2px solid transparent",
              marginBottom: "-2px", background: "transparent", cursor: "pointer", fontWeight: activeTab === tab.key ? 700 : 500,
              fontSize: "0.9rem", color: activeTab === tab.key ? "var(--primary)" : "var(--ink-muted)", transition: "all 0.15s ease"
            }}>
            {tab.icon} {tab.label} <span style={{ fontSize: "0.78rem", opacity: 0.6 }}>({tabCounts[tab.key]})</span>
          </button>
        ))}
      </div>

      {/* Search */}
      <div style={{ marginBottom: "1rem" }}>
        <input type="text" placeholder={`Search ${activeTab}...`} value={search} onChange={(e) => setSearch(e.target.value)}
          style={{ width: "100%", padding: "0.6rem 0.9rem", border: "1px solid var(--border)", borderRadius: "var(--radius-md)", background: "var(--panel)", fontSize: "0.88rem" }} />
      </div>

      {/* Card Grid */}
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(340px, 1fr))", gap: "0.75rem" }}>
        {activeTab === "drivers" && filteredDrivers.map((driver) => (
          <DriverCard key={driver.id} driver={driver} assignment={getCurrentDriverAssignment(driver.id)}
            onClick={() => setDrawerItem(driver)} onCopy={copyDriverInfo} />
        ))}
        {activeTab === "trucks" && filteredTrucks.map((truck) => (
          <TruckCard key={truck.id} truck={truck} onClick={() => setDrawerItem(truck)} />
        ))}
        {activeTab === "trailers" && filteredTrailers.map((trailer) => (
          <TrailerCard key={trailer.id} trailer={trailer} onClick={() => setDrawerItem(trailer)} />
        ))}
      </div>

      {(activeTab === "drivers" && filteredDrivers.length === 0) ||
       (activeTab === "trucks" && filteredTrucks.length === 0) ||
       (activeTab === "trailers" && filteredTrailers.length === 0) ? (
        <div style={{ textAlign: "center", padding: "3rem", color: "var(--ink-muted)" }}>
          No {activeTab} found{search ? ` matching "${search}"` : ""}.
        </div>
      ) : null}

      {/* Quick Add */}
      {canManageFleet && (
        <QuickAddForm entityType={activeTab} fleet={fleet}
          onSubmit={activeTab === "drivers" ? createDriver : activeTab === "trucks" ? createTruck : createTrailer} />
      )}

      {/* Profile Drawer */}
      {drawerItem && (
        <ProfileDrawer item={drawerItem} entityType={activeTab} fleet={fleet}
          onClose={() => setDrawerItem(null)} onSave={handleSaveProfile} onDelete={handleDeleteProfile}
          canManage={canManageFleet} canDelete={canDeleteFleet} />
      )}
    </>
  );
}
