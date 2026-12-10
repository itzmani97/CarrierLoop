import { useEffect, useState } from "react";
import { useAppContext, formatCurrencyAmount } from "../context/AppContext";

export default function CustomersPage() {
  const {
    customers, filteredCustomers,
    customerSearch, setCustomerSearch,
    newCustomer, setNewCustomer,
    showCustomerModal, setShowCustomerModal,
    editingCustomerId,
    editCustomerRecord, saveCustomer, deleteCustomer, mergeCustomers,
    downloadSoaPdf, resetCustomerForm,
    loadTabSpecificData
  } = useAppContext();

  const [showMergeModal, setShowMergeModal] = useState(false);
  const [sourceCustomerId, setSourceCustomerId] = useState("");
  const [targetCustomerId, setTargetCustomerId] = useState("");
  const [isMerging, setIsMerging] = useState(false);
  const [mergeError, setMergeError] = useState("");

  const handleMergeSubmit = async (e) => {
    e.preventDefault();
    if (!sourceCustomerId || !targetCustomerId) {
      setMergeError("Please select both source and target customers.");
      return;
    }
    if (Number(sourceCustomerId) === Number(targetCustomerId)) {
      setMergeError("Source and target customers must be different.");
      return;
    }

    const sourceCust = customers.find(c => Number(c.id) === Number(sourceCustomerId));
    const targetCust = customers.find(c => Number(c.id) === Number(targetCustomerId));

    if (!window.confirm(`Are you absolutely sure you want to merge "${sourceCust?.name}" into "${targetCust?.name}"?\n\nThis will move all loads and invoices and permanently delete "${sourceCust?.name}". This action cannot be undone.`)) {
      return;
    }

    setIsMerging(true);
    setMergeError("");
    try {
      await mergeCustomers(Number(sourceCustomerId), Number(targetCustomerId));
      setShowMergeModal(false);
      setSourceCustomerId("");
      setTargetCustomerId("");
    } catch (err) {
      setMergeError(err.message || "Failed to merge customers.");
    } finally {
      setIsMerging(false);
    }
  };

  useEffect(() => {
    loadTabSpecificData("Customers");
  }, []);

  return (
    <>
      <div className="panel">
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "1rem" }}>
          <label style={{ flex: 1 }}>Search Customers
            <input type="text" value={customerSearch} onChange={(e) => setCustomerSearch(e.target.value)} placeholder="Search by name, contact info..." />
          </label>
          <div style={{ display: "flex", gap: "0.5rem", alignSelf: "flex-end" }}>
            <button type="button" className="action-button" onClick={() => { setMergeError(""); setShowMergeModal(true); }}>Merge Customers</button>
            <button type="button" onClick={() => { resetCustomerForm(); setShowCustomerModal(true); }}>Add Customer</button>
          </div>
        </div>
      </div>

      <div className="panel">
        <h3>Customer Directory</h3>
        {filteredCustomers.length === 0 ? (
          <p className="note">No customers found.</p>
        ) : (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Name</th><th>Contact Info</th><th>Address</th><th>Terms</th><th>Credit Limit</th>
                  <th>Insurance</th><th>Claims</th><th>YTD Revenue</th><th>Outstanding</th><th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {filteredCustomers.map((cust) => (
                  <tr key={cust.id}>
                    <td>{cust.name || "-"}</td>
                    <td style={{ maxWidth: "200px", whiteSpace: "pre-wrap", fontSize: "0.8em" }}>{cust.contact_info || "-"}</td>
                    <td style={{ maxWidth: "200px", whiteSpace: "pre-wrap", fontSize: "0.8em" }}>{cust.address || "-"}</td>
                    <td>{cust.payment_terms || "-"}</td>
                    <td>{cust.credit_limit ? formatCurrencyAmount(cust.credit_limit, "USD") : "-"}</td>
                    <td style={{ maxWidth: "150px", fontSize: "0.8em" }}>{cust.insurance_requirements || "-"}</td>
                    <td style={{ maxWidth: "150px", fontSize: "0.8em" }}>{cust.claims_history || "-"}</td>
                    <td>{cust.ytd_revenue_usd ? `${formatCurrencyAmount(cust.ytd_revenue_usd, "USD")}` : "-"}{cust.ytd_revenue_cad ? ` / ${formatCurrencyAmount(cust.ytd_revenue_cad, "CAD")}` : ""}</td>
                    <td>{cust.outstanding_usd ? `${formatCurrencyAmount(cust.outstanding_usd, "USD")}` : "-"}{cust.outstanding_cad ? ` / ${formatCurrencyAmount(cust.outstanding_cad, "CAD")}` : ""}</td>
                    <td>
                      <div className="inline-action">
                        <button type="button" onClick={() => downloadSoaPdf(cust.id, cust.name)}>SOA</button>
                        <button type="button" onClick={() => editCustomerRecord(cust)}>Edit</button>
                        <button type="button" className="danger-button" onClick={() => deleteCustomer(cust)}>Delete</button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Customer Modal */}
      {showCustomerModal && (
        <div className="load-drawer-backdrop" onClick={() => setShowCustomerModal(false)}>
          <aside className="load-drawer floating-drawer" onClick={(e) => e.stopPropagation()} style={{ width: "min(600px, 96%)", borderRadius: "12px", margin: "1rem" }}>
            <div className="load-drawer-header">
              <h3>{editingCustomerId ? "Edit Customer" : "Add Customer"}</h3>
              <button type="button" onClick={() => setShowCustomerModal(false)}>Close</button>
            </div>
            <form className="form-grid" onSubmit={saveCustomer} style={{ alignContent: "start" }}>
              <label>
                Name 
                <input type="text" value={newCustomer.name} onChange={(e) => setNewCustomer((s) => ({ ...s, name: e.target.value }))} required />
              </label>
              <label>
                Payment Terms (Days) 
                <input type="text" value={newCustomer.payment_terms} onChange={(e) => setNewCustomer((s) => ({ ...s, payment_terms: e.target.value }))} />
              </label>
              <label>
                Credit Limit (USD) 
                <input type="number" step="0.01" value={newCustomer.credit_limit} onChange={(e) => setNewCustomer((s) => ({ ...s, credit_limit: e.target.value }))} />
              </label>
              
              <label style={{ gridColumn: "1 / -1" }}>
                Contact Info 
                <textarea rows={3} value={newCustomer.contact_info} onChange={(e) => setNewCustomer((s) => ({ ...s, contact_info: e.target.value }))} />
              </label>
              <label style={{ gridColumn: "1 / -1" }}>
                Address 
                <textarea rows={3} value={newCustomer.address} onChange={(e) => setNewCustomer((s) => ({ ...s, address: e.target.value }))} />
              </label>
              <label style={{ gridColumn: "1 / -1" }}>
                Insurance Requirements 
                <textarea rows={3} value={newCustomer.insurance_requirements} onChange={(e) => setNewCustomer((s) => ({ ...s, insurance_requirements: e.target.value }))} />
              </label>
              <label style={{ gridColumn: "1 / -1" }}>
                Claims History 
                <textarea rows={3} value={newCustomer.claims_history} onChange={(e) => setNewCustomer((s) => ({ ...s, claims_history: e.target.value }))} />
              </label>
              
              <div style={{ gridColumn: "1 / -1", display: "flex", gap: "1rem", marginTop: "1rem" }}>
                <button type="submit">{editingCustomerId ? "Update Customer" : "Add Customer"}</button>
                <button type="button" className="action-button" onClick={() => setShowCustomerModal(false)}>Cancel</button>
              </div>
            </form>
          </aside>
        </div>
      )}

      {/* Merge Customers Modal */}
      {showMergeModal && (
        <div className="load-drawer-backdrop" onClick={() => setShowMergeModal(false)}>
          <aside className="load-drawer floating-drawer" onClick={(e) => e.stopPropagation()} style={{ width: "min(600px, 96%)", borderRadius: "12px", margin: "1rem" }}>
            <div className="load-drawer-header">
              <h3>Merge Customers</h3>
              <button type="button" onClick={() => setShowMergeModal(false)}>Close</button>
            </div>
            <form className="form-grid" onSubmit={handleMergeSubmit} style={{ alignContent: "start" }}>
              <div style={{ gridColumn: "1 / -1", marginBottom: "1rem", padding: "0.8rem", background: "rgba(245, 158, 11, 0.1)", border: "1px solid rgba(245, 158, 11, 0.3)", borderRadius: "6px", fontSize: "0.9em", color: "var(--ink)" }}>
                <strong>Warning:</strong> Merging is permanent. All loads and invoices from the <em>Source Customer</em> will be linked to the <em>Target Customer</em>, and the Source Customer will be deleted.
              </div>

              {mergeError && (
                <div style={{ gridColumn: "1 / -1", color: "var(--danger)", background: "rgba(239, 68, 68, 0.1)", padding: "0.8rem", borderRadius: "6px", marginBottom: "1rem" }}>
                  {mergeError}
                </div>
              )}

              <label style={{ gridColumn: "1 / -1" }}>
                Source Customer (Duplicate to delete)
                <select 
                  value={sourceCustomerId} 
                  onChange={(e) => setSourceCustomerId(e.target.value)} 
                  required
                  style={{ width: "100%", padding: "0.6rem 0.8rem", borderRadius: "var(--radius-md)", border: "1px solid var(--line)", background: "var(--panel)", color: "var(--ink)" }}
                >
                  <option value="">-- Select Source Customer --</option>
                  {customers.map((c) => (
                    <option key={c.id} value={c.id} disabled={Number(c.id) === Number(targetCustomerId)}>
                      {c.name} {c.outstanding_cad || c.outstanding_usd ? `(Outstanding: ${c.outstanding_usd ? `$${c.outstanding_usd} USD` : ''}${c.outstanding_usd && c.outstanding_cad ? ' / ' : ''}${c.outstanding_cad ? `$${c.outstanding_cad} CAD` : ''})` : ''}
                    </option>
                  ))}
                </select>
              </label>

              <label style={{ gridColumn: "1 / -1" }}>
                Target Customer (Master record to keep)
                <select 
                  value={targetCustomerId} 
                  onChange={(e) => setTargetCustomerId(e.target.value)} 
                  required
                  style={{ width: "100%", padding: "0.6rem 0.8rem", borderRadius: "var(--radius-md)", border: "1px solid var(--line)", background: "var(--panel)", color: "var(--ink)" }}
                >
                  <option value="">-- Select Target Customer --</option>
                  {customers.map((c) => (
                    <option key={c.id} value={c.id} disabled={Number(c.id) === Number(sourceCustomerId)}>
                      {c.name} {c.outstanding_cad || c.outstanding_usd ? `(Outstanding: ${c.outstanding_usd ? `$${c.outstanding_usd} USD` : ''}${c.outstanding_usd && c.outstanding_cad ? ' / ' : ''}${c.outstanding_cad ? `$${c.outstanding_cad} CAD` : ''})` : ''}
                    </option>
                  ))}
                </select>
              </label>

              <div style={{ gridColumn: "1 / -1", display: "flex", gap: "1rem", marginTop: "1rem" }}>
                <button type="submit" className="danger-button" disabled={isMerging}>
                  {isMerging ? "Merging..." : "Execute Merge"}
                </button>
                <button type="button" className="action-button" onClick={() => setShowMergeModal(false)}>Cancel</button>
              </div>
            </form>
          </aside>
        </div>
      )}
    </>
  );
}
