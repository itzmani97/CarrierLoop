import React, { useState, useEffect, useRef } from "react";
import { useAppContext } from "../context/AppContext";
import { apiRequest } from "../api";
import BarcodeLabelGenerator from "../components/BarcodeLabelGenerator";
import LetterheadGenerator from "../components/LetterheadGenerator";
import FuelRateComparator from "../components/FuelRateComparator";

function CustomsBrokersManager() {
  const { token, showToast } = useAppContext();
  const [brokers, setBrokers] = useState([]);
  const [loading, setLoading] = useState(false);
  const [search, setSearch] = useState("");
  
  // Adding new broker state
  const [newBrokerName, setNewBrokerName] = useState("");
  const [submittingBroker, setSubmittingBroker] = useState(false);
  
  // Editing broker state
  const [editingBrokerId, setEditingBrokerId] = useState(null);
  const [editingBrokerName, setEditingBrokerName] = useState("");
  
  // Inline adding/editing email state
  const [addingEmailToBrokerId, setAddingEmailToBrokerId] = useState(null);
  const [addingEmailType, setAddingEmailType] = useState(null); // 'PARS' or 'PAPS'
  const [newEmailVal, setNewEmailVal] = useState("");
  
  const [editingEmailId, setEditingEmailId] = useState(null);
  const [editingEmailVal, setEditingEmailVal] = useState("");
  const [editingEmailType, setEditingEmailType] = useState("PARS");

  const fetchBrokers = async () => {
    setLoading(true);
    try {
      const data = await apiRequest("/customs-brokers", {}, token);
      setBrokers(data || []);
    } catch (err) {
      showToast("Failed to fetch customs brokers: " + err.message, "error");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (token) {
      fetchBrokers();
    }
  }, [token]);

  const handleAddBroker = async (e) => {
    e.preventDefault();
    if (!newBrokerName.trim()) return;
    setSubmittingBroker(true);
    try {
      await apiRequest("/customs-brokers", {
        method: "POST",
        body: JSON.stringify({ name: newBrokerName.trim() })
      }, token);
      showToast("Broker added successfully!");
      setNewBrokerName("");
      fetchBrokers();
    } catch (err) {
      showToast("Failed to add broker: " + err.message, "error");
    } finally {
      setSubmittingBroker(false);
    }
  };

  const handleRenameBroker = async (id) => {
    if (!editingBrokerName.trim()) return;
    try {
      await apiRequest(`/customs-brokers/${id}`, {
        method: "PUT",
        body: JSON.stringify({ name: editingBrokerName.trim() })
      }, token);
      showToast("Broker renamed successfully!");
      setEditingBrokerId(null);
      fetchBrokers();
    } catch (err) {
      showToast("Failed to rename broker: " + err.message, "error");
    }
  };

  const handleDeleteBroker = async (id, name) => {
    if (!window.confirm(`Are you sure you want to delete customs broker "${name}" and all associated email contacts?`)) return;
    try {
      await apiRequest(`/customs-brokers/${id}`, {
        method: "DELETE"
      }, token);
      showToast("Broker deleted successfully.");
      fetchBrokers();
    } catch (err) {
      showToast("Failed to delete broker: " + err.message, "error");
    }
  };

  const handleAddEmail = async (brokerId, type) => {
    if (!newEmailVal.trim()) return;
    try {
      await apiRequest("/customs-brokers/emails", {
        method: "POST",
        body: JSON.stringify({
          broker_id: brokerId,
          type: type,
          email: newEmailVal.trim()
        })
      }, token);
      showToast("Email contact added successfully!");
      setNewEmailVal("");
      setAddingEmailToBrokerId(null);
      fetchBrokers();
    } catch (err) {
      showToast("Failed to add email: " + err.message, "error");
    }
  };

  const handleUpdateEmail = async (emailId) => {
    if (!editingEmailVal.trim()) return;
    try {
      await apiRequest(`/customs-brokers/emails/${emailId}`, {
        method: "PUT",
        body: JSON.stringify({
          type: editingEmailType,
          email: editingEmailVal.trim()
        })
      }, token);
      showToast("Email contact updated successfully!");
      setEditingEmailId(null);
      fetchBrokers();
    } catch (err) {
      showToast("Failed to update email: " + err.message, "error");
    }
  };

  const handleDeleteEmail = async (emailId, emailAddress) => {
    if (!window.confirm(`Delete email "${emailAddress}"?`)) return;
    try {
      await apiRequest(`/customs-brokers/emails/${emailId}`, {
        method: "DELETE"
      }, token);
      showToast("Email deleted.");
      fetchBrokers();
    } catch (err) {
      showToast("Failed to delete email: " + err.message, "error");
    }
  };

  const filtered = (brokers || []).filter(b => {
    const q = search.toLowerCase();
    if (!q) return true;
    const nameMatch = (b.name || "").toLowerCase().includes(q);
    const emailMatch = (b.emails || []).some(e => (e.email || "").toLowerCase().includes(q));
    return nameMatch || emailMatch;
  });

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "1.5rem", marginTop: "1rem" }}>
      {/* Add Broker Panel */}
      <div className="panel" style={{ padding: "1.5rem", borderRadius: "8px", border: "1px solid var(--line, #e2e8f0)", background: "#fff" }}>
        <h4 style={{ margin: "0 0 1rem 0", fontSize: "1rem", fontWeight: 700, color: "var(--clr-primary)" }}>
          ➕ Add New Customs Broker Profile
        </h4>
        <form onSubmit={handleAddBroker} style={{ display: "flex", gap: "1rem", alignItems: "end", flexWrap: "wrap" }}>
          <label style={{ display: "flex", flexDirection: "column", gap: "0.35rem", fontSize: "0.8rem", fontWeight: 700, color: "#475569", flex: 1, minWidth: "260px" }}>
            Broker Name
            <input
              type="text"
              value={newBrokerName}
              onChange={e => setNewBrokerName(e.target.value)}
              placeholder="e.g. Cole International"
              style={{ padding: "0.45rem 0.6rem", border: "1px solid #cbd5e1", borderRadius: "6px", fontSize: "0.85rem", minHeight: "36px", outline: "none" }}
              required
            />
          </label>
          <button
            type="submit"
            disabled={submittingBroker}
            className="btn-primary"
            style={{
              minHeight: "36px",
              padding: "0.45rem 1.5rem",
              borderRadius: "6px",
              border: "none",
              background: "var(--clr-primary)",
              color: "#fff",
              fontWeight: 600,
              fontSize: "0.85rem",
              cursor: "pointer"
            }}
          >
            {submittingBroker ? "Adding..." : "Add Broker Profile"}
          </button>
        </form>
      </div>

      {/* List & Search Panel */}
      <div className="panel" style={{ padding: "1.5rem", borderRadius: "8px", border: "1px solid var(--line, #e2e8f0)", background: "#fff", display: "flex", flexDirection: "column", gap: "1rem" }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "1rem" }}>
          <h4 style={{ margin: 0, fontSize: "1rem", fontWeight: 700, color: "#1e293b" }}>
            Registered Customs Brokers ({filtered.length})
          </h4>
          <div style={{ position: "relative", minWidth: "300px" }}>
            <i className="fas fa-search" style={{ position: "absolute", left: "10px", top: "50%", transform: "translateY(-50%)", color: "var(--ink-muted)", fontSize: "0.85rem" }}></i>
            <input
              type="text"
              placeholder="Search by broker name or contact email..."
              value={search}
              onChange={e => setSearch(e.target.value)}
              style={{
                width: "100%",
                padding: "0.45rem 0.6rem 0.45rem 2rem",
                border: "1px solid #cbd5e1",
                borderRadius: "6px",
                fontSize: "0.85rem",
                boxSizing: "border-box",
                outline: "none"
              }}
            />
          </div>
        </div>

        {loading ? (
          <div style={{ padding: "2rem", textAlign: "center", color: "var(--ink-muted)" }}>Loading brokers list...</div>
        ) : filtered.length === 0 ? (
          <div style={{ textAlign: "center", padding: "3rem 1rem", color: "var(--ink-muted)" }}>
            <i className="fas fa-passport" style={{ fontSize: "2.5rem", marginBottom: "0.75rem", color: "#e2e8f0" }}></i>
            <p style={{ margin: 0, fontSize: "0.9rem", fontWeight: 500 }}>No customs brokers found.</p>
          </div>
        ) : (
          <div style={{ display: "flex", flexDirection: "column", gap: "1rem" }}>
            {filtered.map(broker => {
              const parsEmails = broker.emails.filter(e => e.type === "PARS");
              const papsEmails = broker.emails.filter(e => e.type === "PAPS");
              
              return (
                <div key={broker.id} style={{ border: "1px solid var(--line, #e2e8f0)", borderRadius: "8px", overflow: "hidden", background: "#f8fafc" }}>
                  {/* Broker Card Header */}
                  <div style={{ padding: "0.75rem 1rem", background: "#f1f5f9", display: "flex", justifyContent: "space-between", alignItems: "center", borderBottom: "1px solid #e2e8f0" }}>
                    {editingBrokerId === broker.id ? (
                      <div style={{ display: "flex", gap: "0.5rem", alignItems: "center" }}>
                        <input
                          type="text"
                          value={editingBrokerName}
                          onChange={e => setEditingBrokerName(e.target.value)}
                          style={{ padding: "0.3rem 0.5rem", border: "1px solid #cbd5e1", borderRadius: "4px", fontSize: "0.85rem", minWidth: "200px" }}
                        />
                        <button type="button" onClick={() => handleRenameBroker(broker.id)} className="btn btn-primary" style={{ padding: "0.3rem 0.6rem", fontSize: "0.75rem", background: "var(--clr-primary)", border: "none", color: "#fff", borderRadius: "4px", cursor: "pointer" }}>Save</button>
                        <button type="button" onClick={() => setEditingBrokerId(null)} className="btn btn-secondary" style={{ padding: "0.3rem 0.6rem", fontSize: "0.75rem", background: "#fff", border: "1px solid #cbd5e1", color: "#475569", borderRadius: "4px", cursor: "pointer" }}>Cancel</button>
                      </div>
                    ) : (
                      <div style={{ fontWeight: 800, color: "#0f172a", fontSize: "0.95rem" }}>
                        🏢 {broker.name}
                      </div>
                    )}

                    <div style={{ display: "flex", gap: "0.5rem" }}>
                      {editingBrokerId !== broker.id && (
                        <button
                          type="button"
                          onClick={() => { setEditingBrokerId(broker.id); setEditingBrokerName(broker.name); }}
                          style={{ background: "none", border: "none", color: "var(--clr-primary)", cursor: "pointer", fontSize: "0.78rem", fontWeight: 700 }}
                        >
                          ✏️ Rename
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => handleDeleteBroker(broker.id, broker.name)}
                        style={{ background: "none", border: "none", color: "#ef4444", cursor: "pointer", fontSize: "0.78rem", fontWeight: 700 }}
                      >
                        🗑️ Delete Broker
                      </button>
                    </div>
                  </div>

                  {/* Emails Content Panels */}
                  <div style={{ padding: "1.25rem", display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(280px, 1fr))", gap: "1.5rem" }}>
                    
                    {/* PARS Column */}
                    <div style={{ display: "flex", flexDirection: "column", gap: "0.75rem" }}>
                      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", borderBottom: "2px solid #e2e8f0", paddingBottom: "0.35rem" }}>
                        <span style={{ fontSize: "0.8rem", fontWeight: 800, color: "#1e293b", textTransform: "uppercase" }}>🍁 PARS Emails (Canada Imports)</span>
                        <button
                          type="button"
                          onClick={() => { setAddingEmailToBrokerId(broker.id); setAddingEmailType("PARS"); setNewEmailVal(""); }}
                          style={{ background: "none", border: "none", color: "var(--clr-primary)", cursor: "pointer", fontSize: "0.75rem", fontWeight: 700 }}
                        >
                          ➕ Add
                        </button>
                      </div>
                      
                      {addingEmailToBrokerId === broker.id && addingEmailType === "PARS" && (
                        <div style={{ display: "flex", gap: "0.5rem", padding: "0.5rem", background: "#f1f5f9", borderRadius: "6px" }}>
                          <input
                            type="email"
                            placeholder="pars@broker.com"
                            value={newEmailVal}
                            onChange={e => setNewEmailVal(e.target.value)}
                            style={{ flex: 1, padding: "0.3rem 0.5rem", border: "1px solid #cbd5e1", borderRadius: "4px", fontSize: "0.8rem" }}
                            required
                          />
                          <button type="button" onClick={() => handleAddEmail(broker.id, "PARS")} style={{ padding: "0.3rem 0.6rem", fontSize: "0.75rem", background: "var(--clr-primary)", border: "none", color: "#fff", borderRadius: "4px", cursor: "pointer" }}>Save</button>
                          <button type="button" onClick={() => setAddingEmailToBrokerId(null)} style={{ padding: "0.3rem 0.6rem", fontSize: "0.75rem", background: "#fff", border: "1px solid #cbd5e1", color: "#475569", borderRadius: "4px", cursor: "pointer" }}>Cancel</button>
                        </div>
                      )}

                      {parsEmails.length === 0 ? (
                        <span style={{ fontSize: "0.8rem", color: "var(--ink-muted)", fontStyle: "italic", padding: "0.25rem 0" }}>No PARS emails added</span>
                      ) : (
                        <div style={{ display: "flex", flexDirection: "column", gap: "0.35rem" }}>
                          {parsEmails.map(email => (
                            <div key={email.id} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", background: "#fff", padding: "0.4rem 0.6rem", borderRadius: "6px", border: "1px solid #e2e8f0" }}>
                              {editingEmailId === email.id ? (
                                <div style={{ display: "flex", gap: "0.4rem", width: "100%" }}>
                                  <input
                                    type="email"
                                    value={editingEmailVal}
                                    onChange={e => setEditingEmailVal(e.target.value)}
                                    style={{ flex: 1, padding: "0.2rem 0.4rem", border: "1px solid #cbd5e1", borderRadius: "4px", fontSize: "0.8rem" }}
                                  />
                                  <button type="button" onClick={() => handleUpdateEmail(email.id)} style={{ padding: "0.2rem 0.4rem", fontSize: "0.7rem", background: "var(--clr-primary)", border: "none", color: "#fff", borderRadius: "4px", cursor: "pointer" }}>Save</button>
                                  <button type="button" onClick={() => setEditingEmailId(null)} style={{ padding: "0.2rem 0.4rem", fontSize: "0.7rem", background: "#fff", border: "1px solid #cbd5e1", color: "#475569", borderRadius: "4px", cursor: "pointer" }}>Cancel</button>
                                </div>
                              ) : (
                                <>
                                  <span style={{ fontSize: "0.82rem", color: "#334155", fontFamily: "monospace" }}>{email.email}</span>
                                  <div style={{ display: "flex", gap: "0.4rem" }}>
                                    <button type="button" onClick={() => { setEditingEmailId(email.id); setEditingEmailVal(email.email); setEditingEmailType(email.type); }} style={{ background: "none", border: "none", color: "var(--clr-primary)", cursor: "pointer", fontSize: "0.7rem" }} title="Edit"><i className="fas fa-edit"></i></button>
                                    <button type="button" onClick={() => handleDeleteEmail(email.id, email.email)} style={{ background: "none", border: "none", color: "#ef4444", cursor: "pointer", fontSize: "0.7rem" }} title="Delete"><i className="fas fa-trash-alt"></i></button>
                                  </div>
                                </>
                              )}
                            </div>
                          ))}
                        </div>
                      )}
                    </div>

                    {/* PAPS Column */}
                    <div style={{ display: "flex", flexDirection: "column", gap: "0.75rem" }}>
                      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", borderBottom: "2px solid #e2e8f0", paddingBottom: "0.35rem" }}>
                        <span style={{ fontSize: "0.8rem", fontWeight: 800, color: "#1e293b", textTransform: "uppercase" }}>🦅 PAPS Emails (US Imports)</span>
                        <button
                          type="button"
                          onClick={() => { setAddingEmailToBrokerId(broker.id); setAddingEmailType("PAPS"); setNewEmailVal(""); }}
                          style={{ background: "none", border: "none", color: "var(--clr-primary)", cursor: "pointer", fontSize: "0.75rem", fontWeight: 700 }}
                        >
                          ➕ Add
                        </button>
                      </div>

                      {addingEmailToBrokerId === broker.id && addingEmailType === "PAPS" && (
                        <div style={{ display: "flex", gap: "0.5rem", padding: "0.5rem", background: "#f1f5f9", borderRadius: "6px" }}>
                          <input
                            type="email"
                            placeholder="paps@broker.com"
                            value={newEmailVal}
                            onChange={e => setNewEmailVal(e.target.value)}
                            style={{ flex: 1, padding: "0.3rem 0.5rem", border: "1px solid #cbd5e1", borderRadius: "4px", fontSize: "0.8rem" }}
                            required
                          />
                          <button type="button" onClick={() => handleAddEmail(broker.id, "PAPS")} style={{ padding: "0.3rem 0.6rem", fontSize: "0.75rem", background: "var(--clr-primary)", border: "none", color: "#fff", borderRadius: "4px", cursor: "pointer" }}>Save</button>
                          <button type="button" onClick={() => setAddingEmailToBrokerId(null)} style={{ padding: "0.3rem 0.6rem", fontSize: "0.75rem", background: "#fff", border: "1px solid #cbd5e1", color: "#475569", borderRadius: "4px", cursor: "pointer" }}>Cancel</button>
                        </div>
                      )}

                      {papsEmails.length === 0 ? (
                        <span style={{ fontSize: "0.8rem", color: "var(--ink-muted)", fontStyle: "italic", padding: "0.25rem 0" }}>No PAPS emails added</span>
                      ) : (
                        <div style={{ display: "flex", flexDirection: "column", gap: "0.35rem" }}>
                          {papsEmails.map(email => (
                            <div key={email.id} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", background: "#fff", padding: "0.4rem 0.6rem", borderRadius: "6px", border: "1px solid #e2e8f0" }}>
                              {editingEmailId === email.id ? (
                                <div style={{ display: "flex", gap: "0.4rem", width: "100%" }}>
                                  <input
                                    type="email"
                                    value={editingEmailVal}
                                    onChange={e => setEditingEmailVal(e.target.value)}
                                    style={{ flex: 1, padding: "0.2rem 0.4rem", border: "1px solid #cbd5e1", borderRadius: "4px", fontSize: "0.8rem" }}
                                  />
                                  <button type="button" onClick={() => handleUpdateEmail(email.id)} style={{ padding: "0.2rem 0.4rem", fontSize: "0.7rem", background: "var(--clr-primary)", border: "none", color: "#fff", borderRadius: "4px", cursor: "pointer" }}>Save</button>
                                  <button type="button" onClick={() => setEditingEmailId(null)} style={{ padding: "0.2rem 0.4rem", fontSize: "0.7rem", background: "#fff", border: "1px solid #cbd5e1", color: "#475569", borderRadius: "4px", cursor: "pointer" }}>Cancel</button>
                                </div>
                              ) : (
                                <>
                                  <span style={{ fontSize: "0.82rem", color: "#334155", fontFamily: "monospace" }}>{email.email}</span>
                                  <div style={{ display: "flex", gap: "0.4rem" }}>
                                    <button type="button" onClick={() => { setEditingEmailId(email.id); setEditingEmailVal(email.email); setEditingEmailType(email.type); }} style={{ background: "none", border: "none", color: "var(--clr-primary)", cursor: "pointer", fontSize: "0.7rem" }} title="Edit"><i className="fas fa-edit"></i></button>
                                    <button type="button" onClick={() => handleDeleteEmail(email.id, email.email)} style={{ background: "none", border: "none", color: "#ef4444", cursor: "pointer", fontSize: "0.7rem" }} title="Delete"><i className="fas fa-trash-alt"></i></button>
                                  </div>
                                </>
                              )}
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}

function AddressBookManager() {
  const {
    frequentAddresses,
    saveFrequentAddress,
    updateFrequentAddress,
    deleteFrequentAddress
  } = useAppContext();

  const [search, setSearch] = useState("");
  const [editingId, setEditingId] = useState(null);
  
  const [name, setName] = useState("");
  const [address, setAddress] = useState("");
  const [city, setCity] = useState("");
  
  const [submitting, setSubmitting] = useState(false);
  const [msg, setMsg] = useState({ text: "", type: "" });

  const handleEdit = (addr) => {
    setEditingId(addr.id);
    setName(addr.name || "");
    setAddress(addr.address || "");
    setCity(addr.city || "");
    setMsg({ text: "", type: "" });
  };

  const handleCancel = () => {
    setEditingId(null);
    setName("");
    setAddress("");
    setCity("");
    setMsg({ text: "", type: "" });
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!name.trim() || !address.trim() || !city.trim()) {
      setMsg({ text: "All fields are required.", type: "error" });
      return;
    }
    setSubmitting(true);
    setMsg({ text: "", type: "" });
    try {
      if (editingId) {
        await updateFrequentAddress(editingId, name.trim(), address.trim(), city.trim());
        setMsg({ text: "Address updated successfully!", type: "success" });
        handleCancel();
      } else {
        await saveFrequentAddress({ name: name.trim(), address: address.trim(), city: city.trim() });
        setMsg({ text: "Address added successfully!", type: "success" });
        setName("");
        setAddress("");
        setCity("");
      }
    } catch (err) {
      setMsg({ text: err.message || "Failed to save address.", type: "error" });
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = async (id, addrName) => {
    if (!window.confirm(`Are you sure you want to delete "${addrName}" from your Address Book?`)) return;
    try {
      await deleteFrequentAddress(id);
      setMsg({ text: "Address deleted successfully.", type: "success" });
      if (editingId === id) handleCancel();
    } catch (err) {
      setMsg({ text: "Failed to delete address: " + err.message, type: "error" });
    }
  };

  const filtered = (frequentAddresses || []).filter(addr => {
    const query = search.toLowerCase();
    return (
      (addr.name || "").toLowerCase().includes(query) ||
      (addr.address || "").toLowerCase().includes(query) ||
      (addr.city || "").toLowerCase().includes(query)
    );
  });

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "1.5rem", marginTop: "1rem" }}>
      <div className="panel" style={{ padding: "1.5rem", borderRadius: "8px", border: "1px solid var(--line, #e2e8f0)", background: "#fff" }}>
        <h4 style={{ margin: "0 0 1rem 0", fontSize: "1rem", fontWeight: 700, color: "var(--clr-primary)" }}>
          {editingId ? "✏️ Edit Saved Address" : "➕ Save New Address"}
        </h4>
        
        {msg.text && (
          <div style={{
            padding: "0.75rem 1rem",
            borderRadius: "6px",
            marginBottom: "1rem",
            fontSize: "0.85rem",
            fontWeight: 500,
            background: msg.type === "success" ? "#ecfdf5" : "#fef2f2",
            color: msg.type === "success" ? "#065f46" : "#991b1b",
            border: msg.type === "success" ? "1px solid #a7f3d0" : "1px solid #fca5a5"
          }}>
            {msg.text}
          </div>
        )}

        <form onSubmit={handleSubmit} style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: "1rem", alignItems: "end" }}>
          <label style={{ display: "flex", flexDirection: "column", gap: "0.35rem", fontSize: "0.8rem", fontWeight: 700, color: "#475569" }}>
            Friendly Name (e.g. Monarch Brands)
            <input
              type="text"
              value={name}
              onChange={e => setName(e.target.value)}
              placeholder="e.g. Monarch Brands"
              style={{ padding: "0.45rem 0.6rem", border: "1px solid #cbd5e1", borderRadius: "6px", fontSize: "0.85rem", minHeight: "36px", outline: "none" }}
              required
            />
          </label>
          <label style={{ display: "flex", flexDirection: "column", gap: "0.35rem", fontSize: "0.8rem", fontWeight: 700, color: "#475569" }}>
            Street Address
            <input
              type="text"
              value={address}
              onChange={e => setAddress(e.target.value)}
              placeholder="e.g. 201 E Broad St"
              style={{ padding: "0.45rem 0.6rem", border: "1px solid #cbd5e1", borderRadius: "6px", fontSize: "0.85rem", minHeight: "36px", outline: "none" }}
              required
            />
          </label>
          <label style={{ display: "flex", flexDirection: "column", gap: "0.35rem", fontSize: "0.8rem", fontWeight: 700, color: "#475569" }}>
            City, State
            <input
              type="text"
              value={city}
              onChange={e => setCity(e.target.value)}
              placeholder="e.g. Philadelphia, PA"
              style={{ padding: "0.45rem 0.6rem", border: "1px solid #cbd5e1", borderRadius: "6px", fontSize: "0.85rem", minHeight: "36px", outline: "none" }}
              required
            />
          </label>
          <div style={{ display: "flex", gap: "0.5rem" }}>
            <button
              type="submit"
              disabled={submitting}
              className="btn-primary"
              style={{
                flex: 1,
                minHeight: "36px",
                padding: "0.45rem 1rem",
                borderRadius: "6px",
                border: "none",
                background: "var(--clr-primary)",
                color: "#fff",
                fontWeight: 600,
                fontSize: "0.85rem",
                cursor: "pointer",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                gap: "0.5rem"
              }}
            >
              {editingId ? "Save Changes" : "Save Address"}
            </button>
            {editingId && (
              <button
                type="button"
                onClick={handleCancel}
                className="btn-secondary"
                style={{
                  minHeight: "36px",
                  padding: "0.45rem 1rem",
                  borderRadius: "6px",
                  border: "1px solid #cbd5e1",
                  background: "#f8fafc",
                  color: "#475569",
                  fontWeight: 600,
                  fontSize: "0.85rem",
                  cursor: "pointer"
                }}
              >
                Cancel
              </button>
            )}
          </div>
        </form>
      </div>

      <div className="panel" style={{ padding: "1.5rem", borderRadius: "8px", border: "1px solid var(--line, #e2e8f0)", background: "#fff", display: "flex", flexDirection: "column", gap: "1rem" }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "1rem" }}>
          <h4 style={{ margin: 0, fontSize: "1rem", fontWeight: 700, color: "#1e293b" }}>
            Saved Addresses ({filtered.length})
          </h4>
          
          <div style={{ position: "relative", minWidth: "260px" }}>
            <i className="fas fa-search" style={{ position: "absolute", left: "10px", top: "50%", transform: "translateY(-50%)", color: "var(--ink-muted)", fontSize: "0.85rem" }}></i>
            <input
              type="text"
              placeholder="Search by name, address, or city..."
              value={search}
              onChange={e => setSearch(e.target.value)}
              style={{
                width: "100%",
                padding: "0.45rem 0.6rem 0.45rem 2rem",
                border: "1px solid #cbd5e1",
                borderRadius: "6px",
                fontSize: "0.85rem",
                boxSizing: "border-box",
                outline: "none"
              }}
            />
          </div>
        </div>

        {filtered.length === 0 ? (
          <div style={{ textAlign: "center", padding: "3rem 1rem", color: "var(--ink-muted)" }}>
            <i className="fas fa-address-book" style={{ fontSize: "2.5rem", marginBottom: "0.75rem", color: "#e2e8f0" }}></i>
            <p style={{ margin: 0, fontSize: "0.9rem", fontWeight: 500 }}>No matching saved addresses found.</p>
          </div>
        ) : (
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(280px, 1fr))", gap: "1rem" }}>
            {filtered.map(addr => (
              <div
                key={addr.id}
                style={{
                  border: editingId === addr.id ? "1px solid var(--clr-primary)" : "1px solid var(--line, #e2e8f0)",
                  borderRadius: "8px",
                  padding: "1rem",
                  background: editingId === addr.id ? "#f0fdf4" : "#f8fafc",
                  boxShadow: "0 1px 2px rgba(0,0,0,0.02)",
                  display: "flex",
                  flexDirection: "column",
                  justifyContent: "space-between",
                  gap: "0.75rem",
                  transition: "all 0.2s ease"
                }}
              >
                <div>
                  <div style={{ fontWeight: 800, color: "#1e293b", fontSize: "0.9rem", marginBottom: "0.35rem" }}>
                    {addr.name}
                  </div>
                  <div style={{ fontSize: "0.82rem", color: "#475569", marginBottom: "0.15rem" }}>
                    {addr.address}
                  </div>
                  <div style={{ fontSize: "0.82rem", color: "var(--ink-muted)", fontWeight: 500 }}>
                    {addr.city}
                  </div>
                </div>

                <div style={{ display: "flex", justifyContent: "flex-end", gap: "0.5rem", borderTop: "1px solid #e2e8f0", paddingTop: "0.75rem" }}>
                  <button
                    type="button"
                    onClick={() => handleEdit(addr)}
                    style={{
                      background: "none",
                      border: "none",
                      color: "var(--clr-primary)",
                      cursor: "pointer",
                      fontSize: "0.78rem",
                      fontWeight: 700,
                      display: "flex",
                      alignItems: "center",
                      gap: "0.25rem",
                      padding: "0.25rem 0.5rem",
                      borderRadius: "4px",
                      transition: "background 0.2s"
                    }}
                    onMouseEnter={e => e.currentTarget.style.background = "#e2e8f0"}
                    onMouseLeave={e => e.currentTarget.style.background = "none"}
                  >
                    <i className="fas fa-edit"></i> Edit
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDelete(addr.id, addr.name)}
                    style={{
                      background: "none",
                      border: "none",
                      color: "#ef4444",
                      cursor: "pointer",
                      fontSize: "0.78rem",
                      fontWeight: 700,
                      display: "flex",
                      alignItems: "center",
                      gap: "0.25rem",
                      padding: "0.25rem 0.5rem",
                      borderRadius: "4px",
                      transition: "background 0.2s"
                    }}
                    onMouseEnter={e => e.currentTarget.style.background = "#fee2e2"}
                    onMouseLeave={e => e.currentTarget.style.background = "none"}
                  >
                    <i className="fas fa-trash-alt"></i> Delete
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}


function CompanySettingsManager() {
  const { user, apiRequest, token, showToast, setUser } = useAppContext();
  const [formData, setFormData] = useState({
    name: user?.organization_name || "",
    address: user?.organization_address || "",
    city: user?.organization_city || "",
    state: user?.organization_state || "",
    zip: user?.organization_zip || "",
    country: user?.organization_country || "",
    phone: user?.organization_phone || "",
    email: user?.organization_email || "",
    website: user?.organization_website || "",
    logo_url: user?.organization_logo_url || ""
  });
  const [saving, setSaving] = useState(false);
  const logoInputRef = useRef(null);

  const handleChange = (e) => {
    setFormData(prev => ({ ...prev, [e.target.name]: e.target.value }));
  };

  const handleLogoChange = (e) => {
    const file = e.target.files[0];
    if (!file) return;
    if (file.size > 500 * 1024) {
      showToast("Logo must be under 500 KB", "error");
      return;
    }
    const reader = new FileReader();
    reader.onload = (ev) => {
      setFormData(prev => ({ ...prev, logo_url: ev.target.result }));
    };
    reader.readAsDataURL(file);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      const data = await apiRequest("/organizations/settings", {
        method: "PUT",
        body: JSON.stringify(formData)
      }, token);
      const updatedUser = {
        ...user,
        organization_name: data.name,
        organization_address: data.address,
        organization_city: data.city,
        organization_state: data.state,
        organization_zip: data.zip,
        organization_country: data.country,
        organization_phone: data.phone,
        organization_email: data.email,
        organization_website: data.website,
        organization_logo_url: data.logo_url
      };
      setUser(updatedUser);
      localStorage.setItem("tms_user", JSON.stringify(updatedUser));
      showToast("Company settings updated successfully!", "success");
    } catch (err) {
      showToast(err.message || "Failed to save company settings", "error");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div style={{ maxWidth: "800px", margin: "0 auto", padding: "1rem" }}>
      <div style={{ background: "var(--panel)", padding: "1.5rem", borderRadius: "8px", border: "1px solid var(--border)", marginBottom: "1rem" }}>
        <h3 style={{ marginTop: 0, marginBottom: "1.5rem", fontSize: "1.2rem", color: "var(--ink)" }}>
          <i className="fas fa-building" style={{ marginRight: "8px", color: "var(--clr-indigo)" }}></i>
          Company Profile & Contact Information
        </h3>
        
        <form onSubmit={handleSubmit} style={{ display: "flex", flexDirection: "column", gap: "1rem" }}>
          
          <div className="form-group">
            <label>Company Name (Legal Entity)</label>
            <input type="text" name="name" value={formData.name} onChange={handleChange} required className="input" />
          </div>

          <div style={{ display: "flex", gap: "1rem" }}>
            <div className="form-group" style={{ flex: 2 }}>
              <label>Address Line 1</label>
              <input type="text" name="address" value={formData.address} onChange={handleChange} className="input" />
            </div>
            <div className="form-group" style={{ flex: 1 }}>
              <label>City</label>
              <input type="text" name="city" value={formData.city} onChange={handleChange} className="input" />
            </div>
          </div>

          <div style={{ display: "flex", gap: "1rem" }}>
            <div className="form-group" style={{ flex: 1 }}>
              <label>State / Province</label>
              <input type="text" name="state" value={formData.state} onChange={handleChange} className="input" />
            </div>
            <div className="form-group" style={{ flex: 1 }}>
              <label>Postal / Zip Code</label>
              <input type="text" name="zip" value={formData.zip} onChange={handleChange} className="input" />
            </div>
            <div className="form-group" style={{ flex: 1 }}>
              <label>Country</label>
              <input type="text" name="country" value={formData.country} onChange={handleChange} className="input" />
            </div>
          </div>

          <div style={{ display: "flex", gap: "1rem" }}>
            <div className="form-group" style={{ flex: 1 }}>
              <label>Phone Number</label>
              <input type="text" name="phone" value={formData.phone} onChange={handleChange} className="input" />
            </div>
            <div className="form-group" style={{ flex: 1 }}>
              <label>Public Email</label>
              <input type="email" name="email" value={formData.email} onChange={handleChange} className="input" />
            </div>
          </div>

          <div className="form-group">
            <label>Website URL</label>
            <input type="url" name="website" value={formData.website} onChange={handleChange} className="input" placeholder="https://" />
          </div>
          
          {/* Logo Upload */}
          <div className="form-group">
            <label>Company Logo</label>
            <input
              type="file"
              ref={logoInputRef}
              accept="image/png,image/jpeg,image/svg+xml,image/webp"
              onChange={handleLogoChange}
              style={{ display: "none" }}
            />
            <div style={{ display: "flex", alignItems: "center", gap: "1rem" }}>
              {formData.logo_url ? (
                <div style={{ padding: "0.75rem", border: "1px dashed var(--border)", borderRadius: "6px", background: "var(--bg)", display: "inline-flex", alignItems: "center", gap: "1rem" }}>
                  <img src={formData.logo_url} alt="Logo Preview" style={{ maxHeight: "48px", maxWidth: "180px", objectFit: "contain" }} />
                  <button type="button" className="btn btn-secondary" style={{ padding: "0.3rem 0.6rem", fontSize: "0.78rem" }} onClick={() => { setFormData(prev => ({ ...prev, logo_url: "" })); logoInputRef.current.value = ""; }}>
                    <i className="fas fa-times" style={{ marginRight: "4px" }}></i>Remove
                  </button>
                </div>
              ) : (
                <button type="button" className="btn btn-secondary" onClick={() => logoInputRef.current.click()}>
                  <i className="fas fa-upload" style={{ marginRight: "6px" }}></i>Upload Logo
                </button>
              )}
              {formData.logo_url && (
                <button type="button" className="btn btn-secondary" onClick={() => logoInputRef.current.click()} style={{ fontSize: "0.8rem" }}>
                  <i className="fas fa-sync-alt" style={{ marginRight: "4px" }}></i>Change
                </button>
              )}
            </div>
            <div style={{ marginTop: "0.4rem", fontSize: "0.75rem", color: "var(--ink-muted)" }}>PNG, JPG, SVG, or WebP — max 500 KB. Stored and displayed on invoices, tracking pages, and documents.</div>
          </div>

          <div style={{ marginTop: "1rem", display: "flex", justifyContent: "flex-end" }}>
            <button type="submit" className="btn btn-primary" disabled={saving}>
              {saving ? (
                <><i className="fas fa-spinner fa-spin" style={{ marginRight: "6px" }}></i> Saving...</>
              ) : (
                <><i className="fas fa-save" style={{ marginRight: "6px" }}></i> Save Settings</>
              )}
            </button>
          </div>
          
        </form>
      </div>
    </div>
  );
}

export default function ToolsPage() {
  const { hasPermission, isAdmin } = useAppContext();
  const [libsLoaded, setLibsLoaded] = useState(false);
  
  // Tab control
  const [activeSubTab, setActiveSubTab] = useState("merger");

  // PDF Merger State
  const [uploadedFiles, setUploadedFiles] = useState([]);
  const [mergerPages, setMergerPages] = useState([]);
  const [outputName, setOutputName] = useState("");
  const [normalizeSize, setNormalizeSize] = useState(true);
  const [draggedIndex, setDraggedIndex] = useState(null);
  const fileInputRef = useRef(null);

  // Processing indicator
  const [processing, setProcessing] = useState(false);
  const [processingText, setProcessingText] = useState("");

  // Dynamic CDNs loader for PDF-LIB and PDFJS
  useEffect(() => {
    const loadScript = (src) => new Promise((resolve, reject) => {
      if (document.querySelector(`script[src="${src}"]`)) {
        resolve();
        return;
      }
      const script = document.createElement("script");
      script.src = src;
      script.onload = () => resolve();
      script.onerror = () => reject(new Error(`Failed to load ${src}`));
      document.head.appendChild(script);
    });

    Promise.all([
      loadScript("https://unpkg.com/pdf-lib@1.17.1/dist/pdf-lib.min.js"),
      loadScript("https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.min.js")
    ])
      .then(() => {
        window.pdfjsLib.GlobalWorkerOptions.workerSrc = "https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js";
        setLibsLoaded(true);
      })
      .catch((err) => {
        console.error("Failed to load PDF libraries:", err);
      });

    // Set default output filename
    const today = new Date().toISOString().split("T")[0];
    setOutputName(`Consolidated_Statement_${today}.pdf`);
  }, []);

  // Dynamically inject styles for the PDF Merger component (kept for backward-compatibility structure)
  useEffect(() => {
    const styleId = "pdf-merger-styles-bundle";
    let styleEl = document.getElementById(styleId);
    if (!styleEl) {
      styleEl = document.createElement("style");
      styleEl.id = styleId;
      document.head.appendChild(styleEl);
    }
    styleEl.innerHTML = `
        .pdf-merger-container {
          width: 100% !important;
          max-width: 100% !important;
          margin: 0 !important;
          padding: 0 1rem 1rem 1rem !important;
        }
        .pdf-merger-layout {
          display: grid;
          grid-template-columns: 1fr 340px;
          gap: 1.5rem;
          margin-top: 1.2rem;
          align-items: start;
          width: 100% !important;
          max-width: 100% !important;
        }
        .pdf-workspace {
          background: var(--panel, #fdfdfb);
          border: 1px solid var(--line, #e2e8f0);
          border-radius: var(--radius-lg, 12px);
          padding: 1.5rem;
          min-height: 550px;
          position: relative;
          display: flex;
          flex-direction: column;
          gap: 1.2rem;
          box-shadow: 0 1px 3px rgba(0,0,0,0.05);
        }
        .pdf-dropzone {
          border: 2px dashed var(--line-strong, #cbd5e1);
          border-radius: var(--radius-md, 8px);
          padding: 3rem 1.5rem;
          text-align: center;
          background: rgba(0,0,0,0.01);
          cursor: pointer;
          transition: all 0.2s ease-in-out;
          display: flex;
          flex-direction: column;
          align-items: center;
          justify-content: center;
          gap: 0.8rem;
        }
        .pdf-dropzone:hover, .pdf-dropzone.dragover {
          border-color: var(--clr-primary, #0ea5e9);
          background: var(--clr-primary-soft, rgba(14, 165, 233, 0.05));
          transform: translateY(-1px);
        }
        .pdf-dropzone i {
          font-size: 2.8rem;
          color: var(--clr-primary, #0ea5e9);
        }
        .pdf-dropzone h3 {
          margin: 0;
          font-size: 1.05rem;
          font-weight: 700;
        }
        .pdf-dropzone p {
          margin: 0;
          font-size: 0.8rem;
          color: var(--text-muted, #64748b);
        }
        .pdf-page-grid {
          display: grid;
          grid-template-columns: repeat(auto-fill, minmax(220px, 1fr));
          gap: 1.25rem;
          margin-top: 1rem;
        }
        .pdf-page-card {
          background: var(--panel, #ffffff);
          border: 2px solid var(--line, #e2e8f0);
          border-radius: var(--radius-md, 8px);
          padding: 0.5rem;
          display: flex;
          flex-direction: column;
          gap: 0.5rem;
          position: relative;
          cursor: grab;
          user-select: none;
          transition: all 0.2s ease;
        }
        .pdf-page-card:hover {
          transform: translateY(-2px);
          box-shadow: 0 4px 10px rgba(0,0,0,0.08);
        }
        .pdf-page-card:active {
          cursor: grabbing;
        }
        .pdf-page-header {
          display: flex;
          justify-content: space-between;
          align-items: center;
          font-size: 0.65rem;
          font-weight: 700;
          color: var(--ink-muted, #64748b);
          padding-bottom: 2px;
          border-bottom: 1px solid rgba(0,0,0,0.03);
        }
        .pdf-page-number-label {
          font-size: 0.8rem;
          font-weight: 800;
          color: var(--ink, #0f172a);
          margin-top: 2px;
          text-align: center;
        }
        .pdf-thumbnail-container {
          height: 280px;
          display: flex;
          align-items: center;
          justify-content: center;
          background: #f8fafc;
          border-radius: 4px;
          overflow: hidden;
          padding: 4px;
          position: relative;
        }
        .pdf-page-hover-overlay {
          position: absolute;
          inset: 0;
          background: rgba(15, 23, 42, 0.45);
          display: flex;
          align-items: center;
          justify-content: center;
          gap: 8px;
          opacity: 0;
          transition: opacity 0.2s ease;
          border-radius: 4px;
          z-index: 10;
        }
        .pdf-page-card:hover .pdf-page-hover-overlay {
          opacity: 1;
        }
        .pdf-overlay-btn {
          width: 32px;
          height: 32px;
          border-radius: 50%;
          background: #ffffff;
          color: var(--ink, #0f172a);
          border: none;
          display: flex;
          align-items: center;
          justify-content: center;
          cursor: pointer;
          font-size: 0.85rem;
          box-shadow: 0 2px 4px rgba(0,0,0,0.15);
          transition: all 0.15s ease;
        }
        .pdf-overlay-btn:hover {
          transform: scale(1.1);
          background: var(--clr-primary, #0ea5e9);
          color: #ffffff;
        }
        .pdf-overlay-btn.danger:hover {
          background: var(--clr-danger, #ef4444);
          color: #ffffff;
        }

        .pdf-color-theme-0 { border-color: #fca5a5 !important; }
        .pdf-color-theme-1 { border-color: #93c5fd !important; }
        .pdf-color-theme-2 { border-color: #86efac !important; }
        .pdf-color-theme-3 { border-color: #d8b4fe !important; }
        .pdf-color-theme-4 { border-color: #fdba74 !important; }
        .pdf-color-theme-5 { border-color: #99f6e4 !important; }

        .pdf-badge-theme-0 { background: #fee2e2 !important; color: #ef4444 !important; }
        .pdf-badge-theme-1 { background: #dbeafe !important; color: #3b82f6 !important; }
        .pdf-badge-theme-2 { background: #dcfce7 !important; color: #22c55e !important; }
        .pdf-badge-theme-3 { background: #f3e8ff !important; color: #a855f7 !important; }
        .pdf-badge-theme-4 { background: #ffedd5 !important; color: #f97316 !important; }
        .pdf-badge-theme-5 { background: #ccfbf1 !important; color: #14b8a6 !important; }

        .pdf-source-badge {
          display: inline-flex;
          align-items: center;
          justify-content: center;
          font-size: 0.6rem;
          font-weight: 800;
          padding: 2px 6px;
          border-radius: 4px;
          text-transform: uppercase;
        }
        .pdf-file-color-badge {
          width: 20px;
          height: 20px;
          border-radius: 4px;
          display: inline-flex;
          align-items: center;
          justify-content: center;
          font-weight: 800;
          font-size: 0.7rem;
          margin-right: 8px;
          flex-shrink: 0;
        }
        .pdf-add-card-placeholder {
          border: 2px dashed var(--line-strong, #cbd5e1);
          border-radius: 8px;
          height: 340px;
          display: flex;
          flex-direction: column;
          align-items: center;
          justify-content: center;
          cursor: pointer;
          color: var(--ink-muted, #64748b);
          gap: 8px;
          transition: all 0.2s ease;
          background: rgba(0,0,0,0.005);
        }
        .pdf-add-card-placeholder:hover {
          border-color: var(--clr-primary, #0ea5e9);
          color: var(--clr-primary, #0ea5e9);
          background: var(--clr-primary-soft, rgba(14, 165, 233, 0.03));
          transform: translateY(-2px);
        }
        .pdf-add-card-placeholder i {
          font-size: 1.8rem;
        }
        .pdf-add-card-placeholder span {
          font-size: 0.72rem;
          font-weight: 700;
        }
        .pdf-workspace-action-bar {
          display: flex;
          justify-content: space-between;
          align-items: center;
          border-bottom: 1px solid var(--line, #e2e8f0);
          padding-bottom: 0.8rem;
          margin-bottom: 0.5rem;
          flex-wrap: wrap;
          gap: 0.5rem;
        }
        .pdf-action-group {
          display: flex;
          align-items: center;
          gap: 0.5rem;
        }
        .pdf-control-panel {
          display: flex;
          flex-direction: column;
          gap: 1.25rem;
        }
        .pdf-panel-card {
          background: var(--panel, #ffffff);
          border: 1px solid var(--line, #e2e8f0);
          border-radius: var(--radius-lg, 12px);
          padding: 1.25rem;
          box-shadow: 0 1px 3px rgba(0,0,0,0.05);
        }
        .pdf-panel-card h3 {
          margin: 0 0 1rem;
          font-size: 0.88rem;
          font-weight: 700;
          text-transform: uppercase;
          letter-spacing: 0.05em;
          color: var(--ink-strong, #0f172a);
          display: flex;
          align-items: center;
          gap: 0.5rem;
        }
        .pdf-file-list {
          display: flex;
          flex-direction: column;
          gap: 0.5rem;
          max-height: 280px;
          overflow-y: auto;
        }
        .pdf-file-item {
          display: flex;
          justify-content: space-between;
          align-items: center;
          padding: 0.5rem;
          background: var(--panel-soft, #f8fafc);
          border: 1px solid var(--line, #e2e8f0);
          border-radius: 6px;
        }
        .pdf-file-details {
          flex: 1;
          min-width: 0;
          margin-right: 0.5rem;
          display: flex;
          align-items: center;
        }
        .pdf-file-name {
          font-size: 0.78rem;
          font-weight: 600;
          color: var(--ink, #0f172a);
          overflow: hidden;
          text-overflow: ellipsis;
          white-space: nowrap;
        }
        .pdf-file-meta {
          font-size: 0.68rem;
          color: var(--ink-muted, #64748b);
          margin-top: 2px;
        }
        .pdf-file-actions {
          display: flex;
          gap: 2px;
        }
        .pdf-file-btn {
          background: transparent;
          border: none;
          color: var(--ink-muted, #64748b);
          width: 20px;
          height: 20px;
          border-radius: 3px;
          display: flex;
          align-items: center;
          justify-content: center;
          cursor: pointer;
          font-size: 0.7rem;
        }
        .pdf-file-btn:hover:not(:disabled) {
          background: var(--panel, #e2e8f0);
          color: var(--ink, #0f172a);
        }
        .pdf-file-btn.danger:hover {
          color: var(--clr-danger, #ef4444);
        }
        .pdf-file-btn:disabled {
          opacity: 0.3;
          cursor: not-allowed;
        }
        .pdf-form-group {
          display: flex;
          flex-direction: column;
          gap: 0.4rem;
        }
        .pdf-form-group label {
          font-size: 0.72rem;
          font-weight: 700;
          color: var(--ink-muted, #64748b);
          text-transform: uppercase;
        }
        .pdf-form-group input[type="text"] {
          border: 1px solid var(--line-strong, #cbd5e1);
          background: var(--panel, #fff);
          color: var(--ink, #0f172a);
          border-radius: var(--radius-sm, 4px);
          padding: 0.4rem 0.6rem;
          font-size: 0.8rem;
          outline: none;
        }
        .pdf-form-group input[type="text"]:focus {
          border-color: var(--clr-primary, #0ea5e9);
        }
        .pdf-loader-overlay {
          position: absolute;
          inset: 0;
          background: rgba(255,255,255,0.85);
          display: flex;
          flex-direction: column;
          align-items: center;
          justify-content: center;
          gap: 1rem;
          z-index: 50;
          border-radius: var(--radius-lg, 12px);
        }
        .pdf-spinner {
          width: 32px;
          height: 32px;
          border: 3px dashed var(--clr-primary, #0ea5e9);
          border-top: 3px solid transparent;
          border-radius: 50%;
          animation: pdf-spin 0.8s linear infinite;
        }
        @keyframes pdf-spin {
          to { transform: rotate(360deg); }
        }
      `;
  }, []);

  // PDF Merger Helpers
  const triggerFileSelect = () => {
    fileInputRef.current?.click();
  };

  const handleFilesSelected = async (e) => {
    const files = e.target.files || e.dataTransfer?.files;
    if (!files || files.length === 0) return;

    setProcessing(true);
    setProcessingText("Loading and rendering PDF pages...");

    const newFiles = [];
    const newPages = [];
    let currentFileCount = uploadedFiles.length;

    for (let i = 0; i < files.length; i++) {
      const file = files[i];
      if (file.type !== "application/pdf" && !file.name.toLowerCase().endsWith(".pdf")) {
        alert(`Skipping "${file.name}" because it is not a PDF file.`);
        continue;
      }

      try {
        const arrayBuffer = await readFileAsArrayBuffer(file);
        const pdfjsDoc = await window.pdfjsLib.getDocument({ data: arrayBuffer.slice(0) }).promise;
        const fileId = `file_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
        const colorIdx = currentFileCount % 6;
        currentFileCount++;

        newFiles.push({
          id: fileId,
          name: file.name,
          size: file.size,
          pageCount: pdfjsDoc.numPages,
          arrayBuffer: arrayBuffer,
          pdfjsDoc: pdfjsDoc,
          colorIndex: colorIdx
        });

        for (let pageIdx = 0; pageIdx < pdfjsDoc.numPages; pageIdx++) {
          newPages.push({
            id: `page_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`,
            fileId: fileId,
            originalFileName: file.name,
            pageIndex: pageIdx,
            rotation: 0,
            colorIndex: colorIdx
          });
        }
      } catch (err) {
        console.error("Error reading PDF file:", err);
        alert(`Failed to load "${file.name}". The file may be password protected or corrupted.`);
      }
    }

    setUploadedFiles((prev) => [...prev, ...newFiles]);
    setMergerPages((prev) => [...prev, ...newPages]);
    setProcessing(false);
    if (fileInputRef.current) fileInputRef.current.value = "";
  };

  const sortPagesAlphabetically = () => {
    const pagesCopy = [...mergerPages];
    pagesCopy.sort((a, b) => {
      const nameA = a.originalFileName.toLowerCase();
      const nameB = b.originalFileName.toLowerCase();
      if (nameA < nameB) return -1;
      if (nameA > nameB) return 1;
      return a.pageIndex - b.pageIndex;
    });
    setMergerPages(pagesCopy);
  };

  const sortPagesByFileOrder = () => {
    const pagesCopy = [];
    uploadedFiles.forEach((file) => {
      const filePages = mergerPages.filter((p) => p.fileId === file.id);
      filePages.sort((a, b) => a.pageIndex - b.pageIndex);
      pagesCopy.push(...filePages);
    });
    setMergerPages(pagesCopy);
  };

  const rotateAllPages = () => {
    setMergerPages((prev) =>
      prev.map((p) => ({ ...p, rotation: (p.rotation + 90) % 360 }))
    );
  };

  const readFileAsArrayBuffer = (file) => {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result);
      reader.onerror = () => reject(reader.error);
      reader.readAsArrayBuffer(file);
    });
  };

  const removeFile = (fileId) => {
    setUploadedFiles((prev) => prev.filter((f) => f.id !== fileId));
    setMergerPages((prev) => prev.filter((p) => p.fileId !== fileId));
  };

  const moveFile = (idx, direction) => {
    const targetIdx = idx + direction;
    if (targetIdx < 0 || targetIdx >= uploadedFiles.length) return;

    const filesCopy = [...uploadedFiles];
    const temp = filesCopy[idx];
    filesCopy[idx] = filesCopy[targetIdx];
    filesCopy[targetIdx] = temp;

    setUploadedFiles(filesCopy);

    const pagesCopy = [];
    filesCopy.forEach((file) => {
      const filePages = mergerPages.filter((p) => p.fileId === file.id);
      filePages.sort((a, b) => a.pageIndex - b.pageIndex);
      pagesCopy.push(...filePages);
    });
    setMergerPages(pagesCopy);
  };

  const movePage = (idx, direction) => {
    const targetIdx = idx + direction;
    if (targetIdx < 0 || targetIdx >= mergerPages.length) return;

    const pagesCopy = [...mergerPages];
    const temp = pagesCopy[idx];
    pagesCopy[idx] = pagesCopy[targetIdx];
    pagesCopy[targetIdx] = temp;
    setMergerPages(pagesCopy);
  };

  const rotatePage = (idx) => {
    const pagesCopy = [...mergerPages];
    pagesCopy[idx].rotation = (pagesCopy[idx].rotation + 90) % 360;
    setMergerPages(pagesCopy);
  };

  const deletePage = (idx) => {
    const pagesCopy = [...mergerPages];
    pagesCopy.splice(idx, 1);
    setMergerPages(pagesCopy);
  };

  const clearAllMerger = () => {
    if (window.confirm("Are you sure you want to clear the workspace? All uploaded files will be removed.")) {
      setUploadedFiles([]);
      setMergerPages([]);
    }
  };

  const handleDragStartMerger = (e, index) => {
    setDraggedIndex(index);
    e.dataTransfer.effectAllowed = "move";
  };

  const handleDragOverMerger = (e) => {
    e.preventDefault();
  };

  const handleDropMerger = (e, index) => {
    e.preventDefault();
    if (draggedIndex === null || draggedIndex === index) return;

    const pagesCopy = [...mergerPages];
    const [draggedPage] = pagesCopy.splice(draggedIndex, 1);
    pagesCopy.splice(index, 0, draggedPage);

    setMergerPages(pagesCopy);
  };

  const handleDragEndMerger = () => {
    setDraggedIndex(null);
  };

  const compileMergedPdfBytes = async () => {
    const mergedPdf = await window.PDFLib.PDFDocument.create();
    const pdfLibDocsCache = {};

    for (let i = 0; i < mergerPages.length; i++) {
      const pageInfo = mergerPages[i];

      if (!pdfLibDocsCache[pageInfo.fileId]) {
        const file = uploadedFiles.find((f) => f.id === pageInfo.fileId);
        if (!file) throw new Error("Source file not found");
        
        try {
          pdfLibDocsCache[pageInfo.fileId] = await window.PDFLib.PDFDocument.load(file.arrayBuffer.slice(0), { ignoreEncryption: true });
        } catch (loadErr) {
          throw new Error(`Failed to load "${file.name}": ${loadErr.message || "Document may be password protected."}`);
        }
      }

      const srcDoc = pdfLibDocsCache[pageInfo.fileId];
      const [copiedPage] = await mergedPdf.copyPages(srcDoc, [pageInfo.pageIndex]);

      if (pageInfo.rotation > 0) {
        const originalRotation = copiedPage.getRotation().angle || 0;
        copiedPage.setRotation(window.PDFLib.degrees((originalRotation + pageInfo.rotation) % 360));
      }

      if (normalizeSize) {
        const originalWidth = copiedPage.getWidth();
        const originalHeight = copiedPage.getHeight();

        const isLandscape = originalWidth > originalHeight;
        const targetWidth = isLandscape ? 792 : 612;
        const targetHeight = isLandscape ? 612 : 792;

        const scale = Math.min(targetWidth / originalWidth, targetHeight / originalHeight);

        copiedPage.setSize(targetWidth, targetHeight);
        copiedPage.scaleContent(scale, scale);

        const tx = (targetWidth - originalWidth * scale) / 2;
        const ty = (targetHeight - originalHeight * scale) / 2;
        copiedPage.translateContent(tx, ty);
      }

      mergedPdf.addPage(copiedPage);
    }

    return await mergedPdf.save();
  };

  const mergeAndDownload = async () => {
    if (mergerPages.length === 0) return;

    setProcessing(true);
    setProcessingText("Compiling document and generating download...");

    try {
      const mergedPdfBytes = await compileMergedPdfBytes();

      let filename = outputName.trim();
      if (!filename) filename = "merged_document.pdf";
      if (!filename.toLowerCase().endsWith(".pdf")) filename += ".pdf";

      const blob = new Blob([mergedPdfBytes], { type: "application/pdf" });
      const url = URL.createObjectURL(blob);

      const a = document.createElement("a");
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();

      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    } catch (err) {
      console.error("Error merging PDFs:", err);
      alert("An error occurred while compiling your PDF files: " + (err.message || "See browser console for details."));
    } finally {
      setProcessing(false);
    }
  };

  if (!hasPermission("dashboard.view")) {
    return <p className="note" style={{ padding: "2rem" }}>You do not have permission to access tools.</p>;
  }

  return (
    <div className="pdf-merger-container">
      {/* Subtab Navigation */}
      <div className="tools-tabs-nav">
        <button
          className={`tools-tab-btn ${activeSubTab === "merger" ? "active" : ""}`}
          onClick={() => setActiveSubTab("merger")}
        >
          <i className="fas fa-object-group" style={{ marginRight: "6px" }}></i>
          PDF Merger
        </button>
        <button
          className={`tools-tab-btn ${activeSubTab === "fuelRates" ? "active" : ""}`}
          onClick={() => setActiveSubTab("fuelRates")}
        >
          <i className="fas fa-gas-pump" style={{ marginRight: "6px" }}></i>
          Fuel Price Compare
        </button>
        <button
          className={`tools-tab-btn ${activeSubTab === "letterhead" ? "active" : ""}`}
          onClick={() => setActiveSubTab("letterhead")}
        >
          <i className="fas fa-file-contract" style={{ marginRight: "6px" }}></i>
          Letterhead
        </button>
        <button
          className={`tools-tab-btn ${activeSubTab === "addresses" ? "active" : ""}`}
          onClick={() => setActiveSubTab("addresses")}
        >
          <i className="fas fa-address-book" style={{ marginRight: "6px" }}></i>
          Address Book
        </button>

        <button
          className={`tools-tab-btn ${activeSubTab === "customsBrokers" ? "active" : ""}`}
          onClick={() => setActiveSubTab("customsBrokers")}
        >
          <i className="fas fa-passport" style={{ marginRight: "6px" }}></i>
          Customs Brokers
        </button>

        <button
          className={`tools-tab-btn ${activeSubTab === "barcode" ? "active" : ""}`}
          onClick={() => setActiveSubTab("barcode")}
        >
          <i className="fas fa-barcode" style={{ marginRight: "6px" }}></i>
          Barcode Generator
        </button>

        {isAdmin && (
          <button 
            className={`tools-tab-btn ${activeSubTab === "settings" ? "active" : ""}`}
            onClick={() => setActiveSubTab("settings")}
          >
            <i className="fas fa-building" style={{ marginRight: "6px" }}></i>
            Company Settings
          </button>
        )}
      </div>

      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
        <div>
          <h3 style={{ margin: 0, fontSize: "1.1rem", fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.05em" }}>
            {activeSubTab === "fuelRates"
              ? "Ontario Esso Cardlock Fuel Price Comparison"
              : activeSubTab === "merger" 
              ? "PDF Document Merger" 
              : activeSubTab === "letterhead"
              ? "Official Letterhead Generator"
              : activeSubTab === "barcode"
              ? "Customs Barcode Label Generator"
              : activeSubTab === "addresses"
              ? "Frequent Address Book"
              : activeSubTab === "customsBrokers"
              ? "Customs Brokers Directory"
              : activeSubTab === "settings"
              ? "Company Settings"
              : "Admin Todo List"}
          </h3>
          <p style={{ margin: "4px 0 0", fontSize: "0.85rem", color: "var(--ink-muted)" }}>
            {activeSubTab === "fuelRates"
              ? "Upload daily AVAAL and Harnois price feeds to compare cardlock diesel rates across Ontario, track weekend locks, and identify optimal fleet cards."
              : activeSubTab === "merger" 
              ? "Merge receipts, Bills of Lading, and invoices locally. Free, secure, and 0 bytes server bandwidth."
              : activeSubTab === "letterhead"
              ? "Generate official company letterhead documents with authorized signature or download blank templates."
              : activeSubTab === "barcode"
              ? "Generate and print on-demand CBSA PARS (Canada) and CBP PAPS (USA) barcode stickers and Avery sheets."
              : activeSubTab === "addresses"
              ? "Manage and correct saved frequent pickup and delivery locations to streamline load entry."
              : activeSubTab === "customsBrokers"
              ? "Manage and update contact emails for customs brokers (PARS & PAPS) for logistics lookup."
              : activeSubTab === "settings"
              ? "Update company name, logo, address, and contact info for all generated documents."
              : "Track and manage admin tasks with due dates."}
          </p>
        </div>
      </div>

      {activeSubTab === "fuelRates" ? (
        <FuelRateComparator />
      ) : activeSubTab === "letterhead" ? (
        <LetterheadGenerator />
      ) : activeSubTab === "barcode" ? (
        <BarcodeLabelGenerator />
      ) : activeSubTab === "settings" ? (
        <CompanySettingsManager />
      ) : activeSubTab === "customsBrokers" ? (
        <CustomsBrokersManager />
      ) : activeSubTab === "addresses" ? (
        <AddressBookManager />
      ) : !libsLoaded ? (
        <div className="panel" style={{ padding: "3rem", textAlign: "center", marginTop: "1rem" }}>
          <div className="pdf-spinner" style={{ margin: "0 auto 1rem" }}></div>
          <p style={{ margin: 0, fontWeight: 600, color: "var(--ink-muted)" }}>Loading document engine libraries...</p>
        </div>
      ) : activeSubTab === "merger" ? (
        /* ==================== PDF MERGER WORKSPACE ==================== */
        <div className="pdf-merger-layout">
          <div 
            className="pdf-workspace"
            onDragOver={handleDragOverMerger}
            onDrop={(e) => {
              e.preventDefault();
              handleFilesSelected(e);
            }}
          >
            <input
              type="file"
              ref={fileInputRef}
              multiple
              accept="application/pdf"
              onChange={handleFilesSelected}
              style={{ display: "none" }}
            />

            {mergerPages.length > 0 && (
              <div className="pdf-workspace-action-bar">
                <div className="pdf-action-group">
                  <button type="button" className="btn btn-secondary" onClick={sortPagesAlphabetically} style={{ padding: "0.25rem 0.5rem", fontSize: "0.75rem", height: "30px", display: "inline-flex", alignItems: "center", gap: "4px" }}>
                    <i className="fas fa-sort-alpha-down"></i> Sort A-Z
                  </button>
                  <button type="button" className="btn btn-secondary" onClick={sortPagesByFileOrder} style={{ padding: "0.25rem 0.5rem", fontSize: "0.75rem", height: "30px", display: "inline-flex", alignItems: "center", gap: "4px" }}>
                    <i className="fas fa-sort-amount-down"></i> Sort by File
                  </button>
                  <button type="button" className="btn btn-secondary" onClick={rotateAllPages} style={{ padding: "0.25rem 0.5rem", fontSize: "0.75rem", height: "30px", display: "inline-flex", alignItems: "center", gap: "4px" }}>
                    <i className="fas fa-sync-alt"></i> Rotate All
                  </button>
                </div>
                <div className="pdf-action-group">
                  <button type="button" className="btn btn-secondary danger" onClick={() => { if (window.confirm("Are you sure you want to clear the workspace? All uploaded files will be removed.")) { setUploadedFiles([]); setMergerPages([]); } }} style={{ padding: "0.25rem 0.5rem", fontSize: "0.75rem", height: "30px", display: "inline-flex", alignItems: "center", gap: "4px" }}>
                    <i className="fas fa-trash-restore"></i> Reset All
                  </button>
                </div>
              </div>
            )}

            {mergerPages.length === 0 ? (
              <div
                className="pdf-dropzone"
                onClick={triggerFileSelect}
                style={{ flex: 1, minHeight: "450px" }}
              >
                <i className="fas fa-file-pdf"></i>
                <h3>Drag & drop PDF files here</h3>
                <p>or click to browse from your computer (multiple files supported)</p>
              </div>
            ) : (
              <div className="pdf-page-grid">
                {mergerPages.map((page, idx) => {
                  const file = uploadedFiles.find((f) => f.id === page.fileId);
                  const fileIdx = uploadedFiles.findIndex((f) => f.id === page.fileId);
                  const fileLetter = fileIdx >= 0 ? String.fromCharCode(65 + fileIdx) : "?";
                  
                  return (
                    <div
                      key={page.id}
                      className={`pdf-page-card pdf-color-theme-${page.colorIndex}`}
                      draggable
                      onDragStart={(e) => handleDragStartMerger(e, idx)}
                      onDragOver={handleDragOverMerger}
                      onDrop={(e) => handleDropMerger(e, idx)}
                      onDragEnd={handleDragEndMerger}
                      style={{ opacity: draggedIndex === idx ? 0.4 : 1 }}
                    >
                      <div className="pdf-page-header">
                        <span className={`pdf-source-badge pdf-badge-theme-${page.colorIndex}`} title={page.originalFileName}>
                          {fileLetter}-{page.pageIndex + 1}
                        </span>
                        <span style={{ fontSize: "0.58rem", color: "var(--ink-muted)", fontStyle: "italic" }}>
                          Original p.{page.pageIndex + 1}
                        </span>
                      </div>
                      
                      <PageThumbnail
                        file={file}
                        pageIndex={page.pageIndex}
                        rotation={page.rotation}
                      />

                      <div className="pdf-page-hover-overlay">
                        <button
                          type="button"
                          className="pdf-overlay-btn"
                          onClick={() => rotatePage(idx)}
                          title="Rotate 90°"
                        >
                          <i className="fas fa-sync-alt"></i>
                        </button>
                        <button
                          type="button"
                          className="pdf-overlay-btn danger"
                          onClick={() => deletePage(idx)}
                          title="Remove Page"
                        >
                          <i className="fas fa-trash-alt"></i>
                        </button>
                      </div>

                      <div className="pdf-page-number-label">
                        {idx + 1}
                      </div>
                    </div>
                  );
                })}

                {/* "+" Card Placeholder inside grid */}
                <div 
                  className="pdf-add-card-placeholder"
                  onClick={triggerFileSelect}
                  title="Upload more PDF files"
                >
                  <i className="fas fa-plus-circle"></i>
                  <span>Add PDF</span>
                </div>
              </div>
            )}

            {processing && (
              <div className="pdf-loader-overlay">
                <div className="pdf-spinner"></div>
                <p style={{ margin: 0, fontWeight: 700, fontSize: "0.85rem", color: "var(--ink)" }}>{processingText}</p>
              </div>
            )}
          </div>

          <div className="pdf-control-panel">
            <div className="pdf-panel-card">
              <h3><i className="fas fa-list-ul"></i> Loaded PDFs</h3>
              <div className="pdf-file-list">
                {uploadedFiles.length === 0 ? (
                  <div style={{ textAlign: "center", padding: "1.5rem 0", fontSize: "0.8rem", color: "var(--ink-muted)" }}>
                    No files loaded
                  </div>
                ) : (
                  uploadedFiles.map((file, idx) => {
                    const sizeMB = (file.size / (1024 * 1024)).toFixed(2);
                    const fileLetter = String.fromCharCode(65 + idx);
                    return (
                      <div key={file.id} className="pdf-file-item">
                        <div className="pdf-file-details">
                          <span className={`pdf-file-color-badge pdf-badge-theme-${file.colorIndex}`}>
                            {fileLetter}
                          </span>
                          <div style={{ minWidth: 0, flex: 1 }}>
                            <div className="pdf-file-name" title={file.name}>{file.name}</div>
                            <div className="pdf-file-meta">
                              {file.pageCount} page{file.pageCount > 1 ? "s" : ""} • {sizeMB} MB
                            </div>
                          </div>
                        </div>
                        <div className="pdf-file-actions">
                          <button
                            className="pdf-file-btn"
                            onClick={() => moveFile(idx, -1)}
                            disabled={idx === 0}
                          >
                            <i className="fas fa-arrow-up"></i>
                          </button>
                          <button
                            className="pdf-file-btn"
                            onClick={() => moveFile(idx, 1)}
                            disabled={idx === uploadedFiles.length - 1}
                          >
                            <i className="fas fa-arrow-down"></i>
                          </button>
                          <button
                            className="pdf-file-btn danger"
                            onClick={() => removeFile(file.id)}
                          >
                            <i className="fas fa-trash"></i>
                          </button>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </div>

            <div className="pdf-panel-card">
              <h3><i className="fas fa-sliders-h"></i> Export Options</h3>
              <div className="pdf-form-group">
                <label>Merged PDF Name</label>
                <input
                  type="text"
                  value={outputName}
                  onChange={(e) => setOutputName(e.target.value)}
                  placeholder="Consolidated_Statement.pdf"
                />
              </div>

              <div className="pdf-form-group" style={{ display: "flex", alignItems: "center", gap: "8px", margin: "14px 0" }}>
                <input
                  type="checkbox"
                  id="tools-normalize-size"
                  checked={normalizeSize}
                  onChange={(e) => setNormalizeSize(e.target.checked)}
                  style={{ width: "16px", height: "16px", margin: 0, cursor: "pointer" }}
                />
                <label htmlFor="tools-normalize-size" style={{ margin: 0, cursor: "pointer", fontSize: "0.78rem", fontWeight: 600 }}>
                  Standardize page sizes (US Letter)
                </label>
              </div>

              <button
                className="btn btn-primary"
                onClick={mergeAndDownload}
                disabled={mergerPages.length === 0}
                style={{ width: "100%", height: "40px", marginBottom: "8px" }}
              >
                <i className="fas fa-file-export" style={{ marginRight: "6px" }}></i>
                Merge & Download
              </button>
              
              <button
                className="btn btn-secondary"
                onClick={clearAllMerger}
                disabled={mergerPages.length === 0}
                style={{ width: "100%", height: "40px" }}
              >
                <i className="fas fa-trash-restore" style={{ marginRight: "6px" }}></i>
                Clear Workspace
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}

// React thumbnail renderer component using closures
function PageThumbnail({ file, pageIndex, rotation }) {
  const canvasRef = useRef(null);

  useEffect(() => {
    let active = true;
    
    const render = async () => {
      try {
        if (!file || !file.pdfjsDoc) return;
        const page = await file.pdfjsDoc.getPage(pageIndex + 1);

        const unscaledViewport = page.getViewport({ scale: 1.0 });
        const scale = 300 / unscaledViewport.width;
        const viewport = page.getViewport({ scale });

        const canvas = canvasRef.current;
        if (!canvas) return;

        const context = canvas.getContext("2d");
        canvas.width = viewport.width;
        canvas.height = viewport.height;

        if (active) {
          await page.render({
            canvasContext: context,
            viewport: viewport
          }).promise;
        }
      } catch (err) {
        console.error("Error rendering thumbnail page:", err);
      }
    };

    render();

    return () => {
      active = false;
    };
  }, [file, pageIndex]);

  return (
    <div className="pdf-thumbnail-container">
      <canvas
        ref={canvasRef}
        style={{
          maxWidth: "100%",
          maxHeight: "100%",
          boxShadow: "0 1px 3px rgba(0,0,0,0.1)",
          transform: `rotate(${rotation}deg)`,
          transition: "transform 0.2s ease-in-out",
          background: "#fff"
        }}
      />
    </div>
  );
}
