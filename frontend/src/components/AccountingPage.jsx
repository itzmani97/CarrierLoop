import { useState, useEffect, useMemo } from "react";
import { apiRequest, buildApiUrl } from "../api";
import { useAppContext } from "../context/AppContext";
import TollImporter from "./TollImporter";
import FuelImporter from "./FuelImporter";

const PAYMENT_METHODS = ["bank_transfer", "cheque", "cash", "credit_card", "wire", "eft", "other"];
const AP_CATEGORIES = ["Fuel", "Maintenance", "Insurance", "Office Expenses", "Tolls", "Parking", "Truck Wash", "Scale Tickets", "Rent", "Utilities", "Other"];
const ACCOUNT_TYPES = ["chequing", "savings", "credit_card", "cash", "other"];

const subTabs = [
  { key: "receivables", label: "Accounts Receivable", icon: "📥" },
  { key: "payables", label: "Accounts Payable", icon: "📤" },
  /* Driver Payroll and Pay Statements hidden as they are not currently used */
  { key: "owner-op", label: "Owner-Op Statements", icon: "🚛" },
  { key: "fuel", label: "Fuel Importer", icon: "⛽" },
  { key: "tolls", label: "Toll Importer", icon: "🛣️" },
  { key: "payments", label: "Payments", icon: "💰" },
  { key: "bank-accounts", label: "Bank Accounts", icon: "🏦" }
];


function fmt(n) { return Number(n || 0).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 }); }
function fmtDate(d) {
  if (!d) return "-";
  const isDateOnly = typeof d === "string" && (
    /^\d{4}-\d{2}-\d{2}$/.test(d) ||
    /^\d{4}-\d{2}-\d{2}T00:00:00/.test(d)
  );
  if (isDateOnly) {
    const [year, month, day] = d.substring(0, 10).split("-").map(Number);
    const dt = new Date(year, month - 1, day);
    return dt.toLocaleDateString("en-US", { year: "numeric", month: "short", day: "numeric" });
  }
  const dt = new Date(d);
  return isNaN(dt.getTime()) ? d : dt.toLocaleDateString("en-US", { year: "numeric", month: "short", day: "numeric" });
}
function methodLabel(m) { return (m || "").replace(/_/g, " ").replace(/\b\w/g, c => c.toUpperCase()); }

const inputStyle = { width: "100%", padding: "0.55rem 0.7rem", border: "1px solid var(--line-strong)", borderRadius: "var(--radius-md)", background: "var(--panel)", fontSize: "0.84rem" };
const labelStyle = { display: "grid", gap: "0.3rem", fontSize: "0.78rem", color: "var(--ink-muted)", fontWeight: 600, textTransform: "uppercase", letterSpacing: "0.04em" };
const btnPrimary = { background: "linear-gradient(180deg, var(--clr-primary) 0%, var(--clr-primary-hover) 100%)", color: "#fff", border: "1px solid var(--clr-primary-dark)", borderRadius: "var(--radius-md)", padding: "0.5rem 1rem", cursor: "pointer", fontWeight: 600, fontSize: "0.84rem" };
const btnDanger = { background: "linear-gradient(180deg, #ef4444 0%, var(--clr-danger) 100%)", color: "#fff", border: "1px solid rgba(220,38,38,0.4)", borderRadius: "var(--radius-md)", padding: "0.4rem 0.7rem", cursor: "pointer", fontWeight: 600, fontSize: "0.78rem" };
const btnSecondary = { background: "var(--panel)", color: "var(--ink)", border: "1px solid var(--line-strong)", borderRadius: "var(--radius-md)", padding: "0.4rem 0.7rem", cursor: "pointer", fontWeight: 600, fontSize: "0.78rem" };

function formatTitleCase(str) {
  if (!str) return "-";
  if (str === str.toUpperCase() && str.length > 3) {
    return str.toLowerCase().replace(/\b\w/g, (c) => c.toUpperCase());
  }
  return str;
}

function AgingBar({ items, currency }) {
  const total = (items || []).reduce((sum, item) => sum + (item[currency] || 0), 0);
  if (total === 0) {
    return (
      <div style={{ padding: "0.75rem", background: "var(--panel-soft)", borderRadius: "var(--radius-md)", border: "1px dashed var(--line-strong)", textAlign: "center", color: "var(--ink-muted)", fontSize: "0.82rem", margin: "0.5rem 0" }}>
        No outstanding {currency.toUpperCase()} aging balances.
      </div>
    );
  }
  const maxVal = Math.max(...items.map(i => i[currency] || 0), 1);
  const colors = ["#10b981", "#f59e0b", "#f97316", "#ef4444", "#991b1b"];
  return (
    <div style={{ display: "flex", gap: "0.5rem", alignItems: "flex-end", height: 80 }}>
      {items.map((item, idx) => {
        const val = item[currency] || 0;
        const h = Math.max((val / maxVal) * 60, val > 0 ? 4 : 0);
        return (
          <div key={item.bucket} style={{ flex: 1, display: "flex", flexDirection: "column", alignItems: "center", gap: 4 }}>
            <span style={{ fontSize: "0.65rem", fontWeight: 700, color: "var(--ink)" }}>{currency === "usd" ? "$" : "C$"}{Math.round(val).toLocaleString()}</span>
            <div style={{ width: "100%", height: h, background: colors[idx], borderRadius: 4 }} />
            <span style={{ fontSize: "0.65rem", color: "var(--ink-muted)", fontWeight: 600 }}>{item.bucket}</span>
          </div>
        );
      })}
    </div>
  );
}

