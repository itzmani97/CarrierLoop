import { useEffect, useMemo, useRef, useState } from "react";
import { Routes, Route, Navigate, useNavigate, useLocation, Link } from "react-router-dom";
import { AppProvider, useAppContext, tabRouteMap, routeToTab, permissionByTab, Icon, tabIcons, tabs, DateTime30Field, currencies, loadStages, ET_OPTS, formatCompactWindow, formatInternalLoadNumber, formatCompactDateTime, calculateOSRMiles } from "./context/AppContext";
import appPackage from "../package.json";
import logoImg from "./assets/logo.png";
import carrierloopLogo from "./assets/carrierloop_logo.png";
import DashboardPage from "./pages/DashboardPage";
import LoadsPage from "./pages/LoadsPage";
import FleetPage from "./pages/FleetPage";
import FleetMapPage from "./pages/FleetMapPage";
import InvoicesPage from "./pages/InvoicesPage";
import CustomersPage from "./pages/CustomersPage";
import MaintenancePage from "./pages/MaintenancePage";
import AccountingPage from "./components/AccountingPage";
import ReportsPage from "./pages/ReportsPage";
import UsersPage from "./pages/UsersPage";
import ActivityPage from "./pages/ActivityPage";

import LoadManagementPage from "./pages/LoadManagementPage";
import LandingPage from "./pages/LandingPage";
import ToolsPage from "./pages/ToolsPage";
import TasksPage from "./pages/TasksPage";
import TrackingPage from "./pages/TrackingPage";
import PlatformAdminPage from "./pages/PlatformAdminPage";

function Breadcrumbs() {
  const location = useLocation();
  const { activeTab, selectedLoad, tripsList } = useAppContext();

  if (location.pathname === "/dashboard" || location.pathname === "/") {
    return null;
  }

  const paths = location.pathname.split("/").filter(Boolean);
  const breadcrumbs = [];

  breadcrumbs.push({ label: "Home", url: "/dashboard" });

  let currentUrl = "";
  paths.forEach((segment, idx) => {
    currentUrl += `/${segment}`;

    const matchedTab = Object.keys(routeToTab).find(tab => tabRouteMap[tab] === currentUrl);

    if (matchedTab) {
      breadcrumbs.push({ label: matchedTab, url: currentUrl });
    } else if (segment.match(/^\d+$/)) {
      if (paths[idx - 1] === "loads") {
        const loadNum = selectedLoad?.load_id || segment;
        breadcrumbs.push({ label: `Load #${loadNum}`, url: `/loads/${segment}` });
      } else if (paths[idx - 2] === "loads" && paths[idx - 1] === "trips") {
        const trip = tripsList?.find(t => String(t.id) === segment);
        const tripNum = trip?.trip_number || segment;
        breadcrumbs.push({ label: `Trip #${tripNum}`, url: location.pathname });
      } else {
        breadcrumbs.push({ label: segment, url: currentUrl });
      }
    } else if (segment !== "trips") {
      breadcrumbs.push({ label: segment.charAt(0).toUpperCase() + segment.slice(1), url: currentUrl });
    }
  });

  return (
    <nav aria-label="breadcrumb" style={{ display: "flex", gap: "0.5rem", fontSize: "0.82rem", color: "var(--ink-muted)", marginBottom: "1rem", alignItems: "center" }}>
      {breadcrumbs.map((crumb, idx) => {
        const isLast = idx === breadcrumbs.length - 1;
        return (
          <div key={crumb.url} style={{ display: "flex", alignItems: "center", gap: "0.5rem" }}>
            {isLast ? (
              <span style={{ fontWeight: 600, color: "var(--ink)" }}>{crumb.label}</span>
            ) : (
              <Link to={crumb.url} style={{ textDecoration: "none", color: "var(--clr-primary)" }}>{crumb.label}</Link>
            )}
            {!isLast && <span style={{ color: "#94a3b8" }}>&gt;</span>}
          </div>
        );
      })}
    </nav>
  );
}

function LoginForm({ initialMode = "login" }) {
  const { login, registerSubmit, error, setError } = useAppContext();
  const [isRegistering, setIsRegistering] = useState(initialMode === "register");
  const [regSuccessMessage, setRegSuccessMessage] = useState("");
  const errorRef = useRef(null);
  const navigate = useNavigate();

  useEffect(() => {
    setIsRegistering(initialMode === "register");
  }, [initialMode]);

  useEffect(() => {
    if (error) {
      errorRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
    }
  }, [error]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");
    setRegSuccessMessage("");
    const formData = new FormData(e.currentTarget);
    
    if (isRegistering) {
      const companyName = formData.get("companyName");
      const fullName = formData.get("fullName");
      const email = formData.get("email");
      const password = formData.get("password");
      
      const res = await registerSubmit(companyName, fullName, email, password);
      if (res.success) {
        e.target.reset();
        setRegSuccessMessage(res.message || "Registration successful! Pending approval.");
        setIsRegistering(false);
      }
    } else {
      await login(e);
    }
  };

  return (
    <div className="login-shell">
      <div style={{ position: "absolute", top: "1.5rem", left: "1.5rem", zIndex: 50 }}>
        <button 
          onClick={() => navigate("/")}
          style={{
            background: "rgba(255,255,255,0.06)",
            border: "1px solid rgba(255,255,255,0.15)",
            color: "#94a3b8",
            padding: "0.4rem 0.9rem",
            borderRadius: "6px",
            fontSize: "0.82rem",
            fontWeight: 600,
            cursor: "pointer",
            display: "flex",
            alignItems: "center",
            gap: "0.4rem"
          }}
          onMouseEnter={e => { e.currentTarget.style.color = "#fff"; e.currentTarget.style.borderColor = "#fff"; }}
          onMouseLeave={e => { e.currentTarget.style.color = "#94a3b8"; e.currentTarget.style.borderColor = "rgba(255,255,255,0.15)"; }}
        >
          ← Back to CarrierLoop
        </button>
      </div>
      <div className={`auth-container ${isRegistering ? "active" : ""}`}>
        
        {/* Left Side Pane: Registration Form */}
        <div className="auth-form-box registration-pane">
          <div className="login-brand" style={{ display: "flex", flexDirection: "column", alignItems: "flex-start", gap: "0.5rem", marginBottom: "1.5rem" }}>
            <img src={carrierloopLogo} alt="CarrierLoop" style={{ maxHeight: "60px", maxWidth: "100%", objectFit: "contain" }} />
            <h2 style={{ fontSize: "1.35rem", fontWeight: 800, margin: "0.25rem 0 0" }}>Register Carrier</h2>
          </div>
          {error && isRegistering && <p className="error-msg" ref={errorRef}>{error}</p>}
          <form onSubmit={handleSubmit}>
            <label>
              Company Name
              <input name="companyName" type="text" placeholder="Enter company name" required />
            </label>
            <label>
              Full Name
              <input name="fullName" type="text" placeholder="Enter your full name" required />
            </label>
            <label>
              Email Address
              <input name="email" type="email" placeholder="Enter your email" required />
            </label>
            <label>
              Password
              <input name="password" type="password" placeholder="Create a password" required />
            </label>
            <button type="submit" style={{ marginTop: "0.5rem" }}>Register</button>
          </form>
          <div className="auth-mobile-toggle">
            <a href="#" onClick={(e) => { e.preventDefault(); setError(""); setIsRegistering(false); }} style={{ color: "var(--blue-400)", textDecoration: "none", fontWeight: 500 }}>
              Already have a carrier account? Sign In
            </a>
          </div>
        </div>

        {/* Right Side Pane: Login Form */}
        <div className="auth-form-box login-pane">
          <div className="login-brand" style={{ display: "flex", flexDirection: "column", alignItems: "flex-start", gap: "0.5rem", marginBottom: "1.5rem" }}>
            <img src={carrierloopLogo} alt="CarrierLoop" style={{ maxHeight: "60px", maxWidth: "100%", objectFit: "contain" }} />
            <h2 style={{ fontSize: "1.35rem", fontWeight: 800, margin: "0.25rem 0 0" }}>Sign In</h2>
          </div>
          {regSuccessMessage && (
            <div style={{
              background: "var(--clr-green-soft)",
              color: "var(--clr-green)",
              border: "1px solid rgba(16, 185, 129, 0.2)",
              padding: "0.75rem 1rem",
              borderRadius: "6px",
              fontSize: "0.85rem",
              lineHeight: "1.4",
              fontWeight: 500,
              marginBottom: "1rem"
            }}>
              {regSuccessMessage}
            </div>
          )}
          {error && !isRegistering && <p className="error-msg" ref={errorRef}>{error}</p>}
          <form onSubmit={handleSubmit}>
            <label>
              Email Address
              <input name="email" type="email" placeholder="Enter your email" required autoFocus />
            </label>
            <label>
              Password
              <input name="password" type="password" placeholder="Enter your password" required />
            </label>
            <button type="submit" style={{ marginTop: "0.5rem" }}>Sign In</button>
          </form>
          <div className="auth-mobile-toggle">
            <a href="#" onClick={(e) => { e.preventDefault(); setError(""); setIsRegistering(true); }} style={{ color: "var(--blue-400)", textDecoration: "none", fontWeight: 500 }}>
              Register a new Carrier Company
            </a>
          </div>
          <p className="version-label" style={{ marginTop: "2rem" }}>v{appPackage.version}</p>
        </div>

        {/* Sliding Cover Panel Overlay */}
        <div className="auth-overlay-box">
          <div className="auth-overlay">
            
            {/* Right Cover Panel (displays when Login is active) */}
            <div className="auth-overlay-panel auth-overlay-left">
              <h2 style={{ fontSize: "1.8rem", fontWeight: 800, marginBottom: "1rem", color: "white" }}>Hello, Welcome!</h2>
              <p style={{ fontSize: "0.85rem", opacity: 0.9, lineHeight: 1.5, marginBottom: "2rem", color: "white" }}>
                Register your carrier company to start managing dispatching, drivers, and tracking.
              </p>
              <button 
                type="button" 
                onClick={() => {
                  setError("");
                  setRegSuccessMessage("");
                  setIsRegistering(true);
                }}
                style={{
                  background: "transparent",
                  border: "2px solid white",
                  color: "white",
                  padding: "0.5rem 2.25rem",
                  borderRadius: "50px",
                  fontWeight: 600,
                  cursor: "pointer"
                }}
              >
                Register
              </button>
            </div>

            {/* Left Cover Panel (displays when Registering is active) */}
            <div className="auth-overlay-panel auth-overlay-right">
              <h2 style={{ fontSize: "1.8rem", fontWeight: 800, marginBottom: "1rem", color: "white" }}>Welcome Back!</h2>
              <p style={{ fontSize: "0.85rem", opacity: 0.9, lineHeight: 1.5, marginBottom: "2rem", color: "white" }}>
                Already have a carrier account? Sign in to access your TMS workspace.
              </p>
              <button 
                type="button" 
                onClick={() => {
                  setError("");
                  setRegSuccessMessage("");
                  setIsRegistering(false);
                }}
                style={{
                  background: "transparent",
                  border: "2px solid white",
                  color: "white",
                  padding: "0.5rem 2.25rem",
                  borderRadius: "50px",
                  fontWeight: 600,
                  cursor: "pointer"
                }}
              >
                Sign In
              </button>
            </div>

          </div>
        </div>

      </div>
    </div>
  );
}

const getStreetAddress = (addr) => {
  if (!addr) return "";
  const parts = addr.split("|");
  return parts.length > 1 ? parts[1] : parts[0];
};

const combineAddress = (addr, city) => {
  const street = getStreetAddress(addr);
  const cleanAddr = street ? street.trim() : "";
  const cleanCity = city ? city.trim() : "";
  if (!cleanAddr) return cleanCity;
  if (!cleanCity) return cleanAddr;
  
  const lowerAddr = cleanAddr.toLowerCase();
  const lowerCity = cleanCity.toLowerCase();
  
  if (lowerAddr.includes(lowerCity)) {
    return cleanAddr;
  }
  
  return `${cleanAddr}, ${cleanCity}`;
};

const safeDateTimeLocal = (dateVal) => {
  if (!dateVal) return "";
  try {
    const d = new Date(dateVal);
    if (isNaN(d.getTime())) return "";
    return d.toISOString().slice(0, 16);
  } catch (e) {
    return "";
  }
};

