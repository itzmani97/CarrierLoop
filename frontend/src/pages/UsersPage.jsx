import { useEffect, useMemo, useState } from "react";
import { useAppContext } from "../context/AppContext";

export default function UsersPage() {
  const {
    usersList, roleMeta, userForm, setUserForm,
    editingUserId, rolePermissionDrafts, setRolePermissionDrafts,
    usersLoading, canManageUsers,
    saveUser, editUser, saveRolePermissions,
    loadUserManagementData, resetUserForm,
    isPlatformAdmin, fetchRegistrations, updateRegistrationStatus
  } = useAppContext();

  const [userSearch, setUserSearch] = useState("");
  const [roleFilter, setRoleFilter] = useState("all");
  const [showUserModal, setShowUserModal] = useState(false);

  // Platform admin registrations state
  const [activeSubTab, setActiveSubTab] = useState("users");
  const [registrations, setRegistrations] = useState([]);
  const [regLoading, setRegLoading] = useState(false);
  const [activePermissionRole, setActivePermissionRole] = useState("");

  const loadRegs = async () => {
    setRegLoading(true);
    const list = await fetchRegistrations();
    setRegistrations(list);
    setRegLoading(false);
  };

  useEffect(() => {
    loadUserManagementData();
  }, []);

  useEffect(() => {
    if (isPlatformAdmin && activeSubTab === "registrations") {
      loadRegs();
    }
  }, [activeSubTab, isPlatformAdmin]);

  // Derived stats
  const userStats = useMemo(() => {
    const roles = {};
    let active = 0, inactive = 0;
    for (const u of usersList) {
      const role = u.role || "unknown";
      roles[role] = (roles[role] || 0) + 1;
      if (u.is_active !== false) active++;
      else inactive++;
    }
    return { total: usersList.length, active, inactive, roles };
  }, [usersList]);

  // Filtered users list
  const filteredUsers = useMemo(() => {
    const q = userSearch.trim().toLowerCase();
    return usersList.filter((u) => {
      if (roleFilter !== "all" && u.role !== roleFilter) return false;
      if (!q) return true;
      return (
        (u.name || "").toLowerCase().includes(q) ||
        (u.email || "").toLowerCase().includes(q) ||
        (u.role || "").toLowerCase().includes(q) ||
        (u.whatsapp_number || "").toLowerCase().includes(q)
      );
    });
  }, [usersList, userSearch, roleFilter]);

  const openCreateModal = () => {
    resetUserForm();
    setShowUserModal(true);
  };

  const openEditModal = (user) => {
    editUser(user);
    setShowUserModal(true);
  };

  const handleSave = async (e) => {
    await saveUser(e);
    setShowUserModal(false);
  };

  const handleUpdateRegStatus = async (orgId, status) => {
    const success = await updateRegistrationStatus(orgId, status);
    if (success) {
      await loadRegs();
    }
  };

  if (!canManageUsers && !isPlatformAdmin) return <p className="note">You do not have permission to manage users.</p>;

  return (
    <>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "1rem" }}>
        <h1 className="section-title" style={{ margin: 0 }}>Users & Permissions</h1>
      </div>

      {isPlatformAdmin && (
        <nav className="tab-row app-tabs" style={{ marginBottom: "0.85rem" }}>
          <button className={activeSubTab === "users" ? "active" : ""} onClick={() => setActiveSubTab("users")}>Manage Users</button>
          <button className={activeSubTab === "registrations" ? "active" : ""} onClick={() => setActiveSubTab("registrations")}>Carrier Registrations</button>
        </nav>
      )}

      {activeSubTab === "users" ? (
        <>
          {/* Summary Stat Cards */}
          <div className="kpi-grid" style={{ gridTemplateColumns: "repeat(5, 1fr)" }}>
            <div className="stat-card">
              <div className="stat-header">Total Users</div>
              <div className="stat-content" style={{ fontSize: "1.4rem", fontWeight: 800 }}>{userStats.total}</div>
            </div>
            <div className="stat-card">
              <div className="stat-header">Active</div>
              <div className="stat-content" style={{ fontSize: "1.4rem", fontWeight: 800, color: "var(--clr-green)" }}>{userStats.active}</div>
            </div>
            <div className="stat-card">
              <div className="stat-header">Inactive</div>
              <div className="stat-content" style={{ fontSize: "1.4rem", fontWeight: 800, color: "var(--ink-muted)" }}>{userStats.inactive}</div>
            </div>
            <div className="stat-card" style={{ gridColumn: "span 2" }}>
              <div className="stat-header">Roles</div>
              <div className="stat-content" style={{ fontSize: "0.82rem", lineHeight: 1.6, display: "flex", flexWrap: "wrap", gap: "0.5rem", justifyContent: "center", marginTop: "0.25rem" }}>
                {Object.entries(userStats.roles).map(([role, count]) => (
                  <span key={role} style={{
                    display: "inline-flex", alignItems: "center", gap: "0.25rem",
                    padding: "0.25rem 0.65rem", borderRadius: "var(--radius-pill)",
                    background: "var(--clr-primary-soft)", color: "var(--clr-primary-dark)",
                    fontSize: "0.75rem", fontWeight: 700
                  }}>
                    {role}: {count}
                  </span>
                ))}
              </div>
            </div>
          </div>

          {/* Search & Filter Toolbar */}
          <div className="panel load-tools" style={{ marginTop: "0.85rem" }}>
            <div className="load-tools-row">
              <label>Search Users
                <input type="text" value={userSearch} onChange={(e) => setUserSearch(e.target.value)}
                  placeholder="Search by name, email, role..." />
              </label>
              <label>Role
                <select value={roleFilter} onChange={(e) => setRoleFilter(e.target.value)}>
                  <option value="all">All Roles</option>
                  {(roleMeta.roles || []).map((role) => (
                    <option key={role.code} value={role.code}>{role.name || role.code}</option>
                  ))}
                </select>
              </label>
              <div style={{ display: "flex", alignItems: "end", justifyContent: "flex-end" }}>
                <button type="button" onClick={openCreateModal}>Create User</button>
              </div>
            </div>
          </div>

          {/* Users Table */}
          <div className="panel">
            <h3>Users ({filteredUsers.length})</h3>
            {usersLoading ? (
              <p className="note">Loading users...</p>
            ) : filteredUsers.length === 0 ? (
              <p className="note">No users found.</p>
            ) : (
              <div className="table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>Name</th>
                      <th>Email</th>
                      <th>Role</th>
                      <th>WhatsApp</th>
                      <th>Status</th>
                      <th>Created</th>
                      <th>Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredUsers.map((u) => (
                      <tr key={u.id}>
                        <td><strong>{u.name}</strong></td>
                        <td style={{ color: "var(--ink-muted)" }}>{u.email}</td>
                        <td>
                          <span style={{
                            display: "inline-flex", alignItems: "center", gap: "0.2rem",
                            padding: "0.12rem 0.5rem", borderRadius: "var(--radius-pill)",
                            background: "var(--clr-primary-soft)", color: "var(--clr-primary-dark)",
                            fontSize: "0.75rem", fontWeight: 700, textTransform: "capitalize"
                          }}>
                            {u.role}
                          </span>
                        </td>
                        <td>{u.whatsapp_number || <span style={{ color: "var(--ink-dim)" }}>—</span>}</td>
                        <td>
                          {u.is_active !== false ? (
                            <span style={{
                              display: "inline-flex", alignItems: "center", gap: "0.25rem",
                              padding: "0.12rem 0.5rem", borderRadius: "var(--radius-pill)",
                              background: "var(--clr-green-soft)", color: "var(--clr-green)",
                              fontSize: "0.75rem", fontWeight: 700
                            }}>
                              <span style={{ width: 6, height: 6, borderRadius: "50%", background: "var(--clr-green)", display: "inline-block" }} />
                              Active
                            </span>
                          ) : (
                            <span style={{
                              display: "inline-flex", alignItems: "center", gap: "0.25rem",
                              padding: "0.12rem 0.5rem", borderRadius: "var(--radius-pill)",
                              background: "var(--clr-danger-soft)", color: "var(--clr-danger)",
                              fontSize: "0.75rem", fontWeight: 700
                            }}>
                              <span style={{ width: 6, height: 6, borderRadius: "50%", background: "var(--clr-danger)", display: "inline-block" }} />
                              Inactive
                            </span>
                          )}
                        </td>
                        <td style={{ color: "var(--ink-muted)" }}>
                          {u.created_at ? new Date(u.created_at).toLocaleDateString("en-CA") : "—"}
                        </td>
                        <td>
                          <div className="inline-action">
                            <button type="button" className="action-button" style={{ padding: "0.35rem 0.75rem", fontSize: "0.8rem" }} onClick={() => openEditModal(u)}>Edit</button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {/* Create/Edit User Modal */}
          {showUserModal && (
            <div className="load-drawer-backdrop" onClick={() => setShowUserModal(false)}>
              <aside className="load-drawer floating-drawer" onClick={(e) => e.stopPropagation()} style={{ width: "min(520px, 96%)", borderRadius: "12px", margin: "1rem" }}>
                <div className="load-drawer-header">
                  <h3><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" style={{ marginRight: "0.3rem" }}>
                    <circle cx="9" cy="8" r="3"/><circle cx="17" cy="10" r="2.5"/><path d="M4 19c0-2.8 2.4-5 5.5-5S15 16.2 15 19"/><path d="M14.5 19c.1-1.8 1.7-3.3 3.8-3.3 1 0 1.9.3 2.7.8"/>
                  </svg>{editingUserId ? "Edit User" : "Create User"}</h3>
                  <button type="button" onClick={() => setShowUserModal(false)}>Close</button>
                </div>
                <form className="form-grid" onSubmit={handleSave}>
                  <label>Full Name
                    <input type="text" value={userForm.name}
                      onChange={(e) => setUserForm((s) => ({ ...s, name: e.target.value }))} required />
                  </label>
                  <label>Email Address
                    <input type="email" value={userForm.email}
                      onChange={(e) => setUserForm((s) => ({ ...s, email: e.target.value }))} required />
                  </label>
                  <label>Password {editingUserId && <span style={{ fontWeight: 400, textTransform: "none", color: "var(--ink-dim)", fontSize: "0.75rem" }}>(leave blank to keep current)</span>}
                    <input type="password" value={userForm.password}
                      onChange={(e) => setUserForm((s) => ({ ...s, password: e.target.value }))}
                      required={!editingUserId} />
                  </label>
                  <label>Role
                    <select value={userForm.role}
                      onChange={(e) => setUserForm((s) => ({ ...s, role: e.target.value }))}>
                      {(roleMeta.roles || []).map((role) => (
                        <option key={role.code} value={role.code}>{role.name || role.code}</option>
                      ))}
                    </select>
                  </label>
                  <label>WhatsApp Number
                    <input type="text" value={userForm.whatsapp_number}
                      onChange={(e) => setUserForm((s) => ({ ...s, whatsapp_number: e.target.value }))}
                      placeholder="Optional" />
                  </label>
                  <label className="checkbox-label" style={{ display: "flex", alignItems: "center", gap: "0.45rem", textTransform: "none", letterSpacing: 0, color: "var(--ink)", fontWeight: 600, fontSize: "0.83rem" }}>
                    <input type="checkbox" checked={userForm.is_active}
                      onChange={(e) => setUserForm((s) => ({ ...s, is_active: e.target.checked }))}
                      style={{ width: "auto" }} />
                    Active Account
                  </label>
                  <div style={{ gridColumn: "1 / -1", display: "flex", gap: "0.5rem", marginTop: "0.25rem" }}>
                    <button type="submit">{editingUserId ? "Update User" : "Create User"}</button>
                    <button type="button" className="action-button" onClick={() => setShowUserModal(false)}>Cancel</button>
                  </div>
                </form>
              </aside>
            </div>
          )}

          {/* Permission Manager */}
          {roleMeta.permission_catalog && roleMeta.permission_catalog.length > 0 && (
            <div className="panel">
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "0.5rem", marginBottom: "1rem" }}>
                <h3 style={{ margin: 0 }}>Permission Manager</h3>
                <p className="note" style={{ margin: 0 }}>Toggle permissions for each role. Changes save per-role.</p>
              </div>

              {/* Role Selection Tabs to avoid Wall of Checkboxes */}
              <div style={{ display: "flex", gap: "0.5rem", marginBottom: "1.25rem", flexWrap: "wrap", borderBottom: "1px solid var(--line)", paddingBottom: "0.85rem" }}>
                {(roleMeta.roles || []).map((role) => {
                  const activeRoleCode = activePermissionRole || (roleMeta.roles?.[0] ? roleMeta.roles[0].code : "");
                  const isActive = activeRoleCode === role.code;
                  return (
                    <button
                      key={role.code}
                      type="button"
                      className={`stage-filter-chip${isActive ? " active" : ""}`}
                      onClick={() => setActivePermissionRole(role.code)}
                    >
                      {role.name || role.code}
                    </button>
                  );
                })}
              </div>

              <div className="permissions-single-role-container">
                {(() => {
                  const activeRoleCode = activePermissionRole || (roleMeta.roles?.[0] ? roleMeta.roles[0].code : "");
                  const role = (roleMeta.roles || []).find((r) => r.code === activeRoleCode);
                  if (!role) return null;

                  const currentPerms = rolePermissionDrafts[role.code] || [];
                  const groups = roleMeta.permission_catalog || [];

                  return (
                    <div key={role.code} className="users-panel-section" style={{
                      border: "1px solid var(--line)", borderRadius: "var(--radius-lg)",
                      padding: "1.25rem", background: "var(--panel)"
                    }}>
                      <div className="permissions-role-header">
                        <h4 style={{ margin: 0, fontSize: "0.95rem", fontWeight: 700, color: "var(--ink)" }}>
                          {role.name || role.code} Permissions
                        </h4>
                        <button type="button" onClick={() => saveRolePermissions(role.code)}
                          style={{ fontSize: "0.78rem", padding: "0.4rem 0.75rem" }}>
                          Save {role.name || role.code}
                        </button>
                      </div>
                      <div className="permissions-groups">
                        {groups.map((group) => (
                          <div key={group.group} className="permissions-group-card">
                            <div style={{
                              fontSize: "0.68rem", fontWeight: 700, textTransform: "uppercase",
                              letterSpacing: "0.06em", color: "var(--ink-muted)", marginBottom: "0.15rem"
                            }}>
                              {group.group}
                            </div>
                            <div className="permissions-checklist">
                              {(group.permissions || []).map((perm) => {
                                const checked = currentPerms.includes(perm.code);
                                return (
                                  <label key={perm.code} className="compact-checkbox-label" style={{
                                    display: "flex", alignItems: "flex-start", gap: "0.4rem",
                                    cursor: "pointer", fontSize: "0.83rem", fontWeight: 500
                                  }}>
                                    <input type="checkbox" checked={checked}
                                      onChange={() => {
                                        setRolePermissionDrafts((prev) => ({
                                          ...prev,
                                          [role.code]: checked
                                            ? currentPerms.filter((p) => p !== perm.code)
                                            : [...currentPerms, perm.code]
                                        }));
                                      }}
                                      style={{ width: "auto", marginTop: "0.15rem" }} />
                                    <span>
                                      {perm.label || perm.code}
                                      {perm.description && (
                                        <small style={{ display: "block", color: "var(--ink-muted)", fontWeight: 400 }}>
                                          {perm.description}
                                        </small>
                                      )}
                                    </span>
                                  </label>
                                );
                              })}
                            </div>
                          </div>
                        ))}
                      </div>
                      <div style={{ marginTop: "1.25rem", display: "flex", justifyContent: "flex-end", borderTop: "1px solid var(--line-strong)", paddingTop: "1rem" }}>
                        <button type="button" onClick={() => saveRolePermissions(role.code)}>
                          Save {role.name || role.code} Permissions
                        </button>
                      </div>
                    </div>
                  );
                })()}
              </div>
            </div>
          )}
        </>
      ) : (
        <div className="panel">
          <h3>Carrier Registrations ({registrations.length})</h3>
          {regLoading ? (
            <p className="note">Loading registrations...</p>
          ) : registrations.length === 0 ? (
            <p className="note">No registrations found.</p>
          ) : (
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Company Name</th>
                    <th>Slug</th>
                    <th>Admin Name</th>
                    <th>Admin Email</th>
                    <th>Registered Date</th>
                    <th>Status</th>
                    <th>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {registrations.map((reg) => (
                    <tr key={reg.org_id}>
                      <td><strong>{reg.company_name}</strong></td>
                      <td><code>{reg.slug}</code></td>
                      <td>{reg.admin_name || <span style={{ color: "var(--ink-dim)" }}>—</span>}</td>
                      <td>{reg.admin_email || <span style={{ color: "var(--ink-dim)" }}>—</span>}</td>
                      <td>{reg.created_at ? new Date(reg.created_at).toLocaleDateString("en-CA") : "—"}</td>
                      <td>
                        {reg.status === "active" ? (
                          <span style={{
                            display: "inline-flex", alignItems: "center", gap: "0.25rem",
                            padding: "0.12rem 0.5rem", borderRadius: "var(--radius-pill)",
                            background: "var(--clr-green-soft)", color: "var(--clr-green)",
                            fontSize: "0.75rem", fontWeight: 700
                          }}>
                            Active
                          </span>
                        ) : reg.status === "rejected" ? (
                          <span style={{
                            display: "inline-flex", alignItems: "center", gap: "0.25rem",
                            padding: "0.12rem 0.5rem", borderRadius: "var(--radius-pill)",
                            background: "var(--clr-danger-soft)", color: "var(--clr-danger)",
                            fontSize: "0.75rem", fontWeight: 700
                          }}>
                            Rejected
                          </span>
                        ) : (
                          <span style={{
                            display: "inline-flex", alignItems: "center", gap: "0.25rem",
                            padding: "0.12rem 0.5rem", borderRadius: "var(--radius-pill)",
                            background: "rgba(245, 158, 11, 0.15)", color: "rgb(245, 158, 11)",
                            fontSize: "0.75rem", fontWeight: 700
                          }}>
                            Pending
                          </span>
                        )}
                      </td>
                      <td>
                        {reg.status === "pending" && (
                          <div style={{ display: "flex", gap: "0.35rem" }}>
                            <button
                              type="button"
                              onClick={() => handleUpdateRegStatus(reg.org_id, "active")}
                              style={{
                                background: "var(--clr-green)",
                                color: "white",
                                border: "none",
                                padding: "0.25rem 0.6rem",
                                fontSize: "0.75rem",
                                borderRadius: "4px",
                                cursor: "pointer"
                              }}
                            >
                              Accept
                            </button>
                            <button
                              type="button"
                              onClick={() => handleUpdateRegStatus(reg.org_id, "rejected")}
                              style={{
                                background: "var(--clr-danger)",
                                color: "white",
                                border: "none",
                                padding: "0.25rem 0.6rem",
                                fontSize: "0.75rem",
                                borderRadius: "4px",
                                cursor: "pointer"
                              }}
                            >
                              Reject
                            </button>
                          </div>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </>
  );
}
