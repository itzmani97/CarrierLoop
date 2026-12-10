import React, { useState, useEffect } from "react";
import { useAppContext } from "../context/AppContext";

export default function PlatformAdminPage() {
  const { apiRequest, showToast, token } = useAppContext();
  const [organizations, setOrganizations] = useState([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState("");

  const fetchOrgs = async () => {
    try {
      setLoading(true);
      setErrorMsg("");
      const data = await apiRequest("/platform/organizations", {}, token);
      setOrganizations(data);
    } catch (error) {
      console.error("Failed to load organizations:", error);
      setErrorMsg(error.message || String(error));
      showToast("Failed to load organizations", "error");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchOrgs();
  }, []);

  const handleStatusChange = async (orgId, newStatus) => {
    if (!window.confirm(`Are you sure you want to mark this organization as ${newStatus}?`)) return;

    try {
      await apiRequest(`/platform/organizations/${orgId}/status`, {
        method: "PUT",
        body: JSON.stringify({ status: newStatus })
      }, token);
      showToast(`Organization updated to ${newStatus}`, "success");
      fetchOrgs();
    } catch (error) {
      console.error(error);
      showToast(error.message || "Failed to update status", "error");
    }
  };

  const getStatusColor = (status) => {
    switch (status) {
      case "active": return "var(--clr-green)";
      case "pending": return "var(--clr-yellow)";
      case "suspended": return "var(--clr-red)";
      case "rejected": return "var(--ink-muted)";
      default: return "var(--ink)";
    }
  };

  if (loading) {
    return <div style={{ padding: "2rem" }}>Loading Platform Data...</div>;
  }

  if (errorMsg) {
    return <div style={{ padding: "2rem", color: "red" }}>Error: {errorMsg}</div>;
  }

  return (
    <div style={{ padding: "1.5rem" }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "1.5rem" }}>
        <h1 style={{ fontSize: "1.5rem", fontWeight: 800 }}>Platform Administration</h1>
        <div style={{ background: "var(--panel)", padding: "0.5rem 1rem", borderRadius: "8px", border: "1px solid var(--border)", display: "flex", gap: "1rem" }}>
          <div>
            <span style={{ fontSize: "0.75rem", color: "var(--ink-muted)", textTransform: "uppercase" }}>Total Tenants</span>
            <div style={{ fontSize: "1.2rem", fontWeight: 700 }}>{organizations.length}</div>
          </div>
          <div style={{ borderLeft: "1px solid var(--border)", paddingLeft: "1rem" }}>
            <span style={{ fontSize: "0.75rem", color: "var(--ink-muted)", textTransform: "uppercase" }}>Active Tenants</span>
            <div style={{ fontSize: "1.2rem", fontWeight: 700, color: "var(--clr-green)" }}>
              {organizations.filter(o => o.status === "active").length}
            </div>
          </div>
        </div>
      </div>

      <div className="card" style={{ padding: 0, overflow: "hidden" }}>
        <table className="data-table" style={{ width: "100%", borderCollapse: "collapse" }}>
          <thead>
            <tr>
              <th>Organization</th>
              <th>Created</th>
              <th>Status</th>
              <th>Users</th>
              <th>Loads</th>
              <th>Trucks</th>
              <th>Actions</th>
            </tr>
          </thead>
          <tbody>
            {organizations.map(org => (
              <tr key={org.id}>
                <td>
                  <div style={{ fontWeight: 600 }}>{org.name}</div>
                  <div style={{ fontSize: "0.75rem", color: "var(--ink-muted)" }}>{org.slug}</div>
                  <div style={{ fontSize: "0.65rem", color: "var(--ink-dim)", fontFamily: "monospace" }}>{org.id}</div>
                </td>
                <td>{new Date(org.created_at).toLocaleDateString()}</td>
                <td>
                  <span style={{ 
                    color: getStatusColor(org.status),
                    background: `color-mix(in srgb, ${getStatusColor(org.status)} 15%, transparent)`,
                    padding: "0.2rem 0.5rem",
                    borderRadius: "4px",
                    fontSize: "0.75rem",
                    fontWeight: 700,
                    textTransform: "uppercase"
                  }}>
                    {org.status}
                  </span>
                </td>
                <td>{org.user_count}</td>
                <td>{org.load_count}</td>
                <td>{org.truck_count}</td>
                <td>
                  <select
                    value={org.status}
                    onChange={(e) => handleStatusChange(org.id, e.target.value)}
                    disabled={org.id === "de305d54-75b4-431b-adb2-eb6b9e546013"}
                    style={{ padding: "0.25rem", borderRadius: "4px", border: "1px solid var(--border)", background: "var(--bg)", fontSize: "0.8rem", color: "var(--ink)" }}
                  >
                    <option value="pending">Pending</option>
                    <option value="active">Active</option>
                    <option value="suspended">Suspended</option>
                    <option value="rejected">Rejected</option>
                  </select>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