function AppContent() {
  const {
    token, user, activeTab, setActiveTab, hasPermission, isAdmin,
    toastMessage, toastType, error, setError, logout, dashboardRoleView,
    showLoadFormModal, setShowLoadFormModal,
    editingLoadId,
    newLoad, setNewLoad,
    customers, setCustomers,
    fleet,
    dashboard,
    handleCalculateNewLoadMiles,
    autoCalculateNewLoadMiles,
    isCalculatingMiles,
    handleNewLoadDriverChange,
    newLoadSuggestionsLoading, newLoadTrailerSuggestions,
    createLoad, resetNewLoad,
    startEditLoad, deleteLoad,
    canManageLoads, canDeleteLoads,
    apiRequest, showToast
  } = useAppContext();

  const [isParsingLoadFile, setIsParsingLoadFile] = useState(false);
  const [loadDragOver, setLoadDragOver] = useState(false);

  // Todo List state
  const [todoDrawerOpen, setTodoDrawerOpen] = useState(false);
  const [todos, setTodos] = useState([]);
  const [newTodoTitle, setNewTodoTitle] = useState("");
  const [newTodoDueDate, setNewTodoDueDate] = useState("");
  const [editingTodoId, setEditingTodoId] = useState(null);
  const [editingTodoTitle, setEditingTodoTitle] = useState("");
  const [editingTodoDueDate, setEditingTodoDueDate] = useState("");

  const fetchTodos = async () => {
    try {
      const data = await apiRequest("/todos", {}, token);
      setTodos(data || []);
    } catch (err) { /* silent */ }
  };

  useEffect(() => {
    if (todoDrawerOpen && token) fetchTodos();
  }, [todoDrawerOpen, token]);

  const today = new Date().toISOString().slice(0, 10);
  const incompleteTodos = todos.filter(t => !t.completed);
  const completedTodos = todos.filter(t => t.completed);

  const handleAddTodo = async (e) => {
    e.preventDefault();
    if (!newTodoTitle.trim()) return;
    try {
      await apiRequest("/todos", { method: "POST", body: JSON.stringify({ title: newTodoTitle.trim(), due_date: newTodoDueDate || null }) }, token);
      setNewTodoTitle(""); setNewTodoDueDate(""); fetchTodos();
    } catch (err) { showToast("Failed: " + err.message, "error"); }
  };

  const handleToggleTodo = async (todo) => {
    try {
      await apiRequest(`/todos/${todo.id}`, { method: "PATCH", body: JSON.stringify({ completed: !todo.completed }) }, token);
      fetchTodos();
    } catch (err) { showToast("Failed: " + err.message, "error"); }
  };

  const handleSaveEditTodo = async () => {
    if (!editingTodoTitle.trim()) return;
    try {
      await apiRequest(`/todos/${editingTodoId}`, { method: "PATCH", body: JSON.stringify({ title: editingTodoTitle.trim(), due_date: editingTodoDueDate || null }) }, token);
      setEditingTodoId(null); fetchTodos();
    } catch (err) { showToast("Failed: " + err.message, "error"); }
  };

  const handleDeleteTodo = async (id) => {
    if (!window.confirm("Delete this todo?")) return;
    try {
      await apiRequest(`/todos/${id}`, { method: "DELETE" }, token);
      fetchTodos();
    } catch (err) { showToast("Failed: " + err.message, "error"); }
  };

  async function handleLoadParseFile(file) {
    if (!file || !hasPermission("extraction.use")) return;
    setIsParsingLoadFile(true);
    try {
      const reader = new FileReader();
      reader.onload = async (e) => {
        try {
          const base64Data = e.target.result;
          const data = await apiRequest("/extraction/parse-file", {
            method: "POST",
            body: JSON.stringify({ file: base64Data, fileName: file.name })
          }, token);
          if (data) {
            let matchedCustomerId = "";
            if (data.broker_name && customers) {
              const matchedCust = customers.find(
                (c) =>
                  c.name.toLowerCase().includes(data.broker_name.toLowerCase()) ||
                  data.broker_name.toLowerCase().includes(c.name.toLowerCase())
              );
              if (matchedCust) {
                matchedCustomerId = String(matchedCust.id);
              }
            }

            setNewLoad((prev) => ({
              ...prev,
              load_id: data.load_id || prev.load_id,
              customer_id: matchedCustomerId || prev.customer_id,
              pu_number: data.pu_number || prev.pu_number,
              pickup_location_name: data.pickup_location_name || prev.pickup_location_name,
              pickup_street_address: data.pickup_street_address || prev.pickup_street_address,
              pickup_datetime: data.pickup_datetime || prev.pickup_datetime,
              pickup_window_end: data.pickup_window_end || prev.pickup_window_end,
              pars_paps: data.pars_paps || prev.pars_paps,
              pickup_note: data.pickup_note || prev.pickup_note,
              delivery_location_name: data.delivery_location_name || prev.delivery_location_name,
              delivery_street_address: data.delivery_street_address || prev.delivery_street_address,
              delivery_datetime: data.delivery_datetime || prev.delivery_datetime,
              delivery_window_end: data.delivery_window_end || prev.delivery_window_end,
              customs_broker: data.customs_broker || prev.customs_broker,
              delivery_note: data.delivery_note || prev.delivery_note,
              currency: data.currency || prev.currency,
              stage: data.stage || prev.stage,
              pickup_city: data.pickup_city || prev.pickup_city,
              delivery_city: data.delivery_city || prev.delivery_city,
              broker_name: data.broker_name || prev.broker_name,
              rate: data.rate ?? prev.rate,
              miles: data.miles ?? prev.miles
            }));
            showToast("Successfully parsed file and prefilled form!");
          }
        } catch (err) {
          showToast("File parse error: " + err.message);
        } finally {
          setIsParsingLoadFile(false);
        }
      };
      reader.onerror = () => {
        showToast("Error reading file");
        setIsParsingLoadFile(false);
      };
      reader.readAsDataURL(file);
    } catch (err) {
      showToast("Error: " + err.message);
      setIsParsingLoadFile(false);
    }
  }

  useEffect(() => {
    if (!showLoadFormModal || editingLoadId) return;

    const handlePaste = (e) => {
      const items = e.clipboardData?.items;
      if (!items) return;
      for (const item of items) {
        if (item.type.indexOf("image") === 0) {
          const file = item.getAsFile();
          if (file) {
            handleLoadParseFile(file);
          }
        }
      }
    };
    window.addEventListener("paste", handlePaste);
    return () => window.removeEventListener("paste", handlePaste);
  }, [showLoadFormModal, editingLoadId, token]);

  const handleCopyTrackingLink = () => {
    if (!newLoad.tracking_token) {
      showToast("No tracking token available for this load", "error");
      return;
    }
    const trackingUrl = `${window.location.origin}/track/${newLoad.tracking_token}`;
    navigator.clipboard.writeText(trackingUrl)
      .then(() => showToast("Tracking link copied to clipboard!"))
      .catch((err) => showToast("Failed to copy link: " + err.message, "error"));
  };

  const CANADA_PROVINCES = useMemo(() => new Set(["AB", "BC", "MB", "NB", "NL", "NS", "NT", "NU", "ON", "PE", "QC", "SK", "YT"]), []);
  const USA_STATES = useMemo(() => new Set([
    "AL", "AK", "AZ", "AR", "CA", "CO", "CT", "DE", "FL", "GA", "HI", "IA", "ID", "IL", "IN", "KS", "KY", "LA",
    "MA", "MD", "ME", "MI", "MN", "MO", "MS", "MT", "NC", "ND", "NE", "NH", "NJ", "NM", "NV", "NY", "OH", "OK",
    "OR", "PA", "RI", "SC", "SD", "TN", "TX", "UT", "VA", "VT", "WA", "WI", "WV", "WY"
  ]), []);

  const detectCountry = (city) => {
    if (!city) return "other";
    const normalized = String(city).toUpperCase().trim();
    const tokens = normalized.split(/[,\s]+/).filter(Boolean);
    for (let i = tokens.length - 1; i >= 0; i--) {
      const t = tokens[i];
      if (CANADA_PROVINCES.has(t)) return "canada";
      if (USA_STATES.has(t)) return "usa";
    }
    return "other";
  };

  const opsCounts = useMemo(() => {
    const counts = {
      canada: { pickups: 0, deliveries: 0 },
      usa: { pickups: 0, deliveries: 0 }
    };
    if (dashboard) {
      (dashboard.pickups_today || []).forEach(l => {
        const country = detectCountry(l.pickup_city);
        if (country === "canada") counts.canada.pickups++;
        else if (country === "usa") counts.usa.pickups++;
      });
      (dashboard.deliveries_today || []).forEach(l => {
        const country = detectCountry(l.delivery_city);
        if (country === "canada") counts.canada.deliveries++;
        else if (country === "usa") counts.usa.deliveries++;
      });
    }
    return counts;
  }, [dashboard]);

  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [showQuickCustomerModal, setShowQuickCustomerModal] = useState(false);
  const [quickCustomerName, setQuickCustomerName] = useState("");

  const handleAddQuickCustomer = async (e) => {
    e.preventDefault();
    if (!quickCustomerName.trim()) return;
    try {
      const payload = {
        name: quickCustomerName,
        contact_info: "",
        address: "",
        payment_terms: "30",
        credit_limit: 0,
        insurance_requirements: "",
        claims_history: ""
      };
      const res = await apiRequest("/customers", {
        method: "POST",
        body: JSON.stringify(payload)
      }, token);
      
      const updatedCustomers = await apiRequest("/customers", {}, token);
      setCustomers(updatedCustomers);
      
      if (res && res.id) {
        setNewLoad(s => ({
          ...s,
          customer_id: String(res.id),
          broker_name: res.name
        }));
      } else {
        const match = updatedCustomers.find(c => c.name === quickCustomerName);
        if (match) {
          setNewLoad(s => ({
            ...s,
            customer_id: String(match.id),
            broker_name: match.name
          }));
        }
      }
      
      setQuickCustomerName("");
      setShowQuickCustomerModal(false);
      showToast("Customer added successfully!");
    } catch (err) {
      showToast("Failed to add customer: " + err.message);
    }
  };

  const notificationCount = 0;

  const navigate = useNavigate();
  const location = useLocation();

  const availableTabs = tabs.filter((tab) => hasPermission(permissionByTab[tab]));

  const isPlatformAdmin = user?.organization_id === "de305d54-75b4-431b-adb2-eb6b9e546013" && user?.role === "admin";
  if (isPlatformAdmin) {
    availableTabs.push("Platform");
  }

  useEffect(() => {
    const tabFromRoute = Object.keys(tabRouteMap).find(tab => {
      const route = tabRouteMap[tab];
      return location.pathname === route || location.pathname.startsWith(route + "/");
    });
    if (tabFromRoute && tabFromRoute !== activeTab) {
      setActiveTab(tabFromRoute);
    }
    // Clear global error when changing pages/modules
    setError("");
  }, [location.pathname, activeTab, setActiveTab, setError]);

  useEffect(() => {
    document.body.classList.add("dark-theme");
    return () => document.body.classList.remove("dark-theme");
  }, []);

  if (location.pathname.startsWith("/track/")) {
    return (
      <Routes>
        <Route path="/track/:token" element={<TrackingPage />} />
      </Routes>
    );
  }

  if (!token) {
    if (location.pathname === "/") {
      return <LandingPage onOpenAuth={(mode) => navigate(mode === "register" ? "/register" : "/login")} />;
    }
    if (location.pathname === "/register") {
      return <LoginForm initialMode="register" />;
    }
    return <LoginForm initialMode="login" />;
  }

  return (
    <div className="app-layout dark-theme">
      <aside className={`sidebar ${sidebarOpen ? "open" : ""}`}>
        <div className="sidebar-header" style={{ display: "flex", alignItems: "center", justifyContent: "flex-start", padding: "1rem 1.25rem", borderBottom: "1px solid var(--sidebar-border)", minHeight: "88px" }}>
          <div style={{ display: "flex", alignItems: "center", gap: "0.75rem", width: "100%" }}>
            <img src={user?.organization_logo_url || logoImg} alt="Logo" style={{ width: "38px", height: "38px", borderRadius: "8px", objectFit: "contain", flexShrink: 0 }} />
            <span style={{ fontWeight: 800, fontSize: "1.15rem", color: "var(--ink-rich)", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
              {user?.organization_name || "CarrierLoop"}
            </span>
          </div>
        </div>
        <nav>
          {availableTabs.map((tab) => (
            <button
              key={tab}
              className={activeTab === tab ? "active" : ""}
              onClick={() => {
                setActiveTab(tab);
                setSidebarOpen(false);
                navigate(tabRouteMap[tab]);
              }}
            >
              <Icon name={tabIcons[tab]} />
              <span>{tab}</span>
              {tab === "Loads" && notificationCount > 0 && (
                <span className="notif-badge">{notificationCount}</span>
              )}
            </button>
          ))}
        </nav>

        {/* Operations Country Counters */}
        {hasPermission("dashboard.view") && dashboard && (
          <div className="sidebar-ops-counters">
            <h4 className="sidebar-ops-title">
              <i className="fas fa-chart-pie" style={{ color: "var(--clr-primary)", fontSize: "0.8rem" }}></i>
              Operations Stats
            </h4>
            
            <div style={{ display: "flex", flexDirection: "column", gap: "0.75rem" }}>
              {/* Canada Operations */}
              <div className="sidebar-ops-item">
                <div className="sidebar-ops-country">
                  <div className="sidebar-ops-badge-ca">CA</div>
                  <span className="sidebar-ops-country-name">Canada</span>
                </div>
                <div className="sidebar-ops-counts">
                  <span className="sidebar-ops-pill-p">P: {opsCounts.canada.pickups}</span>
                  <span className="sidebar-ops-pill-d">D: {opsCounts.canada.deliveries}</span>
                </div>
              </div>

              {/* USA Operations */}
              <div className="sidebar-ops-item">
                <div className="sidebar-ops-country">
                  <div className="sidebar-ops-badge-us">US</div>
                  <span className="sidebar-ops-country-name">USA</span>
                </div>
                <div className="sidebar-ops-counts">
                  <span className="sidebar-ops-pill-p">P: {opsCounts.usa.pickups}</span>
                  <span className="sidebar-ops-pill-d">D: {opsCounts.usa.deliveries}</span>
                </div>
              </div>
            </div>
          </div>
        )}

        <div className="sidebar-footer">
          <div className="sidebar-user" style={{ display: "flex", alignItems: "center", gap: "10px", padding: "8px 4px", borderTop: "1px solid var(--line)" }}>
            <div className="driver-initials-avatar" style={{ margin: 0, width: "30px", height: "30px", fontSize: "0.8rem", border: "1px solid var(--line-strong)", background: "var(--panel-soft)", color: "var(--ink-strong)" }}>
              {user?.name ? user.name.split(' ').map(n => n[0]).join('').substring(0, 2).toUpperCase() : 'US'}
            </div>
            <div style={{ display: "flex", flexDirection: "column", flex: 1, minWidth: 0 }}>
              <span className="user-name" style={{ fontWeight: 700, color: "var(--ink-strong)", fontSize: "0.82rem", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                {user?.name || "Mani"}
              </span>
              <span className="user-role" style={{ fontSize: "0.68rem", textTransform: "capitalize", color: "var(--ink-dim)" }}>
                {user?.role || "Admin"}
              </span>
            </div>
            <button className="logout-btn icon-only" onClick={logout} title="Sign Out" style={{ padding: "6px", background: "none", border: "none", color: "var(--ink-dim)", cursor: "pointer", boxShadow: "none" }}>
              <Icon name="logout" />
            </button>
          </div>
        </div>
      </aside>

      <div className={`sidebar-overlay ${sidebarOpen ? "show" : ""}`} onClick={() => setSidebarOpen(false)} />

      <main className="main-content">
        <header className="content-header">
          <div className="header-left">
            <button className="menu-btn" onClick={() => setSidebarOpen(true)}>
              <svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
                <line x1="3" y1="6" x2="21" y2="6" />
                <line x1="3" y1="12" x2="21" y2="12" />
                <line x1="3" y1="18" x2="21" y2="18" />
              </svg>
            </button>
            {activeTab === "Dashboard" && dashboardRoleView === "Standard" ? (
              <h2 style={{ fontSize: "1.05rem", fontWeight: 700, margin: 0 }}>
                {(() => {
                  const hours = new Date().getHours();
                  const greetingTime = hours < 12 ? "Good morning" : hours < 18 ? "Good afternoon" : "Good evening";
                  return `${greetingTime}, ${user?.name || "Mani"}! Here's what's happening with your operations today.`;
                })()}
              </h2>
            ) : (
              <h2>{activeTab}</h2>
            )}
          </div>
          <div className="header-right">
            {/* Removed duplicate user profile widget to match sidebar footer */}
          </div>
        </header>

        {/* Floating Todo List Button */}
        {isAdmin && (
          <>
            <button
              onClick={() => setTodoDrawerOpen(!todoDrawerOpen)}
              style={{
                position: "fixed",
                top: "16px",
                right: "24px",
                zIndex: 200,
                background: todoDrawerOpen ? "var(--clr-primary)" : "var(--panel)",
                color: todoDrawerOpen ? "#fff" : "var(--ink)",
                border: "1px solid var(--border)",
                borderRadius: "8px",
                padding: "0.5rem 1rem",
                cursor: "pointer",
                fontWeight: 700,
                fontSize: "0.82rem",
                display: "flex",
                alignItems: "center",
                gap: "0.4rem",
                boxShadow: "0 2px 12px rgba(0,0,0,0.1)",
                transition: "all 0.2s ease"
              }}
            >
              📝 Todo List
              {incompleteTodos.length > 0 && (
                <span style={{
                  background: todoDrawerOpen ? "rgba(255,255,255,0.25)" : "var(--clr-primary)",
                  color: "#fff",
                  borderRadius: "50%",
                  width: "20px",
                  height: "20px",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  fontSize: "0.7rem",
                  fontWeight: 800
                }}>
                  {incompleteTodos.length}
                </span>
              )}
            </button>

            {todoDrawerOpen && (
              <div
                style={{
                  position: "fixed",
                  top: "56px",
                  right: "24px",
                  width: "380px",
                  maxHeight: "calc(100vh - 80px)",
                  background: "var(--panel)",
                  border: "1px solid var(--border)",
                  borderRadius: "12px",
                  boxShadow: "0 8px 32px rgba(0,0,0,0.15)",
                  zIndex: 199,
                  display: "flex",
                  flexDirection: "column",
                  overflow: "hidden"
                }}
              >
                {/* Header */}
                <div style={{ padding: "0.85rem 1rem", borderBottom: "1px solid var(--border)", display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                  <div style={{ display: "flex", alignItems: "center", gap: "0.5rem" }}>
                    <span style={{ fontWeight: 800, fontSize: "0.95rem", color: "var(--ink)" }}>📝 Todo List</span>
                    <button
                      type="button"
                      onClick={() => {
                        setTodoDrawerOpen(false);
                        navigate("/tasks");
                      }}
                      style={{
                        background: "none",
                        border: "none",
                        color: "var(--clr-primary)",
                        cursor: "pointer",
                        fontSize: "0.75rem",
                        fontWeight: 600,
                        textDecoration: "underline"
                      }}
                    >
                      Open Full Page ↗
                    </button>
                  </div>
                  <button onClick={() => setTodoDrawerOpen(false)} style={{ background: "none", border: "none", cursor: "pointer", fontSize: "1rem", color: "var(--ink-muted)" }}>✕</button>
                </div>

                {/* Add Form */}
                <form onSubmit={handleAddTodo} style={{ padding: "0.75rem 1rem", borderBottom: "1px solid var(--border)", display: "flex", gap: "0.4rem" }}>
                  <input
                    type="text"
                    placeholder="New task..."
                    value={newTodoTitle}
                    onChange={(e) => setNewTodoTitle(e.target.value)}
                    style={{ flex: 1, minWidth: 0, padding: "0.5rem 0.7rem", border: "1px solid var(--border)", borderRadius: "6px", fontSize: "0.85rem", background: "var(--bg)", color: "var(--ink)" }}
                  />
                  <input
                    type="date"
                    value={newTodoDueDate}
                    onChange={(e) => setNewTodoDueDate(e.target.value)}
                    style={{ flexShrink: 0, padding: "0.5rem", border: "1px solid var(--border)", borderRadius: "6px", fontSize: "0.8rem", background: "var(--bg)", color: "var(--ink)" }}
                  />
                  <button type="submit" style={{ flexShrink: 0, padding: "0.5rem 0.7rem", background: "var(--clr-primary)", color: "#fff", border: "none", borderRadius: "6px", cursor: "pointer", fontWeight: 700, fontSize: "0.8rem" }}>+</button>
                </form>

                {/* Todo List */}
                <div style={{ flex: 1, overflowY: "auto", padding: "0.5rem 1rem" }}>
                  {todos.length === 0 && (
                    <p style={{ textAlign: "center", color: "var(--ink-muted)", padding: "1.5rem 0", fontSize: "0.85rem" }}>No tasks yet.</p>
                  )}

                  {incompleteTodos.map(todo => (
                    <div key={todo.id} style={{ display: "flex", alignItems: "center", gap: "0.5rem", padding: "0.45rem 0", borderBottom: "1px solid var(--border)" }}>
                      <input type="checkbox" checked={false} onChange={() => handleToggleTodo(todo)} style={{ cursor: "pointer", width: "15px", height: "15px", flexShrink: 0 }} />
                      {editingTodoId === todo.id ? (
                        <>
                          <input type="text" value={editingTodoTitle} onChange={(e) => setEditingTodoTitle(e.target.value)} onKeyDown={(e) => e.key === "Enter" && handleSaveEditTodo()} style={{ flex: 1, padding: "0.3rem 0.5rem", border: "1px solid var(--clr-primary)", borderRadius: "4px", fontSize: "0.82rem", background: "var(--bg)", color: "var(--ink)" }} autoFocus />
                          <input type="date" value={editingTodoDueDate} onChange={(e) => setEditingTodoDueDate(e.target.value)} style={{ padding: "0.3rem", border: "1px solid var(--border)", borderRadius: "4px", fontSize: "0.75rem", background: "var(--bg)", color: "var(--ink)" }} />
                          <button onClick={handleSaveEditTodo} style={{ background: "var(--clr-primary)", color: "#fff", border: "none", borderRadius: "4px", padding: "0.2rem 0.4rem", cursor: "pointer", fontSize: "0.7rem" }}>✓</button>
                          <button onClick={() => setEditingTodoId(null)} style={{ background: "none", border: "none", cursor: "pointer", fontSize: "0.75rem", color: "var(--ink-muted)" }}>✕</button>
                        </>
                      ) : (
                        <>
                          <span style={{ flex: 1, fontSize: "0.82rem", color: "var(--ink)" }}>{todo.title}</span>
                          {todo.due_date && (
                            <span style={{ fontSize: "0.68rem", padding: "0.1rem 0.35rem", borderRadius: "4px", fontWeight: 600, flexShrink: 0, background: todo.due_date < today ? "rgba(239,68,68,0.1)" : todo.due_date === today ? "rgba(245,158,11,0.1)" : "rgba(59,130,246,0.08)", color: todo.due_date < today ? "#ef4444" : todo.due_date === today ? "#f59e0b" : "#3b82f6" }}>
                              {todo.due_date < today ? "Overdue" : todo.due_date === today ? "Today" : todo.due_date}
                          </span>
                          )}
                          <button onClick={() => { setEditingTodoId(todo.id); setEditingTodoTitle(todo.title); setEditingTodoDueDate(todo.due_date ? todo.due_date.slice(0,10) : ""); }} style={{ background: "none", border: "none", cursor: "pointer", fontSize: "0.75rem", color: "var(--ink-muted)" }}>✏️</button>
                          <button onClick={() => handleDeleteTodo(todo.id)} style={{ background: "none", border: "none", cursor: "pointer", fontSize: "0.75rem", color: "var(--ink-muted)" }}>🗑️</button>
                        </>
                      )}
                    </div>
                  ))}

                  {completedTodos.length > 0 && (
                    <>
                      <div style={{ fontSize: "0.7rem", color: "var(--ink-muted)", textTransform: "uppercase", letterSpacing: "0.05em", fontWeight: 700, padding: "0.6rem 0 0.3rem" }}>Completed</div>
                      {completedTodos.map(todo => (
                        <div key={todo.id} style={{ display: "flex", alignItems: "center", gap: "0.5rem", padding: "0.35rem 0", borderBottom: "1px solid var(--border)", opacity: 0.55 }}>
                          <input type="checkbox" checked={true} onChange={() => handleToggleTodo(todo)} style={{ cursor: "pointer", width: "15px", height: "15px", flexShrink: 0 }} />
                          <span style={{ flex: 1, fontSize: "0.8rem", color: "var(--ink-muted)", textDecoration: "line-through" }}>{todo.title}</span>
                          <button onClick={() => handleDeleteTodo(todo.id)} style={{ background: "none", border: "none", cursor: "pointer", fontSize: "0.75rem", color: "var(--ink-muted)" }}>🗑️</button>
                        </div>
                      ))}
                    </>
                  )}
                </div>
              </div>
            )}
          </>
        )}

        {toastMessage && (
          <div className={`toast toast-${toastType}`}>
            {toastType === "error" ? "⚠️ " : "ℹ️ "}
            {toastMessage}
          </div>
        )}

        <Breadcrumbs />

        <div key={location.pathname} className="page-transition-container">
          <Routes>
            <Route path="/" element={<Navigate to="/dashboard" replace />} />
            <Route path="/dashboard" element={<DashboardPage />} />
            <Route path="/loads" element={<LoadsPage />} />
            <Route path="/loads/:id" element={<LoadManagementPage />} />
            <Route path="/loads/:id/trips/:tripId" element={<Navigate to="/loads/:id" replace />} />
            <Route path="/trips" element={<Navigate to="/loads" replace />} />
            <Route path="/fleet" element={<FleetPage />} />
            <Route path="/map" element={<FleetMapPage />} />
            <Route path="/tracking" element={<Navigate to="/map" replace />} />
            <Route path="/invoices" element={<InvoicesPage />} />
            <Route path="/customers" element={<CustomersPage />} />
            <Route path="/maintenance" element={<MaintenancePage />} />
            <Route path="/accounting" element={<AccountingPage token={token} hasPermission={hasPermission} />} />
            <Route path="/reports" element={<ReportsPage />} />
            <Route path="/users" element={<UsersPage />} />
            <Route path="/activity" element={<ActivityPage />} />
            <Route path="/tasks" element={<TasksPage />} />
            <Route path="/tools" element={<ToolsPage />} />
            <Route path="/track/:token" element={<TrackingPage />} />
            {isPlatformAdmin && <Route path="/platform" element={<PlatformAdminPage />} />}
            <Route path="*" element={<Navigate to="/dashboard" replace />} />
          </Routes>
        </div>
      </main>

      {showLoadFormModal && (
        <div
          className="load-drawer-backdrop"
          onClick={(e) => {
            if (e.target === e.currentTarget) setShowLoadFormModal(false);
          }}
          style={{ justifyContent: "center", alignItems: "center", zIndex: 150 }}
        >
          <aside
            className="load-drawer floating-drawer"
            style={{
              width: "100vw",
              height: "100vh",
              background: "#fff",
              borderLeft: "none",
              borderRadius: "0",
              margin: "0",
              display: "flex",
              flexDirection: "column",
              overflow: "hidden"
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="load-drawer-header" style={{ flexShrink: 0, paddingBottom: "0.75rem" }}>
              <h3>{editingLoadId ? "Edit Load" : "Create Load"}</h3>
              <button type="button" onClick={() => setShowLoadFormModal(false)}>
                ✕ Close
              </button>
            </div>
            <form
              onSubmit={createLoad}
              style={{
                flex: 1,
                overflowY: "auto",
                padding: "1rem 1.5rem",
                display: "flex",
                flexDirection: "column",
                gap: "1.25rem",
                background: "#fdfdfd"
              }}
            >
              {!editingLoadId && hasPermission("extraction.use") && (
                <div
                  onDragOver={(e) => { e.preventDefault(); setLoadDragOver(true); }}
                  onDragLeave={() => setLoadDragOver(false)}
                  onDrop={(e) => {
                    e.preventDefault();
                    setLoadDragOver(false);
                    if (e.dataTransfer.files && e.dataTransfer.files[0]) {
                      handleLoadParseFile(e.dataTransfer.files[0]);
                    }
                  }}
                  style={{
                    border: loadDragOver ? "2px dashed var(--clr-primary, #6366f1)" : "2px dashed #cbd5e1",
                    borderRadius: "8px",
                    padding: "1rem",
                    background: loadDragOver ? "#f5f6ff" : "#f8fafc",
                    textAlign: "center",
                    cursor: "pointer",
                    transition: "all 0.2s ease"
                  }}
                  onClick={() => document.getElementById("create-load-rate-con-file-input").click()}
                >
                  <input
                    id="create-load-rate-con-file-input"
                    type="file"
                    accept=".pdf,image/*"
                    style={{ display: "none" }}
                    onChange={(e) => {
                      if (e.target.files && e.target.files[0]) {
                        handleLoadParseFile(e.target.files[0]);
                      }
                    }}
                    disabled={isParsingLoadFile}
                  />
                  {isParsingLoadFile ? (
                    <div style={{ display: "flex", alignItems: "center", justifyContent: "center", gap: "0.5rem" }}>
                      <span className="inline-spinner" style={{ borderColor: "rgba(37, 99, 235, 0.15)", borderTopColor: "var(--clr-primary)" }} />
                      <span style={{ fontSize: "0.82rem", fontWeight: 600, color: "#475569" }}>Parsing Rate Con...</span>
                    </div>
                  ) : (
                    <div style={{ display: "flex", alignItems: "center", justifyContent: "center", gap: "0.5rem", fontSize: "0.82rem" }}>
                      <span>📄</span>
                      <span style={{ fontWeight: 600, color: "#475569" }}>Auto-Fill Form:</span>
                      <span style={{ color: "#64748b" }}>Drag & Drop PDF/Screenshot, Paste (Ctrl+V) or click to upload</span>
                    </div>
                  )}
                </div>
              )}

              {/* SECTION 1: DETAILS */}
              <div
                style={{
                  background: "#f8fafc",
                  border: "1px solid var(--line, #e2e8f0)",
                  borderRadius: "8px",
                  padding: "1rem 1.25rem",
                  display: "grid",
                  gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))",
                  gap: "1rem"
                }}
              >
                <label style={{ display: "flex", flexDirection: "column", gap: "0.25rem", fontSize: "0.78rem", fontWeight: 700, color: "#475569" }}>
                  <span>Company <span style={{ color: "#ef4444" }}>*</span></span>
                  <select
                    value={newLoad.company || user?.organization_name || "COMPANY NAME"}
                    onChange={(e) => setNewLoad((s) => ({ ...s, company: e.target.value }))}
                    style={{ width: "100%", padding: "0.45rem 0.6rem", border: "1px solid #cbd5e1", borderRadius: "6px", fontSize: "0.82rem", background: "#fff", minHeight: "36px" }}
                  >
                    <option value={user?.organization_name || "COMPANY NAME"}>{user?.organization_name || "COMPANY NAME"}</option>
                  </select>
                </label>

                <div style={{ display: "flex", flexDirection: "column", gap: "0.25rem" }}>
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                    <span style={{ fontSize: "0.78rem", fontWeight: 700, color: "#475569" }}>Customer <span style={{ color: "#ef4444" }}>*</span></span>
                    <button
                      type="button"
                      onClick={() => setShowQuickCustomerModal(true)}
                      style={{
                        background: "none",
                        border: "none",
                        color: "#6366f1",
                        fontSize: "0.75rem",
                        fontWeight: 600,
                        cursor: "pointer",
                        padding: 0,
                        textDecoration: "underline"
                      }}
                    >
                      ➕ Add Customer
                    </button>
                  </div>
                  <select
                    value={newLoad.customer_id || ""}
                    onChange={(e) => {
                      const selectedId = e.target.value;
                      const selectedCust = customers.find(c => String(c.id) === selectedId);
                      setNewLoad((s) => ({ 
                        ...s, 
                        customer_id: selectedId,
                        broker_name: selectedCust ? selectedCust.name : s.broker_name
                      }));
                    }}
                    style={{ width: "100%", padding: "0.45rem 0.6rem", border: "1px solid #cbd5e1", borderRadius: "6px", fontSize: "0.82rem", background: "#fff", minHeight: "36px" }}
                    required
                  >
                    <option value="">Select Customer</option>
                    {customers.map(c => (
                      <option key={c.id} value={c.id}>{c.name}</option>
                    ))}
                  </select>
                </div>

                <label style={{ display: "flex", flexDirection: "column", gap: "0.25rem", fontSize: "0.78rem", fontWeight: 700, color: "#475569" }}>
                  <span>Customer Order # <span style={{ color: "#ef4444" }}>*</span></span>
                  <input
                    type="text"
                    value={newLoad.load_id}
                    onChange={(e) => setNewLoad((s) => ({ ...s, load_id: e.target.value }))}
                    style={{ width: "100%", padding: "0.45rem 0.6rem", border: "1px solid #cbd5e1", borderRadius: "6px", fontSize: "0.82rem", background: "#fff", minHeight: "36px", boxSizing: "border-box" }}
                    required
                    placeholder="Enter Order #"
                  />
                </label>

                <label style={{ display: "flex", flexDirection: "column", gap: "0.25rem", fontSize: "0.78rem", fontWeight: 700, color: "#475569" }}>
                  <span>PU#</span>
                  <input
                    type="text"
                    value={newLoad.pu_number || ""}
                    onChange={(e) => setNewLoad((s) => ({ ...s, pu_number: e.target.value }))}
                    style={{ width: "100%", padding: "0.45rem 0.6rem", border: "1px solid #cbd5e1", borderRadius: "6px", fontSize: "0.82rem", background: "#fff", minHeight: "36px", boxSizing: "border-box" }}
                    placeholder="Enter Pickup Number (PU#)"
                  />
                </label>
              </div>

              {/* SECTION 2: PICKUP / DELIVERY CARDS */}
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "1.5rem" }}>
                
                {/* PICKUP CARD */}
                <div
                  style={{
                    border: "1px solid var(--line, #e2e8f0)",
                    borderRadius: "8px",
                    padding: "1.25rem",
                    background: "#fff",
                    boxShadow: "0 1px 3px rgba(0,0,0,0.04)",
                    display: "flex",
                    flexDirection: "column",
                    gap: "0.85rem"
                  }}
                >
                  <h4 style={{ margin: 0, paddingBottom: "0.5rem", borderBottom: "1px solid #e2e8f0", color: "#047857", fontSize: "0.82rem", fontWeight: 800, textTransform: "uppercase", letterSpacing: "0.04em" }}>
                    🟢 PICKUP
                  </h4>
                  
                  <label style={{ display: "flex", flexDirection: "column", gap: "0.25rem", fontSize: "0.78rem", fontWeight: 700, color: "#475569" }}>
                    Location Name
                    <input
                      type="text"
                      value={newLoad.pickup_location_name || ""}
                      onChange={(e) => setNewLoad((s) => ({ ...s, pickup_location_name: e.target.value }))}
                      placeholder="Location name (e.g. Walmart DC)"
                      style={{ width: "100%", padding: "0.45rem 0.6rem", border: "1px solid #cbd5e1", borderRadius: "6px", fontSize: "0.82rem", background: "#fff", minHeight: "36px", boxSizing: "border-box" }}
                    />
                  </label>

                  <label style={{ display: "flex", flexDirection: "column", gap: "0.25rem", fontSize: "0.78rem", fontWeight: 700, color: "#475569" }}>
                    Street Address
                    <AddressAutocompleteInput
                      value={newLoad.pickup_street_address || ""}
                      onChange={(e) => {
                        const val = e.target.value;
                        setNewLoad((s) => ({ ...s, pickup_street_address: val }));
                      }}
                      onSelectAddress={addr => {
                        setNewLoad(s => ({
                          ...s,
                          pickup_location_name: addr.name || s.pickup_location_name || "",
                          pickup_street_address: addr.address || "",
                          pickup_city: addr.city || s.pickup_city || ""
                        }));
                        autoCalculateNewLoadMiles(
                          combineAddress(addr.address, addr.city),
                          combineAddress(newLoad.delivery_street_address || getStreetAddress(newLoad.delivery_address), newLoad.delivery_city)
                        );
                      }}
                      onBlur={(e) => autoCalculateNewLoadMiles(
                        combineAddress(e.target.value, newLoad.pickup_city),
                        combineAddress(newLoad.delivery_street_address || getStreetAddress(newLoad.delivery_address), newLoad.delivery_city)
                      )}
                      placeholder="Street address (e.g. 123 Main St)"
                    />
                  </label>

                  <label style={{ display: "flex", flexDirection: "column", gap: "0.25rem", fontSize: "0.78rem", fontWeight: 700, color: "#475569" }}>
                    <span>City, State <span style={{ color: "#ef4444" }}>*</span></span>
                    <input
                      type="text"
                      value={newLoad.pickup_city || ""}
                      onChange={(e) => setNewLoad((s) => ({ ...s, pickup_city: e.target.value }))}
                      onBlur={(e) => autoCalculateNewLoadMiles(
                        combineAddress(newLoad.pickup_street_address, e.target.value),
                        combineAddress(newLoad.delivery_street_address || getStreetAddress(newLoad.delivery_address), newLoad.delivery_city)
                      )}
                      placeholder="City, State (e.g. Brantford, ON)"
                      required
                      style={{ width: "100%", padding: "0.45rem 0.6rem", border: "1px solid #cbd5e1", borderRadius: "6px", fontSize: "0.82rem", background: "#fff", minHeight: "36px", boxSizing: "border-box" }}
                    />
                  </label>

                  <label style={{ display: "flex", flexDirection: "column", gap: "0.25rem", fontSize: "0.78rem", fontWeight: 700, color: "#475569" }}>
                    Reference No.
                    <input
                      type="text"
                      value={newLoad.pars_paps || ""}
                      onChange={(e) => setNewLoad((s) => ({ ...s, pars_paps: e.target.value }))}
                      placeholder="Ref No"
                      style={{ width: "100%", padding: "0.45rem 0.6rem", border: "1px solid #cbd5e1", borderRadius: "6px", fontSize: "0.82rem", background: "#fff", minHeight: "36px", boxSizing: "border-box" }}
                    />
                  </label>

                  <div style={{ display: "flex", flexDirection: "column", gap: "0.85rem" }}>
                    <label style={{ display: "flex", flexDirection: "column", gap: "0.25rem", fontSize: "0.78rem", fontWeight: 700, color: "#475569" }}>
                      <span>Pickup Start <span style={{ color: "#ef4444" }}>*</span></span>
                      <DateTime30Field
                        value={newLoad.pickup_datetime}
                        onChange={(next) => setNewLoad((s) => ({ ...s, pickup_datetime: next }))}
                        required
                      />
                    </label>
                    <label style={{ display: "flex", flexDirection: "column", gap: "0.25rem", fontSize: "0.78rem", fontWeight: 700, color: "#475569" }}>
                      Pickup End
                      <DateTime30Field
                        value={newLoad.pickup_window_end}
                        onChange={(next) => setNewLoad((s) => ({ ...s, pickup_window_end: next }))}
                      />
                    </label>
                  </div>

                  <div style={{ display: "flex", flexDirection: "column", gap: "0.35rem" }}>
                    <span style={{ fontSize: "0.78rem", fontWeight: 700, color: "#475569" }}>Appointment</span>
                    <div style={{ display: "flex", gap: "0.5rem" }}>
                      <button
                        type="button"
                        onClick={() => setNewLoad(s => ({ ...s, is_appointment_pickup: true }))}
                        style={{
                          flex: 1,
                          padding: "0.45rem",
                          borderRadius: "6px",
                          border: "1px solid #cbd5e1",
                          background: newLoad.is_appointment_pickup ? "#d1fae5" : "#fff",
                          color: newLoad.is_appointment_pickup ? "#047857" : "#475569",
                          fontWeight: 700,
                          cursor: "pointer",
                          fontSize: "0.8rem",
                          transition: "all 0.15s ease"
                        }}
                      >
                        Yes
                      </button>
                      <button
                        type="button"
                        onClick={() => setNewLoad(s => ({ ...s, is_appointment_pickup: false }))}
                        style={{
                          flex: 1,
                          padding: "0.45rem",
                          borderRadius: "6px",
                          border: "1px solid #cbd5e1",
                          background: !newLoad.is_appointment_pickup ? "#f3f4f6" : "#fff",
                          color: !newLoad.is_appointment_pickup ? "#4b5563" : "#475569",
                          fontWeight: 700,
                          cursor: "pointer",
                          fontSize: "0.8rem",
                          transition: "all 0.15s ease"
                        }}
                      >
                        No
                      </button>
                    </div>
                  </div>

                  <label style={{ display: "flex", flexDirection: "column", gap: "0.25rem", fontSize: "0.78rem", fontWeight: 700, color: "#475569" }}>
                    Note
                    <textarea
                      rows={3}
                      value={newLoad.pickup_note || ""}
                      onChange={(e) => setNewLoad(s => ({ ...s, pickup_note: e.target.value }))}
                      placeholder="Pickup notes..."
                      style={{ width: "100%", padding: "0.45rem 0.6rem", border: "1px solid #cbd5e1", borderRadius: "6px", fontSize: "0.82rem", background: "#fff", minHeight: "68px", boxSizing: "border-box", fontFamily: "inherit" }}
                    />
                  </label>
                </div>

                {/* DELIVERY CARD */}
                <div
                  style={{
                    border: "1px solid var(--line, #e2e8f0)",
                    borderRadius: "8px",
                    padding: "1.25rem",
                    background: "#fff",
                    boxShadow: "0 1px 3px rgba(0,0,0,0.04)",
                    display: "flex",
                    flexDirection: "column",
                    gap: "0.85rem"
                  }}
                >
                  <h4 style={{ margin: 0, paddingBottom: "0.5rem", borderBottom: "1px solid #e2e8f0", color: "#b91c1c", fontSize: "0.82rem", fontWeight: 800, textTransform: "uppercase", letterSpacing: "0.04em" }}>
                    🔴 DELIVERY
                  </h4>
                  
                  <label style={{ display: "flex", flexDirection: "column", gap: "0.25rem", fontSize: "0.78rem", fontWeight: 700, color: "#475569" }}>
                    Location Name
                    <input
                      type="text"
                      value={newLoad.delivery_location_name || ""}
                      onChange={(e) => setNewLoad((s) => ({ ...s, delivery_location_name: e.target.value }))}
                      placeholder="Location name (e.g. Walmart DC)"
                      style={{ width: "100%", padding: "0.45rem 0.6rem", border: "1px solid #cbd5e1", borderRadius: "6px", fontSize: "0.82rem", background: "#fff", minHeight: "36px", boxSizing: "border-box" }}
                    />
                  </label>

                  <label style={{ display: "flex", flexDirection: "column", gap: "0.25rem", fontSize: "0.78rem", fontWeight: 700, color: "#475569" }}>
                    Street Address
                    <AddressAutocompleteInput
                      value={newLoad.delivery_street_address || ""}
                      onChange={(e) => {
                        const val = e.target.value;
                        setNewLoad((s) => ({ ...s, delivery_street_address: val }));
                      }}
                      onSelectAddress={addr => {
                        setNewLoad(s => ({
                          ...s,
                          delivery_location_name: addr.name || s.delivery_location_name || "",
                          delivery_street_address: addr.address || "",
                          delivery_city: addr.city || s.delivery_city || ""
                        }));
                        autoCalculateNewLoadMiles(
                          combineAddress(newLoad.pickup_street_address || getStreetAddress(newLoad.pickup_address), newLoad.pickup_city),
                          combineAddress(addr.address, addr.city)
                        );
                      }}
                      onBlur={(e) => autoCalculateNewLoadMiles(
                        combineAddress(newLoad.pickup_street_address || getStreetAddress(newLoad.pickup_address), newLoad.pickup_city),
                        combineAddress(e.target.value, newLoad.delivery_city)
                      )}
                      placeholder="Street address (e.g. 123 Main St)"
                    />
                  </label>

                  <label style={{ display: "flex", flexDirection: "column", gap: "0.25rem", fontSize: "0.78rem", fontWeight: 700, color: "#475569" }}>
                    <span>City, State <span style={{ color: "#ef4444" }}>*</span></span>
                    <input
                      type="text"
                      value={newLoad.delivery_city || ""}
                      onChange={(e) => setNewLoad((s) => ({ ...s, delivery_city: e.target.value }))}
                      onBlur={(e) => autoCalculateNewLoadMiles(
                        combineAddress(newLoad.pickup_street_address || getStreetAddress(newLoad.pickup_address), newLoad.pickup_city),
                        combineAddress(newLoad.delivery_street_address, e.target.value)
                      )}
                      placeholder="City, State (e.g. Brantford, ON)"
                      required
                      style={{ width: "100%", padding: "0.45rem 0.6rem", border: "1px solid #cbd5e1", borderRadius: "6px", fontSize: "0.82rem", background: "#fff", minHeight: "36px", boxSizing: "border-box" }}
                    />
                  </label>

                  <label style={{ display: "flex", flexDirection: "column", gap: "0.25rem", fontSize: "0.78rem", fontWeight: 700, color: "#475569" }}>
                    Reference No.
                    <input
                      type="text"
                      value={newLoad.customs_broker || ""}
                      onChange={(e) => setNewLoad((s) => ({ ...s, customs_broker: e.target.value }))}
                      placeholder="Ref No"
                      style={{ width: "100%", padding: "0.45rem 0.6rem", border: "1px solid #cbd5e1", borderRadius: "6px", fontSize: "0.82rem", background: "#fff", minHeight: "36px", boxSizing: "border-box" }}
                    />
                  </label>

                  <div style={{ display: "flex", flexDirection: "column", gap: "0.85rem" }}>
                    <label style={{ display: "flex", flexDirection: "column", gap: "0.25rem", fontSize: "0.78rem", fontWeight: 700, color: "#475569" }}>
                      <span>Delivery Start <span style={{ color: "#ef4444" }}>*</span></span>
                      <DateTime30Field
                        value={newLoad.delivery_datetime}
                        onChange={(next) => setNewLoad((s) => ({ ...s, delivery_datetime: next }))}
                        required
                      />
                    </label>
                    <label style={{ display: "flex", flexDirection: "column", gap: "0.25rem", fontSize: "0.78rem", fontWeight: 700, color: "#475569" }}>
                      Delivery End
                      <DateTime30Field
                        value={newLoad.delivery_window_end}
                        onChange={(next) => setNewLoad((s) => ({ ...s, delivery_window_end: next }))}
                      />
                    </label>
                  </div>

                  <div style={{ display: "flex", flexDirection: "column", gap: "0.35rem" }}>
                    <span style={{ fontSize: "0.78rem", fontWeight: 700, color: "#475569" }}>Appointment</span>
                    <div style={{ display: "flex", gap: "0.5rem" }}>
                      <button
                        type="button"
                        onClick={() => setNewLoad(s => ({ ...s, is_appointment_delivery: true }))}
                        style={{
                          flex: 1,
                          padding: "0.45rem",
                          borderRadius: "6px",
                          border: "1px solid #cbd5e1",
                          background: newLoad.is_appointment_delivery ? "#fee2e2" : "#fff",
                          color: newLoad.is_appointment_delivery ? "#b91c1c" : "#475569",
                          fontWeight: 700,
                          cursor: "pointer",
                          fontSize: "0.8rem",
                          transition: "all 0.15s ease"
                        }}
                      >
                        Yes
                      </button>
                      <button
                        type="button"
                        onClick={() => setNewLoad(s => ({ ...s, is_appointment_delivery: false }))}
                        style={{
                          flex: 1,
                          padding: "0.45rem",
                          borderRadius: "6px",
                          border: "1px solid #cbd5e1",
                          background: !newLoad.is_appointment_delivery ? "#f3f4f6" : "#fff",
                          color: !newLoad.is_appointment_delivery ? "#4b5563" : "#475569",
                          fontWeight: 700,
                          cursor: "pointer",
                          fontSize: "0.8rem",
                          transition: "all 0.15s ease"
                        }}
                      >
                        No
                      </button>
                    </div>
                  </div>

                  <label style={{ display: "flex", flexDirection: "column", gap: "0.25rem", fontSize: "0.78rem", fontWeight: 700, color: "#475569" }}>
                    Note
                    <textarea
                      rows={3}
                      value={newLoad.delivery_note || ""}
                      onChange={(e) => setNewLoad(s => ({ ...s, delivery_note: e.target.value }))}
                      placeholder="Delivery notes..."
                      style={{ width: "100%", padding: "0.45rem 0.6rem", border: "1px solid #cbd5e1", borderRadius: "6px", fontSize: "0.82rem", background: "#fff", minHeight: "68px", boxSizing: "border-box", fontFamily: "inherit" }}
                    />
                  </label>
                </div>
              </div>

              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "1.5rem" }}>
                {/* SECTION 3: DISTANCE & ADDITIONAL INFO */}
                <div
                style={{
                  border: "1px solid var(--line, #e2e8f0)",
                  borderRadius: "8px",
                  padding: "1.25rem",
                  background: "#f8fafc",
                  display: "flex",
                  flexDirection: "column",
                  gap: "0.85rem"
                }}
              >
                <div style={{ display: "flex", flexWrap: "wrap", justifyContent: "space-between", alignItems: "center", gap: "1rem" }}>
                  
                  {/* Distance Calculator & Empty Miles */}
                  <div style={{ display: "flex", flexWrap: "wrap", gap: "1rem", alignItems: "flex-end" }}>
                    <label style={{ display: "flex", flexDirection: "column", gap: "0.25rem", fontSize: "0.78rem", fontWeight: 700, color: "#475569" }}>
                      Distance / Loaded Miles
                      <div style={{ display: "flex", gap: "0.5rem" }}>
                        <input
                          type="number"
                          step="0.01"
                          min="0"
                          value={newLoad.miles}
                          onChange={(e) => setNewLoad((s) => ({ ...s, miles: e.target.value }))}
                          style={{ width: "120px", padding: "0.45rem 0.6rem", border: "1px solid #cbd5e1", borderRadius: "6px", fontSize: "0.82rem", background: "#fff", minHeight: "36px", boxSizing: "border-box" }}
                        />
                        <button
                          type="button"
                          className="btn-secondary"
                          style={{ minHeight: "36px", padding: "0.45rem 1rem", fontSize: "0.82rem", cursor: "pointer", fontWeight: 600 }}
                          onClick={handleCalculateNewLoadMiles}
                          disabled={isCalculatingMiles || !newLoad.pickup_address || !newLoad.delivery_address}
                        >
                          {isCalculatingMiles ? "Calculating..." : "Calculate"}
                        </button>
                      </div>
                    </label>

                    <label style={{ display: "flex", flexDirection: "column", gap: "0.25rem", fontSize: "0.78rem", fontWeight: 700, color: "#475569" }}>
                      Empty Miles (Deadhead)
                      <input
                        type="number"
                        step="0.01"
                        min="0"
                        placeholder="0"
                        value={newLoad.empty_miles}
                        onChange={(e) => setNewLoad((s) => ({ ...s, empty_miles: e.target.value }))}
                        style={{ width: "120px", padding: "0.45rem 0.6rem", border: "1px solid #cbd5e1", borderRadius: "6px", fontSize: "0.82rem", background: "#fff", minHeight: "36px", boxSizing: "border-box" }}
                      />
                    </label>

                    {Number(newLoad.rate) > 0 && (Number(newLoad.miles) > 0 || Number(newLoad.empty_miles) > 0) && (() => {
                      const loaded = Number(newLoad.miles) || 0;
                      const empty = Number(newLoad.empty_miles) || 0;
                      const total = loaded + empty;
                      const rate = Number(newLoad.rate) || 0;
                      const loadedRpm = loaded > 0 ? (rate / loaded).toFixed(2) : null;
                      const allInRpm = total > 0 ? (rate / total).toFixed(2) : null;
                      const curr = newLoad.currency === "CAD" ? "CAD " : "$";
                      return (
                        <div style={{ display: "flex", gap: "0.75rem", background: "#e0f2fe", padding: "0.45rem 0.75rem", borderRadius: "6px", fontSize: "0.82rem", color: "#0369a1", fontWeight: 600, alignItems: "center", minHeight: "36px", boxSizing: "border-box" }}>
                          {loadedRpm && <span>Loaded RPM: <strong>{curr}{loadedRpm}/mi</strong></span>}
                          {empty > 0 && allInRpm && <span>True All-In RPM: <strong>{curr}{allInRpm}/mi</strong> ({total.toLocaleString()} total mi)</span>}
                        </div>
                      );
                    })()}
                  </div>

                  {/* Compliance Checkboxes */}
                  <div style={{ display: "flex", flexWrap: "wrap", gap: "1.25rem", alignItems: "center", paddingTop: "0.85rem" }}>
                    <label style={{ display: "flex", alignItems: "center", gap: "0.45rem", fontSize: "0.82rem", fontWeight: 600, color: "#334155", cursor: "pointer" }}>
                      <input
                        type="checkbox"
                        checked={!!newLoad.is_csa}
                        onChange={(e) => setNewLoad((s) => ({ ...s, is_csa: e.target.checked }))}
                        style={{ width: "16px", height: "16px", cursor: "pointer" }}
                      />
                      CSA
                    </label>

                    <label style={{ display: "flex", alignItems: "center", gap: "0.45rem", fontSize: "0.82rem", fontWeight: 600, color: "#334155", cursor: "pointer" }}>
                      <input
                        type="checkbox"
                        checked={!!newLoad.is_ctpat}
                        onChange={(e) => setNewLoad((s) => ({ ...s, is_ctpat: e.target.checked }))}
                        style={{ width: "16px", height: "16px", cursor: "pointer" }}
                      />
                      CTPAT
                    </label>

                    <label style={{ display: "flex", alignItems: "center", gap: "0.45rem", fontSize: "0.82rem", fontWeight: 600, color: "#334155", cursor: "pointer" }}>
                      <input
                        type="checkbox"
                        checked={!!newLoad.is_pip}
                        onChange={(e) => setNewLoad((s) => ({ ...s, is_pip: e.target.checked }))}
                        style={{ width: "16px", height: "16px", cursor: "pointer" }}
                      />
                      PIP
                    </label>

                    <label style={{ display: "flex", alignItems: "center", gap: "0.45rem", fontSize: "0.82rem", fontWeight: 600, color: "#334155", cursor: "pointer" }}>
                      <input
                        type="checkbox"
                        checked={!!newLoad.is_hazmat}
                        onChange={(e) => setNewLoad((s) => ({ ...s, is_hazmat: e.target.checked }))}
                        style={{ width: "16px", height: "16px", cursor: "pointer" }}
                      />
                      HAZMAT ☣️
                    </label>

                    <label style={{ display: "flex", alignItems: "center", gap: "0.45rem", fontSize: "0.82rem", fontWeight: 600, color: "#334155", cursor: "pointer" }}>
                      <input
                        type="checkbox"
                        checked={!!newLoad.is_tarp}
                        onChange={(e) => setNewLoad((s) => ({ ...s, is_tarp: e.target.checked }))}
                        style={{ width: "16px", height: "16px", cursor: "pointer" }}
                      />
                      TARP 🎪
                    </label>

                    <label style={{ display: "flex", alignItems: "center", gap: "0.45rem", fontSize: "0.82rem", fontWeight: 600, color: "#334155", cursor: "pointer" }}>
                      <input
                        type="checkbox"
                        checked={!!newLoad.is_over_dimension}
                        onChange={(e) => setNewLoad((s) => ({ ...s, is_over_dimension: e.target.checked }))}
                        style={{ width: "16px", height: "16px", cursor: "pointer" }}
                      />
                      Over Dimension 📐
                    </label>
                  </div>
                </div>
              </div>

              {/* SECTION 4: REVENUE & TOTALS */}
              <div
                style={{
                  border: "1px solid #bbf7d0",
                  borderRadius: "8px",
                  padding: "1.25rem 1.5rem",
                  background: "#f0fdf4",
                  display: "flex",
                  flexDirection: "column",
                  gap: "1rem",
                  boxShadow: "0 1px 3px rgba(0,0,0,0.02)"
                }}
              >
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                  <div style={{ display: "flex", gap: "1rem", alignItems: "center" }}>
                    <label style={{ display: "flex", flexDirection: "column", gap: "0.25rem", fontSize: "0.78rem", fontWeight: 700, color: "#166534" }}>
                      <span>Currency <span style={{ color: "#ef4444" }}>*</span></span>
                      <select
                        value={newLoad.currency}
                        onChange={(e) => setNewLoad((s) => ({ ...s, currency: e.target.value }))}
                        style={{ width: "88px", padding: "0.45rem 0.6rem", border: "1px solid #86efac", borderRadius: "6px", fontSize: "0.82rem", background: "#fff", minHeight: "36px" }}
                      >
                        {currencies.map((currency) => (
                          <option key={currency} value={currency}>
                            {currency}
                          </option>
                        ))}
                      </select>
                    </label>

                    <label style={{ display: "flex", flexDirection: "column", gap: "0.25rem", fontSize: "0.78rem", fontWeight: 700, color: "#166534" }}>
                      <span>Freight Charge <span style={{ color: "#ef4444" }}>*</span></span>
                      <input
                        type="number"
                        step="0.01"
                        min="0"
                        value={newLoad.rate}
                        onChange={(e) => setNewLoad((s) => ({ ...s, rate: e.target.value }))}
                        required
                        style={{ width: "180px", padding: "0.45rem 0.6rem", border: "1px solid #86efac", borderRadius: "6px", fontSize: "0.82rem", background: "#fff", minHeight: "36px", boxSizing: "border-box" }}
                        placeholder="Freight rate amount"
                      />
                    </label>
                  </div>

                  <div style={{ textAlign: "right" }}>
                    <span style={{ fontSize: "0.75rem", color: "#166534", fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.05em" }}>
                      Gross Total ({newLoad.currency})
                    </span>
                    <div style={{ fontSize: "1.85rem", fontWeight: 800, color: "#14532d", marginTop: "0.15rem" }}>
                      {newLoad.currency === "CAD" ? "C$" : "$"}{(() => {
                        const base = Number(newLoad.rate || 0);
                        const extra = (newLoad.other_charges || []).reduce((sum, c) => sum + Number(c.amount || 0), 0);
                        return (base + extra).toLocaleString(undefined, { minimumFractionDigits: 2 });
                      })()}
                    </div>
                  </div>
                </div>

                {/* Additional Other Charges */}
                <div style={{ borderTop: "1px dashed #86efac", paddingTop: "0.75rem" }}>
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "0.5rem" }}>
                    <span style={{ fontSize: "0.78rem", fontWeight: 700, color: "#166534" }}>Other Charges</span>
                    <button
                      type="button"
                      onClick={() => setNewLoad(s => ({
                        ...s,
                        other_charges: [...(s.other_charges || []), { type: "Fuel Surcharge", amount: "" }]
                      }))}
                      style={{
                        background: "transparent",
                        color: "#166534",
                        border: "1px dashed #86efac",
                        borderRadius: "4px",
                        padding: "0.25rem 0.6rem",
                        fontSize: "0.75rem",
                        cursor: "pointer",
                        fontWeight: 600
                      }}
                    >
                      ➕ Other Charge
                    </button>
                  </div>

                  {newLoad.other_charges && newLoad.other_charges.length > 0 ? (
                    <div style={{ display: "flex", flexDirection: "column", gap: "0.5rem" }}>
                      {newLoad.other_charges.map((charge, idx) => (
                        <div key={idx} style={{ display: "flex", gap: "0.5rem", alignItems: "center" }}>
                          <select
                            value={charge.type}
                            onChange={(e) => {
                              const list = [...newLoad.other_charges];
                              list[idx].type = e.target.value;
                              setNewLoad(s => ({ ...s, other_charges: list }));
                            }}
                            style={{ padding: "0.3rem 0.5rem", border: "1px solid #86efac", borderRadius: "6px", fontSize: "0.78rem", minHeight: "30px", background: "#fff" }}
                          >
                            <option value="Fuel Surcharge">Fuel Surcharge</option>
                            <option value="Detention">Detention</option>
                            <option value="Layover">Layover</option>
                            <option value="Lumper">Lumper</option>
                            <option value="Tolls">Tolls</option>
                            <option value="Other">Other</option>
                          </select>
                          <input
                            type="number"
                            step="0.01"
                            value={charge.amount}
                            onChange={(e) => {
                              const list = [...newLoad.other_charges];
                              list[idx].amount = e.target.value;
                              setNewLoad(s => ({ ...s, other_charges: list }));
                            }}
                            placeholder="Amount"
                            style={{ width: "100px", padding: "0.3rem 0.5rem", border: "1px solid #86efac", borderRadius: "6px", fontSize: "0.78rem", minHeight: "30px", boxSizing: "border-box" }}
                          />
                          <button
                            type="button"
                            onClick={() => {
                              const list = newLoad.other_charges.filter((_, i) => i !== idx);
                              setNewLoad(s => ({ ...s, other_charges: list }));
                            }}
                            style={{ background: "transparent", border: "none", color: "#ef4444", cursor: "pointer", fontSize: "1.1rem" }}
                          >
                            ✕
                          </button>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <div style={{ fontSize: "0.75rem", color: "#66a37e", fontStyle: "italic" }}>
                      No other charges added. Click "+ Other Charge" to add layovers, detention, tolls, etc.
                    </div>
                  )}
                </div>
              </div>
            </div>

              {/* ACTION BUTTONS */}
              <div
                style={{
                  display: "flex",
                  gap: "0.75rem",
                  justifyContent: "flex-end",
                  paddingTop: "1.25rem",
                  borderTop: "1px solid var(--line, #e2e8f0)",
                  marginTop: "auto"
                }}
              >
                {editingLoadId && newLoad.tracking_token && (
                  <button
                    type="button"
                    onClick={handleCopyTrackingLink}
                    className="btn-secondary"
                    style={{
                      marginRight: "auto",
                      borderColor: "var(--clr-primary, #6366f1)",
                      color: "var(--clr-primary, #6366f1)",
                      display: "flex",
                      alignItems: "center",
                      gap: "0.4rem",
                      padding: "0.55rem 1.25rem",
                      fontSize: "0.88rem",
                      fontWeight: 600
                    }}
                  >
                    <Icon name="tracking" />
                    <span>Copy Tracking Link</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    resetNewLoad();
                    setShowLoadFormModal(false);
                  }}
                  className="btn-secondary"
                  style={{ padding: "0.55rem 1.25rem", fontSize: "0.88rem", fontWeight: 600 }}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  style={{
                    background: "linear-gradient(180deg, #10b981 0%, #059669 100%)",
                    color: "#fff",
                    border: "none",
                    borderRadius: "6px",
                    padding: "0.55rem 1.5rem",
                    fontSize: "0.88rem",
                    fontWeight: 700,
                    cursor: "pointer",
                    boxShadow: "0 1px 2px rgba(0,0,0,0.05)"
                  }}
                >
                  {editingLoadId ? "Update Load" : "Save Load"}
                </button>
              </div>
            </form>
          </aside>
        </div>
      )}

      {showQuickCustomerModal && (
        <div 
          className="load-drawer-backdrop" 
          onClick={() => setShowQuickCustomerModal(false)}
          style={{ zIndex: 1100 }}
        >
          <aside 
            className="load-drawer floating-drawer" 
            onClick={(e) => e.stopPropagation()} 
            style={{ width: "min(400px, 96%)", borderRadius: "12px", margin: "10vh auto", zIndex: 1200, padding: "1.5rem", background: "#fff" }}
          >
            <div className="load-drawer-header" style={{ marginBottom: "1rem" }}>
              <h3 style={{ margin: 0, color: "#1e293b" }}>Add New Customer</h3>
              <button 
                type="button" 
                onClick={() => setShowQuickCustomerModal(false)}
                style={{ background: "none", border: "none", cursor: "pointer", fontSize: "1rem", color: "#64748b" }}
              >
                ✕
              </button>
            </div>
            <form 
              onSubmit={handleAddQuickCustomer} 
              style={{ display: "flex", flexDirection: "column", gap: "1rem" }}
            >
              <label style={{ display: "flex", flexDirection: "column", gap: "0.25rem", fontSize: "0.78rem", fontWeight: 700, color: "#475569" }}>
                <span>Customer Name <span style={{ color: "#ef4444" }}>*</span></span>
                <input 
                  type="text" 
                  value={quickCustomerName} 
                  onChange={(e) => setQuickCustomerName(e.target.value)} 
                  placeholder="e.g. Acme Corp" 
                  required 
                  style={{ padding: "0.45rem 0.6rem", border: "1px solid #cbd5e1", borderRadius: "6px", fontSize: "0.82rem", background: "#fff", color: "#1e293b" }}
                />
              </label>
              
              <div style={{ display: "flex", gap: "0.5rem", justifyContent: "flex-end", marginTop: "0.5rem" }}>
                <button 
                  type="button" 
                  onClick={() => setShowQuickCustomerModal(false)}
                  style={{ padding: "0.45rem 1rem", border: "1px solid #cbd5e1", borderRadius: "6px", cursor: "pointer", fontSize: "0.82rem", background: "#f8fafc", color: "#475569" }}
                >
                  Cancel
                </button>
                <button 
                  type="submit"
                  style={{ padding: "0.45rem 1rem", border: "none", borderRadius: "6px", cursor: "pointer", fontSize: "0.82rem", background: "linear-gradient(180deg, #10b981 0%, #059669 100%)", color: "#fff", fontWeight: 600 }}
                >
                  Add Customer
                </button>
              </div>
            </form>
          </aside>
        </div>
      )}
    </div>
  );
}

export default function App() {
  return (
    <AppProvider>
      <AppContent />
    </AppProvider>
  );
}

export function AddressAutocompleteInput({ value, onChange, onSelectAddress, disabled, placeholder, required }) {
  const { frequentAddresses, saveFrequentAddress, showToast, apiRequest, token } = useAppContext();
  const [showSuggestions, setShowSuggestions] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [apiSuggestions, setApiSuggestions] = useState([]);
  const [isLoadingApi, setIsLoadingApi] = useState(false);
  const containerRef = useRef(null);

  useEffect(() => {
    function handleClickOutside(e) {
      if (containerRef.current && !containerRef.current.contains(e.target)) {
        setShowSuggestions(false);
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  // Fetch live autocomplete suggestions from LocationIQ via secure backend proxy with 350ms debounce
  useEffect(() => {
    if (!value || value.trim().length < 3) {
      setApiSuggestions([]);
      return;
    }

    // Skip calling API if value matches a currently selected suggestion
    const isSelected = (frequentAddresses || []).some(
      addr => `${addr.name || ""} - ${addr.address || ""}`.toLowerCase().trim() === value.toLowerCase().trim() ||
              (addr.address || "").toLowerCase().trim() === value.toLowerCase().trim()
    );
    if (isSelected) return;

    const delayDebounce = setTimeout(async () => {
      setIsLoadingApi(true);
      try {
        const data = await apiRequest(`/trips/autocomplete?q=${encodeURIComponent(value.trim())}`, {}, token);
        setApiSuggestions(data || []);
      } catch (err) {
        console.warn("Autocomplete fetch failed:", err.message);
      } finally {
        setIsLoadingApi(false);
      }
    }, 350);

    return () => clearTimeout(delayDebounce);
  }, [value, frequentAddresses, token, apiRequest]);

  const suggestions = useMemo(() => {
    // 1. Get matching local frequent addresses
    let localMatches = [];
    if (value && value.trim().length >= 2) {
      const val = value.toLowerCase();
      localMatches = (frequentAddresses || []).filter(
        addr =>
          (addr.name && addr.name.toLowerCase().includes(val)) ||
          (addr.address && addr.address.toLowerCase().includes(val))
      ).map(addr => ({
        ...addr,
        isLocal: true
      }));
    }

    // 2. Map API suggestions
    const apiMatches = apiSuggestions.map(addr => ({
      ...addr,
      isLocal: false
    }));

    return [...localMatches, ...apiMatches];
  }, [frequentAddresses, value, apiSuggestions]);

  const handleSave = async (e) => {
    e.stopPropagation();
    const name = window.prompt("Enter a friendly name for this frequent address (e.g. Chicago Yard):");
    if (!name || !name.trim()) return;

    const city = window.prompt("Enter the City, State for this location (e.g. Chicago, IL):", "");
    if (!city || !city.trim()) return;

    setIsSaving(true);
    try {
      await saveFrequentAddress(name.trim(), value, city.trim());
      showToast(`Location "${name}" saved to Address Book!`);
    } catch (err) {
      showToast("Failed to save address: " + err.message);
    } finally {
      setIsSaving(false);
    }
  };

  const isAlreadySaved = useMemo(() => {
    const valTrim = (value || "").toLowerCase().trim();
    return (frequentAddresses || []).some(
      addr => {
        const rawAddr = (addr.address || "").toLowerCase().trim();
        const combined = `${addr.name || ""} - ${addr.address || ""}`.toLowerCase().trim();
        return rawAddr === valTrim || combined === valTrim;
      }
    );
  }, [frequentAddresses, value]);

  return (
    <div ref={containerRef} style={{ position: "relative", display: "flex", alignItems: "center", width: "100%" }}>
      <input
        type="text"
        value={value || ""}
        onChange={onChange}
        disabled={disabled}
        placeholder={placeholder}
        required={required}
        onFocus={() => setShowSuggestions(true)}
        style={{ width: "100%", paddingRight: (!disabled && value && !isAlreadySaved) ? "2.5rem" : "0.5rem" }}
      />
      {isLoadingApi && (
        <span className="inline-spinner" style={{ position: "absolute", right: (!disabled && value && !isAlreadySaved) ? "2.2rem" : "10px", width: "14px", height: "14px" }} />
      )}
      {!disabled && value && value.trim().length > 2 && !isAlreadySaved && (
        <button
          type="button"
          onClick={handleSave}
          title="Save to Frequent Addresses"
          disabled={isSaving}
          style={{
            position: "absolute",
            right: "8px",
            background: "none",
            border: "none",
            cursor: "pointer",
            fontSize: "1.1rem",
            padding: 0,
            display: "flex",
            alignItems: "center",
            color: "var(--primary-color, #3b82f6)"
          }}
        >
          {isSaving ? "⏳" : "💾"}
        </button>
      )}
      {showSuggestions && suggestions.length > 0 && (
        <ul
          style={{
            position: "absolute",
            top: "100%",
            left: 0,
            right: 0,
            background: "var(--bg)",
            border: "1px solid var(--line)",
            borderRadius: "6px",
            boxShadow: "0 10px 15px -3px rgba(0,0,0,0.2)",
            maxHeight: "220px",
            overflowY: "auto",
            zIndex: 110,
            margin: "4px 0 0 0",
            padding: "0.25rem 0",
            listStyle: "none"
          }}
        >
          {suggestions.map((addr, idx) => (
            <li
              key={addr.id || idx}
              onClick={() => {
                let selectedAddress = addr.address;
                if (addr.isLocal) {
                  selectedAddress = addr.name ? `${addr.name} - ${addr.address}` : addr.address;
                }
                onSelectAddress({
                  ...addr,
                  address: selectedAddress
                });
                setShowSuggestions(false);
              }}
              onMouseEnter={e => e.currentTarget.style.background = "var(--light-bg)"}
              onMouseLeave={e => e.currentTarget.style.background = "transparent"}
              style={{
                padding: "0.5rem 0.75rem",
                cursor: "pointer",
                borderBottom: "1px solid var(--border-color, #e2e8f0)",
                display: "flex",
                flexDirection: "column",
                gap: "2px",
                transition: "background 0.15s ease"
              }}
            >
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                <strong style={{ fontSize: "0.85rem", color: "var(--text)" }}>
                  {addr.isLocal ? `⭐ ${addr.name}` : `📍 ${addr.name || "Street Address"}`}
                </strong>
                {addr.isLocal && (
                  <span style={{ fontSize: "0.68rem", color: "var(--clr-primary)", fontWeight: 700, textTransform: "uppercase", background: "var(--clr-primary-soft)", padding: "0.1rem 0.35rem", borderRadius: "4px" }}>Saved</span>
                )}
              </div>
              <span style={{ fontSize: "0.78rem", color: "var(--text-muted, #718096)", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
                {addr.address} {addr.city ? `— ${addr.city}` : ""}
              </span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export function SplitTripModal({ load, legs, onClose, onSave, fleet }) {
  const { showToast } = useAppContext();
  const [localLegs, setLocalLegs] = useState(() => {
    if (legs && legs.length > 0) {
      return legs.filter(Boolean).map(l => ({
        ...l,
        pickup_datetime: safeDateTimeLocal(l.pickup_datetime),
        delivery_datetime: safeDateTimeLocal(l.delivery_datetime),
        driver_id: l.driver_id || "",
        truck_id: l.truck_id || "",
        trailer_id: l.trailer_id || "",
        miles: Number(l.miles) || 0,
        empty_miles: Number(l.empty_miles) || 0,
        driver_pay_rate: Number(l.driver_pay_rate) || 0,
        driver_pay_type: l.driver_pay_type || "Per Mile",
        driver_pay_override: l.driver_pay_override ?? null
      }));
    } else {
      return [
        {
          pickup_city: load.pickup_city || "",
          pickup_address: load.pickup_address || "",
          pickup_datetime: safeDateTimeLocal(load.pickup_datetime),
          delivery_city: "",
          delivery_address: "",
          delivery_datetime: "",
          miles: 0,
          empty_miles: 0,
          driver_id: "",
          truck_id: "",
          trailer_id: "",
          driver_pay_type: "Per Mile",
          driver_pay_rate: 0,
          driver_pay_override: null,
          status: "Pending"
        },
        {
          pickup_city: "",
          pickup_address: "",
          pickup_datetime: "",
          delivery_city: load.delivery_city || "",
          delivery_address: load.delivery_address || "",
          delivery_datetime: safeDateTimeLocal(load.delivery_datetime),
          miles: 0,
          empty_miles: 0,
          driver_id: "",
          truck_id: "",
          trailer_id: "",
          driver_pay_type: "Per Mile",
          driver_pay_rate: 0,
          driver_pay_override: null,
          status: "Pending"
        }
      ];
    }
  });
  const [isCalculating, setIsCalculating] = useState({});
  const [isCalculatingEmpty, setIsCalculatingEmpty] = useState({});

  const handleCalculateEmptyMiles = async (idx) => {
    const leg = localLegs[idx];
    if (!leg.pickup_city) return;
    const startLocation = window.prompt(`Calculate empty miles to pickup (${leg.pickup_city}) from:`, "Detroit, MI");
    if (!startLocation || !startLocation.trim()) return;

    setIsCalculatingEmpty(prev => ({ ...prev, [idx]: true }));
    try {
      const miles = await calculateOSRMiles(startLocation.trim(), leg.pickup_city);
      if (miles) {
        handleChangeLeg(idx, "empty_miles", miles);
      }
    } catch (err) {
      showToast("Empty Miles Calculate Failed: " + err.message);
    } finally {
      setIsCalculatingEmpty(prev => ({ ...prev, [idx]: false }));
    }
  };

  const handleAddLeg = () => {
    setLocalLegs(prev => {
      const copy = [...prev];
      const prevLeg = copy[copy.length - 2] || copy[0];
      copy.splice(copy.length - 1, 0, {
        pickup_city: prevLeg.delivery_city || "",
        pickup_address: prevLeg.delivery_address || "",
        pickup_datetime: prevLeg.delivery_datetime || "",
        delivery_city: "",
        delivery_address: "",
        delivery_datetime: "",
        miles: 0,
        empty_miles: 0,
        driver_id: "",
        truck_id: "",
        trailer_id: "",
        driver_pay_type: "Per Mile",
        driver_pay_rate: 0,
        driver_pay_override: null,
        status: "Pending"
      });
      return copy;
    });
  };

  const handleRemoveLeg = (idx) => {
    if (localLegs.length <= 2) return;
    setLocalLegs(prev => prev.filter((_, i) => i !== idx));
  };

  const handleChangeLeg = (idx, field, val) => {
    setLocalLegs(prev => {
      const copy = [...prev];
      copy[idx][field] = val;
      if (field === "delivery_city" && copy[idx + 1]) {
        copy[idx + 1].pickup_city = val;
      }
      if (field === "delivery_address" && copy[idx + 1]) {
        copy[idx + 1].pickup_address = val;
      }
      if (field === "delivery_datetime" && copy[idx + 1]) {
        copy[idx + 1].pickup_datetime = val;
      }
      return copy;
    });
  };

  const handleCalculateMiles = async (idx) => {
    const leg = localLegs[idx];
    if (!leg.pickup_city || !leg.delivery_city) return;
    setIsCalculating(prev => ({ ...prev, [idx]: true }));
    try {
      const pickupStr = combineAddress(leg.pickup_address, leg.pickup_city);
      const deliveryStr = combineAddress(leg.delivery_address, leg.delivery_city);
      const miles = await calculateOSRMiles(pickupStr, deliveryStr);
      if (miles) {
        handleChangeLeg(idx, "miles", miles);
      }
    } catch (err) {
      showToast("Leg Auto-Calculate Failed: " + err.message);
    } finally {
      setIsCalculating(prev => ({ ...prev, [idx]: false }));
    }
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    for (let i = 0; i < localLegs.length - 1; i++) {
      if (localLegs[i].delivery_city.trim().toLowerCase() !== localLegs[i + 1].pickup_city.trim().toLowerCase()) {
        showToast(`Relay Gap: Leg ${i + 1} destination (${localLegs[i].delivery_city}) does not match Leg ${i + 2} pickup (${localLegs[i + 1].pickup_city}).`);
        return;
      }
    }
    onSave(load.id, localLegs);
    onClose();
  };

  try {
    if (!fleet || !fleet.drivers || !fleet.trucks || !fleet.trailers) {
      return (
        <div style={{ position: "fixed", inset: 0, background: "rgba(15, 20, 40, 0.6)", backdropFilter: "blur(4px)", zIndex: 100, display: "flex", alignItems: "center", justifyContent: "center" }} onClick={onClose}>
          <div style={{ background: "var(--bg)", border: "1px solid var(--line)", padding: "2rem", color: "red", borderRadius: "8px" }} onClick={e => e.stopPropagation()}>
            <h3>Error: Fleet context is not fully loaded.</h3>
            <button type="button" onClick={onClose}>Close</button>
          </div>
        </div>
      );
    }

    return (
      <div style={{ position: "fixed", inset: 0, background: "rgba(15, 20, 40, 0.6)", backdropFilter: "blur(4px)", zIndex: 100, display: "flex", alignItems: "center", justifyContent: "center", padding: "1rem" }} onClick={onClose}>
        <div style={{ width: "min(1100px, 98%)", maxHeight: "90vh", background: "var(--bg)", border: "1px solid var(--line)", boxShadow: "0 20px 25px -5px rgba(0, 0, 0, 0.3)", overflowY: "auto", padding: "1.5rem", borderRadius: "12px" }} onClick={e => e.stopPropagation()}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", borderBottom: "1px solid var(--border-color)", paddingBottom: "1rem", marginBottom: "1rem" }}>
            <h3 style={{ margin: 0 }}>Split Load into Legs (Load {load.load_id})</h3>
            <button type="button" onClick={onClose}>Close</button>
          </div>
          <form onSubmit={handleSubmit} style={{ display: "flex", flexDirection: "column", gap: "1.5rem" }}>
            <div style={{ display: "flex", flexDirection: "column", gap: "1rem" }}>
              {localLegs.map((leg, idx) => (
                <div key={idx} style={{ border: "1px solid var(--border-color)", borderRadius: "8px", padding: "1rem", background: "var(--light-bg)" }}>
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "1rem" }}>
                    <h4 style={{ margin: 0 }}>Leg {idx + 1}</h4>
                    {localLegs.length > 2 && (
                      <button type="button" className="danger-button" onClick={() => handleRemoveLeg(idx)}>Remove Leg</button>
                    )}
                  </div>
                  <div className="form-grid" style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))", gap: "1rem" }}>
                    <label>
                      Pickup City
                      <input type="text" value={leg.pickup_city} onChange={e => handleChangeLeg(idx, "pickup_city", e.target.value)} disabled={idx > 0} required />
                    </label>
                    <label>
                      Pickup Address
                      <AddressAutocompleteInput
                        value={leg.pickup_address || ""}
                        onChange={e => handleChangeLeg(idx, "pickup_address", e.target.value)}
                        onSelectAddress={addr => {
                          handleChangeLeg(idx, "pickup_address", addr.address);
                          handleChangeLeg(idx, "pickup_city", addr.city);
                        }}
                        disabled={idx > 0}
                        placeholder="e.g. 123 Shipper Way"
                      />
                    </label>
                    <label>
                      Pickup Date/Time
                      <input type="datetime-local" value={leg.pickup_datetime} onChange={e => handleChangeLeg(idx, "pickup_datetime", e.target.value)} disabled={idx > 0} required />
                    </label>
                    
                    <label>
                      Delivery City
                      <input type="text" value={leg.delivery_city} onChange={e => handleChangeLeg(idx, "delivery_city", e.target.value)} required />
                    </label>
                    <label>
                      Delivery Address
                      <AddressAutocompleteInput
                        value={leg.delivery_address || ""}
                        onChange={e => handleChangeLeg(idx, "delivery_address", e.target.value)}
                        onSelectAddress={addr => {
                          handleChangeLeg(idx, "delivery_address", addr.address);
                          handleChangeLeg(idx, "delivery_city", addr.city);
                        }}
                        placeholder="e.g. Yard or Receiver"
                      />
                    </label>
                    <label>
                      Delivery Date/Time
                      <input type="datetime-local" value={leg.delivery_datetime} onChange={e => handleChangeLeg(idx, "delivery_datetime", e.target.value)} required />
                    </label>

                    <label>
                      Assign Driver
                      <select value={String(leg.driver_id ?? "")} onChange={e => handleChangeLeg(idx, "driver_id", e.target.value)}>
                        <option value="">Unassigned</option>
                        {(fleet.drivers || [])
                          .filter(d => (!["resigned", "left_company", "terminated"].includes(d.status) && !["resigned", "left_company", "terminated"].includes(d.effective_status)) || String(d.id) === String(leg.driver_id))
                          .map(d => {
                            const isInactive = ["resigned", "left_company", "terminated"].includes(d.status) || ["resigned", "left_company", "terminated"].includes(d.effective_status);
                            return (
                              <option key={d.id} value={String(d.id)}>
                                {d.full_name}{isInactive ? ` (${(d.status || d.effective_status).replace(/_/g, " ")})` : ""}
                              </option>
                            );
                          })}
                      </select>
                    </label>
                    <label>
                      Assign Truck
                      <select value={String(leg.truck_id ?? "")} onChange={e => handleChangeLeg(idx, "truck_id", e.target.value)}>
                        <option value="">Unassigned</option>
                        {(fleet.trucks || [])
                          .filter(t => (t.status !== "maintenance" && t.effective_status !== "maintenance") || String(t.id) === String(leg.truck_id))
                          .map(t => (
                            <option key={t.id} value={String(t.id)}>
                              {t.unit_number}{(t.status === "maintenance" || t.effective_status === "maintenance") ? " (In Maintenance)" : ""}
                            </option>
                          ))}
                      </select>
                    </label>
                    <label>
                      Assign Trailer
                      <select value={String(leg.trailer_id ?? "")} onChange={e => handleChangeLeg(idx, "trailer_id", e.target.value)}>
                        <option value="">Unassigned</option>
                        {(fleet.trailers || [])
                          .filter(tr => (tr.status !== "maintenance" && tr.effective_status !== "maintenance") || String(tr.id) === String(leg.trailer_id))
                          .map(tr => (
                            <option key={tr.id} value={String(tr.id)}>
                              {tr.trailer_number}{(tr.status === "maintenance" || tr.effective_status === "maintenance") ? " (In Maintenance)" : ""}
                            </option>
                          ))}
                      </select>
                    </label>

                    <label>
                      <div style={{ display: "flex", justifyContent: "space-between" }}>
                        <span>Loaded Miles</span>
                        <button type="button" className="text-button" style={{ padding: 0, fontSize: "0.8em" }} onClick={() => handleCalculateMiles(idx)} disabled={isCalculating[idx] || !leg.pickup_city || !leg.delivery_city}>
                          {isCalculating[idx] ? "Calculating..." : "📍 Auto-Calculate"}
                        </button>
                      </div>
                      <input type="number" value={leg.miles} onChange={e => handleChangeLeg(idx, "miles", e.target.value)} required />
                    </label>
                    <label>
                      <div style={{ display: "flex", justifyContent: "space-between" }}>
                        <span>Empty Miles</span>
                        <button type="button" className="text-button" style={{ padding: 0, fontSize: "0.8em" }} onClick={() => handleCalculateEmptyMiles(idx)} disabled={isCalculatingEmpty[idx] || !leg.pickup_city}>
                          {isCalculatingEmpty[idx] ? "Calculating..." : "📍 Auto-Calculate Empty"}
                        </button>
                      </div>
                      <input type="number" value={leg.empty_miles || 0} onChange={e => handleChangeLeg(idx, "empty_miles", e.target.value)} required />
                    </label>
                    <label>
                      Leg Status
                      <select value={leg.status} onChange={e => handleChangeLeg(idx, "status", e.target.value)}>
                        <option value="Pending">Pending</option>
                        <option value="Active">Active</option>
                        <option value="Completed">Completed</option>
                        <option value="Cancelled">Cancelled</option>
                      </select>
                    </label>
                  </div>
                </div>
              ))}
            </div>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <button type="button" onClick={handleAddLeg}>➕ Add Intermediate Stop / Relay</button>
              <div style={{ display: "flex", gap: "1rem" }}>
                <button type="button" onClick={onClose}>Cancel</button>
                <button type="submit" className="action-button">Save Split Legs</button>
              </div>
            </div>
          </form>
        </div>
      </div>
    );
  } catch (err) {
    return (
      <div className="load-drawer-backdrop" onClick={onClose}>
        <div className="load-drawer" style={{ background: "var(--panel-bg)", padding: "2rem", color: "red" }}>
          <h3>Failed to render Split Trip Modal</h3>
          <pre style={{ overflowX: "auto", whiteSpace: "pre-wrap" }}>{err.stack || err.message}</pre>
          <button type="button" onClick={onClose}>Close</button>
        </div>
      </div>
    );
  }
}

export function EditLegModal({ leg, onClose, onSave, fleet }) {
  const { showToast } = useAppContext();
  const [fields, setFields] = useState(() => {
    if (leg) {
      return {
        driver_id: leg.driver_id || "",
        truck_id: leg.truck_id || "",
        trailer_id: leg.trailer_id || "",
        pickup_city: leg.pickup_city || "",
        pickup_address: leg.pickup_address || "",
        pickup_datetime: safeDateTimeLocal(leg.pickup_datetime),
        delivery_city: leg.delivery_city || "",
        delivery_address: leg.delivery_address || "",
        delivery_datetime: safeDateTimeLocal(leg.delivery_datetime),
        miles: leg.miles || 0,
        empty_miles: leg.empty_miles || 0,
        driver_pay_type: leg.driver_pay_type || "Per Mile",
        driver_pay_rate: leg.driver_pay_rate || 0,
        driver_pay_override: leg.driver_pay_override || "",
        status: leg.status || "Pending"
      };
    }
    return {
      driver_id: "",
      truck_id: "",
      trailer_id: "",
      pickup_city: "",
      pickup_address: "",
      pickup_datetime: "",
      delivery_city: "",
      delivery_address: "",
      delivery_datetime: "",
      miles: 0,
      empty_miles: 0,
      driver_pay_type: "Per Mile",
      driver_pay_rate: 0,
      driver_pay_override: "",
      status: "Pending"
    };
  });
  const [isCalculating, setIsCalculating] = useState(false);
  const [isCalculatingEmpty, setIsCalculatingEmpty] = useState(false);

  const handleCalculateMiles = async () => {
    if (!fields.pickup_city || !fields.delivery_city) return;
    setIsCalculating(true);
    try {
      const pickupStr = combineAddress(fields.pickup_address, fields.pickup_city);
      const deliveryStr = combineAddress(fields.delivery_address, fields.delivery_city);
      const miles = await calculateOSRMiles(pickupStr, deliveryStr);
      if (miles) {
        setFields(prev => ({ ...prev, miles }));
      }
    } catch (err) {
      showToast("Leg Auto-Calculate Failed: " + err.message);
    } finally {
      setIsCalculating(false);
    }
  };

  const handleCalculateEmptyMiles = async () => {
    if (!fields.pickup_city) return;
    const startLocation = window.prompt(`Calculate empty miles to pickup (${fields.pickup_city}) from:`, "Detroit, MI");
    if (!startLocation || !startLocation.trim()) return;

    setIsCalculatingEmpty(true);
    try {
      const miles = await calculateOSRMiles(startLocation.trim(), fields.pickup_city);
      if (miles) {
        setFields(prev => ({ ...prev, empty_miles: miles }));
      }
    } catch (err) {
      showToast("Empty Miles Calculate Failed: " + err.message);
    } finally {
      setIsCalculatingEmpty(false);
    }
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    onSave(leg.id, fields);
    onClose();
  };

  return (
    <div style={{ position: "fixed", inset: 0, background: "rgba(15, 20, 40, 0.6)", backdropFilter: "blur(4px)", zIndex: 100, display: "flex", alignItems: "center", justifyContent: "center", padding: "1rem" }} onClick={onClose}>
      <div style={{ width: "min(600px, 96%)", background: "var(--bg)", border: "1px solid var(--line)", padding: "1.5rem", borderRadius: "12px" }} onClick={e => e.stopPropagation()}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", borderBottom: "1px solid var(--border-color)", paddingBottom: "1rem", marginBottom: "1rem" }}>
          <h3 style={{ margin: 0 }}>Edit Trip Leg</h3>
          <button type="button" onClick={onClose}>Close</button>
        </div>
        <form onSubmit={handleSubmit} className="form-grid">
          <label>
            Pickup City
            <input type="text" value={fields.pickup_city} onChange={e => setFields(prev => ({ ...prev, pickup_city: e.target.value }))} required />
          </label>
          <label>
            Pickup Address
            <AddressAutocompleteInput
              value={fields.pickup_address}
              onChange={e => setFields(prev => ({ ...prev, pickup_address: e.target.value }))}
              onSelectAddress={addr => setFields(prev => ({ ...prev, pickup_address: addr.address, pickup_city: addr.city }))}
            />
          </label>
          <label>
            Pickup Date/Time
            <input type="datetime-local" value={fields.pickup_datetime} onChange={e => setFields(prev => ({ ...prev, pickup_datetime: e.target.value }))} required />
          </label>

          <label>
            Delivery City
            <input type="text" value={fields.delivery_city} onChange={e => setFields(prev => ({ ...prev, delivery_city: e.target.value }))} required />
          </label>
          <label>
            Delivery Address
            <AddressAutocompleteInput
              value={fields.delivery_address}
              onChange={e => setFields(prev => ({ ...prev, delivery_address: e.target.value }))}
              onSelectAddress={addr => setFields(prev => ({ ...prev, delivery_address: addr.address, delivery_city: addr.city }))}
            />
          </label>
          <label>
            Delivery Date/Time
            <input type="datetime-local" value={fields.delivery_datetime} onChange={e => setFields(prev => ({ ...prev, delivery_datetime: e.target.value }))} required />
          </label>

          <label>
            Driver
            <select value={String(fields.driver_id ?? "")} onChange={e => setFields(prev => ({ ...prev, driver_id: e.target.value }))}>
              <option value="">Unassigned</option>
              {(fleet.drivers || [])
                .filter(d => (!["resigned", "left_company", "terminated"].includes(d.status) && !["resigned", "left_company", "terminated"].includes(d.effective_status)) || String(d.id) === String(fields.driver_id))
                .map(d => {
                  const isInactive = ["resigned", "left_company", "terminated"].includes(d.status) || ["resigned", "left_company", "terminated"].includes(d.effective_status);
                  return (
                    <option key={d.id} value={String(d.id)}>
                      {d.full_name}{isInactive ? ` (${(d.status || d.effective_status).replace(/_/g, " ")})` : ""}
                    </option>
                  );
                })}
            </select>
          </label>
          <label>
            Truck
            <select value={String(fields.truck_id ?? "")} onChange={e => setFields(prev => ({ ...prev, truck_id: e.target.value }))}>
              <option value="">Unassigned</option>
              {(fleet.trucks || [])
                .filter(t => (t.status !== "maintenance" && t.effective_status !== "maintenance") || String(t.id) === String(fields.truck_id))
                .map(t => (
                  <option key={t.id} value={String(t.id)}>
                    {t.unit_number}{(t.status === "maintenance" || t.effective_status === "maintenance") ? " (In Maintenance)" : ""}
                  </option>
                ))}
            </select>
          </label>
          <label>
            Trailer
            <select value={String(fields.trailer_id ?? "")} onChange={e => setFields(prev => ({ ...prev, trailer_id: e.target.value }))}>
              <option value="">Unassigned</option>
              {(fleet.trailers || [])
                .filter(tr => (tr.status !== "maintenance" && tr.effective_status !== "maintenance") || String(tr.id) === String(fields.trailer_id))
                .map(tr => (
                  <option key={tr.id} value={String(tr.id)}>
                    {tr.trailer_number}{(tr.status === "maintenance" || tr.effective_status === "maintenance") ? " (In Maintenance)" : ""}
                  </option>
                ))}
            </select>
          </label>

          <label>
            <div style={{ display: "flex", justifyContent: "space-between" }}>
              <span>Loaded Miles</span>
              <button type="button" className="text-button" style={{ padding: 0, fontSize: "0.8em" }} onClick={handleCalculateMiles} disabled={isCalculating || !fields.pickup_city || !fields.delivery_city}>
                {isCalculating ? "Calculating..." : "📍 Auto-Calculate"}
              </button>
            </div>
            <input type="number" value={fields.miles} onChange={e => setFields(prev => ({ ...prev, miles: e.target.value }))} required />
          </label>

          <label>
            <div style={{ display: "flex", justifyContent: "space-between" }}>
              <span>Empty Miles</span>
              <button type="button" className="text-button" style={{ padding: 0, fontSize: "0.8em" }} onClick={handleCalculateEmptyMiles} disabled={isCalculatingEmpty || !fields.pickup_city}>
                {isCalculatingEmpty ? "Calculating..." : "📍 Auto-Calculate Empty"}
              </button>
            </div>
            <input type="number" value={fields.empty_miles || 0} onChange={e => setFields(prev => ({ ...prev, empty_miles: e.target.value }))} required />
          </label>

          <label>
            Status
            <select value={fields.status} onChange={e => setFields(prev => ({ ...prev, status: e.target.value }))}>
              <option value="Pending">Pending</option>
              <option value="Active">Active</option>
              <option value="Completed">Completed</option>
              <option value="Cancelled">Cancelled</option>
            </select>
          </label>

          <label>
            Pay Type
            <select value={fields.driver_pay_type} onChange={e => setFields(prev => ({ ...prev, driver_pay_type: e.target.value }))}>
              <option value="Per Mile">Per Mile</option>
              <option value="Flat Rate">Flat Rate</option>
              <option value="Percentage">Percentage</option>
            </select>
          </label>

          <label>
            Pay Rate / Value
            <input type="number" step="0.01" value={fields.driver_pay_rate} onChange={e => setFields(prev => ({ ...prev, driver_pay_rate: e.target.value }))} />
          </label>

          <label>
            Pay Override ($)
            <input type="number" step="0.01" value={fields.driver_pay_override} onChange={e => setFields(prev => ({ ...prev, driver_pay_override: e.target.value }))} placeholder="e.g. override net pay" />
          </label>

          <div style={{ display: "flex", gap: "1rem", gridColumn: "span 2", justifyContent: "flex-end", marginTop: "1rem" }}>
            <button type="button" onClick={onClose}>Cancel</button>
            <button type="submit" className="action-button">Save Leg</button>
          </div>
        </form>
      </div>
    </div>
  );
}