export default function AccountingPage({ token, hasPermission }) {
  const {
    pendingPayroll,
    approvedPayroll,
    payrollLoading,
    fetchPendingPayroll,
    fetchApprovedPayroll,
    approveDriverPayroll,

    // Pay Statements
    statementsList,
    statementsLoading,
    fetchStatements,
    fetchCompileTrips,
    createStatement,
    deleteStatement,
    updateStatementStatus,
    // Owner-Op Statements
    ownerOpStatementsList,
    ownerOpStatementsLoading,
    fetchOwnerOpStatements,
    fetchCompileOwnerOpLoads,
    createOwnerOpStatement,
    updateOwnerOpStatement,
    deleteOwnerOpStatement,
    updateOwnerOpStatementStatus,
    getDriverDefaultTruckId,
    fleet,
    showToast,
    user,
    downloadSoaPdf
  } = useAppContext();

  const [submitting, setSubmitting] = useState(false);
  const [subTab, setSubTab] = useState("receivables");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  // Pay Statements Workspace States
  const [isCreatingStatement, setIsCreatingStatement] = useState(false);
  const [selectedDriverId, setSelectedDriverId] = useState("");
  const [statementStartDate, setStatementStartDate] = useState("");
  const [statementEndDate, setStatementEndDate] = useState("");
  const [compilingTripsLoading, setCompilingTripsLoading] = useState(false);

  const [workspaceTrips, setWorkspaceTrips] = useState([]);
  const [workspaceAdditions, setWorkspaceAdditions] = useState([]);
  const [workspaceDeductions, setWorkspaceDeductions] = useState([]);
  const [workspaceHstRate, setWorkspaceHstRate] = useState(0);
  const [workspaceNotes, setWorkspaceNotes] = useState("");

  // Owner-Op Statements Workspace States
  const [isCreatingOwnerOp, setIsCreatingOwnerOp] = useState(false);
  const [editingOwnerOpStatementId, setEditingOwnerOpStatementId] = useState(null);
  const [ownerOpStartDate, setOwnerOpStartDate] = useState("");
  const [ownerOpEndDate, setOwnerOpEndDate] = useState("");
  const [ownerOpDriverId, setOwnerOpDriverId] = useState("");
  const [compilingOwnerOpLoading, setCompilingOwnerOpLoading] = useState(false);
  const [selectedOwnerOpProfile, setSelectedOwnerOpProfile] = useState("");
  const [ownerOpPayTo, setOwnerOpPayTo] = useState("");
  const [ownerOpAddress, setOwnerOpAddress] = useState("");
  const [ownerOpEmail, setOwnerOpEmail] = useState("");
  const [ownerOpPhone, setOwnerOpPhone] = useState("");
  const [ownerOpTruckNumber, setOwnerOpTruckNumber] = useState("");
  const [ownerOpUsdRate, setOwnerOpUsdRate] = useState("1.35");
  const [ownerOpDispatchRate, setOwnerOpDispatchRate] = useState("10");
  const [ownerOpNotes, setOwnerOpNotes] = useState("");

  // Manual Trip States
  const [manualTripDate, setManualTripDate] = useState("");
  const [manualTripRoute, setManualTripRoute] = useState("");
  const [manualTripLoadId, setManualTripLoadId] = useState("");
  const [manualTripTruck, setManualTripTruck] = useState("");
  const [manualTripRate, setManualTripRate] = useState("");
  const [manualTripCurrency, setManualTripCurrency] = useState("USD");

  const [ownerOpLoads, setOwnerOpLoads] = useState([]);
  
  // Deductions: Fuel, IRP, Insurance, Trailer Rent, Tolls
  const [ownerOpFuel, setOwnerOpFuel] = useState("0");
  const [ownerOpIrp, setOwnerOpIrp] = useState("0");
  const [ownerOpInsurance, setOwnerOpInsurance] = useState("0");
  const [ownerOpTrailerRent, setOwnerOpTrailerRent] = useState("0");
  const [ownerOpTolls, setOwnerOpTolls] = useState("0");

  // Other Expenses list: Array of { id, remark, amount }
  const [ownerOpOtherExpenses, setOwnerOpOtherExpenses] = useState([]);
  const [newOtherExpenseRemark, setNewOtherExpenseRemark] = useState("");
  const [newOtherExpenseAmount, setNewOtherExpenseAmount] = useState("");

  // Profiles list loaded from localStorage for Owner-Ops
  const [ownerOpProfiles, setOwnerOpProfiles] = useState([]);

  // Read-only view state for displaying a statement details modal or block
  const [viewingOwnerOpStatement, setViewingOwnerOpStatement] = useState(null);

  const ownerOpCalculations = useMemo(() => {
    const usdRate = parseFloat(ownerOpUsdRate) || 1.35;
    const grossCad = ownerOpLoads.reduce((sum, load) => {
      const rate = parseFloat(load.adjusted_rate ?? load.rate) || 0;
      const converted = load.currency === "USD" ? rate * usdRate : rate;
      return sum + converted;
    }, 0);

    const dispatchFee = grossCad * ((parseFloat(ownerOpDispatchRate) || 0) / 100);
    const deductionsTotal = (parseFloat(ownerOpFuel) || 0) +
                            (parseFloat(ownerOpIrp) || 0) +
                            (parseFloat(ownerOpInsurance) || 0) +
                            (parseFloat(ownerOpTrailerRent) || 0) +
                            (parseFloat(ownerOpTolls) || 0) +
                            ownerOpOtherExpenses.reduce((sum, item) => sum + (parseFloat(item.amount) || 0), 0);

    const netPay = grossCad - dispatchFee - deductionsTotal;

    return {
      grossCad,
      dispatchFee,
      deductionsTotal,
      netPay
    };
  }, [ownerOpLoads, ownerOpUsdRate, ownerOpDispatchRate, ownerOpFuel, ownerOpIrp, ownerOpInsurance, ownerOpTrailerRent, ownerOpTolls, ownerOpOtherExpenses]);

  useEffect(() => {
    const saved = localStorage.getItem("paymaster_profiles");
    if (saved) {
      try {
        setOwnerOpProfiles(JSON.parse(saved));
      } catch (e) {
        console.error(e);
      }
    }
  }, []);

  const handleLoadOwnerOpProfile = (profileName) => {
    setSelectedOwnerOpProfile(profileName);
    if (!profileName) return;
    const profile = ownerOpProfiles.find(p => p.name === profileName);
    if (!profile) return;
    setOwnerOpPayTo(profile.driverPayTo || "");
    setOwnerOpAddress(profile.driverAddress || "");
    setOwnerOpEmail(profile.driverEmail || "");
    setOwnerOpPhone(profile.driverPhone || "");
    setOwnerOpTruckNumber(profile.driverTruck || "");
  };

  const handleSaveCurrentAsOwnerOpProfile = () => {
    const name = prompt("Enter a name for this profile (e.g. Corp A):");
    if (!name || !name.trim()) return;
    const trimmedName = name.trim();

    const profileData = {
      name: trimmedName,
      driverPayTo: ownerOpPayTo,
      driverAddress: ownerOpAddress,
      driverEmail: ownerOpEmail,
      driverPhone: ownerOpPhone,
      driverTruck: ownerOpTruckNumber
    };

    let updated = [...ownerOpProfiles];
    const existingIdx = updated.findIndex(p => p.name.toLowerCase() === trimmedName.toLowerCase());
    if (existingIdx !== -1) {
      if (!window.confirm(`A profile named "${trimmedName}" already exists. Overwrite it?`)) return;
      updated[existingIdx] = profileData;
    } else {
      updated.push(profileData);
    }

    setOwnerOpProfiles(updated);
    localStorage.setItem("paymaster_profiles", JSON.stringify(updated));
    setSelectedOwnerOpProfile(trimmedName);
    showToast(`Profile "${trimmedName}" saved successfully!`);
  };

  const handleDeleteActiveOwnerOpProfile = () => {
    if (!selectedOwnerOpProfile) return;
    if (!window.confirm(`Delete profile "${selectedOwnerOpProfile}"?`)) return;

    const updated = ownerOpProfiles.filter(p => p.name !== selectedOwnerOpProfile);
    setOwnerOpProfiles(updated);
    localStorage.setItem("paymaster_profiles", JSON.stringify(updated));
    setSelectedOwnerOpProfile("");
    showToast("Profile deleted.");
  };

  const handleOwnerOpDriverChange = (driverId) => {
    setOwnerOpDriverId(driverId);
    if (!driverId) return;
    const drv = (fleet.drivers || []).find(d => String(d.id) === String(driverId));
    if (!drv) return;

    setOwnerOpPayTo(drv.corporation_name || drv.full_name || "");
    setOwnerOpAddress(drv.address || "");
    setOwnerOpEmail(drv.email || "");
    setOwnerOpPhone(drv.phone || "");

    const defaultTruckId = getDriverDefaultTruckId(driverId);
    if (defaultTruckId) {
      const truck = (fleet.trucks || []).find(t => String(t.id) === String(defaultTruckId));
      if (truck) setOwnerOpTruckNumber(truck.unit_number || "");
    }
  };

  const handleCompileOwnerOpLoads = async () => {
    if (!ownerOpStartDate || !ownerOpEndDate) {
      showToast("Please select start and end dates.");
      return;
    }
    setCompilingOwnerOpLoading(true);
    try {
      const compiledLoads = await fetchCompileOwnerOpLoads(ownerOpStartDate, ownerOpEndDate, ownerOpDriverId);
      setOwnerOpLoads(compiledLoads);
      if (compiledLoads.length > 0 && !ownerOpTruckNumber) {
        const firstTruck = compiledLoads.find(l => l.truck_number)?.truck_number;
        if (firstTruck) setOwnerOpTruckNumber(firstTruck);
      }
      showToast(`Compiled ${compiledLoads.length} loads.`);
    } catch (err) {
      showToast(err.message || "Failed to compile loads.");
    } finally {
      setCompilingOwnerOpLoading(false);
    }
  };

  const handleEditOwnerOpStatement = (stmt) => {
    setEditingOwnerOpStatementId(stmt.id);
    setOwnerOpStartDate(stmt.start_date ? stmt.start_date.substring(0, 10) : "");
    setOwnerOpEndDate(stmt.end_date ? stmt.end_date.substring(0, 10) : "");
    setOwnerOpPayTo(stmt.pay_to || "");
    setOwnerOpAddress(stmt.address || "");
    setOwnerOpEmail(stmt.email || "");
    setOwnerOpPhone(stmt.phone || "");
    setOwnerOpTruckNumber(stmt.truck_number || "");
    setOwnerOpUsdRate(String(stmt.usd_rate || 1.35));
    setOwnerOpDispatchRate(String(stmt.dispatch_rate || 0));
    setOwnerOpNotes(stmt.notes || "");
    setOwnerOpLoads(stmt.loads || []);
    
    // Parse deductions
    const fuelItem = (stmt.deductions || []).find(d => d.remark === "Fuel");
    setOwnerOpFuel(fuelItem ? String(fuelItem.amount) : "0");
    const irpItem = (stmt.deductions || []).find(d => d.remark === "IRP");
    setOwnerOpIrp(irpItem ? String(irpItem.amount) : "0");
    const insItem = (stmt.deductions || []).find(d => d.remark === "Insurance");
    setOwnerOpInsurance(insItem ? String(insItem.amount) : "0");
    const rentItem = (stmt.deductions || []).find(d => d.remark === "Trailer Rent");
    setOwnerOpTrailerRent(rentItem ? String(rentItem.amount) : "0");
    const tollsItem = (stmt.deductions || []).find(d => d.remark === "Tolls");
    setOwnerOpTolls(tollsItem ? String(tollsItem.amount) : "0");

    // Other expenses
    const standardRemarks = ["Fuel", "IRP", "Insurance", "Trailer Rent", "Tolls"];
    const otherExp = (stmt.deductions || []).filter(d => !standardRemarks.includes(d.remark));
    setOwnerOpOtherExpenses(otherExp.map((d, i) => ({ id: Date.now() + i, remark: d.remark, amount: d.amount })));

    setViewingOwnerOpStatement(null);
    setIsCreatingOwnerOp(true);
  };

  const handleDownloadOwnerOpPdf = async (stmt) => {
    try {
      const res = await fetch(buildApiUrl(`/statements/owner-op/${stmt.id}/pdf?t=${Date.now()}`), {
        headers: { Authorization: `Bearer ${token}` }
      });
      if (!res.ok) throw new Error((await res.json().catch(() => ({}))).message || "Failed to download PDF");
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `statement-${stmt.statement_number || stmt.id}.pdf`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    } catch (err) {
      showToast(err.message || "Failed to download statement PDF");
    }
  };

  const handleOwnerOpRateChange = (idx, val) => {
    setOwnerOpLoads(prev => prev.map((l, i) => i === idx ? { ...l, adjusted_rate: val } : l));
  };

  const handleOwnerOpRouteChange = (idx, val) => {
    setOwnerOpLoads(prev => prev.map((l, i) => i === idx ? { ...l, route: val } : l));
  };

  const handleMoveOwnerOpLoad = (idx, direction) => {
    setOwnerOpLoads(prev => {
      const copy = [...prev];
      if (direction === "up" && idx > 0) {
        const temp = copy[idx];
        copy[idx] = copy[idx - 1];
        copy[idx - 1] = temp;
      } else if (direction === "down" && idx < copy.length - 1) {
        const temp = copy[idx];
        copy[idx] = copy[idx + 1];
        copy[idx + 1] = temp;
      }
      return copy;
    });
  };

  const handleAddManualTrip = () => {
    const routeVal = manualTripRoute.trim();
    if (!routeVal) {
      showToast("Please enter a route/description.");
      return;
    }
    const rateVal = parseFloat(manualTripRate) || 0;
    const newTrip = {
      id: `manual-${Date.now()}`,
      pickup_date: manualTripDate || new Date().toISOString().substring(0, 10),
      route: routeVal,
      load_id: manualTripLoadId || "MANUAL",
      internal_load_number: "",
      truck_number: manualTripTruck || ownerOpTruckNumber || "",
      rate: rateVal,
      adjusted_rate: rateVal,
      currency: manualTripCurrency,
      load_notes: "Manually added to statement"
    };
    setOwnerOpLoads(prev => [...prev, newTrip]);
    
    // Reset fields
    setManualTripRoute("");
    setManualTripLoadId("");
    setManualTripRate("");
  };

  const handleRemoveOwnerOpLoad = (idx) => {
    setOwnerOpLoads(prev => prev.filter((_, i) => i !== idx));
  };

  const handleAddOtherExpense = () => {
    const remark = newOtherExpenseRemark.trim();
    const amt = parseFloat(newOtherExpenseAmount);
    if (!remark || isNaN(amt)) {
      showToast("Please enter a valid description and amount.");
      return;
    }
    setOwnerOpOtherExpenses(prev => [...prev, { id: Date.now(), remark, amount: amt }]);
    setNewOtherExpenseRemark("");
    setNewOtherExpenseAmount("");
  };

  const handleRemoveOtherExpense = (id) => {
    setOwnerOpOtherExpenses(prev => prev.filter(oe => oe.id !== id));
  };

  const handleSaveOwnerOpStatement = async (e) => {
    if (e) e.preventDefault();
    if (!ownerOpLoads.length) {
      showToast("Cannot save a statement with no loads.");
      return;
    }
    try {
      const statementPayload = {
        pay_to: ownerOpPayTo,
        address: ownerOpAddress,
        email: ownerOpEmail,
        phone: ownerOpPhone,
        truck_number: ownerOpTruckNumber,
        start_date: ownerOpStartDate,
        end_date: ownerOpEndDate,
        usd_rate: parseFloat(ownerOpUsdRate) || 1.35,
        dispatch_rate: parseFloat(ownerOpDispatchRate) || 0,
        loads: ownerOpLoads,
        deductions: [
          { remark: "Fuel", amount: parseFloat(ownerOpFuel) || 0 },
          { remark: "IRP", amount: parseFloat(ownerOpIrp) || 0 },
          { remark: "Insurance", amount: parseFloat(ownerOpInsurance) || 0 },
          { remark: "Trailer Rent", amount: parseFloat(ownerOpTrailerRent) || 0 },
          { remark: "Tolls", amount: parseFloat(ownerOpTolls) || 0 },
          ...ownerOpOtherExpenses.map(oe => ({ remark: oe.remark, amount: oe.amount }))
        ],
        notes: ownerOpNotes
      };

      if (editingOwnerOpStatementId) {
        await updateOwnerOpStatement(editingOwnerOpStatementId, statementPayload);
      } else {
        await createOwnerOpStatement(statementPayload);
      }
      setIsCreatingOwnerOp(false);
      setEditingOwnerOpStatementId(null);
      // Reset form
      setOwnerOpLoads([]);
      setOwnerOpOtherExpenses([]);
      setOwnerOpStartDate("");
      setOwnerOpEndDate("");
      setOwnerOpPayTo("");
      setOwnerOpAddress("");
      setOwnerOpEmail("");
      setOwnerOpPhone("");
      setOwnerOpTruckNumber("");
      setOwnerOpFuel("0");
      setOwnerOpIrp("0");
      setOwnerOpInsurance("0");
      setOwnerOpTrailerRent("0");
      setOwnerOpTolls("0");
      setOwnerOpNotes("");
    } catch (err) {
      showToast(err.message || "Failed to save statement.");
    }
  };

  const [newAdditionForm, setNewAdditionForm] = useState({ type: "HST", description: "", amount: "" });
  const [newDeductionForm, setNewDeductionForm] = useState({ description: "", amount: "" });

  useEffect(() => {
    if (subTab === "payroll") {
      fetchPendingPayroll();
      fetchApprovedPayroll();
    } else if (subTab === "statements") {
      fetchStatements();
    } else if (subTab === "owner-op") {
      fetchOwnerOpStatements();
    }
  }, [subTab]);

  const handleCompileTrips = async () => {
    if (!selectedDriverId || !statementStartDate || !statementEndDate) {
      showToast("Please select a driver, start date, and end date.");
      return;
    }
    setCompilingTripsLoading(true);
    try {
      const data = await fetchCompileTrips(selectedDriverId, statementStartDate, statementEndDate);
      setWorkspaceTrips(data.map((trip, idx) => ({
        ...trip,
        adjusted_loaded_miles: trip.adjusted_loaded_miles !== undefined && trip.adjusted_loaded_miles !== null ? trip.adjusted_loaded_miles : trip.loaded_miles,
        adjusted_empty_miles: trip.adjusted_empty_miles !== undefined && trip.adjusted_empty_miles !== null ? trip.adjusted_empty_miles : trip.empty_miles,
        adjusted_mileage_rate: trip.adjusted_mileage_rate !== undefined && trip.adjusted_mileage_rate !== null ? trip.adjusted_mileage_rate : (trip.mileage_rate || 0.65),
        adjusted_flat_rate: trip.adjusted_flat_rate !== undefined && trip.adjusted_flat_rate !== null ? trip.adjusted_flat_rate : (trip.flat_rate || 0),
        adjusted_accessorials: trip.adjusted_accessorials !== undefined && trip.adjusted_accessorials !== null ? trip.adjusted_accessorials : (trip.accessorials_pay || 0),
        adjusted_deductions: trip.adjusted_deductions !== undefined && trip.adjusted_deductions !== null ? trip.adjusted_deductions : (trip.deductions_amount || 0)
      })));
      setWorkspaceAdditions([]);
      setWorkspaceDeductions([]);
      setWorkspaceNotes("");
      setWorkspaceHstRate(0);
    } catch (err) {
      showToast("Failed to compile trips: " + err.message);
    } finally {
      setCompilingTripsLoading(false);
    }
  };

  const handleMoveTrip = (index, direction) => {
    const nextIdx = index + direction;
    if (nextIdx < 0 || nextIdx >= workspaceTrips.length) return;
    const tripsCopy = [...workspaceTrips];
    const temp = tripsCopy[index];
    tripsCopy[index] = tripsCopy[nextIdx];
    tripsCopy[nextIdx] = temp;
    setWorkspaceTrips(tripsCopy);
  };

  const handleTripFieldChange = (index, field, value) => {
    const tripsCopy = [...workspaceTrips];
    tripsCopy[index] = {
      ...tripsCopy[index],
      [field]: value === "" ? "" : Number(value)
    };
    setWorkspaceTrips(tripsCopy);
  };

  const handleAddAddition = () => {
    if (!newAdditionForm.amount) return;
    setWorkspaceAdditions(prev => [...prev, { ...newAdditionForm, amount: Number(newAdditionForm.amount) }]);
    setNewAdditionForm({ type: "HST", description: "", amount: "" });
  };

  const handleDeleteAddition = (idx) => {
    setWorkspaceAdditions(prev => prev.filter((_, i) => i !== idx));
  };

  const handleAddDeduction = () => {
    if (!newDeductionForm.amount) return;
    setWorkspaceDeductions(prev => [...prev, { ...newDeductionForm, amount: Number(newDeductionForm.amount) }]);
    setNewDeductionForm({ description: "", amount: "" });
  };

  const handleDeleteDeduction = (idx) => {
    setWorkspaceDeductions(prev => prev.filter((_, i) => i !== idx));
  };

  const handleSaveStatement = async (e) => {
    e.preventDefault();
    if (workspaceTrips.length === 0) {
      showToast("Cannot create a statement with zero trips.");
      return;
    }
    setSubmitting(true);
    try {
      const payload = {
        driver_id: Number(selectedDriverId),
        start_date: statementStartDate,
        end_date: statementEndDate,
        additions: workspaceAdditions,
        deductions: workspaceDeductions,
        hst_rate: Number(workspaceHstRate) || 0,
        notes: workspaceNotes,
        trips: workspaceTrips
      };
      await createStatement(payload);
      setIsCreatingStatement(false);
      setSelectedDriverId("");
      setStatementStartDate("");
      setStatementEndDate("");
      setWorkspaceTrips([]);
      setWorkspaceAdditions([]);
      setWorkspaceDeductions([]);
      setWorkspaceNotes("");
    } catch (err) {
      showToast("Failed to save statement: " + err.message);
    } finally {
      setSubmitting(false);
    }
  };

  const calculatedTotals = useMemo(() => {
    let tripsGross = 0;
    let tripsDeductions = 0;

    workspaceTrips.forEach(trip => {
      const loaded = trip.adjusted_loaded_miles !== undefined && trip.adjusted_loaded_miles !== null 
        ? Number(trip.adjusted_loaded_miles) 
        : Number(trip.loaded_miles || 0);

      const empty = trip.adjusted_empty_miles !== undefined && trip.adjusted_empty_miles !== null 
        ? Number(trip.adjusted_empty_miles) 
        : Number(trip.empty_miles || 0);

      const rate = trip.adjusted_mileage_rate !== undefined && trip.adjusted_mileage_rate !== null 
        ? Number(trip.adjusted_mileage_rate) 
        : Number(trip.mileage_rate || 0);

      const flat = trip.adjusted_flat_rate !== undefined && trip.adjusted_flat_rate !== null 
        ? Number(trip.adjusted_flat_rate) 
        : Number(trip.flat_rate || 0);

      const acc = trip.adjusted_accessorials !== undefined && trip.adjusted_accessorials !== null 
        ? Number(trip.adjusted_accessorials) 
        : Number(trip.accessorials_pay || 0);

      const ded = trip.adjusted_deductions !== undefined && trip.adjusted_deductions !== null 
        ? Number(trip.adjusted_deductions) 
        : Number(trip.deductions_amount || 0);

      let tripGross = 0;
      if (flat > 0) {
        tripGross = flat + acc;
      } else {
        tripGross = (loaded * rate) + (empty * 0.50) + acc;
      }

      tripsGross += tripGross;
      tripsDeductions += ded;
    });

    const additionsTotal = workspaceAdditions.reduce((sum, item) => sum + (Number(item.amount) || 0), 0);
    const deductionsTotal = workspaceDeductions.reduce((sum, item) => sum + (Number(item.amount) || 0), 0);

    const grossPay = tripsGross + additionsTotal;
    const finalDeductions = tripsDeductions + deductionsTotal;
    const hstAmount = grossPay * (Number(workspaceHstRate || 0) / 100);
    const netPay = grossPay + hstAmount - finalDeductions;

    return {
      grossPay,
      deductionsTotal: finalDeductions,
      hstAmount,
      netPay
    };
  }, [workspaceTrips, workspaceAdditions, workspaceDeductions, workspaceHstRate]);

  // AR data
  const [arSummary, setArSummary] = useState(null);
  const [paymentsList, setPaymentsList] = useState([]);

  // AP data
  const [apSummary, setApSummary] = useState(null);
  const [payablesList, setPayablesList] = useState([]);
  const [payableFilter, setPayableFilter] = useState("all");

  // Vendor payments
  const [vendorPaymentsList, setVendorPaymentsList] = useState([]);

  // Bank accounts
  const [bankAccounts, setBankAccounts] = useState([]);

  // Vendor names for autocomplete
  const [vendorNames, setVendorNames] = useState([]);
  const [vendorSearch, setVendorSearch] = useState("");
  const [showVendorDropdown, setShowVendorDropdown] = useState(false);
  const [highlightedVendorIdx, setHighlightedVendorIdx] = useState(-1);

  // Invoice search for payment autocomplete
  const [invoiceSearchResults, setInvoiceSearchResults] = useState([]);
  const [invoiceSearch, setInvoiceSearch] = useState("");
  const [showInvoiceDropdown, setShowInvoiceDropdown] = useState(false);
  const [highlightedInvoiceIdx, setHighlightedInvoiceIdx] = useState(-1);
  const [selectedInvoiceDisplay, setSelectedInvoiceDisplay] = useState("");

  // Modals
  const [showPaymentModal, setShowPaymentModal] = useState(false);
  const [showPayableModal, setShowPayableModal] = useState(false);
  const [showVendorPayModal, setShowVendorPayModal] = useState(false);
  const [showBankModal, setShowBankModal] = useState(false);
  const [editingPayableId, setEditingPayableId] = useState(null);
  const [editingPaymentId, setEditingPaymentId] = useState(null);

  // Payable search for vendor payment dropdown
  const [payableSearchResults, setPayableSearchResults] = useState([]);
  const [payableSearch, setPayableSearch] = useState("");
  const [showPayableDropdown, setShowPayableDropdown] = useState(false);
  const [highlightedPayableIdx, setHighlightedPayableIdx] = useState(-1);
  const [selectedPayableDisplay, setSelectedPayableDisplay] = useState("");

  // Vendor statement
  const [vendorStatementData, setVendorStatementData] = useState(null);
  const [vendorStatementName, setVendorStatementName] = useState("");
  const [vendorStatementLoading, setVendorStatementLoading] = useState(false);

  // Search states for payments sub-tab
  const [paymentsSearchQuery, setPaymentsSearchQuery] = useState("");
  const [vendorPaymentsSearchQuery, setVendorPaymentsSearchQuery] = useState("");

  // Forms
  const [paymentForm, setPaymentForm] = useState({ invoice_id: "", amount_usd: "", amount_cad: "", payment_date: new Date().toISOString().slice(0, 10), method: "bank_transfer", reference: "", notes: "", quickpay_fee_usd: "", quickpay_fee_cad: "" });
  const [payableForm, setPayableForm] = useState({ vendor_name: "", description: "", category: "Fuel", amount_usd: "", amount_cad: "", reference_number: "", invoice_date: "", due_date: "", unit_number: "", notes: "" });
  const [vendorPayForm, setVendorPayForm] = useState({ payable_id: "", amount_usd: "", amount_cad: "", payment_date: new Date().toISOString().slice(0, 10), method: "bank_transfer", reference: "", notes: "" });
  const [bankForm, setBankForm] = useState({ name: "", account_type: "chequing", currency: "USD", opening_balance: "", institution: "", account_number_last4: "", notes: "" });

  const [selectedInvoice, setSelectedInvoice] = useState(null);
  const [feeRatePercent, setFeeRatePercent] = useState("");

  const handleClosePaymentModal = () => {
    setShowPaymentModal(false);
    setEditingPaymentId(null);
    setPaymentForm({ invoice_id: "", amount_usd: "", amount_cad: "", payment_date: new Date().toISOString().slice(0, 10), method: "bank_transfer", reference: "", notes: "", quickpay_fee_usd: "", quickpay_fee_cad: "" });
    setInvoiceSearch("");
    setSelectedInvoiceDisplay("");
    setSelectedInvoice(null);
    setFeeRatePercent("");
    setShowInvoiceDropdown(false);
  };

  const handleSelectInvoice = (inv) => {
    setSelectedInvoice(inv);
    
    // Check if the invoice already has a fee set and calculate its percentage rate
    let prefillPct = "";
    if (inv.quickpay_fee_usd > 0 && inv.amount_usd > 0) {
      prefillPct = ((inv.quickpay_fee_usd / inv.amount_usd) * 100).toFixed(2);
    } else if (inv.quickpay_fee_cad > 0 && inv.amount_cad > 0) {
      prefillPct = ((inv.quickpay_fee_cad / inv.amount_cad) * 100).toFixed(2);
    }
    setFeeRatePercent(prefillPct ? parseFloat(prefillPct).toString() : "");

    const isUsd = Number(inv.amount_usd) > 0;
    const defaultAmt = isUsd
      ? (Number(inv.balance_usd) > 0 ? String(inv.balance_usd) : "")
      : (Number(inv.balance_cad) > 0 ? String(inv.balance_cad) : "");

    setPaymentForm(f => ({
      ...f,
      invoice_id: inv.id,
      amount_usd: isUsd ? defaultAmt : "0",
      amount_cad: !isUsd ? defaultAmt : "0",
      quickpay_fee_usd: inv.quickpay_fee_usd > 0 ? String(inv.quickpay_fee_usd) : "",
      quickpay_fee_cad: inv.quickpay_fee_cad > 0 ? String(inv.quickpay_fee_cad) : ""
    }));
    setSelectedInvoiceDisplay(`${inv.display} — ${inv.customer_name || "?"} (${Number(inv.balance_usd) > 0 ? `USD ${fmt(inv.balance_usd)}` : `CAD ${fmt(inv.balance_cad)}`})`);
    setInvoiceSearch("");
    setShowInvoiceDropdown(false);
    setHighlightedInvoiceIdx(-1);
  };

  function handleAmountUsdChange(e) {
    const val = e.target.value;
    if (!selectedInvoice || Number(selectedInvoice.amount_usd) <= 0) {
      setPaymentForm(f => ({ ...f, amount_usd: val, amount_cad: "0" }));
      return;
    }
    const totalAmt = Number(selectedInvoice.amount_usd);
    const amtNum = Number(val);

    if (val !== "" && !isNaN(amtNum) && amtNum > 0 && amtNum < totalAmt) {
      const fee = Number((totalAmt - amtNum).toFixed(2));
      const pct = (fee / totalAmt) * 100;
      setPaymentForm(f => ({
        ...f,
        amount_usd: val,
        amount_cad: "0",
        quickpay_fee_usd: fee.toFixed(2),
        quickpay_fee_cad: ""
      }));
      setFeeRatePercent(parseFloat(pct.toFixed(2)).toString());
    } else {
      setPaymentForm(f => ({
        ...f,
        amount_usd: val,
        amount_cad: "0",
        quickpay_fee_usd: "",
        quickpay_fee_cad: ""
      }));
      setFeeRatePercent("");
    }
  }

  function handleAmountCadChange(e) {
    const val = e.target.value;
    if (!selectedInvoice || Number(selectedInvoice.amount_cad) <= 0) {
      setPaymentForm(f => ({ ...f, amount_cad: val, amount_usd: "0" }));
      return;
    }
    const totalAmt = Number(selectedInvoice.amount_cad);
    const amtNum = Number(val);

    if (val !== "" && !isNaN(amtNum) && amtNum > 0 && amtNum < totalAmt) {
      const fee = Number((totalAmt - amtNum).toFixed(2));
      const pct = (fee / totalAmt) * 100;
      setPaymentForm(f => ({
        ...f,
        amount_cad: val,
        amount_usd: "0",
        quickpay_fee_cad: fee.toFixed(2),
        quickpay_fee_usd: ""
      }));
      setFeeRatePercent(parseFloat(pct.toFixed(2)).toString());
    } else {
      setPaymentForm(f => ({
        ...f,
        amount_cad: val,
        amount_usd: "0",
        quickpay_fee_cad: "",
        quickpay_fee_usd: ""
      }));
      setFeeRatePercent("");
    }
  }

  function handleFeePercentChange(e) {
    const rateVal = e.target.value;
    setFeeRatePercent(rateVal);
    if (!selectedInvoice) return;
    const isUsd = Number(selectedInvoice.amount_usd) > 0;
    const totalAmt = isUsd ? Number(selectedInvoice.amount_usd) : Number(selectedInvoice.amount_cad);
    const rate = Number(rateVal);

    if (rateVal === "" || isNaN(rate) || rate <= 0) {
      if (isUsd) {
        setPaymentForm(f => ({
          ...f,
          quickpay_fee_usd: "",
          quickpay_fee_cad: "",
          amount_usd: f.amount_usd && Number(f.amount_usd) > 0 ? f.amount_usd : (totalAmt > 0 ? totalAmt.toFixed(2) : "")
        }));
      } else {
        setPaymentForm(f => ({
          ...f,
          quickpay_fee_cad: "",
          quickpay_fee_usd: "",
          amount_cad: f.amount_cad && Number(f.amount_cad) > 0 ? f.amount_cad : (totalAmt > 0 ? totalAmt.toFixed(2) : "")
        }));
      }
      return;
    }

    const calculatedFee = Number(((totalAmt * rate) / 100).toFixed(2));
    const calculatedAmount = Math.max(0, totalAmt - calculatedFee).toFixed(2);

    if (isUsd) {
      setPaymentForm(f => ({
        ...f,
        quickpay_fee_usd: calculatedFee.toFixed(2),
        quickpay_fee_cad: "",
        amount_usd: calculatedAmount,
        amount_cad: "0"
      }));
    } else {
      setPaymentForm(f => ({
        ...f,
        quickpay_fee_cad: calculatedFee.toFixed(2),
        quickpay_fee_usd: "",
        amount_cad: calculatedAmount,
        amount_usd: "0"
      }));
    }
  }

  function handleFeeUsdChange(e) {
    const val = e.target.value;
    if (!selectedInvoice || Number(selectedInvoice.amount_usd) <= 0) {
      setPaymentForm(f => ({ ...f, quickpay_fee_usd: val }));
      return;
    }
    const totalAmt = Number(selectedInvoice.amount_usd);
    const feeNum = Number(val);

    if (val === "" || isNaN(feeNum) || feeNum <= 0) {
      setFeeRatePercent("");
      setPaymentForm(f => ({
        ...f,
        quickpay_fee_usd: val,
        amount_usd: f.amount_usd && Number(f.amount_usd) > 0 ? f.amount_usd : (totalAmt > 0 ? totalAmt.toFixed(2) : "")
      }));
    } else {
      const pct = (feeNum / totalAmt) * 100;
      setFeeRatePercent(parseFloat(pct.toFixed(2)).toString());
      const calculatedAmount = Math.max(0, totalAmt - feeNum).toFixed(2);
      setPaymentForm(f => ({
        ...f,
        quickpay_fee_usd: val,
        amount_usd: calculatedAmount,
        amount_cad: "0"
      }));
    }
  }

  function handleFeeCadChange(e) {
    const val = e.target.value;
    if (!selectedInvoice || Number(selectedInvoice.amount_cad) <= 0) {
      setPaymentForm(f => ({ ...f, quickpay_fee_cad: val }));
      return;
    }
    const totalAmt = Number(selectedInvoice.amount_cad);
    const feeNum = Number(val);

    if (val === "" || isNaN(feeNum) || feeNum <= 0) {
      setFeeRatePercent("");
      setPaymentForm(f => ({
        ...f,
        quickpay_fee_cad: val,
        amount_cad: f.amount_cad && Number(f.amount_cad) > 0 ? f.amount_cad : (totalAmt > 0 ? totalAmt.toFixed(2) : "")
      }));
    } else {
      const pct = (feeNum / totalAmt) * 100;
      setFeeRatePercent(parseFloat(pct.toFixed(2)).toString());
      const calculatedAmount = Math.max(0, totalAmt - feeNum).toFixed(2);
      setPaymentForm(f => ({
        ...f,
        quickpay_fee_cad: val,
        amount_cad: calculatedAmount,
        amount_usd: "0"
      }));
    }
  }

  async function searchInvoices(q) {
    if (!q || q.trim().length < 1) { setInvoiceSearchResults([]); return; }
    try {
      const results = await apiRequest(`/accounting/invoices-search?q=${encodeURIComponent(q)}`, {}, token);
      setInvoiceSearchResults(results || []);
    } catch (err) { /* ignore search errors */ }
  }

  async function searchPayables(q) {
    try {
      const results = await apiRequest(`/accounting/payables-search?q=${encodeURIComponent(q || "")}`, {}, token);
      setPayableSearchResults(results || []);
    } catch (err) { /* ignore search errors */ }
  }

  async function fetchVendorStatement() {
    if (!vendorStatementName.trim()) return;
    setVendorStatementLoading(true);
    try {
      const data = await apiRequest(`/accounting/vendor-statement?vendor_name=${encodeURIComponent(vendorStatementName.trim())}`, {}, token);
      setVendorStatementData(data);
    } catch (err) { setError(err.message); }
    finally { setVendorStatementLoading(false); }
  }

  async function searchIncomingPayments(queryStr) {
    setLoading(true);
    setError("");
    try {
      const pmts = await apiRequest(`/accounting/payments?limit=50&search=${encodeURIComponent(queryStr.trim())}`, {}, token);
      setPaymentsList(pmts.rows || []);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  async function searchOutgoingPayments(queryStr) {
    setLoading(true);
    setError("");
    try {
      const vPays = await apiRequest(`/accounting/vendor-payments?limit=50&search=${encodeURIComponent(queryStr.trim())}`, {}, token);
      setVendorPaymentsList(vPays.rows || []);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  async function fetchAll() {
    setLoading(true);
    setError("");
    try {
      const [arSum, pmts, apSum, pays, vPays, banks, vNames] = await Promise.all([
        apiRequest("/accounting/ar-summary", {}, token),
        apiRequest("/accounting/payments?limit=50", {}, token),
        apiRequest("/accounting/payables/summary", {}, token),
        apiRequest("/accounting/payables?limit=50", {}, token),
        apiRequest("/accounting/vendor-payments?limit=50", {}, token),
        apiRequest("/accounting/bank-accounts", {}, token),
        apiRequest("/accounting/vendor-names", {}, token)
      ]);
      setArSummary(arSum);
      setPaymentsList(pmts.rows || []);
      setApSummary(apSum);
      setPayablesList(pays.rows || []);
      setVendorPaymentsList(vPays.rows || []);
      setBankAccounts(banks || []);
      setVendorNames(vNames || []);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { fetchAll(); }, []);

  const filteredPayables = useMemo(() => {
    if (payableFilter === "all") return payablesList;
    return payablesList.filter(p => p.status === payableFilter);
  }, [payablesList, payableFilter]);

  async function handleSavePayment(e) {
    e.preventDefault();
    if (submitting) return;
    setSubmitting(true);
    setError("");
    try {
      const invoiceId = Number(paymentForm.invoice_id);
      const isUsd = selectedInvoice ? selectedInvoice.amount_usd > 0 : true;
      const body = {
        ...paymentForm,
        invoice_id: invoiceId,
        amount_usd: isUsd ? (Number(paymentForm.amount_usd) || 0) : 0,
        amount_cad: !isUsd ? (Number(paymentForm.amount_cad) || 0) : 0
      };

      if (editingPaymentId) {
        await apiRequest(`/accounting/payments/${editingPaymentId}`, { method: "PUT", body: JSON.stringify(body) }, token);
      } else {
        await apiRequest("/accounting/payments", { method: "POST", body: JSON.stringify(body) }, token);
      }

      // Always save quickpay fee (including clearing to 0)
      const feeUsd = isUsd ? (Number(paymentForm.quickpay_fee_usd) || 0) : 0;
      const feeCad = !isUsd ? (Number(paymentForm.quickpay_fee_cad) || 0) : 0;
      await apiRequest(`/accounting/invoices/${invoiceId}/fees`, { method: "PUT", body: JSON.stringify({ quickpay_fee_usd: feeUsd, quickpay_fee_cad: feeCad }) }, token);
      
      handleClosePaymentModal();
      await fetchAll();
    } catch (err) { setError(err.message); } finally { setSubmitting(false); }
  }

  async function handleCreatePayable(e) {
    e.preventDefault();
    setError("");
    try {
      const body = { ...payableForm, amount_usd: Number(payableForm.amount_usd) || 0, amount_cad: Number(payableForm.amount_cad) || 0 };
      if (editingPayableId) {
        await apiRequest(`/accounting/payables/${editingPayableId}`, { method: "PUT", body: JSON.stringify(body) }, token);
      } else {
        await apiRequest("/accounting/payables", { method: "POST", body: JSON.stringify(body) }, token);
      }
      setShowPayableModal(false);
      setEditingPayableId(null);
      setPayableForm({ vendor_name: "", description: "", category: "Fuel", amount_usd: "", amount_cad: "", reference_number: "", invoice_date: "", due_date: "", unit_number: "", notes: "" });
      setVendorSearch("");
      setShowVendorDropdown(false);
      await fetchAll();
    } catch (err) { setError(err.message); }
  }

  async function handleCreateVendorPayment(e) {
    e.preventDefault();
    setError("");
    try {
      await apiRequest("/accounting/vendor-payments", { method: "POST", body: JSON.stringify({ ...vendorPayForm, payable_id: Number(vendorPayForm.payable_id), amount_usd: Number(vendorPayForm.amount_usd) || 0, amount_cad: Number(vendorPayForm.amount_cad) || 0 }) }, token);
      setShowVendorPayModal(false);
      setVendorPayForm({ payable_id: "", amount_usd: "", amount_cad: "", payment_date: new Date().toISOString().slice(0, 10), method: "bank_transfer", reference: "", notes: "" });
      await fetchAll();
    } catch (err) { setError(err.message); }
  }

  async function handleCreateBank(e) {
    e.preventDefault();
    setError("");
    try {
      await apiRequest("/accounting/bank-accounts", { method: "POST", body: JSON.stringify({ ...bankForm, opening_balance: Number(bankForm.opening_balance) || 0 }) }, token);
      setShowBankModal(false);
      setBankForm({ name: "", account_type: "chequing", currency: "USD", opening_balance: "", institution: "", account_number_last4: "", notes: "" });
      await fetchAll();
    } catch (err) { setError(err.message); }
  }

  async function handleDownloadInvoicePdf(invoiceId) {
    if (!invoiceId) return;
    try {
      const res = await fetch(buildApiUrl(`/invoices/${invoiceId}/pdf?t=${Date.now()}`), {
        headers: { Authorization: `Bearer ${token}` }
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.message || "Failed to download PDF");
      }
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `invoice-${invoiceId}.pdf`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    } catch (err) {
      setError(err.message);
    }
  }

  async function handleDeletePayment(id) {
    if (!window.confirm("Delete this payment record?")) return;
    setError("");
    try {
      await apiRequest(`/accounting/payments/${id}`, { method: "DELETE" }, token);
      await fetchAll();
    } catch (err) { setError(err.message); }
  }

  async function editPayment(p) {
    setError("");
    setEditingPaymentId(p.id);
    try {
      const inv = await apiRequest(`/invoices/${p.invoice_id}`, {}, token);
      const isUsd = Number(inv.amount_usd) > 0;
      const invMapped = {
        id: inv.id,
        display: inv.internal_load_number ? `RE${inv.internal_load_number}` : `#${inv.id}`,
        customer_name: inv.customer_name || inv.broker_name || "",
        amount_usd: Number(inv.amount_usd || 0),
        amount_cad: Number(inv.amount_cad || 0),
        paid_usd: Number(inv.paid_amount_usd || 0),
        paid_cad: Number(inv.paid_amount_cad || 0),
        quickpay_fee_usd: Number(inv.quickpay_fee_usd || 0),
        quickpay_fee_cad: Number(inv.quickpay_fee_cad || 0),
        balance_usd: Number(inv.amount_usd || 0) - Number(inv.paid_amount_usd || 0) - Number(inv.quickpay_fee_usd || 0),
        balance_cad: Number(inv.amount_cad || 0) - Number(inv.paid_amount_cad || 0) - Number(inv.quickpay_fee_cad || 0),
      };
      setSelectedInvoice(invMapped);
      
      let prefillPct = "";
      if (inv.quickpay_fee_usd > 0 && inv.amount_usd > 0) {
        prefillPct = ((inv.quickpay_fee_usd / inv.amount_usd) * 100).toFixed(2);
      } else if (inv.quickpay_fee_cad > 0 && inv.amount_cad > 0) {
        prefillPct = ((inv.quickpay_fee_cad / inv.amount_cad) * 100).toFixed(2);
      }
      setFeeRatePercent(prefillPct);

      setPaymentForm({
        invoice_id: p.invoice_id,
        amount_usd: p.amount_usd > 0 ? String(p.amount_usd) : "",
        amount_cad: p.amount_cad > 0 ? String(p.amount_cad) : "",
        payment_date: p.payment_date ? String(p.payment_date).slice(0, 10) : new Date().toISOString().slice(0, 10),
        method: p.method || "bank_transfer",
        reference: p.reference || "",
        notes: p.notes || "",
        quickpay_fee_usd: inv.quickpay_fee_usd > 0 ? String(inv.quickpay_fee_usd) : "",
        quickpay_fee_cad: inv.quickpay_fee_cad > 0 ? String(inv.quickpay_fee_cad) : ""
      });
      setSelectedInvoiceDisplay(`${invMapped.display} — ${invMapped.customer_name || "?"} (${isUsd ? `USD ${fmt(invMapped.balance_usd + p.amount_usd)}` : `CAD ${fmt(invMapped.balance_cad + p.amount_cad)}`})`);
      setInvoiceSearch("");
      setShowInvoiceDropdown(false);
      setShowPaymentModal(true);
    } catch (err) {
      setError("Failed to fetch invoice details: " + err.message);
    }
  }

  async function handleDeletePayable(id) {
    if (!window.confirm("Delete this payable record?")) return;
    setError("");
    try {
      await apiRequest(`/accounting/payables/${id}`, { method: "DELETE" }, token);
      await fetchAll();
    } catch (err) { setError(err.message); }
  }

  async function handleDeleteVendorPayment(id) {
    if (!window.confirm("Delete this vendor payment?")) return;
    setError("");
    try {
      await apiRequest(`/accounting/vendor-payments/${id}`, { method: "DELETE" }, token);
      await fetchAll();
    } catch (err) { setError(err.message); }
  }

  function editPayable(p) {
    setEditingPayableId(p.id);
    setPayableForm({ vendor_name: p.vendor_name || "", description: p.description || "", category: p.category || "Fuel", amount_usd: p.amount_usd || "", amount_cad: p.amount_cad || "", reference_number: p.reference_number || "", invoice_date: p.invoice_date ? String(p.invoice_date).slice(0, 10) : "", due_date: p.due_date ? String(p.due_date).slice(0, 10) : "", unit_number: p.unit_number || "", notes: p.notes || "" });
    setVendorSearch(p.vendor_name || "");
    setShowVendorDropdown(false);
    setShowPayableModal(true);
  }

  return (
    <div>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "1rem" }}>
        <h1 className="section-title" style={{ margin: 0 }}>Accounting</h1>
      </div>
      {error && <div className="error-banner">{error}</div>}

      {/* Sub-tab navigation */}
      <div style={{ display: "flex", gap: "0.75rem", marginBottom: "1rem", padding: "0.45rem", background: "var(--panel)", border: "1px solid var(--line)", borderRadius: "var(--radius-lg)", boxShadow: "var(--shadow-card)", alignItems: "center" }}>
        {subTabs.map(st => (
          <button key={st.key} onClick={() => setSubTab(st.key)} style={{ ...btnSecondary, background: subTab === st.key ? "var(--clr-primary)" : "transparent", color: subTab === st.key ? "#fff" : "var(--ink-muted)", borderColor: subTab === st.key ? "var(--clr-primary-dark)" : "transparent", fontWeight: subTab === st.key ? 700 : 600 }}>
            {st.icon} {st.label}
          </button>
        ))}
        {subTab === "receivables" && (
          <button onClick={() => { setShowPaymentModal(true); }} style={{ ...btnPrimary, marginLeft: "auto" }}>+ Record Payment</button>
        )}
        <button onClick={fetchAll} className="action-button" style={{ marginLeft: subTab === "receivables" ? "0" : "auto", padding: "0.45rem 0.75rem" }} disabled={loading}>🔄 Refresh</button>
      </div>

      {loading && <p style={{ color: "var(--ink-muted)", padding: "1rem" }}>Loading...</p>}

      {/* ═══ RECEIVABLES ═══ */}
      {subTab === "receivables" && arSummary && (
        <div style={{ display: "grid", gap: "1rem" }}>
          {/* Summary cards */}
          <div className="stats-grid">
            <div className="stat-card"><p>Total Outstanding</p><h3>USD {fmt(arSummary.total_outstanding?.usd)}</h3></div>
            <div className="stat-card"><p>Total Outstanding (CAD)</p><h3>CAD {fmt(arSummary.total_outstanding?.cad)}</h3></div>
            <div className="stat-card"><p>Top Debtor</p><h3>{arSummary.top_debtors?.[0]?.name || "-"}</h3></div>
            <div className="stat-card"><p>Recent Payment</p><h3>{arSummary.recent_payments?.[0] ? `${fmtDate(arSummary.recent_payments[0].payment_date)}` : "None yet"}</h3></div>
          </div>

          {/* Aging bar */}
          <div className="panel">
            <h3 style={{ margin: "0 0 0.75rem", fontSize: "0.95rem" }}>📊 Aging Summary (USD)</h3>
            <AgingBar items={arSummary.aging || []} currency="usd" />
            <div style={{ marginTop: "0.75rem" }}>
              <h3 style={{ margin: "0 0 0.75rem", fontSize: "0.95rem" }}>📊 Aging Summary (CAD)</h3>
              <AgingBar items={arSummary.aging || []} currency="cad" />
            </div>
          </div>

          {/* Top debtors */}
          <div className="panel">
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "0.75rem" }}>
              <h3 style={{ margin: 0, fontSize: "0.95rem" }}>🏆 Top Debtors</h3>
            </div>
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Customer</th>
                    <th style={{ textAlign: "right" }}>Balance (USD)</th>
                    <th style={{ textAlign: "right" }}>Balance (CAD)</th>
                    <th style={{ textAlign: "center" }}>Statement</th>
                  </tr>
                </thead>
                <tbody>
                  {(arSummary.top_debtors || []).map((d, i) => (
                    <tr key={i}>
                      <td style={{ fontWeight: 600 }}>{formatTitleCase(d.name)}</td>
                      <td style={{ textAlign: "right" }}>USD {fmt(d.balance_usd ?? d.outstanding_usd)}</td>
                      <td style={{ textAlign: "right" }}>CAD {fmt(d.balance_cad ?? d.outstanding_cad)}</td>
                      <td style={{ textAlign: "center" }}>
                        {d.id ? (
                          <button
                            type="button"
                            className="action-button"
                            style={{ padding: "0.25rem 0.65rem", fontSize: "0.78rem", display: "inline-flex", alignItems: "center", gap: "4px" }}
                            onClick={() => downloadSoaPdf(d.id, d.name)}
                            title={`Download Statement of Account for ${d.name}`}
                          >
                            📄 SOA
                          </button>
                        ) : "-"}
                      </td>
                    </tr>
                  ))}
                  {(!arSummary.top_debtors || arSummary.top_debtors.length === 0) && <tr><td colSpan={4} style={{ color: "var(--ink-muted)" }}>No outstanding debtors.</td></tr>}
                </tbody>
              </table>
            </div>
          </div>

          {/* Recent payments */}
          {arSummary.recent_payments?.length > 0 && (
            <div className="panel">
              <h3 style={{ margin: "0 0 0.75rem", fontSize: "0.95rem" }}>💳 Recent Customer Payments</h3>
              <div className="table-wrap">
                <table>
                  <thead><tr><th>Date</th><th>Invoice</th><th>Customer</th><th>Method</th><th>Ref</th><th style={{ textAlign: "right" }}>Amount</th><th>Actions</th></tr></thead>
                  <tbody>
                    {arSummary.recent_payments.map((p, i) => (
                      <tr key={i}>
                        <td>{fmtDate(p.payment_date)}</td>
                        <td>{p.internal_load_number ? `RE${p.internal_load_number}` : "-"}</td>
                        <td>{formatTitleCase(p.customer_name)}</td>
                        <td>{methodLabel(p.method)}</td>
                        <td>{p.reference || "-"}</td>
                        <td style={{ textAlign: "right", color: "var(--clr-green)", fontWeight: 700 }}>{Number(p.amount_cad || 0) > 0 && Number(p.amount_usd || 0) === 0 ? `CAD ${fmt(p.amount_cad)}` : `USD ${fmt(p.amount_usd)}`}</td>
                        <td>
                          <div style={{ display: "flex", gap: "0.6rem" }}>
                            <button onClick={() => editPayment(p)} className="action-button" style={{ padding: "0.35rem 0.65rem", fontSize: "0.78rem" }} title="Edit Payment">Edit</button>
                            <button onClick={() => handleDeletePayment(p.id)} className="danger-button" style={{ padding: "0.35rem 0.65rem", fontSize: "0.78rem" }} title="Delete Payment">✕</button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}

      {/* ═══ PAYABLES ═══ */}
      {subTab === "payables" && (
        <div style={{ display: "grid", gap: "1rem" }}>
          {/* Summary */}
          <div className="stats-grid">
            <div className="stat-card"><p>Total Payables (USD)</p><h3>USD {fmt(apSummary?.total_outstanding?.usd)}</h3></div>
            <div className="stat-card"><p>Total Payables (CAD)</p><h3>CAD {fmt(apSummary?.total_outstanding?.cad)}</h3></div>
            <div className="stat-card"><p>Top Vendor</p><h3>{apSummary?.top_vendors?.[0]?.vendor_name || "-"}</h3></div>
            <div className="stat-card"><p>Overdue Count</p><h3>{payablesList.filter(p => p.status === "Overdue").length}</h3></div>
          </div>

          {/* AP Aging */}
          {apSummary?.aging?.length > 0 && (
            <div className="panel">
              <h3 style={{ margin: "0 0 0.75rem", fontSize: "0.95rem" }}>📊 AP Aging Summary</h3>
              <AgingBar items={apSummary.aging.map(a => ({ bucket: a.bucket, usd: a.total_usd, cad: a.total_cad }))} currency="usd" />
            </div>
          )}

          {/* Top vendors */}
          {apSummary?.top_vendors?.length > 0 && (
            <div className="panel">
              <h3 style={{ margin: "0 0 0.75rem", fontSize: "0.95rem" }}>🏢 Top Vendors</h3>
              <div className="table-wrap">
                <table>
                  <thead><tr><th>Vendor</th><th style={{ textAlign: "right" }}>Invoices</th><th style={{ textAlign: "right" }}>Total (USD)</th><th style={{ textAlign: "right" }}>Total (CAD)</th></tr></thead>
                  <tbody>
                    {apSummary.top_vendors.map((v, i) => (
                      <tr key={i}><td style={{ fontWeight: 600 }}>{v.vendor_name}</td><td style={{ textAlign: "right" }}>{v.invoice_count}</td><td style={{ textAlign: "right" }}>USD {fmt(v.total_usd)}</td><td style={{ textAlign: "right" }}>CAD {fmt(v.total_cad)}</td></tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* Payables list */}
          <div className="panel">
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "0.75rem", flexWrap: "wrap", gap: "0.5rem" }}>
              <div style={{ display: "flex", gap: "0.3rem", alignItems: "center" }}>
                <h3 style={{ margin: 0, fontSize: "0.95rem" }}>📋 Payables</h3>
                {["all", "Pending", "Overdue", "Paid"].map(f => (
                  <button key={f} onClick={() => setPayableFilter(f)} style={{ ...btnSecondary, padding: "0.3rem 0.6rem", fontSize: "0.75rem", background: payableFilter === f ? "var(--clr-primary)" : "transparent", color: payableFilter === f ? "#fff" : "var(--ink-muted)", borderColor: payableFilter === f ? "var(--clr-primary-dark)" : "transparent" }}>{f}</button>
                ))}
              </div>
              <div style={{ display: "flex", gap: "0.4rem" }}>
                <button onClick={() => { setShowVendorPayModal(true); }} style={{ ...btnSecondary, fontSize: "0.82rem" }}>💰 Record Vendor Payment</button>
                <button onClick={() => { 
                  setEditingPayableId(null);
                  setPayableForm({ vendor_name: "", description: "", category: "Fuel", amount_usd: "", amount_cad: "", reference_number: "", invoice_date: "", due_date: "", unit_number: "", notes: "" });
                  setVendorSearch("");
                  setShowVendorDropdown(false);
                  setShowPayableModal(true); 
                }} style={btnPrimary}>+ New Payable</button>
              </div>
            </div>
            <div className="table-wrap">
              <table>
                <thead><tr><th>Vendor</th><th>Category</th><th>Due Date</th><th>Status</th><th style={{ textAlign: "right" }}>USD</th><th style={{ textAlign: "right" }}>CAD</th><th>Unit</th><th>Actions</th></tr></thead>
                <tbody>
                  {filteredPayables.map(p => (
                    <tr key={p.id} style={{ background: p.status === "Overdue" ? "#fef2f2" : undefined }}>
                      <td style={{ fontWeight: 600 }}>{formatTitleCase(p.vendor_name)}</td>
                      <td>{p.category}</td>
                      <td>{fmtDate(p.due_date)}</td>
                      <td><span style={{ padding: "0.15rem 0.5rem", borderRadius: "var(--radius-pill)", fontSize: "0.72rem", fontWeight: 700, background: p.status === "Paid" ? "var(--clr-green-soft)" : p.status === "Overdue" ? "var(--clr-danger-soft)" : "var(--clr-amber-soft)", color: p.status === "Paid" ? "var(--clr-green)" : p.status === "Overdue" ? "var(--clr-danger)" : "var(--clr-amber)" }}>{p.status}</span></td>
                      <td style={{ textAlign: "right" }}>USD {fmt(p.amount_usd)}</td>
                      <td style={{ textAlign: "right" }}>CAD {fmt(p.amount_cad)}</td>
                      <td>{p.unit_number || "-"}</td>
                      <td><div style={{ display: "flex", gap: "0.6rem" }}><button onClick={() => editPayable(p)} className="action-button" style={{ padding: "0.35rem 0.65rem", fontSize: "0.78rem" }}>Edit</button><button onClick={() => handleDeletePayable(p.id)} className="danger-button" style={{ padding: "0.35rem 0.65rem", fontSize: "0.78rem" }}>✕</button></div></td>
                    </tr>
                  ))}
                  {filteredPayables.length === 0 && <tr><td colSpan={8} style={{ color: "var(--ink-muted)" }}>No payables found.</td></tr>}
                </tbody>
              </table>
            </div>
          </div>

          {/* ═══ VENDOR PAYABLE STATEMENT ═══ */}
          <div className="panel">
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "0.75rem" }}>
              <h3 style={{ margin: 0, fontSize: "0.95rem" }}>📄 Vendor Payable Statement</h3>
            </div>
            <div style={{ display: "flex", gap: "0.5rem", alignItems: "flex-end", marginBottom: "0.75rem" }}>
              <div style={{ flex: 1, maxWidth: 400 }}>
                <label style={labelStyle}>Vendor Name</label>
                <div style={{ position: "relative" }}>
                  <input
                    style={inputStyle}
                    value={vendorStatementName}
                    onChange={e => setVendorStatementName(e.target.value)}
                    onKeyDown={e => { if (e.key === "Enter") { e.preventDefault(); fetchVendorStatement(); } }}
                    placeholder="Type vendor name and press Enter or click Search..."
                  />
                </div>
              </div>
              <button onClick={fetchVendorStatement} style={btnPrimary} disabled={vendorStatementLoading || !vendorStatementName.trim()}>
                {vendorStatementLoading ? "Loading..." : "🔍 Search"}
              </button>
              {vendorStatementData && (
                <button onClick={() => { setVendorStatementData(null); setVendorStatementName(""); }} style={btnSecondary}>Clear</button>
              )}
            </div>
            {vendorStatementData && (
              <div style={{ display: "grid", gap: "1rem" }}>
                {/* Summary cards */}
                <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(180px, 1fr))", gap: "0.5rem" }}>
                  <div className="stat-card" style={{ padding: "0.6rem 0.8rem" }}><p style={{ margin: 0, fontSize: "0.75rem" }}>Total Owed (CAD)</p><h3 style={{ margin: 0, fontSize: "1rem", color: "var(--clr-danger)" }}>C${fmt(vendorStatementData.summary?.total_owed_cad)}</h3></div>
                  <div className="stat-card" style={{ padding: "0.6rem 0.8rem" }}><p style={{ margin: 0, fontSize: "0.75rem" }}>Total Owed (USD)</p><h3 style={{ margin: 0, fontSize: "1rem", color: "var(--clr-danger)" }}>${fmt(vendorStatementData.summary?.total_owed_usd)}</h3></div>
                  <div className="stat-card" style={{ padding: "0.6rem 0.8rem" }}><p style={{ margin: 0, fontSize: "0.75rem" }}>Total Paid (CAD)</p><h3 style={{ margin: 0, fontSize: "1rem", color: "var(--clr-green)" }}>C${fmt(vendorStatementData.summary?.total_paid_cad)}</h3></div>
                  <div className="stat-card" style={{ padding: "0.6rem 0.8rem" }}><p style={{ margin: 0, fontSize: "0.75rem" }}>Total Paid (USD)</p><h3 style={{ margin: 0, fontSize: "1rem", color: "var(--clr-green)" }}>${fmt(vendorStatementData.summary?.total_paid_usd)}</h3></div>
                  <div className="stat-card" style={{ padding: "0.6rem 0.8rem" }}><p style={{ margin: 0, fontSize: "0.75rem" }}>Outstanding (CAD)</p><h3 style={{ margin: 0, fontSize: "1rem", color: "var(--clr-amber)" }}>C${fmt(vendorStatementData.summary?.balance_cad)}</h3></div>
                  <div className="stat-card" style={{ padding: "0.6rem 0.8rem" }}><p style={{ margin: 0, fontSize: "0.75rem" }}>Outstanding (USD)</p><h3 style={{ margin: 0, fontSize: "1rem", color: "var(--clr-amber)" }}>${fmt(vendorStatementData.summary?.balance_usd)}</h3></div>
                </div>
                {/* AP Entries table */}
                {vendorStatementData.payables?.length > 0 && (
                  <div>
                    <h4 style={{ margin: "0 0 0.5rem", fontSize: "0.85rem", fontWeight: 700 }}>📋 AP Entries for {vendorStatementData.vendor_name}</h4>
                    <div className="table-wrap">
                      <table>
                        <thead><tr><th>Date</th><th>Ref #</th><th>Category</th><th>Description</th><th>Unit</th><th>Status</th><th style={{ textAlign: "right" }}>Amount (CAD)</th><th style={{ textAlign: "right" }}>Paid (CAD)</th><th style={{ textAlign: "right" }}>Balance</th></tr></thead>
                        <tbody>
                          {vendorStatementData.payables.map(p => (
                            <tr key={p.id} style={{ background: p.status === "Overdue" ? "#fef2f2" : undefined }}>
                              <td>{fmtDate(p.invoice_date)}</td>
                              <td style={{ fontWeight: 600 }}>{p.reference_number || `#${p.id}`}</td>
                              <td>{p.category}</td>
                              <td>{p.description || "-"}</td>
                              <td>{p.unit_number || "-"}</td>
                              <td><span style={{ padding: "0.15rem 0.5rem", borderRadius: "var(--radius-pill)", fontSize: "0.72rem", fontWeight: 700, background: p.status === "Paid" ? "var(--clr-green-soft)" : p.status === "Overdue" ? "var(--clr-danger-soft)" : "var(--clr-amber-soft)", color: p.status === "Paid" ? "var(--clr-green)" : p.status === "Overdue" ? "var(--clr-danger)" : "var(--clr-amber)" }}>{p.status}</span></td>
                              <td style={{ textAlign: "right" }}>{Number(p.amount_cad) > 0 ? `C$${fmt(p.amount_cad)}` : `$${fmt(p.amount_usd)}`}</td>
                              <td style={{ textAlign: "right", color: "var(--clr-green)" }}>{Number(p.amount_cad) > 0 ? `C$${fmt(p.paid_cad)}` : `$${fmt(p.paid_usd)}`}</td>
                              <td style={{ textAlign: "right", fontWeight: 700, color: Number(p.balance_cad) > 0 || Number(p.balance_usd) > 0 ? "var(--clr-danger)" : "var(--clr-green)" }}>{Number(p.amount_cad) > 0 ? `C$${fmt(p.balance_cad)}` : `$${fmt(p.balance_usd)}`}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}
                {/* Payments table */}
                {vendorStatementData.payments?.length > 0 && (
                  <div>
                    <h4 style={{ margin: "0 0 0.5rem", fontSize: "0.85rem", fontWeight: 700 }}>💳 Payment History</h4>
                    <div className="table-wrap">
                      <table>
                        <thead><tr><th>Date</th><th>Method</th><th>Reference</th><th>Notes</th><th style={{ textAlign: "right" }}>Amount (CAD)</th><th style={{ textAlign: "right" }}>Amount (USD)</th></tr></thead>
                        <tbody>
                          {vendorStatementData.payments.map(p => (
                            <tr key={p.id}>
                              <td>{fmtDate(p.payment_date)}</td>
                              <td>{methodLabel(p.method)}</td>
                              <td>{p.reference || "-"}</td>
                              <td style={{ fontSize: "0.75rem", color: "var(--ink-muted)" }}>{p.notes || "-"}</td>
                              <td style={{ textAlign: "right", color: "var(--clr-green)", fontWeight: 600 }}>{Number(p.amount_cad) > 0 ? `C$${fmt(p.amount_cad)}` : "-"}</td>
                              <td style={{ textAlign: "right", color: "var(--clr-green)", fontWeight: 600 }}>{Number(p.amount_usd) > 0 ? `$${fmt(p.amount_usd)}` : "-"}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}
                {vendorStatementData.payables?.length === 0 && vendorStatementData.payments?.length === 0 && (
                  <p style={{ color: "var(--ink-muted)", textAlign: "center", padding: "1rem" }}>No AP entries or payments found for this vendor.</p>
                )}
              </div>
            )}
          </div>

          {/* Recent vendor payments */}
          {apSummary?.recent_payments?.length > 0 && (
            <div className="panel">
              <h3 style={{ margin: "0 0 0.75rem", fontSize: "0.95rem" }}>💳 Recent Vendor Payments</h3>
              <div className="table-wrap">
                <table>
                  <thead><tr><th>Date</th><th>Vendor</th><th>Method</th><th>Ref</th><th style={{ textAlign: "right" }}>Amount</th></tr></thead>
                  <tbody>
                    {apSummary.recent_payments.map((p, i) => (
                      <tr key={i}><td>{fmtDate(p.payment_date)}</td><td style={{ fontWeight: 600 }}>{p.vendor_name || "-"}</td><td>{methodLabel(p.method)}</td><td>{p.reference || "-"}</td><td style={{ textAlign: "right", color: "var(--clr-danger)", fontWeight: 700 }}>{Number(p.amount_cad || 0) > 0 && Number(p.amount_usd || 0) === 0 ? `CAD ${fmt(p.amount_cad)}` : `USD ${fmt(p.amount_usd)}`}</td></tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}

      {/* ═══ PAYMENTS ═══ */}
      {subTab === "payments" && (
        <div style={{ display: "grid", gap: "1rem" }}>
          <div className="panel">
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "0.75rem" }}>
              <h3 style={{ margin: 0, fontSize: "0.95rem" }}>💳 All Payments (Incoming)</h3>
              <button onClick={() => { setShowPaymentModal(true); }} style={btnPrimary}>+ Record Payment</button>
            </div>
            <div style={{ display: "flex", gap: "0.5rem", marginBottom: "1rem" }}>
              <input
                type="text"
                className="fleet-input"
                value={paymentsSearchQuery}
                onChange={e => setPaymentsSearchQuery(e.target.value)}
                onKeyDown={e => { if (e.key === "Enter") searchIncomingPayments(paymentsSearchQuery); }}
                placeholder="Search by RE#, load ID, customer, reference, or notes..."
                style={{ flex: 1, padding: "0.4rem 0.6rem", fontSize: "0.85rem" }}
              />
              <button onClick={() => searchIncomingPayments(paymentsSearchQuery)} style={{ ...btnSecondary, padding: "0.4rem 0.8rem", whiteSpace: "nowrap" }}>
                🔍 Search
              </button>
              {paymentsSearchQuery && (
                <button onClick={() => { setPaymentsSearchQuery(""); searchIncomingPayments(""); }} style={{ ...btnSecondary, padding: "0.4rem 0.8rem" }}>
                  Clear
                </button>
              )}
            </div>
            <div className="table-wrap">
              <table>
                <thead><tr><th>Date</th><th>Invoice</th><th>Customer</th><th>Method</th><th>Reference</th><th style={{ textAlign: "right" }}>USD</th><th style={{ textAlign: "right" }}>CAD</th><th>Notes</th><th></th></tr></thead>
                <tbody>
                  {paymentsList.map(p => (
                    <tr key={p.id}>
                      <td>{fmtDate(p.payment_date)}</td>
                      <td style={{ fontWeight: 600 }}>{p.internal_load_number ? `RE${p.internal_load_number}` : "-"}</td>
                      <td>{p.customer_name || "-"}</td>
                      <td>{methodLabel(p.method)}</td>
                      <td>{p.reference || "-"}</td>
                      <td style={{ textAlign: "right" }}>USD {fmt(p.amount_usd)}</td>
                      <td style={{ textAlign: "right" }}>CAD {fmt(p.amount_cad)}</td>
                      <td style={{ fontSize: "0.75rem", color: "var(--ink-muted)" }}>{p.notes || "-"}</td>
                      <td>
                        <div style={{ display: "flex", gap: "0.3rem" }}>
                          {p.invoice_id && <button onClick={() => handleDownloadInvoicePdf(p.invoice_id)} style={{ ...btnSecondary, padding: "0.25rem 0.45rem", fontSize: "0.72rem" }} title="Download Invoice PDF">📄 PDF</button>}
                          <button onClick={() => editPayment(p)} style={{ ...btnSecondary, padding: "0.25rem 0.45rem", fontSize: "0.72rem" }} title="Edit Payment">Edit</button>
                          <button onClick={() => handleDeletePayment(p.id)} style={{ ...btnDanger, padding: "0.25rem 0.45rem", fontSize: "0.72rem" }}>✕</button>
                        </div>
                      </td>
                    </tr>
                  ))}
                  {paymentsList.length === 0 && <tr><td colSpan={9} style={{ color: "var(--ink-muted)" }}>No payments recorded yet.</td></tr>}
                </tbody>
              </table>
            </div>
          </div>

          {/* Vendor payments */}
          <div className="panel">
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "0.75rem" }}>
              <h3 style={{ margin: 0, fontSize: "0.95rem" }}>💸 Vendor Payments (Outgoing)</h3>
              <button onClick={() => { setShowVendorPayModal(true); }} style={btnPrimary}>+ Record Vendor Payment</button>
            </div>
            <div style={{ display: "flex", gap: "0.5rem", marginBottom: "1rem" }}>
              <input
                type="text"
                className="fleet-input"
                value={vendorPaymentsSearchQuery}
                onChange={e => setVendorPaymentsSearchQuery(e.target.value)}
                onKeyDown={e => { if (e.key === "Enter") searchOutgoingPayments(vendorPaymentsSearchQuery); }}
                placeholder="Search by vendor name, category, reference, or notes..."
                style={{ flex: 1, padding: "0.4rem 0.6rem", fontSize: "0.85rem" }}
              />
              <button onClick={() => searchOutgoingPayments(vendorPaymentsSearchQuery)} style={{ ...btnSecondary, padding: "0.4rem 0.8rem", whiteSpace: "nowrap" }}>
                🔍 Search
              </button>
              {vendorPaymentsSearchQuery && (
                <button onClick={() => { setVendorPaymentsSearchQuery(""); searchOutgoingPayments(""); }} style={{ ...btnSecondary, padding: "0.4rem 0.8rem" }}>
                  Clear
                </button>
              )}
            </div>
            <div className="table-wrap">
              <table>
                <thead><tr><th>Date</th><th>Vendor</th><th>Category</th><th>Method</th><th>Reference</th><th style={{ textAlign: "right" }}>USD</th><th style={{ textAlign: "right" }}>CAD</th><th></th></tr></thead>
                <tbody>
                  {vendorPaymentsList.map(p => (
                    <tr key={p.id}>
                      <td>{fmtDate(p.payment_date)}</td>
                      <td style={{ fontWeight: 600 }}>{p.vendor_name || "-"}</td>
                      <td>{p.category || "-"}</td>
                      <td>{methodLabel(p.method)}</td>
                      <td>{p.reference || "-"}</td>
                      <td style={{ textAlign: "right" }}>USD {fmt(p.amount_usd)}</td>
                      <td style={{ textAlign: "right" }}>CAD {fmt(p.amount_cad)}</td>
                      <td><button onClick={() => handleDeleteVendorPayment(p.id)} style={{ ...btnDanger, padding: "0.25rem 0.45rem", fontSize: "0.72rem" }}>✕</button></td>
                    </tr>
                  ))}
                  {vendorPaymentsList.length === 0 && <tr><td colSpan={8} style={{ color: "var(--ink-muted)" }}>No vendor payments recorded yet.</td></tr>}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* ═══ BANK ACCOUNTS ═══ */}
      {subTab === "bank-accounts" && (
        <div style={{ display: "grid", gap: "1rem" }}>
          <div className="panel">
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "0.75rem" }}>
              <h3 style={{ margin: 0, fontSize: "0.95rem" }}>🏦 Bank Accounts</h3>
              <button onClick={() => { setShowBankModal(true); }} style={btnPrimary}>+ Add Account</button>
            </div>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(280px, 1fr))", gap: "0.75rem" }}>
              {bankAccounts.map(b => (
                <div key={b.id} className="stat-card" style={{ background: "var(--panel)" }}>
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                    <p style={{ margin: 0 }}>{b.name}</p>
                    <span style={{ padding: "0.15rem 0.5rem", borderRadius: "var(--radius-pill)", fontSize: "0.7rem", fontWeight: 700, background: b.currency === "USD" ? "var(--clr-blue-soft)" : "var(--clr-green-soft)", color: b.currency === "USD" ? "var(--clr-blue)" : "var(--clr-green)" }}>{b.currency}</span>
                  </div>
                  <h3 style={{ color: "var(--ink)", fontSize: "1.2rem" }}>{b.currency} {fmt(b.current_balance)}</h3>
                  <small style={{ color: "var(--ink-muted)", textTransform: "capitalize" }}>{b.account_type.replace(/_/g, " ")}{b.institution ? ` — ${b.institution}` : ""}</small>
                  {b.account_number_last4 && <small style={{ color: "var(--ink-dim)" }}>****{b.account_number_last4}</small>}
                </div>
              ))}
              {bankAccounts.length === 0 && <p style={{ color: "var(--ink-muted)", gridColumn: "1 / -1", textAlign: "center", padding: "2rem" }}>No bank accounts added yet.</p>}
            </div>
          </div>
        </div>
      )}

      {/* ═══ DRIVER PAYROLL ═══ */}
      {subTab === "payroll" && (
        <div style={{ display: "grid", gap: "1rem" }}>
          {/* Pending Approvals */}
          <div className="panel">
            <h3 style={{ margin: "0 0 0.75rem", fontSize: "0.95rem" }}>📋 Pending Driver Payroll Approvals</h3>
            <div className="table-wrap">
              <table>
                <thead>
                  <tr style={{ background: "var(--light-bg)" }}>
                    <th style={{ padding: "0.75rem" }}>Trip Number</th>
                    <th style={{ padding: "0.75rem" }}>Load Number</th>
                    <th style={{ padding: "0.75rem" }}>Driver Name</th>
                    <th style={{ padding: "0.75rem" }}>Loaded Miles</th>
                    <th style={{ padding: "0.75rem" }}>Empty Miles</th>
                    <th style={{ padding: "0.75rem" }}>Estimated Net Pay</th>
                    <th style={{ padding: "0.75rem" }}>Action</th>
                  </tr>
                </thead>
                <tbody>
                  {pendingPayroll.map(p => (
                    <tr key={p.trip_id} style={{ borderBottom: "1px solid var(--line)" }}>
                      <td style={{ padding: "0.75rem", fontWeight: 700 }}>Trip #{p.trip_number}</td>
                      <td style={{ padding: "0.75rem" }}>{p.load_number}</td>
                      <td style={{ padding: "0.75rem" }}><strong>{p.driver_name}</strong></td>
                      <td style={{ padding: "0.75rem" }}>{p.loaded_miles} mi</td>
                      <td style={{ padding: "0.75rem" }}>{p.empty_miles} mi</td>
                      <td style={{ padding: "0.75rem", color: "var(--clr-green)", fontWeight: 700 }}>${Number(p.net_pay || 0).toFixed(2)}</td>
                      <td style={{ padding: "0.75rem" }}>
                        <button
                          onClick={async () => {
                            if (window.confirm(`Approve payroll for Trip #${p.trip_number}?`)) {
                              await approveDriverPayroll(p.trip_id);
                            }
                          }}
                          style={{
                            background: "linear-gradient(180deg, #10b981 0%, #059669 100%)",
                            color: "#fff",
                            border: "none",
                            borderRadius: "4px",
                            padding: "0.3rem 0.6rem",
                            cursor: "pointer",
                            fontSize: "0.75rem",
                            fontWeight: 700
                          }}
                        >
                          Approve & Lock
                        </button>
                      </td>
                    </tr>
                  ))}
                  {pendingPayroll.length === 0 && (
                    <tr>
                      <td colSpan="7" style={{ textAlign: "center", color: "var(--ink-muted)", padding: "1.5rem" }}>
                        No payroll items pending approval.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>

          {/* Approved History */}
          <div className="panel">
            <h3 style={{ margin: "0 0 0.75rem", fontSize: "0.95rem" }}>📜 Approved Payroll History</h3>
            <div className="table-wrap">
              <table>
                <thead>
                  <tr style={{ background: "var(--light-bg)" }}>
                    <th style={{ padding: "0.75rem" }}>Trip Number</th>
                    <th style={{ padding: "0.75rem" }}>Load Number</th>
                    <th style={{ padding: "0.75rem" }}>Driver Name</th>
                    <th style={{ padding: "0.75rem" }}>Loaded Miles</th>
                    <th style={{ padding: "0.75rem" }}>Empty Miles</th>
                    <th style={{ padding: "0.75rem" }}>Accessorials</th>
                    <th style={{ padding: "0.75rem" }}>Deductions</th>
                    <th style={{ padding: "0.75rem" }}>Net Pay</th>
                    <th style={{ padding: "0.75rem" }}>Approved Date</th>
                  </tr>
                </thead>
                <tbody>
                  {approvedPayroll.map(p => (
                    <tr key={p.id} style={{ borderBottom: "1px solid var(--line)" }}>
                      <td style={{ padding: "0.75rem", fontWeight: 700 }}>Trip #{p.trip_number}</td>
                      <td style={{ padding: "0.75rem" }}>{p.load_number}</td>
                      <td style={{ padding: "0.75rem" }}><strong>{p.driver_name}</strong></td>
                      <td style={{ padding: "0.75rem" }}>{p.loaded_miles} mi</td>
                      <td style={{ padding: "0.75rem" }}>{p.empty_miles} mi</td>
                      <td style={{ padding: "0.75rem", color: "var(--clr-green)" }}>+${Number(p.accessorials_pay || 0).toFixed(2)}</td>
                      <td style={{ padding: "0.75rem", color: "var(--clr-red)" }}>-${Number(p.deductions_amount || 0).toFixed(2)}</td>
                      <td style={{ padding: "0.75rem", color: "var(--clr-green)", fontWeight: 700 }}>${Number(p.net_pay || 0).toFixed(2)}</td>
                      <td style={{ padding: "0.75rem" }}>{fmtDate(p.updated_at)}</td>
                    </tr>
                  ))}
                  {approvedPayroll.length === 0 && (
                    <tr>
                      <td colSpan="9" style={{ textAlign: "center", color: "var(--ink-muted)", padding: "1.5rem" }}>
                        No approved payroll records found.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* ═══ PAY STATEMENTS ═══ */}
      {subTab === "statements" && (
        <div style={{ display: "grid", gap: "1rem" }}>
          {isCreatingStatement ? (
            <div className="panel" style={{ display: "grid", gap: "1rem" }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", borderBottom: "1px solid var(--line)", paddingBottom: "0.75rem" }}>
                <h3 style={{ margin: 0, fontSize: "1.1rem" }}>📄 Create Driver Pay Statement</h3>
                <button onClick={() => setIsCreatingStatement(false)} style={btnSecondary}>✕ Back to Statements List</button>
              </div>

              {/* Step 1: Compile Criteria */}
              <div style={{ display: "flex", gap: "1rem", flexWrap: "wrap", background: "var(--panel)", padding: "1rem", borderRadius: "var(--radius-md)", border: "1px solid var(--line)" }}>
                <div style={{ flex: 1, minWidth: "180px", display: "grid", gap: "0.3rem" }}>
                  <span style={labelStyle}>Select Driver</span>
                  <select 
                    style={inputStyle} 
                    value={selectedDriverId} 
                    onChange={e => setSelectedDriverId(e.target.value)}
                  >
                    <option value="">-- Choose Driver --</option>
                    {(fleet.drivers || []).map(d => (
                      <option key={d.id} value={d.id}>{d.full_name}</option>
                    ))}
                  </select>
                </div>
                <div style={{ flex: 1, minWidth: "150px", display: "grid", gap: "0.3rem" }}>
                  <span style={labelStyle}>Start Date</span>
                  <input 
                    type="date" 
                    style={inputStyle} 
                    value={statementStartDate} 
                    onChange={e => setStatementStartDate(e.target.value)} 
                  />
                </div>
                <div style={{ flex: 1, minWidth: "150px", display: "grid", gap: "0.3rem" }}>
                  <span style={labelStyle}>End Date</span>
                  <input 
                    type="date" 
                    style={inputStyle} 
                    value={statementEndDate} 
                    onChange={e => setStatementEndDate(e.target.value)} 
                  />
                </div>
                <div style={{ display: "flex", alignItems: "flex-end" }}>
                  <button 
                    type="button"
                    onClick={handleCompileTrips} 
                    style={btnPrimary} 
                    disabled={compilingTripsLoading}
                  >
                    {compilingTripsLoading ? "Compiling..." : "🔍 Compile Approved Trips"}
                  </button>
                </div>
              </div>

              {workspaceTrips.length === 0 ? (
                <div style={{ textAlign: "center", padding: "3rem 1rem", border: "2px dashed var(--line)", borderRadius: "var(--radius-lg)", color: "var(--ink-muted)" }}>
                  <p style={{ fontSize: "1.2rem", margin: "0 0 0.5rem" }}>No Trips Compiled Yet</p>
                  <p style={{ fontSize: "0.85rem" }}>Select a driver and custom date range above, then click **Compile Approved Trips** to review and adjust driver settlement items.</p>
                </div>
              ) : (
                <form onSubmit={handleSaveStatement} style={{ display: "grid", gap: "1.5rem" }}>
                  
                  {/* Step 2: Trip Adjuster Table */}
                  <div>
                    <h4 style={{ margin: "0 0 0.5rem", fontSize: "0.9rem", color: "var(--clr-indigo)", fontWeight: 700 }}>1. REVIEW & ADJUST TRIPS ON STATEMENT</h4>
                    <div className="table-wrap">
                      <table style={{ width: "100%", borderCollapse: "collapse" }}>
                        <thead>
                          <tr style={{ background: "var(--light-bg)" }}>
                            <th style={{ padding: "0.5rem", fontSize: "0.78rem", textAlign: "left" }}>Route</th>
                            <th style={{ padding: "0.5rem", fontSize: "0.78rem", textAlign: "left" }}>Internal #</th>
                            <th style={{ padding: "0.5rem", fontSize: "0.78rem", textAlign: "left" }}>Loaded Mi</th>
                            <th style={{ padding: "0.5rem", fontSize: "0.78rem", textAlign: "left" }}>Empty Mi</th>
                            <th style={{ padding: "0.5rem", fontSize: "0.78rem", textAlign: "left" }}>Rate / Mi</th>
                            <th style={{ padding: "0.5rem", fontSize: "0.78rem", textAlign: "left" }}>Flat Rate</th>
                            <th style={{ padding: "0.5rem", fontSize: "0.78rem", textAlign: "left" }}>Accessorials</th>
                            <th style={{ padding: "0.5rem", fontSize: "0.78rem", textAlign: "left" }}>Deductions</th>
                            <th style={{ padding: "0.5rem", fontSize: "0.78rem", textAlign: "right" }}>Trip Net</th>
                            <th style={{ padding: "0.5rem", fontSize: "0.78rem", textAlign: "center" }}>Order</th>
                          </tr>
                        </thead>
                        <tbody>
                          {workspaceTrips.map((trip, idx) => {
                            const loaded = trip.adjusted_loaded_miles !== "" ? Number(trip.adjusted_loaded_miles) : 0;
                            const empty = trip.adjusted_empty_miles !== "" ? Number(trip.adjusted_empty_miles) : 0;
                            const rate = trip.adjusted_mileage_rate !== "" ? Number(trip.adjusted_mileage_rate) : 0;
                            const flat = trip.adjusted_flat_rate !== "" ? Number(trip.adjusted_flat_rate) : 0;
                            const acc = trip.adjusted_accessorials !== "" ? Number(trip.adjusted_accessorials) : 0;
                            const ded = trip.adjusted_deductions !== "" ? Number(trip.adjusted_deductions) : 0;
                            
                            const tripGross = flat > 0 ? (flat + acc) : ((loaded * rate) + (empty * 0.50) + acc);
                            const tripNet = tripGross - ded;

                            return (
                              <tr key={trip.id} style={{ borderBottom: "1px solid var(--line)" }}>
                                <td style={{ padding: "0.4rem", fontSize: "0.8rem", fontWeight: 700 }}>
                                  {trip.pickup_city || "-"} → {trip.delivery_city || "-"}
                                  <div style={{ fontSize: "0.7rem", color: "var(--ink-muted)", fontWeight: 400 }}>Trip #{trip.trip_number}</div>
                                </td>
                                <td style={{ padding: "0.4rem", fontSize: "0.8rem" }}>
                                  {trip.internal_load_number ? `RE${trip.internal_load_number}` : "-"}
                                </td>
                                <td style={{ padding: "0.4rem" }}>
                                  <input 
                                    type="number" 
                                    style={{ ...inputStyle, padding: "0.25rem 0.4rem", width: "70px" }} 
                                    value={trip.adjusted_loaded_miles} 
                                    onChange={e => handleTripFieldChange(idx, "adjusted_loaded_miles", e.target.value)} 
                                  />
                                </td>
                                <td style={{ padding: "0.4rem" }}>
                                  <input 
                                    type="number" 
                                    style={{ ...inputStyle, padding: "0.25rem 0.4rem", width: "65px" }} 
                                    value={trip.adjusted_empty_miles} 
                                    onChange={e => handleTripFieldChange(idx, "adjusted_empty_miles", e.target.value)} 
                                  />
                                </td>
                                <td style={{ padding: "0.4rem" }}>
                                  <input 
                                    type="number" 
                                    step="0.01"
                                    style={{ ...inputStyle, padding: "0.25rem 0.4rem", width: "65px" }} 
                                    value={trip.adjusted_mileage_rate} 
                                    onChange={e => handleTripFieldChange(idx, "adjusted_mileage_rate", e.target.value)} 
                                    disabled={flat > 0}
                                  />
                                </td>
                                <td style={{ padding: "0.4rem" }}>
                                  <input 
                                    type="number" 
                                    step="0.01"
                                    style={{ ...inputStyle, padding: "0.25rem 0.4rem", width: "75px" }} 
                                    value={trip.adjusted_flat_rate} 
                                    onChange={e => handleTripFieldChange(idx, "adjusted_flat_rate", e.target.value)} 
                                  />
                                </td>
                                <td style={{ padding: "0.4rem" }}>
                                  <input 
                                    type="number" 
                                    step="0.01"
                                    style={{ ...inputStyle, padding: "0.25rem 0.4rem", width: "75px" }} 
                                    value={trip.adjusted_accessorials} 
                                    onChange={e => handleTripFieldChange(idx, "adjusted_accessorials", e.target.value)} 
                                  />
                                </td>
                                <td style={{ padding: "0.4rem" }}>
                                  <input 
                                    type="number" 
                                    step="0.01"
                                    style={{ ...inputStyle, padding: "0.25rem 0.4rem", width: "75px" }} 
                                    value={trip.adjusted_deductions} 
                                    onChange={e => handleTripFieldChange(idx, "adjusted_deductions", e.target.value)} 
                                  />
                                </td>
                                <td style={{ padding: "0.4rem", textAlign: "right", fontWeight: 700, color: "var(--clr-green)", fontSize: "0.85rem" }}>
                                  ${tripNet.toFixed(2)}
                                </td>
                                <td style={{ padding: "0.4rem", textAlign: "center" }}>
                                  <div style={{ display: "inline-flex", gap: "0.2rem" }}>
                                    <button 
                                      type="button" 
                                      disabled={idx === 0} 
                                      onClick={() => handleMoveTrip(idx, -1)} 
                                      style={{
                                        display: "inline-flex", alignItems: "center", justifyContent: "center",
                                        width: "20px", height: "20px", borderRadius: "4px",
                                        background: "var(--bg-card)", border: "1px solid var(--line)",
                                        cursor: "pointer", color: "var(--ink)", fontSize: "0.65rem", padding: 0
                                      }}
                                    >
                                      ▲
                                    </button>
                                    <button 
                                      type="button" 
                                      disabled={idx === workspaceTrips.length - 1} 
                                      onClick={() => handleMoveTrip(idx, 1)} 
                                      style={{
                                        display: "inline-flex", alignItems: "center", justifyContent: "center",
                                        width: "20px", height: "20px", borderRadius: "4px",
                                        background: "var(--bg-card)", border: "1px solid var(--line)",
                                        cursor: "pointer", color: "var(--ink)", fontSize: "0.65rem", padding: 0
                                      }}
                                    >
                                      ▼
                                    </button>
                                  </div>
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  </div>

                  {/* Step 3: Additions & Deductions Builders */}
                  <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(320px, 1fr))", gap: "1.5rem" }}>
                    
                    {/* Additions Panel */}
                    <div style={{ background: "var(--panel)", border: "1px solid var(--line)", padding: "1rem", borderRadius: "var(--radius-lg)" }}>
                      <h4 style={{ margin: "0 0 0.75rem", fontSize: "0.85rem", color: "var(--ink)", fontWeight: 700 }}>2. STATEMENT ADDITIONS / EXPENSES</h4>
                      <div style={{ display: "grid", gap: "0.5rem", marginBottom: "1rem" }}>
                        {workspaceAdditions.map((item, idx) => (
                          <div key={idx} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", background: "#f0fdf4", border: "1px solid #bcf0c3", padding: "0.35rem 0.6rem", borderRadius: "var(--radius-sm)", fontSize: "0.8rem" }}>
                            <span><strong>{item.type}</strong>: {item.description}</span>
                            <span style={{ color: "var(--clr-green)", fontWeight: 700, marginLeft: "auto", marginRight: "0.5rem" }}>+${item.amount.toFixed(2)}</span>
                            <button type="button" onClick={() => handleDeleteAddition(idx)} style={{ ...btnDanger, padding: "0.2rem 0.4rem", fontSize: "0.7rem" }}>✕</button>
                          </div>
                        ))}
                      </div>
                      <div style={{ display: "flex", gap: "0.4rem" }}>
                        <select 
                          style={{ ...inputStyle, width: "90px", padding: "0.4rem 0.5rem" }} 
                          value={newAdditionForm.type} 
                          onChange={e => setNewAdditionForm(prev => ({ ...prev, type: e.target.value }))}
                        >
                          <option value="HST">HST</option>
                          <option value="Expense">Expense</option>
                          <option value="Bonus">Bonus</option>
                          <option value="Safety">Safety</option>
                          <option value="Other">Other</option>
                        </select>
                        <input 
                          type="text" 
                          placeholder="Description (e.g. Washout)" 
                          style={{ ...inputStyle, flex: 1, padding: "0.4rem 0.5rem" }} 
                          value={newAdditionForm.description}
                          onChange={e => setNewAdditionForm(prev => ({ ...prev, description: e.target.value }))}
                        />
                        <input 
                          type="number" 
                          placeholder="Amount" 
                          style={{ ...inputStyle, width: "80px", padding: "0.4rem 0.5rem" }} 
                          value={newAdditionForm.amount}
                          onChange={e => setNewAdditionForm(prev => ({ ...prev, amount: e.target.value }))}
                        />
                        <button type="button" onClick={handleAddAddition} style={{ ...btnPrimary, padding: "0.4rem 0.7rem", fontSize: "0.78rem" }}>+ Add</button>
                      </div>
                    </div>

                    {/* Deductions Panel */}
                    <div style={{ background: "var(--panel)", border: "1px solid var(--line)", padding: "1rem", borderRadius: "var(--radius-lg)" }}>
                      <h4 style={{ margin: "0 0 0.75rem", fontSize: "0.85rem", color: "var(--ink)", fontWeight: 700 }}>3. STATEMENT DEDUCTIONS / ADVANCES</h4>
                      <div style={{ display: "grid", gap: "0.5rem", marginBottom: "1rem" }}>
                        {workspaceDeductions.map((item, idx) => (
                          <div key={idx} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", background: "#fef2f2", border: "1px solid #fecaca", padding: "0.35rem 0.6rem", borderRadius: "var(--radius-sm)", fontSize: "0.8rem" }}>
                            <span>{item.description}</span>
                            <span style={{ color: "var(--clr-red)", fontWeight: 700, marginLeft: "auto", marginRight: "0.5rem" }}>-${item.amount.toFixed(2)}</span>
                            <button type="button" onClick={() => handleDeleteDeduction(idx)} style={{ ...btnDanger, padding: "0.2rem 0.4rem", fontSize: "0.7rem" }}>✕</button>
                          </div>
                        ))}
                      </div>
                      <div style={{ display: "flex", gap: "0.4rem" }}>
                        <input 
                          type="text" 
                          placeholder="Description (e.g. Fuel Advance)" 
                          style={{ ...inputStyle, flex: 1, padding: "0.4rem 0.5rem" }} 
                          value={newDeductionForm.description}
                          onChange={e => setNewDeductionForm(prev => ({ ...prev, description: e.target.value }))}
                        />
                        <input 
                          type="number" 
                          placeholder="Amount" 
                          style={{ ...inputStyle, width: "80px", padding: "0.4rem 0.5rem" }} 
                          value={newDeductionForm.amount}
                          onChange={e => setNewDeductionForm(prev => ({ ...prev, amount: e.target.value }))}
                        />
                        <button type="button" onClick={handleAddDeduction} style={{ ...btnPrimary, padding: "0.4rem 0.7rem", fontSize: "0.78rem" }}>+ Add</button>
                      </div>
                    </div>

                  </div>

                  {/* HST & Notes area */}
                  <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(280px, 1fr))", gap: "1.5rem" }}>
                    <div style={{ display: "grid", gap: "0.4rem" }}>
                      <span style={labelStyle}>Statement HST Rate (%)</span>
                      <input 
                        type="number" 
                        placeholder="e.g. 13" 
                        style={inputStyle} 
                        value={workspaceHstRate} 
                        onChange={e => setWorkspaceHstRate(e.target.value)} 
                      />
                      <small style={{ color: "var(--ink-muted)" }}>If set, HST will be automatically calculated on the Gross statement payout.</small>
                    </div>
                    <div style={{ display: "grid", gap: "0.4rem" }}>
                      <span style={labelStyle}>Statement Notes</span>
                      <textarea 
                        style={{ ...inputStyle, minHeight: "55px" }} 
                        placeholder="Internal or presentation notes..." 
                        value={workspaceNotes}
                        onChange={e => setWorkspaceNotes(e.target.value)}
                      />
                    </div>
                  </div>

                  {/* Step 4: Summary Card & Finalize */}
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-end", flexWrap: "wrap", gap: "1.5rem", borderTop: "2px solid var(--line)", paddingTop: "1.5rem" }}>
                    <div style={{ background: "var(--panel)", border: "1px solid var(--line)", padding: "1.2rem", borderRadius: "var(--radius-lg)", minWidth: "300px", display: "grid", gap: "0.4rem", marginLeft: "auto" }}>
                      <div style={{ display: "flex", justifyContent: "space-between", fontSize: "0.85rem", color: "var(--ink-muted)" }}>
                        <span>Gross Earnings:</span>
                        <span>${calculatedTotals.grossPay.toFixed(2)}</span>
                      </div>
                      {calculatedTotals.hstAmount > 0 && (
                        <div style={{ display: "flex", justifyContent: "space-between", fontSize: "0.85rem", color: "var(--ink-muted)" }}>
                          <span>HST Amount ({Number(workspaceHstRate).toFixed(1)}%):</span>
                          <span>+${calculatedTotals.hstAmount.toFixed(2)}</span>
                        </div>
                      )}
                      <div style={{ display: "flex", justifyContent: "space-between", fontSize: "0.85rem", color: "var(--ink-muted)" }}>
                        <span>Total Deductions:</span>
                        <span style={{ color: "var(--clr-red)" }}>-${calculatedTotals.deductionsTotal.toFixed(2)}</span>
                      </div>
                      <div style={{ display: "flex", justifyContent: "space-between", borderTop: "1px solid var(--line)", paddingTop: "0.5rem", marginTop: "0.25rem", fontSize: "1.1rem", fontWeight: 800, color: "var(--clr-indigo)" }}>
                        <span>Net Settlement:</span>
                        <span style={{ color: "var(--clr-green)" }}>${calculatedTotals.netPay.toFixed(2)}</span>
                      </div>
                    </div>
                  </div>

                  <div style={{ display: "flex", justifyContent: "flex-end", gap: "1rem" }}>
                    <button type="button" onClick={() => setIsCreatingStatement(false)} style={btnSecondary}>Cancel</button>
                    <button type="submit" style={{ ...btnPrimary, background: "#4f46e5" }} disabled={submitting}>
                      {submitting ? "Finalizing Statement..." : "💾 Save Pay Statement"}
                    </button>
                  </div>

                </form>
              )}

            </div>
          ) : (
            <div style={{ display: "grid", gap: "1rem" }}>
              <div className="panel" style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                <h3 style={{ margin: 0, fontSize: "0.95rem" }}>📄 Driver Pay Statements</h3>
                <button onClick={() => { setIsCreatingStatement(true); setWorkspaceTrips([]); }} style={btnPrimary}>
                  + Create Pay Statement
                </button>
              </div>

              {/* Statements List Panel */}
              <div className="panel">
                <div className="table-wrap">
                  <table style={{ width: "100%", borderCollapse: "collapse" }}>
                    <thead>
                      <tr style={{ background: "var(--light-bg)" }}>
                        <th style={{ padding: "0.75rem", fontSize: "0.8rem", textAlign: "left" }}>Statement #</th>
                        <th style={{ padding: "0.75rem", fontSize: "0.8rem", textAlign: "left" }}>Driver Name</th>
                        <th style={{ padding: "0.75rem", fontSize: "0.8rem", textAlign: "left" }}>Period</th>
                        <th style={{ padding: "0.75rem", fontSize: "0.8rem", textAlign: "left" }}>Gross Pay</th>
                        <th style={{ padding: "0.75rem", fontSize: "0.8rem", textAlign: "left" }}>Deductions</th>
                        <th style={{ padding: "0.75rem", fontSize: "0.8rem", textAlign: "left" }}>HST</th>
                        <th style={{ padding: "0.75rem", fontSize: "0.8rem", textAlign: "left" }}>Net Pay</th>
                        <th style={{ padding: "0.75rem", fontSize: "0.8rem", textAlign: "left" }}>Status</th>
                        <th style={{ padding: "0.75rem", fontSize: "0.8rem", textAlign: "right" }}>Actions</th>
                      </tr>
                    </thead>
                    <tbody>
                      {statementsList.map(s => (
                        <tr key={s.id} style={{ borderBottom: "1px solid var(--line)" }}>
                          <td style={{ padding: "0.75rem", fontWeight: 700 }}>{s.statement_number}</td>
                          <td style={{ padding: "0.75rem" }}><strong>{s.driver_name}</strong></td>
                          <td style={{ padding: "0.75rem" }}>{fmtDate(s.start_date)} - {fmtDate(s.end_date)}</td>
                          <td style={{ padding: "0.75rem", color: "var(--ink)" }}>${Number(s.gross_pay || 0).toFixed(2)}</td>
                          <td style={{ padding: "0.75rem", color: "var(--clr-red)" }}>-${Number(s.deductions_total || 0).toFixed(2)}</td>
                          <td style={{ padding: "0.75rem", color: "var(--ink-muted)" }}>${Number(s.hst_amount || 0).toFixed(2)}</td>
                          <td style={{ padding: "0.75rem", color: "var(--clr-green)", fontWeight: 700 }}>${Number(s.net_pay || 0).toFixed(2)}</td>
                          <td style={{ padding: "0.75rem" }}>
                            <span style={{
                              padding: "0.15rem 0.5rem", borderRadius: "var(--radius-pill)", fontSize: "0.72rem", fontWeight: 700,
                              background: s.status === "Paid" ? "var(--clr-green-soft)" : "var(--clr-amber-soft)",
                              color: s.status === "Paid" ? "var(--clr-green)" : "var(--clr-amber)"
                            }}>
                              {s.status}
                            </span>
                          </td>
                          <td style={{ padding: "0.75rem", textAlign: "right" }}>
                            <div style={{ display: "inline-flex", gap: "0.35rem" }}>
                              <button
                                onClick={async () => {
                                  try {
                                    const res = await fetch(buildApiUrl(`/statements/${s.id}/pdf?t=${Date.now()}`), { headers: { Authorization: `Bearer ${token}` } });
                                    if (!res.ok) throw new Error((await res.json().catch(() => ({}))).message || "Failed to download PDF");
                                    const blob = await res.blob();
                                    const url = URL.createObjectURL(blob);
                                    const a = document.createElement("a");
                                    a.href = url;
                                    a.download = `statement-${s.id}.pdf`;
                                    document.body.appendChild(a);
                                    a.click();
                                    document.body.removeChild(a);
                                    URL.revokeObjectURL(url);
                                  } catch (err) { showToast(err.message); }
                                }}
                                style={{ ...btnSecondary, padding: "0.25rem 0.55rem", fontSize: "0.75rem" }}
                                title="Download Settlement PDF"
                              >
                                📄 PDF
                              </button>
                              {s.status === "Draft" && (
                                <button
                                  onClick={async () => {
                                    if (window.confirm(`Mark statement ${s.statement_number} as PAID?`)) {
                                      await updateStatementStatus(s.id, "Paid");
                                    }
                                  }}
                                  style={{
                                    background: "linear-gradient(180deg, #10b981 0%, #059669 100%)",
                                    color: "#fff", border: "none", borderRadius: "var(--radius-md)",
                                    padding: "0.25rem 0.55rem", cursor: "pointer", fontSize: "0.75rem", fontWeight: 600
                                  }}
                                >
                                  Mark Paid
                                </button>
                              )}
                              <button
                                onClick={async () => {
                                  if (window.confirm(`Are you sure you want to delete Statement ${s.statement_number}? This will unlink all trips and release them back for statement compilation.`)) {
                                    await deleteStatement(s.id);
                                  }
                                }}
                                style={{ ...btnDanger, padding: "0.25rem 0.55rem", fontSize: "0.75rem" }}
                              >
                                Delete
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))}
                      {statementsList.length === 0 && (
                        <tr>
                          <td colSpan="9" style={{ textAlign: "center", color: "var(--ink-muted)", padding: "2rem" }}>
                            No driver pay statements created yet. Click **Create Pay Statement** to generate one!
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </div>

            </div>
          )}
        </div>
      )}

      {subTab === "owner-op" && (
        <div style={{ display: "grid", gap: "1rem" }}>
          {isCreatingOwnerOp ? (
            <div className="panel" style={{ display: "grid", gap: "1rem" }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", borderBottom: "1px solid var(--line)", paddingBottom: "0.75rem" }}>
                <h3 style={{ margin: 0, fontSize: "1.1rem" }}>🚛 {editingOwnerOpStatementId ? "Edit" : "Create"} Owner-Op Statement</h3>
                <button onClick={() => { setIsCreatingOwnerOp(false); setEditingOwnerOpStatementId(null); }} style={btnSecondary}>✕ Back to Statements List</button>
              </div>

              {/* Profile Selection & Driver Information */}
              <div style={{ background: "var(--panel)", padding: "1.2rem", borderRadius: "var(--radius-lg)", border: "1px solid var(--line)", display: "grid", gap: "1rem" }}>
                <h4 style={{ margin: 0, fontSize: "0.9rem", color: "var(--clr-indigo)", fontWeight: 700 }}>1. CHOOSE DRIVER / PROFILE</h4>
                
                <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))", gap: "1rem" }}>
                  <div style={{ display: "grid", gap: "0.3rem" }}>
                    <span style={labelStyle}>Select Driver</span>
                    <select 
                      style={inputStyle} 
                      value={ownerOpDriverId} 
                      onChange={e => handleOwnerOpDriverChange(e.target.value)}
                    >
                      <option value="">-- Choose Driver --</option>
                      {(fleet.drivers || []).map(d => (
                        <option key={d.id} value={d.id}>{d.full_name}</option>
                      ))}
                    </select>
                  </div>
                  <div style={{ display: "grid", gap: "0.3rem" }}>
                    <span style={labelStyle}>Saved Profiles</span>
                    <div style={{ display: "flex", gap: "0.5rem" }}>
                      <select 
                        style={{ ...inputStyle, flex: 1 }} 
                        value={selectedOwnerOpProfile} 
                        onChange={e => handleLoadOwnerOpProfile(e.target.value)}
                      >
                        <option value="">-- Choose Profile --</option>
                        {ownerOpProfiles.map(p => (
                          <option key={p.name} value={p.name}>{p.name}</option>
                        ))}
                      </select>
                      <button type="button" onClick={handleSaveCurrentAsOwnerOpProfile} style={{ ...btnSecondary, padding: "0.5rem" }} title="Save Current as Profile">💾 Save</button>
                      {selectedOwnerOpProfile && (
                        <button type="button" onClick={handleDeleteActiveOwnerOpProfile} style={{ ...btnSecondary, color: "var(--clr-red)", borderColor: "var(--clr-red)", padding: "0.5rem" }} title="Delete Profile">✕ Delete</button>
                      )}
                    </div>
                  </div>
                  <div style={{ display: "grid", gap: "0.3rem" }}>
                    <span style={labelStyle}>Pay To (Name / Corp)</span>
                    <input type="text" style={inputStyle} value={ownerOpPayTo} onChange={e => setOwnerOpPayTo(e.target.value)} placeholder="e.g. 13037461 CANADA INC" />
                  </div>
                  <div style={{ display: "grid", gap: "0.3rem" }}>
                    <span style={labelStyle}>Address</span>
                    <input type="text" style={inputStyle} value={ownerOpAddress} onChange={e => setOwnerOpAddress(e.target.value)} placeholder="Street, City, Province, Postal" />
                  </div>
                </div>

                <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))", gap: "1rem" }}>
                  <div style={{ display: "grid", gap: "0.3rem" }}>
                    <span style={labelStyle}>Email</span>
                    <input type="email" style={inputStyle} value={ownerOpEmail} onChange={e => setOwnerOpEmail(e.target.value)} placeholder="email@example.com" />
                  </div>
                  <div style={{ display: "grid", gap: "0.3rem" }}>
                    <span style={labelStyle}>Phone</span>
                    <input type="text" style={inputStyle} value={ownerOpPhone} onChange={e => setOwnerOpPhone(e.target.value)} placeholder="555-555-5555" />
                  </div>
                  <div style={{ display: "grid", gap: "0.3rem" }}>
                    <span style={labelStyle}>Truck Number</span>
                    <input type="text" style={inputStyle} value={ownerOpTruckNumber} onChange={e => setOwnerOpTruckNumber(e.target.value)} placeholder="e.g. TR-101" />
                  </div>
                </div>

                <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))", gap: "1rem", borderTop: "1px dashed var(--line)", paddingTop: "1rem" }}>
                  <div style={{ display: "grid", gap: "0.3rem" }}>
                    <span style={labelStyle}>Start Date</span>
                    <input type="date" style={inputStyle} value={ownerOpStartDate} onChange={e => setOwnerOpStartDate(e.target.value)} />
                  </div>
                  <div style={{ display: "grid", gap: "0.3rem" }}>
                    <span style={labelStyle}>End Date</span>
                    <input type="date" style={inputStyle} value={ownerOpEndDate} onChange={e => setOwnerOpEndDate(e.target.value)} />
                  </div>
                  <div style={{ display: "flex", alignItems: "flex-end" }}>
                    <button 
                      type="button" 
                      onClick={handleCompileOwnerOpLoads} 
                      style={{ ...btnPrimary, width: "100%" }} 
                      disabled={compilingOwnerOpLoading}
                    >
                      {compilingOwnerOpLoading ? "Compiling..." : "🔍 Compile Loads from Date Range"}
                    </button>
                  </div>
                </div>
              </div>

              {ownerOpLoads.length === 0 ? (
                <div style={{ textAlign: "center", padding: "3rem 1rem", border: "2px dashed var(--line)", borderRadius: "var(--radius-lg)", color: "var(--ink-muted)" }}>
                  <p style={{ fontSize: "1.2rem", margin: "0 0 0.5rem" }}>No Owner-Op Loads Compiled Yet</p>
                  <p style={{ fontSize: "0.85rem" }}>Select a custom date range above and compile loads to start building the statement.</p>
                </div>
              ) : (
                <form onSubmit={handleSaveOwnerOpStatement} style={{ display: "grid", gap: "1.5rem" }}>
                  {/* Step 2: Loads Review & Rate Edit */}
                  <div>
                    <h4 style={{ margin: "0 0 0.5rem", fontSize: "0.9rem", color: "var(--clr-indigo)", fontWeight: 700 }}>2. REVIEW LOADS & EDIT RATES</h4>
                    <div className="table-wrap">
                      <table style={{ width: "100%", borderCollapse: "collapse" }}>
                        <thead>
                          <tr style={{ background: "var(--light-bg)" }}>
                            <th style={{ padding: "0.5rem", fontSize: "0.78rem", textAlign: "center", width: "80px" }}>Move</th>
                            <th style={{ padding: "0.5rem", fontSize: "0.78rem", textAlign: "left" }}>Pickup Date</th>
                            <th style={{ padding: "0.5rem", fontSize: "0.78rem", textAlign: "left" }}>Route / Description</th>
                            <th style={{ padding: "0.5rem", fontSize: "0.78rem", textAlign: "left" }}>Load ID / Internal</th>
                            <th style={{ padding: "0.5rem", fontSize: "0.78rem", textAlign: "left" }}>Truck</th>
                            <th style={{ padding: "0.5rem", fontSize: "0.78rem", textAlign: "left" }}>Prefilled Rate</th>
                            <th style={{ padding: "0.5rem", fontSize: "0.78rem", textAlign: "left" }}>Currency</th>
                            <th style={{ padding: "0.5rem", fontSize: "0.78rem", textAlign: "left", width: "120px" }}>Statement Rate</th>
                            <th style={{ padding: "0.5rem", fontSize: "0.78rem", textAlign: "right" }}>CAD Equiv</th>
                            <th style={{ padding: "0.5rem", fontSize: "0.78rem", textAlign: "center", width: "50px" }}></th>
                          </tr>
                        </thead>
                        <tbody>
                          {ownerOpLoads.map((load, idx) => {
                            const currentRate = parseFloat(load.adjusted_rate ?? load.rate) || 0;
                            const currentCad = load.currency === "USD" ? currentRate * (parseFloat(ownerOpUsdRate) || 1.35) : currentRate;
                            return (
                              <tr key={load.id} style={{ borderBottom: "1px solid var(--line)" }}>
                                <td style={{ padding: "0.5rem", verticalAlign: "middle" }}>
                                  <div style={{ display: "flex", gap: "0.25rem", justifyContent: "center" }}>
                                    <button 
                                      type="button" 
                                      onClick={() => handleMoveOwnerOpLoad(idx, "up")} 
                                      disabled={idx === 0}
                                      style={{ padding: "0.15rem 0.3rem", fontSize: "0.7rem", background: "var(--light-bg)", color: "var(--ink)", border: "1px solid var(--line)", borderRadius: "var(--radius-sm)", cursor: idx === 0 ? "not-allowed" : "pointer", opacity: idx === 0 ? 0.3 : 1 }}
                                      title="Move Up"
                                    >
                                      ▲
                                    </button>
                                    <button 
                                      type="button" 
                                      onClick={() => handleMoveOwnerOpLoad(idx, "down")} 
                                      disabled={idx === ownerOpLoads.length - 1}
                                      style={{ padding: "0.15rem 0.3rem", fontSize: "0.7rem", background: "var(--light-bg)", color: "var(--ink)", border: "1px solid var(--line)", borderRadius: "var(--radius-sm)", cursor: idx === ownerOpLoads.length - 1 ? "not-allowed" : "pointer", opacity: idx === ownerOpLoads.length - 1 ? 0.3 : 1 }}
                                      title="Move Down"
                                    >
                                      ▼
                                    </button>
                                  </div>
                                </td>
                                <td style={{ padding: "0.5rem", fontSize: "0.8rem" }}>{fmtDate(load.pickup_date)}</td>
                                <td style={{ padding: "0.5rem" }}>
                                  <input 
                                    type="text" 
                                    style={{ ...inputStyle, padding: "0.25rem 0.4rem", fontWeight: 700 }} 
                                    value={load.route || ""} 
                                    onChange={e => handleOwnerOpRouteChange(idx, e.target.value)} 
                                  />
                                  {load.load_notes && (
                                    <div style={{ fontSize: "0.7rem", color: "var(--clr-red)", fontWeight: "normal", marginTop: "0.15rem", fontStyle: "italic" }}>
                                      📝 {load.load_notes}
                                    </div>
                                  )}
                                </td>
                                <td style={{ padding: "0.5rem", fontSize: "0.8rem" }}>{load.load_id || "-"} <span style={{ color: "var(--ink-muted)" }}>({load.internal_load_number ? `RE${load.internal_load_number}` : "-"})</span></td>
                                <td style={{ padding: "0.5rem", fontSize: "0.8rem" }}>{load.truck_number || "-"}</td>
                                <td style={{ padding: "0.5rem", fontSize: "0.8rem" }}>{Number(load.rate).toFixed(2)}</td>
                                <td style={{ padding: "0.5rem", fontSize: "0.8rem" }}>{load.currency}</td>
                                <td style={{ padding: "0.5rem" }}>
                                  <input 
                                    type="number" 
                                    step="0.01" 
                                    style={{ ...inputStyle, padding: "0.25rem 0.4rem" }} 
                                    value={load.adjusted_rate ?? ""} 
                                    onChange={e => handleOwnerOpRateChange(idx, e.target.value)} 
                                    placeholder={load.rate} 
                                  />
                                </td>
                                <td style={{ padding: "0.5rem", textAlign: "right", fontSize: "0.8rem", fontWeight: 700 }}>C${currentCad.toFixed(2)}</td>
                                <td style={{ padding: "0.5rem", textAlign: "center" }}>
                                  <button 
                                    type="button" 
                                    onClick={() => handleRemoveOwnerOpLoad(idx)} 
                                    style={{ ...btnDanger, padding: "0.15rem 0.35rem", fontSize: "0.72rem" }}
                                    title="Remove Load"
                                  >
                                    ✕
                                  </button>
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>

                    {/* Manual Trip Form Inline */}
                    <div style={{ marginTop: "1rem", background: "var(--light-bg)", border: "1px solid var(--line)", padding: "1.2rem", borderRadius: "var(--radius-md)", display: "grid", gap: "0.75rem" }}>
                      <h5 style={{ margin: 0, fontSize: "0.85rem", color: "var(--ink)", fontWeight: 700 }}>➕ Add Manual Load / Trip</h5>
                      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(130px, 1fr))", gap: "0.75rem", alignItems: "flex-end" }}>
                        <label style={labelStyle}>Date
                          <input type="date" style={inputStyle} value={manualTripDate} onChange={e => setManualTripDate(e.target.value)} />
                        </label>
                        <label style={labelStyle}>Route / Description
                          <input type="text" style={inputStyle} value={manualTripRoute} onChange={e => setManualTripRoute(e.target.value)} placeholder="e.g. Toronto to Yard" />
                        </label>
                        <label style={labelStyle}>Load ID / Unit
                          <input type="text" style={inputStyle} value={manualTripLoadId} onChange={e => setManualTripLoadId(e.target.value)} placeholder="e.g. YARD" />
                        </label>
                        <label style={labelStyle}>Truck Number
                          <input type="text" style={inputStyle} value={manualTripTruck} onChange={e => setManualTripTruck(e.target.value)} placeholder={ownerOpTruckNumber || "1215"} />
                        </label>
                        <label style={labelStyle}>Rate
                          <input type="number" style={inputStyle} value={manualTripRate} onChange={e => setManualTripRate(e.target.value)} placeholder="0.00" />
                        </label>
                        <label style={labelStyle}>Currency
                          <select style={inputStyle} value={manualTripCurrency} onChange={e => setManualTripCurrency(e.target.value)}>
                            <option value="USD">USD</option>
                            <option value="CAD">CAD</option>
                          </select>
                        </label>
                        <button type="button" onClick={handleAddManualTrip} style={{ ...btnPrimary, padding: "0.45rem 1rem", fontSize: "0.8rem", whiteSpace: "nowrap" }}>+ Add Trip</button>
                      </div>
                    </div>
                  </div>

                  {/* Step 3: Deductions & Expenses */}
                  <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "1.5rem", alignItems: "start" }}>
                    {/* Left Column: Deductions & Setup */}
                    <div style={{ display: "grid", gap: "1rem" }}>
                      <div style={{ background: "var(--panel)", border: "1px solid var(--line)", padding: "1.2rem", borderRadius: "var(--radius-lg)", display: "grid", gap: "0.75rem" }}>
                        <h4 style={{ margin: 0, fontSize: "0.85rem", color: "var(--ink)", fontWeight: 700 }}>3. GENERAL OPTIONS</h4>
                        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "0.75rem" }}>
                          <label style={labelStyle}>Dispatch Fee (%)
                            <input type="number" style={inputStyle} value={ownerOpDispatchRate} onChange={e => setOwnerOpDispatchRate(e.target.value)} placeholder="10" />
                          </label>
                          <label style={labelStyle}>USD to CAD Rate
                            <input type="number" step="0.01" style={inputStyle} value={ownerOpUsdRate} onChange={e => setOwnerOpUsdRate(e.target.value)} placeholder="1.35" />
                          </label>
                        </div>
                      </div>

                      <div style={{ background: "var(--panel)", border: "1px solid var(--line)", padding: "1.2rem", borderRadius: "var(--radius-lg)", display: "grid", gap: "0.75rem" }}>
                        <h4 style={{ margin: 0, fontSize: "0.85rem", color: "var(--ink)", fontWeight: 700 }}>4. STANDARD DEDUCTIONS</h4>
                        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "0.75rem" }}>
                          <label style={labelStyle}>Fuel (CAD)
                            <input type="number" style={inputStyle} value={ownerOpFuel} onChange={e => setOwnerOpFuel(e.target.value)} />
                          </label>
                          <label style={labelStyle}>IRP (CAD)
                            <input type="number" style={inputStyle} value={ownerOpIrp} onChange={e => setOwnerOpIrp(e.target.value)} />
                          </label>
                          <label style={labelStyle}>Insurance (CAD)
                            <input type="number" style={inputStyle} value={ownerOpInsurance} onChange={e => setOwnerOpInsurance(e.target.value)} />
                          </label>
                          <label style={labelStyle}>Trailer Rent (CAD)
                            <input type="number" style={inputStyle} value={ownerOpTrailerRent} onChange={e => setOwnerOpTrailerRent(e.target.value)} />
                          </label>
                          <label style={labelStyle}>Tolls (CAD)
                            <input type="number" style={inputStyle} value={ownerOpTolls} onChange={e => setOwnerOpTolls(e.target.value)} />
                          </label>
                        </div>
                      </div>
                    </div>

                    {/* Right Column: Other Expenses */}
                    <div style={{ background: "var(--panel)", border: "1px solid var(--line)", padding: "1.2rem", borderRadius: "var(--radius-lg)", display: "grid", gap: "1rem" }}>
                      <h4 style={{ margin: 0, fontSize: "0.85rem", color: "var(--ink)", fontWeight: 700 }}>5. OTHER EXPENSES & REIMBURSEMENTS</h4>
                      
                      <div style={{ display: "flex", gap: "0.5rem" }}>
                        <input 
                          type="text" 
                          placeholder="Description (e.g. Washout)" 
                          style={{ ...inputStyle, flex: 1 }} 
                          value={newOtherExpenseRemark} 
                          onChange={e => setNewOtherExpenseRemark(e.target.value)} 
                        />
                        <input 
                          type="number" 
                          placeholder="Amount" 
                          style={{ ...inputStyle, width: "100px" }} 
                          value={newOtherExpenseAmount} 
                          onChange={e => setNewOtherExpenseAmount(e.target.value)} 
                        />
                        <button type="button" onClick={handleAddOtherExpense} style={btnPrimary}>+ Add</button>
                      </div>

                      <div style={{ display: "grid", gap: "0.4rem" }}>
                        {ownerOpOtherExpenses.map(oe => (
                          <div key={oe.id} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", background: "var(--light-bg)", padding: "0.5rem", borderRadius: "var(--radius-sm)", border: "1px solid var(--line)" }}>
                            <span style={{ fontSize: "0.8rem" }}>{oe.remark}</span>
                            <div style={{ display: "flex", alignItems: "center", gap: "0.5rem" }}>
                              <span style={{ fontSize: "0.8rem", fontWeight: 700 }}>C${oe.amount.toFixed(2)}</span>
                              <button type="button" onClick={() => handleRemoveOtherExpense(oe.id)} style={{ ...btnDanger, padding: "0.1rem 0.3rem" }}>✕</button>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>

                  {/* Calculations Preview & Notes */}
                  <div style={{ background: "var(--panel)", border: "1px solid var(--line)", padding: "1.2rem", borderRadius: "var(--radius-lg)", display: "grid", gap: "1rem" }}>
                    <h4 style={{ margin: 0, fontSize: "0.85rem", color: "var(--ink)", fontWeight: 700 }}>6. STATEMENT NOTES</h4>
                    <textarea 
                      style={{ ...inputStyle, height: "80px", fontFamily: "inherit" }} 
                      value={ownerOpNotes} 
                      onChange={e => setOwnerOpNotes(e.target.value)} 
                      placeholder="Add any internal or external notes here..." 
                    />
                  </div>

                  {/* Step 4: Summary Card & Finalize */}
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-end", flexWrap: "wrap", gap: "1.5rem", borderTop: "2px solid var(--line)", paddingTop: "1.5rem" }}>
                    <div style={{ background: "var(--panel)", border: "1px solid var(--line)", padding: "1.2rem", borderRadius: "var(--radius-lg)", minWidth: "300px", display: "grid", gap: "0.4rem", marginLeft: "auto" }}>
                      <div style={{ display: "flex", justifyContent: "space-between", fontSize: "0.85rem", color: "var(--ink-muted)" }}>
                        <span>Gross Revenue (CAD):</span>
                        <span>C${ownerOpCalculations.grossCad.toFixed(2)}</span>
                      </div>
                      <div style={{ display: "flex", justifyContent: "space-between", fontSize: "0.85rem", color: "var(--ink-muted)" }}>
                        <span>Dispatch Fee ({ownerOpDispatchRate}%):</span>
                        <span style={{ color: "var(--clr-red)" }}>-C${ownerOpCalculations.dispatchFee.toFixed(2)}</span>
                      </div>
                      <div style={{ display: "flex", justifyContent: "space-between", fontSize: "0.85rem", color: "var(--ink-muted)" }}>
                        <span>Deductions & Other:</span>
                        <span style={{ color: "var(--clr-red)" }}>-C${ownerOpCalculations.deductionsTotal.toFixed(2)}</span>
                      </div>
                      <div style={{ display: "flex", justifyContent: "space-between", borderTop: "1px solid var(--line)", paddingTop: "0.5rem", marginTop: "0.25rem", fontSize: "1.1rem", fontWeight: 800, color: "var(--clr-indigo)" }}>
                        <span>Net Payable:</span>
                        <span style={{ color: "var(--clr-green)" }}>C${ownerOpCalculations.netPay.toFixed(2)}</span>
                      </div>
                    </div>
                  </div>

                   <div style={{ display: "flex", justifyContent: "flex-end", gap: "1rem" }}>
                    <button type="button" onClick={() => { setIsCreatingOwnerOp(false); setEditingOwnerOpStatementId(null); }} style={btnSecondary}>Cancel</button>
                    <button type="submit" style={btnPrimary}>💾 {editingOwnerOpStatementId ? "Update" : "Save"} Statement</button>
                  </div>
                </form>
              )}
            </div>
          ) : (
            <div style={{ display: "grid", gap: "1rem" }}>
              <div className="panel" style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                <h3 style={{ margin: 0, fontSize: "0.95rem" }}>🚛 Owner-Operator Settlements</h3>
                <button onClick={() => { 
                  setIsCreatingOwnerOp(true); 
                  setEditingOwnerOpStatementId(null);
                  setOwnerOpLoads([]); 
                  setOwnerOpStartDate("");
                  setOwnerOpEndDate("");
                  setOwnerOpPayTo("");
                  setOwnerOpAddress("");
                  setOwnerOpEmail("");
                  setOwnerOpPhone("");
                  setOwnerOpTruckNumber("");
                  setOwnerOpFuel("0");
                  setOwnerOpIrp("0");
                  setOwnerOpInsurance("0");
                  setOwnerOpTrailerRent("0");
                  setOwnerOpTolls("0");
                  setOwnerOpOtherExpenses([]);
                  setOwnerOpNotes("");
                  setOwnerOpDriverId("");
                }} style={btnPrimary}>
                  + Create Statement
                </button>
              </div>

              {/* Statements List Panel */}
              <div className="panel">
                {ownerOpStatementsLoading ? (
                  <p style={{ textAlign: "center", padding: "2rem", color: "var(--ink-muted)" }}>Loading statements...</p>
                ) : (
                  <div className="table-wrap">
                    <table style={{ width: "100%", borderCollapse: "collapse" }}>
                      <thead>
                        <tr style={{ background: "var(--light-bg)" }}>
                          <th style={{ padding: "0.75rem", fontSize: "0.8rem", textAlign: "left" }}>Statement #</th>
                          <th style={{ padding: "0.75rem", fontSize: "0.8rem", textAlign: "left" }}>Pay To</th>
                          <th style={{ padding: "0.75rem", fontSize: "0.8rem", textAlign: "left" }}>Truck</th>
                          <th style={{ padding: "0.75rem", fontSize: "0.8rem", textAlign: "left" }}>Period</th>
                          <th style={{ padding: "0.75rem", fontSize: "0.8rem", textAlign: "left" }}>Gross Pay</th>
                          <th style={{ padding: "0.75rem", fontSize: "0.8rem", textAlign: "left" }}>Deductions</th>
                          <th style={{ padding: "0.75rem", fontSize: "0.8rem", textAlign: "left" }}>Net Pay</th>
                          <th style={{ padding: "0.75rem", fontSize: "0.8rem", textAlign: "left" }}>Status</th>
                          <th style={{ padding: "0.75rem", fontSize: "0.8rem", textAlign: "right" }}>Actions</th>
                        </tr>
                      </thead>
                      <tbody>
                        {ownerOpStatementsList.map(s => (
                          <tr key={s.id} style={{ borderBottom: "1px solid var(--line)" }}>
                            <td style={{ padding: "0.75rem", fontWeight: 700 }}>{s.statement_number}</td>
                            <td style={{ padding: "0.75rem" }}><strong>{s.pay_to}</strong></td>
                            <td style={{ padding: "0.75rem" }}>{s.truck_number || "-"}</td>
                            <td style={{ padding: "0.75rem" }}>{fmtDate(s.start_date)} - {fmtDate(s.end_date)}</td>
                            <td style={{ padding: "0.75rem", color: "var(--ink)" }}>C${Number(s.gross_cad || 0).toFixed(2)}</td>
                            <td style={{ padding: "0.75rem", color: "var(--clr-red)" }}>-C${(Number(s.deductions_total || 0) + Number(s.dispatch_fee || 0)).toFixed(2)}</td>
                            <td style={{ padding: "0.75rem", color: "var(--clr-green)", fontWeight: 700 }}>C${Number(s.net_pay || 0).toFixed(2)}</td>
                            <td style={{ padding: "0.75rem" }}>
                              <span style={{
                                padding: "0.15rem 0.5rem", borderRadius: "var(--radius-pill)", fontSize: "0.72rem", fontWeight: 700,
                                background: s.status === "Paid" ? "var(--clr-green-soft)" : "var(--clr-amber-soft)",
                                color: s.status === "Paid" ? "var(--clr-green)" : "var(--clr-amber)"
                              }}>
                                {s.status}
                              </span>
                            </td>
                            <td style={{ padding: "0.75rem", textAlign: "right" }}>
                              <div style={{ display: "inline-flex", gap: "0.35rem" }}>
                                <button
                                  type="button"
                                  onClick={() => handleDownloadOwnerOpPdf(s)}
                                  style={{ ...btnSecondary, padding: "0.25rem 0.55rem", fontSize: "0.75rem" }}
                                  title="Download Settlement PDF"
                                >
                                  📄 PDF
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setViewingOwnerOpStatement(s)}
                                  style={{ ...btnSecondary, padding: "0.25rem 0.55rem", fontSize: "0.75rem" }}
                                  title="View Statement"
                                >
                                  👁️ View
                                </button>
                                {s.status === "Draft" && (
                                  <button
                                    onClick={async () => {
                                      if (window.confirm(`Mark statement ${s.statement_number} as PAID?`)) {
                                        await updateOwnerOpStatementStatus(s.id, "Paid");
                                      }
                                    }}
                                    style={{
                                      background: "linear-gradient(180deg, #10b981 0%, #059669 100%)",
                                      color: "#fff", border: "none", borderRadius: "var(--radius-md)",
                                      padding: "0.25rem 0.55rem", cursor: "pointer", fontSize: "0.75rem", fontWeight: 600
                                    }}
                                  >
                                    Mark Paid
                                  </button>
                                )}
                                <button
                                  onClick={async () => {
                                    if (window.confirm(`Delete Statement ${s.statement_number}?`)) {
                                      await deleteOwnerOpStatement(s.id);
                                    }
                                  }}
                                  style={{ ...btnDanger, padding: "0.25rem 0.55rem", fontSize: "0.75rem" }}
                                >
                                  Delete
                                </button>
                              </div>
                            </td>
                          </tr>
                        ))}
                        {ownerOpStatementsList.length === 0 && (
                          <tr>
                            <td colSpan="9" style={{ textAlign: "center", color: "var(--ink-muted)", padding: "2rem" }}>
                              No owner-op statements created yet. Click **Create Statement** to generate one!
                            </td>
                          </tr>
                        )}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      )}

      {/* ═══ FUEL IMPORTER ═══ */}
      {subTab === "fuel" && (
        <FuelImporter />
      )}

      {/* ═══ TOLLS IMPORTER ═══ */}
      {subTab === "tolls" && (
        <TollImporter />
      )}


      {/* ═══ MODALS ═══ */}

      {viewingOwnerOpStatement && (
        <div className="fleet-popup-backdrop" onClick={() => setViewingOwnerOpStatement(null)}>
          <div className="fleet-popup" onClick={e => e.stopPropagation()} style={{ width: "900px", maxWidth: "95%" }}>
            <div className="load-drawer-header" style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <h3>📄 Statement: {viewingOwnerOpStatement.statement_number}</h3>
              <div style={{ display: "flex", gap: "0.5rem" }}>
                <button
                  type="button"
                  onClick={() => handleDownloadOwnerOpPdf(viewingOwnerOpStatement)}
                  style={{ ...btnSecondary, background: "var(--clr-indigo)", color: "white", borderColor: "var(--clr-indigo)" }}
                >
                  📄 Download PDF
                </button>
                <button onClick={() => handleEditOwnerOpStatement(viewingOwnerOpStatement)} style={btnSecondary}>✏️ Edit Statement</button>
                <button onClick={() => window.print()} style={btnPrimary}>🖨️ Print</button>
                <button onClick={() => setViewingOwnerOpStatement(null)} style={btnSecondary}>✕ Close</button>
              </div>
            </div>
            <div style={{ padding: "1rem", maxHeight: "80vh", overflowY: "auto", background: "#f1f5f9" }}>
              <style dangerouslySetInnerHTML={{__html: `
                @media print {
                  @page {
                    size: letter portrait;
                    margin: 10mm 12mm;
                  }
                  html, body {
                    background: #fff !important;
                    color: #000 !important;
                    margin: 0 !important;
                    padding: 0 !important;
                  }
                  body * {
                    visibility: hidden;
                  }
                  .fleet-popup-backdrop,
                  .fleet-popup,
                  .fleet-popup > div {
                    position: static !important;
                    inset: auto !important;
                    overflow: visible !important;
                    max-height: none !important;
                    height: auto !important;
                    background: transparent !important;
                    border: none !important;
                    box-shadow: none !important;
                    padding: 0 !important;
                    margin: 0 !important;
                    transform: none !important;
                    display: block !important;
                    animation: none !important;
                  }
                  .load-drawer-header, nav, button, .sidebar, .content-header {
                    display: none !important;
                  }
                  #owner-op-printable, #owner-op-printable * {
                    visibility: visible;
                  }
                  #owner-op-printable {
                    position: relative !important;
                    width: 100% !important;
                    max-width: 100% !important;
                    box-shadow: none !important;
                    padding: 0 !important;
                    margin: 0 auto !important;
                    display: block !important;
                  }
                  #owner-op-printable table tr {
                    break-inside: avoid !important;
                    page-break-inside: avoid !important;
                  }
                  #owner-op-printable .statement-summary-box,
                  #owner-op-printable .statement-header-box {
                    break-inside: avoid !important;
                    page-break-inside: avoid !important;
                  }
                }
              `}} />
              {/* Printable Statement Paper */}
              <div className="statement-paper" id="owner-op-printable" style={{
                width: "800px", margin: "0 auto", background: "white", padding: "40px", boxShadow: "var(--shadow-md)"
              }}>
                <div className="statement-header-box" style={{ display: "flex", justifyContent: "space-between", borderBottom: "2px solid var(--ink)", paddingBottom: "1.5rem", marginBottom: "2rem", breakInside: "avoid", pageBreakInside: "avoid" }}>
                  <div>
                    {user?.organization_logo_url && (
                      <img src={user.organization_logo_url} alt="Company Logo" style={{ maxHeight: "60px", marginBottom: "1rem" }} />
                    )}
                    <h2 style={{ fontSize: "1.5rem", fontWeight: 800, color: "var(--clr-indigo)", margin: "0 0 0.5rem 0", textTransform: "uppercase" }}>
                      {user?.organization_name || "COMPANY NAME"}
                    </h2>
                    <div style={{ fontSize: "0.75rem", color: "var(--ink-muted)", lineHeight: 1.4, textTransform: "uppercase" }}>
                      {user?.organization_address}<br />
                      {user?.organization_city}, {user?.organization_state} {user?.organization_zip}<br />
                      {user?.organization_phone}
                    </div>
                  </div>
                  <div style={{ textAlign: "right" }}>
                    <h2 style={{ fontSize: "1.5rem", fontWeight: 800, margin: 0 }}>SETTLEMENT<br />REPORT</h2>
                    <div style={{ fontSize: "0.8rem", marginTop: "0.5rem" }}>
                      <strong>Period:</strong> {fmtDate(viewingOwnerOpStatement.start_date)} to {fmtDate(viewingOwnerOpStatement.end_date)}
                    </div>
                  </div>
                </div>

                <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "2rem", marginBottom: "2rem" }}>
                  <div>
                    <h3 style={{ fontSize: "0.7rem", textTransform: "uppercase", color: "var(--ink-muted)", borderBottom: "1px solid var(--line)", paddingBottom: "0.25rem", marginBottom: "0.5rem" }}>Payee Information</h3>
                    <div style={{ display: "grid", gridTemplateColumns: "80px 1fr", gap: "0.25rem", fontSize: "0.8rem" }}>
                      <span style={{ color: "var(--ink-muted)" }}>Pay To:</span> <strong>{viewingOwnerOpStatement.pay_to || "-"}</strong>
                      <span style={{ color: "var(--ink-muted)" }}>Address:</span> <span>{viewingOwnerOpStatement.address || "-"}</span>
                      <span style={{ color: "var(--ink-muted)" }}>Email:</span> <span>{viewingOwnerOpStatement.email || "-"}</span>
                      <span style={{ color: "var(--ink-muted)" }}>Phone:</span> <span>{viewingOwnerOpStatement.phone || "-"}</span>
                    </div>
                  </div>
                  <div style={{ textAlign: "right" }}>
                    <h3 style={{ fontSize: "0.7rem", textTransform: "uppercase", color: "var(--ink-muted)", borderBottom: "1px solid var(--line)", paddingBottom: "0.25rem", marginBottom: "0.5rem" }}>Statement Info</h3>
                    <p style={{ fontSize: "0.8rem", margin: 0 }}><strong>Truck #:</strong> {viewingOwnerOpStatement.truck_number || "-"}</p>
                    {viewingOwnerOpStatement.usd_rate && (
                      <p style={{ fontSize: "0.8rem", margin: 0 }}><strong>Exchange Rate:</strong> {Number(viewingOwnerOpStatement.usd_rate).toFixed(4)}</p>
                    )}
                    <p style={{ fontSize: "0.8rem", margin: 0 }}><strong>Date:</strong> {fmtDate(viewingOwnerOpStatement.created_at)}</p>
                  </div>
                </div>

                <table style={{ width: "100%", borderCollapse: "collapse", marginBottom: "2rem", fontSize: "0.8rem" }}>
                  <thead>
                    <tr style={{ background: "#f8fafc", borderBottom: "2px solid var(--line)" }}>
                      <th style={{ padding: "0.5rem", textAlign: "left" }}>Date</th>
                      <th style={{ padding: "0.5rem", textAlign: "left" }}>Description / Route</th>
                      <th style={{ padding: "0.5rem", textAlign: "right" }}>Rate</th>
                      <th style={{ padding: "0.5rem", textAlign: "center", width: "80px" }}>Currency</th>
                      <th style={{ padding: "0.5rem", textAlign: "right" }}>Amount (CAD)</th>
                    </tr>
                  </thead>
                  <tbody>
                    {(viewingOwnerOpStatement.loads || []).map((l, i) => {
                      const rate = Number(l.adjusted_rate ?? l.rate) || 0;
                      const usdRate = Number(viewingOwnerOpStatement.usd_rate) || 1.35;
                      const cadAmount = l.currency === "USD" ? rate * usdRate : rate;
                      return (
                        <tr key={i} style={{ borderBottom: "1px solid var(--line)", breakInside: "avoid", pageBreakInside: "avoid" }}>
                          <td style={{ padding: "0.5rem" }}>{fmtDate(l.pickup_date)}</td>
                          <td style={{ padding: "0.5rem" }}>
                            {l.route} {l.internal_load_number ? `(RE${l.internal_load_number})` : ""}
                          </td>
                          <td style={{ padding: "0.5rem", textAlign: "right" }}>{rate.toFixed(2)}</td>
                          <td style={{ padding: "0.5rem", textAlign: "center" }}>{l.currency}</td>
                          <td style={{ padding: "0.5rem", textAlign: "right" }}>${cadAmount.toFixed(2)}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>

                <div className="statement-summary-box" style={{ display: "flex", justifyContent: "flex-end", breakInside: "avoid", pageBreakInside: "avoid" }}>
                  <div style={{ width: "300px", fontSize: "0.8rem" }}>
                    <div style={{ display: "flex", justifyContent: "space-between", padding: "0.4rem 0" }}>
                      <span>Gross Revenue (CAD)</span>
                      <strong>${Number(viewingOwnerOpStatement.gross_cad).toFixed(2)}</strong>
                    </div>
                    <div style={{ display: "flex", justifyContent: "space-between", padding: "0.4rem 0" }}>
                      <span>Dispatch Fee ({viewingOwnerOpStatement.dispatch_rate}%)</span>
                      <strong style={{ color: "var(--clr-red)" }}>-${Number(viewingOwnerOpStatement.dispatch_fee).toFixed(2)}</strong>
                    </div>
                    {(viewingOwnerOpStatement.deductions || []).map((d, i) => {
                      if (d.amount === 0) return null;
                      const isNegative = d.amount < 0;
                      const displayAmount = Math.abs(d.amount);
                      return (
                        <div key={i} style={{ display: "flex", justifyContent: "space-between", padding: "0.4rem 0" }}>
                          <span>{d.remark}</span>
                          <strong style={{ color: isNegative ? "var(--clr-green)" : "var(--clr-red)" }}>
                            {isNegative ? "+" : "-"}${displayAmount.toFixed(2)}
                          </strong>
                        </div>
                      );
                    })}
                    <div style={{ display: "flex", justifyContent: "space-between", padding: "0.6rem 0", borderTop: "2px solid var(--ink)", fontSize: "1.1rem", fontWeight: 800, color: "var(--clr-green)" }}>
                      <span>NET PAYABLE</span>
                      <span>${Number(viewingOwnerOpStatement.net_pay).toFixed(2)}</span>
                    </div>
                  </div>
                </div>

                {viewingOwnerOpStatement.notes && (
                  <div style={{ marginTop: "2rem", padding: "0.5rem", border: "1px dashed var(--line)", borderRadius: "var(--radius-sm)", fontSize: "0.75rem" }}>
                    <strong>Notes:</strong> {viewingOwnerOpStatement.notes}
                  </div>
                )}

                <div style={{ marginTop: "3rem", fontSize: "0.7rem", color: "var(--ink-muted)", textAlign: "center", borderTop: "1px solid var(--line)", paddingTop: "1rem" }}>
                  Thank you for your business. For any discrepancies, please contact {user?.organization_name || "us"} within 48 hours.
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Record Payment Modal */}
      {showPaymentModal && (
        <div className="fleet-popup-backdrop" onClick={handleClosePaymentModal}>
          <div className="fleet-popup" onClick={e => e.stopPropagation()}>
            <div className="load-drawer-header">
              <h3>{editingPaymentId ? "Edit Customer Payment" : "Record Customer Payment"}</h3>
              <button onClick={handleClosePaymentModal} style={{ ...btnSecondary }}>✕</button>
            </div>
            <form onSubmit={handleSavePayment} style={{ display: "grid", gap: "0.75rem" }}>
              <label style={labelStyle}>Invoice
                <div style={{ position: "relative" }}>
                  <input
                    style={inputStyle}
                    required
                    value={invoiceSearch || selectedInvoiceDisplay}
                    onFocus={() => { if (!selectedInvoiceDisplay) { setInvoiceSearch(""); searchInvoices(""); } setShowInvoiceDropdown(true); setHighlightedInvoiceIdx(-1); }}
                    onBlur={() => { setTimeout(() => { setShowInvoiceDropdown(false); setHighlightedInvoiceIdx(-1); }, 200); }}
                    onKeyDown={e => {
                      if (e.key === "ArrowDown") { e.preventDefault(); setHighlightedInvoiceIdx(i => Math.min(i + 1, invoiceSearchResults.length - 1)); }
                      else if (e.key === "ArrowUp") { e.preventDefault(); setHighlightedInvoiceIdx(i => Math.max(i - 1, -1)); }
                      else if (e.key === "Enter" && highlightedInvoiceIdx >= 0 && invoiceSearchResults[highlightedInvoiceIdx]) {
                        const inv = invoiceSearchResults[highlightedInvoiceIdx];
                        e.preventDefault();
                        handleSelectInvoice(inv);
                      } else if (e.key === "Escape") { setShowInvoiceDropdown(false); }
                    }}
                    onChange={e => {
                      const val = e.target.value;
                      setInvoiceSearch(val);
                      setSelectedInvoiceDisplay("");
                      setPaymentForm(f => ({ ...f, invoice_id: "", quickpay_fee_usd: "", quickpay_fee_cad: "" }));
                      setSelectedInvoice(null);
                      setFeeRatePercent("");
                      setShowInvoiceDropdown(true);
                      setHighlightedInvoiceIdx(-1);
                      searchInvoices(val);
                    }}
                    placeholder="Search by RE#, load ID, or customer name..."
                    disabled={!!editingPaymentId}
                  />
                  {selectedInvoiceDisplay && !editingPaymentId && (
                    <div
                      onClick={() => { setSelectedInvoiceDisplay(""); setInvoiceSearch(""); setPaymentForm(f => ({ ...f, invoice_id: "" })); setSelectedInvoice(null); setFeeRatePercent(""); }}
                      style={{ position: "absolute", top: "50%", right: 8, transform: "translateY(-50%)", cursor: "pointer", fontSize: "0.75rem", color: "var(--ink-muted)" }}
                    >✕ clear</div>
                  )}
                  {showInvoiceDropdown && invoiceSearchResults.length > 0 && (
                    <div style={{ position: "absolute", top: "100%", left: 0, right: 0, zIndex: 100, background: "var(--panel)", border: "1px solid var(--line-strong)", borderRadius: "var(--radius-md)", maxHeight: 220, overflowY: "auto", boxShadow: "0 4px 12px rgba(0,0,0,0.15)" }}>
                      {invoiceSearchResults.map((inv, idx) => (
                        <div
                          key={inv.id}
                          onMouseDown={e => {
                            e.preventDefault();
                            handleSelectInvoice(inv);
                          }}
                          style={{ padding: "0.5rem 0.7rem", cursor: "pointer", fontSize: "0.82rem", background: idx === highlightedInvoiceIdx ? "var(--clr-primary-soft)" : "transparent", borderBottom: "1px solid var(--line)" }}
                        >
                          <div style={{ fontWeight: 700, color: "var(--ink)" }}>{inv.display}{inv.load_id ? ` (Load: ${inv.load_id})` : ""}</div>
                          <div style={{ fontSize: "0.75rem", color: "var(--ink-muted)" }}>{inv.customer_name || "?"} — Balance: {Number(inv.balance_usd) > 0 ? `USD ${fmt(inv.balance_usd)}` : `CAD ${fmt(inv.balance_cad)}`}{(Number(inv.quickpay_fee_usd) > 0 || Number(inv.quickpay_fee_cad) > 0) ? <span style={{ color: "var(--clr-amber, #f59e0b)", marginLeft: 4 }}>⚠ Fee: {Number(inv.quickpay_fee_usd) > 0 ? `USD ${fmt(inv.quickpay_fee_usd)}` : `CAD ${fmt(inv.quickpay_fee_cad)}`}</span> : null}</div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </label>

              {/* Show currency-specific field based on selected invoice */}
              {selectedInvoice ? (
                selectedInvoice.amount_usd > 0 ? (
                  <div style={{ display: "grid", gridTemplateColumns: "1fr", gap: "0.75rem" }}>
                    <label style={labelStyle}>Amount Received (USD) <input style={inputStyle} type="number" step="0.01" required value={paymentForm.amount_usd} onChange={handleAmountUsdChange} placeholder="Amount you actually received in USD" /></label>
                  </div>
                ) : (
                  <div style={{ display: "grid", gridTemplateColumns: "1fr", gap: "0.75rem" }}>
                    <label style={labelStyle}>Amount Received (CAD) <input style={inputStyle} type="number" step="0.01" required value={paymentForm.amount_cad} onChange={handleAmountCadChange} placeholder="Amount you actually received in CAD" /></label>
                  </div>
                )
              ) : (
                <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "0.75rem" }}>
                  <label style={labelStyle}>Amount Received (USD) <input style={inputStyle} type="number" step="0.01" value={paymentForm.amount_usd} onChange={e => setPaymentForm(f => ({ ...f, amount_usd: e.target.value }))} placeholder="Select an invoice first" disabled /></label>
                  <label style={labelStyle}>Amount Received (CAD) <input style={inputStyle} type="number" step="0.01" value={paymentForm.amount_cad} onChange={e => setPaymentForm(f => ({ ...f, amount_cad: e.target.value }))} placeholder="Select an invoice first" disabled /></label>
                </div>
              )}

              <div style={{ padding: "0.6rem 0.8rem", background: "var(--clr-primary-soft, #f0f0ff)", borderRadius: "var(--radius-md)", border: "1px dashed var(--clr-primary, #5b52ed)", fontSize: "0.78rem", color: "var(--clr-primary, #5b52ed)" }}>
                ⚡ <strong>Quickpay / Factoring Fee</strong> — If the broker deducted a fee (e.g. 3-5%), enter it below. The invoice will be marked as Paid when: Payment + Fee ≥ Invoice Amount.
              </div>

              {selectedInvoice ? (
                selectedInvoice.amount_usd > 0 ? (
                  <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "0.75rem" }}>
                    <label style={labelStyle}>Fee Rate (%) <input style={inputStyle} type="number" step="0.1" value={feeRatePercent} onChange={handleFeePercentChange} placeholder="e.g. 3" /></label>
                    <label style={labelStyle}>Fee Deducted (USD) <input style={inputStyle} type="number" step="0.01" value={paymentForm.quickpay_fee_usd} onChange={handleFeeUsdChange} placeholder="e.g. 300" /></label>
                  </div>
                ) : (
                  <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "0.75rem" }}>
                    <label style={labelStyle}>Fee Rate (%) <input style={inputStyle} type="number" step="0.1" value={feeRatePercent} onChange={handleFeePercentChange} placeholder="e.g. 3" /></label>
                    <label style={labelStyle}>Fee Deducted (CAD) <input style={inputStyle} type="number" step="0.01" value={paymentForm.quickpay_fee_cad} onChange={handleFeeCadChange} placeholder="e.g. 200" /></label>
                  </div>
                )
              ) : (
                <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: "0.75rem" }}>
                  <label style={labelStyle}>Fee Rate (%) <input style={inputStyle} type="number" step="0.1" value={feeRatePercent} onChange={handleFeePercentChange} placeholder="Select an invoice first" disabled /></label>
                  <label style={labelStyle}>Fee Deducted (USD) <input style={inputStyle} type="number" step="0.01" value={paymentForm.quickpay_fee_usd} onChange={handleFeeUsdChange} placeholder="Select an invoice first" disabled /></label>
                  <label style={labelStyle}>Fee Deducted (CAD) <input style={inputStyle} type="number" step="0.01" value={paymentForm.quickpay_fee_cad} onChange={handleFeeCadChange} placeholder="Select an invoice first" disabled /></label>
                </div>
              )}

              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "0.75rem" }}>
                <label style={labelStyle}>Payment Date <input style={inputStyle} type="date" required value={paymentForm.payment_date} onChange={e => setPaymentForm(f => ({ ...f, payment_date: e.target.value }))} /></label>
                <label style={labelStyle}>Method <select style={inputStyle} value={paymentForm.method} onChange={e => setPaymentForm(f => ({ ...f, method: e.target.value }))}>{PAYMENT_METHODS.map(m => <option key={m} value={m}>{methodLabel(m)}</option>)}</select></label>
              </div>
              <label style={labelStyle}>Reference <input style={inputStyle} value={paymentForm.reference} onChange={e => setPaymentForm(f => ({ ...f, reference: e.target.value }))} placeholder="Cheque #, Transaction ID, etc." /></label>
              <label style={labelStyle}>Notes <textarea style={{ ...inputStyle, minHeight: 60 }} value={paymentForm.notes} onChange={e => setPaymentForm(f => ({ ...f, notes: e.target.value }))} /></label>
              <button type="submit" style={{ ...btnPrimary, opacity: submitting ? 0.6 : 1 }} disabled={submitting}>{submitting ? "Saving..." : editingPaymentId ? "Update Payment" : "Save Payment"}</button>
            </form>
          </div>
        </div>
      )}

      {/* Create/Edit Payable Modal */}
      {showPayableModal && (
        <div className="fleet-popup-backdrop" onClick={() => { setShowPayableModal(false); setEditingPayableId(null); }}>
          <div className="fleet-popup" onClick={e => e.stopPropagation()}>
            <div className="load-drawer-header"><h3>{editingPayableId ? "Edit Payable" : "Create Payable"}</h3><button onClick={() => { setShowPayableModal(false); setEditingPayableId(null); }} style={{ ...btnSecondary }}>✕</button></div>
            <form onSubmit={handleCreatePayable} style={{ display: "grid", gap: "0.75rem" }}>
              <label style={labelStyle}>Vendor Name
                <div style={{ position: "relative" }}>
                  <input
                    style={inputStyle}
                    required
                    value={vendorSearch || payableForm.vendor_name}
                    onFocus={() => { setVendorSearch(payableForm.vendor_name || ""); setShowVendorDropdown(true); setHighlightedVendorIdx(-1); }}
                    onBlur={() => { setTimeout(() => { setShowVendorDropdown(false); setHighlightedVendorIdx(-1); }, 150); }}
                    onKeyDown={e => {
                      const filtered = vendorNames.filter(v => v.toLowerCase().includes((vendorSearch || "").toLowerCase()));
                      if (e.key === "ArrowDown") { e.preventDefault(); setHighlightedVendorIdx(i => Math.min(i + 1, filtered.length - 1)); }
                      else if (e.key === "ArrowUp") { e.preventDefault(); setHighlightedVendorIdx(i => Math.max(i - 1, -1)); }
                      else if (e.key === "Enter" && highlightedVendorIdx >= 0 && filtered[highlightedVendorIdx]) {
                        e.preventDefault(); setPayableForm(f => ({ ...f, vendor_name: filtered[highlightedVendorIdx] })); setVendorSearch(filtered[highlightedVendorIdx]); setShowVendorDropdown(false); setHighlightedVendorIdx(-1);
                      } else if (e.key === "Escape") { setShowVendorDropdown(false); }
                    }}
                    onChange={e => { const val = e.target.value; setVendorSearch(val); setPayableForm(f => ({ ...f, vendor_name: val })); setShowVendorDropdown(true); setHighlightedVendorIdx(-1); }}
                    placeholder="Start typing to search vendors..."
                  />
                  {showVendorDropdown && (
                    <div style={{ position: "absolute", top: "100%", left: 0, right: 0, zIndex: 100, background: "var(--panel)", border: "1px solid var(--line-strong)", borderRadius: "var(--radius-md)", maxHeight: 180, overflowY: "auto", boxShadow: "0 4px 12px rgba(0,0,0,0.15)" }}>
                      {(() => {
                        const filtered = vendorNames.filter(v => v.toLowerCase().includes((vendorSearch || "").toLowerCase()));
                        const exactMatch = filtered.some(v => v.toLowerCase() === (vendorSearch || "").toLowerCase());
                        return (
                          <>
                            {!exactMatch && vendorSearch && (
                              <div
                                onMouseDown={e => { e.preventDefault(); setPayableForm(f => ({ ...f, vendor_name: vendorSearch })); setShowVendorDropdown(false); }}
                                style={{ padding: "0.45rem 0.7rem", cursor: "pointer", fontSize: "0.82rem", color: "var(--clr-primary)", fontWeight: 600, borderBottom: "1px solid var(--line)" }}
                              >+ Add \"{vendorSearch}\" as new vendor</div>
                            )}
                            {filtered.length === 0 && !vendorSearch && (
                              <div style={{ padding: "0.45rem 0.7rem", fontSize: "0.8rem", color: "var(--ink-muted)" }}>No vendors yet. Type a name to create one.</div>
                            )}
                            {filtered.map((v, idx) => (
                              <div
                                key={v}
                                onMouseDown={e => { e.preventDefault(); setPayableForm(f => ({ ...f, vendor_name: v })); setVendorSearch(v); setShowVendorDropdown(false); setHighlightedVendorIdx(-1); }}
                                style={{ padding: "0.45rem 0.7rem", cursor: "pointer", fontSize: "0.82rem", background: idx === highlightedVendorIdx ? "var(--clr-primary-soft)" : "transparent", color: "var(--ink)" }}
                              >{v}</div>
                            ))}
                          </>
                        );
                      })()}
                    </div>
                  )}
                </div>
              </label>
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "0.75rem" }}>
                <label style={labelStyle}>Category <select style={inputStyle} value={payableForm.category} onChange={e => setPayableForm(f => ({ ...f, category: e.target.value }))}>{AP_CATEGORIES.map(c => <option key={c} value={c}>{c}</option>)}</select></label>
                <label style={labelStyle}>Unit # <input style={inputStyle} value={payableForm.unit_number} onChange={e => setPayableForm(f => ({ ...f, unit_number: e.target.value }))} /></label>
              </div>
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "0.75rem" }}>
                <label style={labelStyle}>Amount USD <input style={inputStyle} type="number" step="0.01" value={payableForm.amount_usd} onChange={e => setPayableForm(f => ({ ...f, amount_usd: e.target.value }))} /></label>
                <label style={labelStyle}>Amount CAD <input style={inputStyle} type="number" step="0.01" value={payableForm.amount_cad} onChange={e => setPayableForm(f => ({ ...f, amount_cad: e.target.value }))} /></label>
              </div>
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: "0.75rem" }}>
                <label style={labelStyle}>Invoice Date <input style={inputStyle} type="date" value={payableForm.invoice_date} onChange={e => setPayableForm(f => ({ ...f, invoice_date: e.target.value }))} /></label>
                <label style={labelStyle}>Due Date <input style={inputStyle} type="date" required value={payableForm.due_date} onChange={e => setPayableForm(f => ({ ...f, due_date: e.target.value }))} /></label>
                <label style={labelStyle}>Ref # <input style={inputStyle} value={payableForm.reference_number} onChange={e => setPayableForm(f => ({ ...f, reference_number: e.target.value }))} /></label>
              </div>
              <label style={labelStyle}>Description <input style={inputStyle} value={payableForm.description} onChange={e => setPayableForm(f => ({ ...f, description: e.target.value }))} /></label>
              <label style={labelStyle}>Notes <textarea style={{ ...inputStyle, minHeight: 60 }} value={payableForm.notes} onChange={e => setPayableForm(f => ({ ...f, notes: e.target.value }))} /></label>
              <button type="submit" style={btnPrimary}>{editingPayableId ? "Update Payable" : "Create Payable"}</button>
            </form>
          </div>
        </div>
      )}

      {/* Record Vendor Payment Modal */}
      {showVendorPayModal && (
        <div className="fleet-popup-backdrop" onClick={() => { setShowVendorPayModal(false); setSelectedPayableDisplay(""); setPayableSearch(""); setPayableSearchResults([]); }}>
          <div className="fleet-popup" onClick={e => e.stopPropagation()}>
            <div className="load-drawer-header"><h3>Record Vendor Payment</h3><button onClick={() => { setShowVendorPayModal(false); setSelectedPayableDisplay(""); setPayableSearch(""); setPayableSearchResults([]); }} style={{ ...btnSecondary }}>✕</button></div>
            <form onSubmit={handleCreateVendorPayment} style={{ display: "grid", gap: "0.75rem" }}>
              <label style={labelStyle}>Select Payable
                <div style={{ position: "relative" }}>
                  <input
                    style={inputStyle}
                    required
                    value={payableSearch || selectedPayableDisplay}
                    onFocus={() => { if (!selectedPayableDisplay) { setPayableSearch(""); searchPayables(""); } setShowPayableDropdown(true); setHighlightedPayableIdx(-1); }}
                    onBlur={() => { setTimeout(() => { setShowPayableDropdown(false); setHighlightedPayableIdx(-1); }, 200); }}
                    onKeyDown={e => {
                      if (e.key === "ArrowDown") { e.preventDefault(); setHighlightedPayableIdx(i => Math.min(i + 1, payableSearchResults.length - 1)); }
                      else if (e.key === "ArrowUp") { e.preventDefault(); setHighlightedPayableIdx(i => Math.max(i - 1, -1)); }
                      else if (e.key === "Enter" && highlightedPayableIdx >= 0 && payableSearchResults[highlightedPayableIdx]) {
                        const p = payableSearchResults[highlightedPayableIdx];
                        e.preventDefault();
                        setVendorPayForm(f => ({ ...f, payable_id: p.id }));
                        setSelectedPayableDisplay(p.display);
                        setPayableSearch("");
                        setShowPayableDropdown(false);
                        setHighlightedPayableIdx(-1);
                      } else if (e.key === "Escape") { setShowPayableDropdown(false); }
                    }}
                    onChange={e => {
                      const val = e.target.value;
                      setPayableSearch(val);
                      setSelectedPayableDisplay("");
                      setVendorPayForm(f => ({ ...f, payable_id: "" }));
                      setShowPayableDropdown(true);
                      setHighlightedPayableIdx(-1);
                      searchPayables(val);
                    }}
                    placeholder="Search by vendor name, ref #, or payable ID..."
                  />
                  {selectedPayableDisplay && (
                    <div
                      onClick={() => { setSelectedPayableDisplay(""); setPayableSearch(""); setVendorPayForm(f => ({ ...f, payable_id: "" })); }}
                      style={{ position: "absolute", top: "50%", right: 8, transform: "translateY(-50%)", cursor: "pointer", fontSize: "0.75rem", color: "var(--ink-muted)" }}
                    >✕ clear</div>
                  )}
                  {showPayableDropdown && payableSearchResults.length > 0 && (
                    <div style={{ position: "absolute", top: "100%", left: 0, right: 0, zIndex: 100, background: "var(--panel)", border: "1px solid var(--line-strong)", borderRadius: "var(--radius-md)", maxHeight: 220, overflowY: "auto", boxShadow: "0 4px 12px rgba(0,0,0,0.15)" }}>
                      {payableSearchResults.map((p, idx) => (
                        <div
                          key={p.id}
                          onMouseDown={e => {
                            e.preventDefault();
                            setVendorPayForm(f => ({ ...f, payable_id: p.id }));
                            setSelectedPayableDisplay(p.display);
                            setPayableSearch("");
                            setShowPayableDropdown(false);
                            setHighlightedPayableIdx(-1);
                          }}
                          style={{ padding: "0.5rem 0.7rem", cursor: "pointer", fontSize: "0.82rem", background: idx === highlightedPayableIdx ? "var(--clr-primary-soft)" : "transparent", borderBottom: "1px solid var(--line)" }}
                        >
                          <div style={{ fontWeight: 700, color: "var(--ink)" }}>{p.display}</div>
                          <div style={{ fontSize: "0.75rem", color: "var(--ink-muted)" }}>{p.category} — Balance: {Number(p.balance_cad) > 0 ? `CAD ${fmt(p.balance_cad)}` : `USD ${fmt(p.balance_usd)}`}</div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </label>
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "0.75rem" }}>
                <label style={labelStyle}>Amount USD <input style={inputStyle} type="number" step="0.01" value={vendorPayForm.amount_usd} onChange={e => setVendorPayForm(f => ({ ...f, amount_usd: e.target.value }))} /></label>
                <label style={labelStyle}>Amount CAD <input style={inputStyle} type="number" step="0.01" value={vendorPayForm.amount_cad} onChange={e => setVendorPayForm(f => ({ ...f, amount_cad: e.target.value }))} /></label>
              </div>
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "0.75rem" }}>
                <label style={labelStyle}>Payment Date <input style={inputStyle} type="date" required value={vendorPayForm.payment_date} onChange={e => setVendorPayForm(f => ({ ...f, payment_date: e.target.value }))} /></label>
                <label style={labelStyle}>Method <select style={inputStyle} value={vendorPayForm.method} onChange={e => setVendorPayForm(f => ({ ...f, method: e.target.value }))}>{PAYMENT_METHODS.map(m => <option key={m} value={m}>{methodLabel(m)}</option>)}</select></label>
              </div>
              <label style={labelStyle}>Reference <input style={inputStyle} value={vendorPayForm.reference} onChange={e => setVendorPayForm(f => ({ ...f, reference: e.target.value }))} /></label>
              <label style={labelStyle}>Notes <textarea style={{ ...inputStyle, minHeight: 60 }} value={vendorPayForm.notes} onChange={e => setVendorPayForm(f => ({ ...f, notes: e.target.value }))} /></label>
              <button type="submit" style={btnPrimary}>Save Vendor Payment</button>
            </form>
          </div>
        </div>
      )}

      {/* Bank Account Modal */}
      {showBankModal && (
        <div className="fleet-popup-backdrop" onClick={() => setShowBankModal(false)}>
          <div className="fleet-popup" onClick={e => e.stopPropagation()}>
            <div className="load-drawer-header"><h3>Add Bank Account</h3><button onClick={() => setShowBankModal(false)} style={{ ...btnSecondary }}>✕</button></div>
            <form onSubmit={handleCreateBank} style={{ display: "grid", gap: "0.75rem" }}>
              <label style={labelStyle}>Account Name <input style={inputStyle} required value={bankForm.name} onChange={e => setBankForm(f => ({ ...f, name: e.target.value }))} /></label>
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "0.75rem" }}>
                <label style={labelStyle}>Type <select style={inputStyle} value={bankForm.account_type} onChange={e => setBankForm(f => ({ ...f, account_type: e.target.value }))}>{ACCOUNT_TYPES.map(t => <option key={t} value={t}>{t.replace(/_/g, " ").replace(/\b\w/g, c => c.toUpperCase())}</option>)}</select></label>
                <label style={labelStyle}>Currency <select style={inputStyle} value={bankForm.currency} onChange={e => setBankForm(f => ({ ...f, currency: e.target.value }))}><option value="USD">USD</option><option value="CAD">CAD</option></select></label>
              </div>
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "0.75rem" }}>
                <label style={labelStyle}>Opening Balance <input style={inputStyle} type="number" step="0.01" value={bankForm.opening_balance} onChange={e => setBankForm(f => ({ ...f, opening_balance: e.target.value }))} /></label>
                <label style={labelStyle}>Last 4 Digits <input style={inputStyle} maxLength={4} value={bankForm.account_number_last4} onChange={e => setBankForm(f => ({ ...f, account_number_last4: e.target.value }))} /></label>
              </div>
              <label style={labelStyle}>Institution <input style={inputStyle} value={bankForm.institution} onChange={e => setBankForm(f => ({ ...f, institution: e.target.value }))} placeholder="e.g. RBC, TD, BMO" /></label>
              <label style={labelStyle}>Notes <textarea style={{ ...inputStyle, minHeight: 60 }} value={bankForm.notes} onChange={e => setBankForm(f => ({ ...f, notes: e.target.value }))} /></label>
              <button type="submit" style={btnPrimary}>Add Account</button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
