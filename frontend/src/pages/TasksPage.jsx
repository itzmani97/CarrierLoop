import React, { useState, useEffect, useMemo } from "react";
import { useAppContext } from "../context/AppContext";

export const TASK_CATEGORIES = [
  { key: "all", label: "All Items", icon: "📋" },
  { key: "broker_followup", label: "Broker Follow-up", icon: "📞", color: "#3b82f6" },
  { key: "driver_followup", label: "Driver Follow-up", icon: "🚛", color: "#10b981" },
  { key: "billing", label: "Billing & Detention", icon: "💵", color: "#f59e0b" },
  { key: "compliance", label: "Safety & Compliance", icon: "🛡️", color: "#8b5cf6" },
  { key: "general", label: "General Tasks", icon: "📌", color: "#64748b" }
];

export const PRIORITY_CONFIG = {
  urgent: { label: "Urgent", color: "#ef4444", bg: "rgba(239, 68, 68, 0.12)", border: "#fca5a5" },
  high: { label: "High", color: "#f97316", bg: "rgba(249, 115, 22, 0.12)", border: "#fdba74" },
  medium: { label: "Medium", color: "#3b82f6", bg: "rgba(59, 130, 246, 0.12)", border: "#93c5fd" },
  low: { label: "Low", color: "#64748b", bg: "rgba(100, 116, 139, 0.12)", border: "#cbd5e1" }
};

export const STATUS_COLUMNS = [
  { key: "todo", label: "To Do", icon: "⏳", color: "#64748b" },
  { key: "in_progress", label: "In Progress", icon: "⚡", color: "#3b82f6" },
  { key: "waiting", label: "Waiting / Follow-up", icon: "📞", color: "#f59e0b" },
  { key: "completed", label: "Completed", icon: "✅", color: "#10b981" }
];

export default function TasksPage() {
  const { token, apiRequest, showToast, user } = useAppContext();

  const [todos, setTodos] = useState([]);
  const [usersList, setUsersList] = useState([]);
  const [loading, setLoading] = useState(true);
  const [viewMode, setViewMode] = useState("list");
  const [selectedCategory, setSelectedCategory] = useState("all");
  const [statusFilter, setStatusFilter] = useState("all");
  const [search, setSearch] = useState("");
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [editingTodo, setEditingTodo] = useState(null);

  const initialForm = {
    title: "",
    description: "",
    category: "general",
    priority: "medium",
    status: "todo",
    due_date: "",
    follow_up_date: "",
    contact_name: "",
    contact_phone: "",
    contact_email: "",
    load_id: "",
    assigned_to: ""
  };
  const [formData, setFormData] = useState(initialForm);
  const [quickNote, setQuickNote] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const fetchTodos = async () => {
    try {
      setLoading(true);
      const data = await apiRequest("/todos", {}, token);
      setTodos(data || []);
    } catch (err) {
      showToast("Error loading tasks: " + err.message, "error");
    } finally {
      setLoading(false);
    }
  };

  const fetchUsers = async () => {
    try {
      const data = await apiRequest("/users", {}, token);
      if (Array.isArray(data)) setUsersList(data);
    } catch (err) {}
  };

  useEffect(() => {
    if (token) {
      fetchTodos();
      fetchUsers();
    }
  }, [token]);

  const todayStr = new Date().toISOString().slice(0, 10);

  const stats = useMemo(() => {
    let overdue = 0;
    let dueToday = 0;
    let waiting = 0;
    let completed = 0;

    todos.forEach((t) => {
      const isDone = t.status === "completed" || Boolean(t.completed);
      if (isDone) {
        completed++;
      } else {
        const checkDate = t.follow_up_date ? t.follow_up_date.slice(0, 10) : t.due_date ? t.due_date.slice(0, 10) : null;
        if (checkDate) {
          if (checkDate < todayStr) overdue++;
          else if (checkDate === todayStr) dueToday++;
        }
        if (t.status === "waiting" || t.category?.includes("followup")) {
          waiting++;
        }
      }
    });

    return { total: todos.length, overdue, dueToday, waiting, completed };
  }, [todos, todayStr]);

  const filteredTodos = useMemo(() => {
    return todos.filter((t) => {
      const taskStatus = t.status || (t.completed ? "completed" : "todo");
      const isDone = taskStatus === "completed" || Boolean(t.completed);
      if (statusFilter === "active" && isDone) return false;
      if (statusFilter === "completed" && !isDone) return false;
      if (statusFilter === "waiting" && taskStatus !== "waiting") return false;

      const taskCategory = t.category || "general";
      if (selectedCategory !== "all" && taskCategory !== selectedCategory) return false;

      if (search.trim()) {
        const q = search.toLowerCase();
        const matchTitle = t.title?.toLowerCase().includes(q);
        const matchDesc = t.description?.toLowerCase().includes(q);
        const matchLoad = t.load_id?.toLowerCase().includes(q);
        const matchContact = t.contact_name?.toLowerCase().includes(q) || t.contact_phone?.includes(q);
        if (!matchTitle && !matchDesc && !matchLoad && !matchContact) return false;
      }
      return true;
    });
  }, [todos, statusFilter, selectedCategory, search]);

  const openCreateModal = (presetCategory = "general") => {
    setEditingTodo(null);
    setQuickNote("");
    setFormData({
      ...initialForm,
      category: presetCategory === "all" ? "general" : presetCategory
    });
    setDrawerOpen(true);
  };

  const openEditModal = (todo) => {
    setEditingTodo(todo);
    setQuickNote("");
    setFormData({
      title: todo.title || "",
      description: todo.description || "",
      category: todo.category || "general",
      priority: todo.priority || "medium",
      status: todo.status || (todo.completed ? "completed" : "todo"),
      due_date: todo.due_date ? String(todo.due_date).substring(0, 10) : "",
      follow_up_date: todo.follow_up_date ? String(todo.follow_up_date).substring(0, 10) : "",
      contact_name: todo.contact_name || "",
      contact_phone: todo.contact_phone || "",
      contact_email: todo.contact_email || "",
      load_id: todo.load_id || "",
      assigned_to: todo.assigned_to || ""
    });
    setDrawerOpen(true);
  };

  const handleAppendQuickNote = (noteText) => {
    if (!noteText || !noteText.trim()) return;
    const nowStamp = new Date().toLocaleDateString("en-US", { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" });
    const line = `[${nowStamp} - ${user?.name || "Dispatcher"}]: ${noteText.trim()}`;
    setFormData((prev) => ({
      ...prev,
      description: prev.description ? `${prev.description}\n${line}` : line
    }));
    setQuickNote("");
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!formData.title.trim()) {
      showToast("Title is required", "error");
      return;
    }

    // If user typed into quickNote but forgot to click "+ Add Note", automatically append it
    let currentDesc = formData.description?.trim() || "";
    if (quickNote.trim()) {
      const nowStamp = new Date().toLocaleDateString("en-US", { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" });
      const line = `[${nowStamp} - ${user?.name || "Dispatcher"}]: ${quickNote.trim()}`;
      currentDesc = currentDesc ? `${currentDesc}\n${line}` : line;
      setFormData(prev => ({ ...prev, description: currentDesc }));
      setQuickNote("");
    }

    setSubmitting(true);
    try {
      const payload = {
        title: formData.title.trim(),
        description: currentDesc || null,
        category: formData.category,
        priority: formData.priority,
        status: formData.status,
        completed: formData.status === "completed",
        due_date: formData.due_date || null,
        follow_up_date: formData.follow_up_date || null,
        contact_name: formData.contact_name?.trim() || null,
        contact_phone: formData.contact_phone?.trim() || null,
        contact_email: formData.contact_email?.trim() || null,
        load_id: formData.load_id?.trim() || null,
        assigned_to: formData.assigned_to || null
      };

      if (editingTodo) {
        await apiRequest(`/todos/${editingTodo.id}`, {
          method: "PATCH",
          body: JSON.stringify(payload)
        }, token);
        showToast("Task updated successfully");
      } else {
        await apiRequest("/todos", {
          method: "POST",
          body: JSON.stringify(payload)
        }, token);
        showToast("Task created successfully");
      }

      setDrawerOpen(false);
      setEditingTodo(null);
      await fetchTodos();
    } catch (err) {
      showToast("Save failed: " + err.message, "error");
    } finally {
      setSubmitting(false);
    }
  };

  const handleToggleCompleted = async (todo) => {
    try {
      const newCompleted = !(todo.status === "completed" || todo.completed);
      const newStatus = newCompleted ? "completed" : "todo";
      await apiRequest(`/todos/${todo.id}`, {
        method: "PATCH",
        body: JSON.stringify({ completed: newCompleted, status: newStatus })
      }, token);
      fetchTodos();
    } catch (err) {
      showToast("Update failed: " + err.message, "error");
    }
  };

  const handleSnooze = async (todo, days) => {
    try {
      const base = todo.follow_up_date ? new Date(todo.follow_up_date) : new Date();
      base.setDate(base.getDate() + days);
      const nextDate = base.toISOString().slice(0, 10);

      await apiRequest(`/todos/${todo.id}`, {
        method: "PATCH",
        body: JSON.stringify({ follow_up_date: nextDate, status: "waiting" })
      }, token);
      showToast(`Follow-up moved to ${nextDate}`);
      fetchTodos();
    } catch (err) {
      showToast("Snooze failed: " + err.message, "error");
    }
  };

  const handleDelete = async (id) => {
    if (!window.confirm("Are you sure you want to delete this task?")) return;
    try {
      await apiRequest(`/todos/${id}`, { method: "DELETE" }, token);
      showToast("Task deleted");
      if (drawerOpen && editingTodo?.id === id) setDrawerOpen(false);
      fetchTodos();
    } catch (err) {
      showToast("Delete failed: " + err.message, "error");
    }
  };

  const formatDateDisplay = (dateVal) => {
    if (!dateVal) return null;
    const dStr = dateVal.slice(0, 10);
    const [y, m, d] = dStr.split("-");
    return `${m}/${d}/${y}`;
  };

  return (
    <div style={{ padding: "1.25rem", maxWidth: "1550px", margin: "0 auto" }}>
      {/* Top Header */}
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: "1.25rem", flexWrap: "wrap", gap: "1rem" }}>
        <div>
          <div style={{ display: "flex", alignItems: "center", gap: "0.6rem" }}>
            <span style={{ fontSize: "1.6rem" }}>📝</span>
            <h1 style={{ margin: 0, fontSize: "1.5rem", fontWeight: 800, color: "var(--ink)" }}>Tasks & Follow-ups</h1>
          </div>
          <p style={{ margin: "0.25rem 0 0", color: "var(--ink-muted)", fontSize: "0.85rem" }}>
            Track broker communications, driver check-ins, rate confirmations, detention follow-ups, and operational to-dos.
          </p>
        </div>

        <div style={{ display: "flex", gap: "0.6rem", alignItems: "center" }}>
          {/* View Switcher */}
          <div style={{ display: "flex", background: "var(--panel)", border: "1px solid var(--border)", borderRadius: "8px", padding: "2px" }}>
            <button
              type="button"
              onClick={() => setViewMode("list")}
              style={{
                padding: "0.4rem 0.8rem",
                borderRadius: "6px",
                border: "none",
                background: viewMode === "list" ? "var(--clr-primary)" : "transparent",
                color: viewMode === "list" ? "#fff" : "var(--ink-muted)",
                cursor: "pointer",
                fontWeight: 600,
                fontSize: "0.8rem",
                display: "flex",
                alignItems: "center",
                gap: "0.3rem"
              }}
            >
              📑 List
            </button>
            <button
              type="button"
              onClick={() => setViewMode("board")}
              style={{
                padding: "0.4rem 0.8rem",
                borderRadius: "6px",
                border: "none",
                background: viewMode === "board" ? "var(--clr-primary)" : "transparent",
                color: viewMode === "board" ? "#fff" : "var(--ink-muted)",
                cursor: "pointer",
                fontWeight: 600,
                fontSize: "0.8rem",
                display: "flex",
                alignItems: "center",
                gap: "0.3rem"
              }}
            >
              📋 Board
            </button>
          </div>

          <button
            onClick={() => openCreateModal(selectedCategory)}
            style={{
              background: "linear-gradient(180deg, #5b52ed 0%, #4338ca 100%)",
              color: "#fff",
              border: "none",
              borderRadius: "8px",
              padding: "0.55rem 1.15rem",
              cursor: "pointer",
              fontWeight: 700,
              fontSize: "0.84rem",
              display: "flex",
              alignItems: "center",
              gap: "0.4rem",
              boxShadow: "0 2px 8px rgba(91, 82, 237, 0.25)"
            }}
          >
            <span>+</span> New Task / Follow-up
          </button>
        </div>
      </div>

      {/* KPI Cards */}
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))", gap: "0.85rem", marginBottom: "1.25rem" }}>
        <div className="stat-card" style={{ borderLeft: "4px solid var(--clr-primary)" }}>
          <div className="stat-header" style={{ color: "var(--clr-primary)" }}>
            ⚡ Active Tasks & Follow-ups
          </div>
          <div className="stat-content" style={{ fontSize: "1.4rem", fontWeight: 800, color: "var(--ink)" }}>
            {stats.total - stats.completed}
            <span style={{ fontSize: "0.75rem", fontWeight: 400, color: "var(--ink-muted)", marginLeft: "0.4rem" }}>of {stats.total} total</span>
          </div>
        </div>

        <div className="stat-card" style={{ borderLeft: stats.overdue > 0 ? "4px solid #ef4444" : "1px solid var(--border)" }}>
          <div className="stat-header" style={{ color: stats.overdue > 0 ? "#ef4444" : "var(--ink-muted)" }}>
            🚨 Overdue Action
          </div>
          <div className="stat-content" style={{ fontSize: "1.4rem", fontWeight: 800, color: stats.overdue > 0 ? "#ef4444" : "var(--ink)" }}>
            {stats.overdue}
            <span style={{ fontSize: "0.75rem", fontWeight: 400, color: "var(--ink-muted)", marginLeft: "0.4rem" }}>requiring attention</span>
          </div>
        </div>

        <div className="stat-card" style={{ borderLeft: stats.dueToday > 0 ? "4px solid #f59e0b" : "1px solid var(--border)" }}>
          <div className="stat-header" style={{ color: stats.dueToday > 0 ? "#d97706" : "var(--ink-muted)" }}>
            📅 Due / Follow-up Today
          </div>
          <div className="stat-content" style={{ fontSize: "1.4rem", fontWeight: 800, color: stats.dueToday > 0 ? "#d97706" : "var(--ink)" }}>
            {stats.dueToday}
            <span style={{ fontSize: "0.75rem", fontWeight: 400, color: "var(--ink-muted)", marginLeft: "0.4rem" }}>scheduled today</span>
          </div>
        </div>

        <div className="stat-card" style={{ borderLeft: "4px solid #3b82f6" }}>
          <div className="stat-header" style={{ color: "#3b82f6" }}>
            📞 In Waiting / Follow-up
          </div>
          <div className="stat-content" style={{ fontSize: "1.4rem", fontWeight: 800, color: "var(--ink)" }}>
            {stats.waiting}
            <span style={{ fontSize: "0.75rem", fontWeight: 400, color: "var(--ink-muted)", marginLeft: "0.4rem" }}>awaiting response</span>
          </div>
        </div>

        <div className="stat-card" style={{ borderLeft: "4px solid #10b981" }}>
          <div className="stat-header" style={{ color: "#10b981" }}>
            ✅ Completed Tasks
          </div>
          <div className="stat-content" style={{ fontSize: "1.4rem", fontWeight: 800, color: "var(--ink)" }}>
            {stats.completed}
            <span style={{ fontSize: "0.75rem", fontWeight: 400, color: "var(--ink-muted)", marginLeft: "0.4rem" }}>resolved</span>
          </div>
        </div>
      </div>

      {/* Categories & Filter Bar */}
      <div style={{ background: "var(--panel)", border: "1px solid var(--border)", borderRadius: "10px", padding: "0.75rem 1rem", marginBottom: "1rem", display: "flex", flexDirection: "column", gap: "0.75rem" }}>
        {/* Category Pills */}
        <div style={{ display: "flex", gap: "0.4rem", overflowX: "auto", paddingBottom: "2px" }}>
          {TASK_CATEGORIES.map((cat) => {
            const active = selectedCategory === cat.key;
            const count = cat.key === "all" ? todos.length : todos.filter(t => (t.category || "general") === cat.key).length;
            return (
              <button
                key={cat.key}
                type="button"
                onClick={() => setSelectedCategory(cat.key)}
                style={{
                  padding: "0.35rem 0.75rem",
                  borderRadius: "999px",
                  border: active ? "1px solid var(--clr-primary)" : "1px solid var(--border)",
                  background: active ? "rgba(91, 82, 237, 0.12)" : "var(--bg)",
                  color: active ? "var(--clr-primary)" : "var(--ink)",
                  fontWeight: active ? 700 : 500,
                  fontSize: "0.78rem",
                  cursor: "pointer",
                  display: "flex",
                  alignItems: "center",
                  gap: "0.35rem",
                  whiteSpace: "nowrap",
                  transition: "all 0.15s ease"
                }}
              >
                <span>{cat.icon}</span>
                <span>{cat.label}</span>
                <span style={{ opacity: 0.65, fontSize: "0.72rem" }}>({count})</span>
              </button>
            );
          })}
        </div>

        {/* Search & Status Filters */}
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "0.75rem", flexWrap: "wrap" }}>
          <div style={{ display: "flex", gap: "0.5rem", flex: 1, minWidth: "260px" }}>
            <input
              type="text"
              placeholder="Search by title, notes, load #, contact name or phone..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              style={{
                width: "100%",
                padding: "0.45rem 0.75rem",
                borderRadius: "6px",
                border: "1px solid var(--border)",
                background: "var(--bg)",
                color: "var(--ink)",
                fontSize: "0.82rem"
              }}
            />
          </div>

          <div style={{ display: "flex", gap: "0.4rem", alignItems: "center" }}>
            {["all", "active", "waiting", "completed"].map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => setStatusFilter(st)}
                style={{
                  padding: "0.3rem 0.65rem",
                  borderRadius: "6px",
                  border: statusFilter === st ? "1px solid var(--clr-primary)" : "1px solid var(--border)",
                  background: statusFilter === st ? "var(--clr-primary)" : "var(--bg)",
                  color: statusFilter === st ? "#fff" : "var(--ink-muted)",
                  fontSize: "0.76rem",
                  fontWeight: 600,
                  cursor: "pointer",
                  textTransform: "capitalize"
                }}
              >
                {st}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Main Content Area: List vs Board */}
      {loading ? (
        <div style={{ textAlign: "center", padding: "4rem 0", color: "var(--ink-muted)" }}>
          <div className="inline-spinner" style={{ width: "24px", height: "24px", marginBottom: "0.5rem" }} />
          <div>Loading tasks and follow-ups...</div>
        </div>
      ) : filteredTodos.length === 0 ? (
        <div style={{ textAlign: "center", padding: "4rem 1rem", background: "var(--panel)", borderRadius: "10px", border: "1px dashed var(--border)" }}>
          <div style={{ fontSize: "2rem", marginBottom: "0.5rem" }}>🎉</div>
          <div style={{ fontWeight: 700, fontSize: "1rem", color: "var(--ink)" }}>No tasks found</div>
          <p style={{ color: "var(--ink-muted)", fontSize: "0.82rem", margin: "0.25rem 0 1rem" }}>
            {search ? `No items matched "${search}".` : "You're completely caught up! Add a new follow-up or task below."}
          </p>
          <button
            onClick={() => openCreateModal(selectedCategory)}
            style={{
              padding: "0.45rem 1rem",
              background: "var(--clr-primary)",
              color: "#fff",
              border: "none",
              borderRadius: "6px",
              fontWeight: 600,
              fontSize: "0.82rem",
              cursor: "pointer"
            }}
          >
            + Create New Task
          </button>
        </div>
      ) : viewMode === "list" ? (
        /* ================= LIST VIEW ================= */
        <div style={{ display: "flex", flexDirection: "column", gap: "0.6rem" }}>
          {filteredTodos.map((todo) => {
            const isDone = todo.status === "completed" || todo.completed;
            const prio = PRIORITY_CONFIG[todo.priority] || PRIORITY_CONFIG.medium;
            const cat = TASK_CATEGORIES.find((c) => c.key === todo.category) || TASK_CATEGORIES[5];
            const checkDate = todo.follow_up_date ? todo.follow_up_date.slice(0, 10) : todo.due_date ? todo.due_date.slice(0, 10) : null;
            const isOverdue = !isDone && checkDate && checkDate < todayStr;
            const isToday = !isDone && checkDate && checkDate === todayStr;

            return (
              <div
                key={todo.id}
                style={{
                  background: "var(--panel)",
                  border: isOverdue ? "1px solid #fca5a5" : "1px solid var(--border)",
                  borderRadius: "10px",
                  padding: "0.85rem 1.1rem",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  gap: "1rem",
                  transition: "all 0.15s ease",
                  boxShadow: isOverdue ? "0 2px 8px rgba(239, 68, 68, 0.08)" : "none"
                }}
              >
                {/* Checkbox & Details */}
                <div style={{ display: "flex", alignItems: "flex-start", gap: "0.75rem", flex: 1, minWidth: 0 }}>
                  <input
                    type="checkbox"
                    checked={isDone}
                    onChange={() => handleToggleCompleted(todo)}
                    style={{
                      width: "18px",
                      height: "18px",
                      cursor: "pointer",
                      marginTop: "2px",
                      accentColor: "var(--clr-primary)"
                    }}
                  />

                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ display: "flex", alignItems: "center", gap: "0.5rem", flexWrap: "wrap", marginBottom: "0.2rem" }}>
                      {/* Priority Tag */}
                      <span
                        style={{
                          fontSize: "0.68rem",
                          fontWeight: 700,
                          textTransform: "uppercase",
                          padding: "1px 6px",
                          borderRadius: "4px",
                          background: prio.bg,
                          color: prio.color,
                          border: `1px solid ${prio.border}`
                        }}
                      >
                        {prio.label}
                      </span>

                      {/* Category Tag */}
                      <span
                        style={{
                          fontSize: "0.72rem",
                          fontWeight: 600,
                          padding: "1px 6px",
                          borderRadius: "4px",
                          background: "var(--bg)",
                          border: "1px solid var(--border)",
                          color: "var(--ink-muted)"
                        }}
                      >
                        {cat.icon} {cat.label}
                      </span>

                      {/* Linked Load */}
                      {todo.load_id && (
                        <span
                          style={{
                            fontSize: "0.72rem",
                            fontWeight: 700,
                            padding: "1px 6px",
                            borderRadius: "4px",
                            background: "rgba(91, 82, 237, 0.1)",
                            color: "var(--clr-primary)"
                          }}
                        >
                          📦 Load #{todo.load_id}
                        </span>
                      )}

                      {/* Status Tag */}
                      <span
                        style={{
                          fontSize: "0.7rem",
                          fontWeight: 600,
                          padding: "1px 6px",
                          borderRadius: "4px",
                          background: todo.status === "waiting" ? "rgba(245, 158, 11, 0.1)" : "var(--bg)",
                          color: todo.status === "waiting" ? "#d97706" : "var(--ink-muted)"
                        }}
                      >
                        {todo.status === "in_progress" ? "⚡ In Progress" : todo.status === "waiting" ? "📞 Follow-up Pending" : isDone ? "✅ Done" : "⏳ To Do"}
                      </span>
                    </div>

                    {/* Title */}
                    <div
                      onClick={() => openEditModal(todo)}
                      style={{
                        fontWeight: 700,
                        fontSize: "0.95rem",
                        color: isDone ? "var(--ink-muted)" : "var(--ink)",
                        textDecoration: isDone ? "line-through" : "none",
                        cursor: "pointer",
                        marginBottom: "0.35rem"
                      }}
                    >
                      {todo.title}
                    </div>

                    {/* Prominent Follow-up Notes Box */}
                    {todo.description && (
                      <div
                        onClick={() => openEditModal(todo)}
                        style={{
                          margin: "0 0 0.5rem",
                          padding: "0.5rem 0.75rem",
                          background: "var(--bg)",
                          borderLeft: "3px solid var(--clr-primary)",
                          borderRadius: "4px",
                          fontSize: "0.82rem",
                          color: "var(--ink)",
                          lineHeight: 1.45,
                          whiteSpace: "pre-line",
                          cursor: "pointer",
                          maxHeight: "120px",
                          overflowY: "auto"
                        }}
                      >
                        {todo.description}
                      </div>
                    )}

                    {/* Contact & Date Metadata Row */}
                    <div style={{ display: "flex", gap: "1rem", flexWrap: "wrap", fontSize: "0.78rem", color: "var(--ink-muted)", alignItems: "center" }}>
                      {todo.contact_name ? (
                        <span style={{ display: "inline-flex", alignItems: "center", gap: "0.25rem", color: "var(--ink)" }}>
                          👤 <strong>{todo.contact_name}</strong>
                          {todo.contact_phone && <span style={{ color: "var(--ink-muted)" }}>• 📞 {todo.contact_phone}</span>}
                          {todo.contact_email && <span style={{ color: "var(--ink-muted)" }}>• ✉️ {todo.contact_email}</span>}
                        </span>
                      ) : (
                        <span style={{ color: "var(--ink-muted)", opacity: 0.6, fontStyle: "italic", fontSize: "0.74rem" }}>
                          No contact assigned
                        </span>
                      )}

                      {todo.follow_up_date && (
                        <span style={{ color: isOverdue ? "#dc2626" : isToday ? "#d97706" : "var(--clr-primary)", fontWeight: 700, background: isOverdue ? "rgba(239, 68, 68, 0.1)" : isToday ? "rgba(245, 158, 11, 0.1)" : "rgba(91, 82, 237, 0.08)", padding: "1px 6px", borderRadius: "4px" }}>
                          📞 Follow-up: {formatDateDisplay(todo.follow_up_date)} {isOverdue && "⚠️ OVERDUE"} {isToday && "⭐ TODAY"}
                        </span>
                      )}

                      {todo.due_date && (
                        <span>📅 Due: {formatDateDisplay(todo.due_date)}</span>
                      )}

                      {todo.assigned_to_name && (
                        <span>🎯 Assigned: <strong style={{ color: "var(--ink)" }}>{todo.assigned_to_name}</strong></span>
                      )}
                    </div>
                  </div>
                </div>

                {/* Quick Action Buttons */}
                <div style={{ display: "flex", alignItems: "center", gap: "0.4rem", flexShrink: 0 }}>
                  {!isDone && (
                    <>
                      <button
                        type="button"
                        title="Snooze follow-up +1 day"
                        onClick={() => handleSnooze(todo, 1)}
                        style={{
                          padding: "0.3rem 0.55rem",
                          borderRadius: "6px",
                          border: "1px solid var(--border)",
                          background: "var(--bg)",
                          fontSize: "0.74rem",
                          fontWeight: 600,
                          cursor: "pointer",
                          color: "var(--ink-muted)"
                        }}
                      >
                        +1d
                      </button>
                      <button
                        type="button"
                        title="Snooze follow-up +3 days"
                        onClick={() => handleSnooze(todo, 3)}
                        style={{
                          padding: "0.3rem 0.55rem",
                          borderRadius: "6px",
                          border: "1px solid var(--border)",
                          background: "var(--bg)",
                          fontSize: "0.74rem",
                          fontWeight: 600,
                          cursor: "pointer",
                          color: "var(--ink-muted)"
                        }}
                      >
                        +3d
                      </button>
                    </>
                  )}

                  <button
                    type="button"
                    onClick={() => openEditModal(todo)}
                    style={{
                      padding: "0.35rem 0.65rem",
                      borderRadius: "6px",
                      border: "1px solid var(--border)",
                      background: "var(--bg)",
                      fontSize: "0.76rem",
                      fontWeight: 600,
                      cursor: "pointer",
                      color: "var(--clr-primary)"
                    }}
                  >
                    Edit
                  </button>

                  <button
                    type="button"
                    onClick={() => handleDelete(todo.id)}
                    style={{
                      padding: "0.35rem 0.55rem",
                      borderRadius: "6px",
                      border: "1px solid transparent",
                      background: "none",
                      fontSize: "0.76rem",
                      cursor: "pointer",
                      color: "#ef4444"
                    }}
                  >
                    🗑️
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        /* ================= BOARD (KANBAN) VIEW ================= */
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(280px, 1fr))", gap: "1rem", alignItems: "start" }}>
          {STATUS_COLUMNS.map((col) => {
            const colTodos = filteredTodos.filter((t) => {
              const taskStatus = t.status || (t.completed ? "completed" : "todo");
              if (col.key === "completed") return taskStatus === "completed" || Boolean(t.completed);
              return taskStatus === col.key && !t.completed;
            });

            return (
              <div
                key={col.key}
                style={{
                  background: "var(--panel)",
                  border: "1px solid var(--border)",
                  borderRadius: "10px",
                  padding: "0.85rem",
                  minHeight: "450px",
                  display: "flex",
                  flexDirection: "column",
                  gap: "0.6rem"
                }}
              >
                {/* Column Header */}
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", borderBottom: "1px solid var(--border)", paddingBottom: "0.5rem" }}>
                  <div style={{ display: "flex", alignItems: "center", gap: "0.4rem", fontWeight: 700, fontSize: "0.85rem", color: col.color }}>
                    <span>{col.icon}</span>
                    <span>{col.label}</span>
                  </div>
                  <span style={{ fontSize: "0.75rem", fontWeight: 700, background: "var(--bg)", border: "1px solid var(--border)", padding: "1px 6px", borderRadius: "999px" }}>
                    {colTodos.length}
                  </span>
                </div>

                {/* Column Items */}
                <div style={{ display: "flex", flexDirection: "column", gap: "0.6rem", flex: 1, overflowY: "auto" }}>
                  {colTodos.length === 0 ? (
                    <div style={{ textAlign: "center", padding: "2rem 0", color: "var(--ink-muted)", fontSize: "0.75rem", fontStyle: "italic" }}>
                      No tasks in this column
                    </div>
                  ) : (
                    colTodos.map((todo) => {
                      const prio = PRIORITY_CONFIG[todo.priority] || PRIORITY_CONFIG.medium;
                      const checkDate = todo.follow_up_date ? todo.follow_up_date.slice(0, 10) : todo.due_date ? todo.due_date.slice(0, 10) : null;
                      const isOverdue = todo.status !== "completed" && checkDate && checkDate < todayStr;

                      return (
                        <div
                          key={todo.id}
                          onClick={() => openEditModal(todo)}
                          style={{
                            background: "var(--bg)",
                            border: isOverdue ? "1px solid #fca5a5" : "1px solid var(--border)",
                            borderRadius: "8px",
                            padding: "0.75rem",
                            cursor: "pointer",
                            boxShadow: "0 1px 3px rgba(0,0,0,0.05)",
                            display: "flex",
                            flexDirection: "column",
                            gap: "0.4rem",
                            transition: "transform 0.1s ease, box-shadow 0.1s ease"
                          }}
                        >
                          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                            <span
                              style={{
                                fontSize: "0.65rem",
                                fontWeight: 700,
                                textTransform: "uppercase",
                                padding: "1px 5px",
                                borderRadius: "3px",
                                background: prio.bg,
                                color: prio.color,
                                border: `1px solid ${prio.border}`
                              }}
                            >
                              {prio.label}
                            </span>
                            {todo.load_id && (
                              <span style={{ fontSize: "0.68rem", fontWeight: 700, color: "var(--clr-primary)" }}>
                                #{todo.load_id}
                              </span>
                            )}
                          </div>

                          <div style={{ fontWeight: 700, fontSize: "0.88rem", color: "var(--ink)", lineHeight: 1.3 }}>
                            {todo.title}
                          </div>

                          {/* Notes preview on Kanban */}
                          {todo.description && (
                            <div
                              style={{
                                background: "var(--panel)",
                                borderLeft: "2px solid var(--clr-primary)",
                                padding: "0.35rem 0.5rem",
                                borderRadius: "4px",
                                fontSize: "0.75rem",
                                color: "var(--ink-muted)",
                                lineHeight: 1.35,
                                maxHeight: "65px",
                                overflow: "hidden",
                                textOverflow: "ellipsis",
                                whiteSpace: "pre-line"
                              }}
                            >
                              {todo.description}
                            </div>
                          )}

                          {/* Contact */}
                          {todo.contact_name && (
                            <div style={{ fontSize: "0.74rem", color: "var(--ink)", display: "flex", alignItems: "center", gap: "0.3rem" }}>
                              <span>👤 <strong>{todo.contact_name}</strong></span>
                              {todo.contact_phone && <span style={{ color: "var(--ink-muted)", fontSize: "0.7rem" }}>({todo.contact_phone})</span>}
                            </div>
                          )}

                          {/* Follow-up / Due Date */}
                          {checkDate ? (
                            <div style={{ fontSize: "0.72rem", color: isOverdue ? "#ef4444" : "var(--ink-muted)", fontWeight: isOverdue ? 700 : 500, marginTop: "0.15rem" }}>
                              📅 {todo.follow_up_date ? "Follow-up" : "Due"}: {formatDateDisplay(checkDate)} {isOverdue && "⚠️"}
                            </div>
                          ) : (
                            <div style={{ fontSize: "0.68rem", color: "var(--ink-muted)", opacity: 0.6, fontStyle: "italic" }}>
                              No due date scheduled
                            </div>
                          )}

                          {/* Quick Actions Footer on Card */}
                          <div
                            onClick={(e) => e.stopPropagation()}
                            style={{
                              display: "flex",
                              justifyContent: "space-between",
                              alignItems: "center",
                              paddingTop: "0.4rem",
                              marginTop: "0.2rem",
                              borderTop: "1px dashed var(--border)"
                            }}
                          >
                            <select
                              value={todo.status || (todo.completed ? "completed" : "todo")}
                              onChange={async (e) => {
                                const newSt = e.target.value;
                                try {
                                  await apiRequest(`/todos/${todo.id}`, {
                                    method: "PATCH",
                                    body: JSON.stringify({
                                      status: newSt,
                                      completed: newSt === "completed"
                                    })
                                  }, token);
                                  showToast(`Status updated to ${newSt.replace("_", " ")}`);
                                  fetchTodos();
                                } catch (err) {
                                  showToast("Status change failed: " + err.message, "error");
                                }
                              }}
                              style={{
                                padding: "2px 6px",
                                borderRadius: "4px",
                                border: "1px solid var(--border)",
                                background: "var(--panel)",
                                color: "var(--ink)",
                                fontSize: "0.7rem",
                                fontWeight: 600,
                                cursor: "pointer"
                              }}
                            >
                              <option value="todo">⏳ To Do</option>
                              <option value="in_progress">⚡ In Progress</option>
                              <option value="waiting">📞 Waiting</option>
                              <option value="completed">✅ Done</option>
                            </select>

                            <button
                              type="button"
                              title="Snooze follow-up +1 day"
                              onClick={() => handleSnooze(todo, 1)}
                              style={{
                                padding: "2px 6px",
                                borderRadius: "4px",
                                border: "1px solid var(--border)",
                                background: "var(--panel)",
                                color: "var(--ink-muted)",
                                fontSize: "0.7rem",
                                fontWeight: 600,
                                cursor: "pointer"
                              }}
                            >
                              +1d
                            </button>
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* ================= MODAL / DRAWER FOR CREATE & EDIT ================= */}
      {drawerOpen && (
        <div
          style={{
            position: "fixed",
            inset: 0,
            background: "rgba(0,0,0,0.45)",
            zIndex: 1000,
            display: "flex",
            justifyContent: "flex-end"
          }}
          onClick={() => setDrawerOpen(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            style={{
              width: "min(580px, 95%)",
              height: "100vh",
              background: "var(--panel)",
              borderLeft: "1px solid var(--border)",
              boxShadow: "-4px 0 24px rgba(0,0,0,0.15)",
              display: "flex",
              flexDirection: "column",
              overflowY: "auto"
            }}
          >
            {/* Modal Header */}
            <div style={{ padding: "1.25rem 1.5rem", borderBottom: "1px solid var(--border)", display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <h2 style={{ margin: 0, fontSize: "1.15rem", fontWeight: 800, color: "var(--ink)" }}>
                {editingTodo ? "✏️ Edit Task / Follow-up" : "➕ New Task / Follow-up"}
              </h2>
              <button
                type="button"
                onClick={() => setDrawerOpen(false)}
                style={{ background: "none", border: "none", fontSize: "1.1rem", cursor: "pointer", color: "var(--ink-muted)" }}
              >
                ✕
              </button>
            </div>

            {/* Modal Form */}
            <form onSubmit={handleSubmit} style={{ padding: "1.5rem", display: "flex", flexDirection: "column", gap: "1rem", flex: 1 }}>
              {/* Title */}
              <div style={{ display: "flex", flexDirection: "column", gap: "0.3rem" }}>
                <label style={{ fontSize: "0.78rem", fontWeight: 700, color: "var(--ink-muted)", textTransform: "uppercase" }}>
                  Title <span style={{ color: "#ef4444" }}>*</span>
                </label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Call broker TQL regarding detention on Load 1045"
                  value={formData.title}
                  onChange={(e) => setFormData((s) => ({ ...s, title: e.target.value }))}
                  style={{
                    padding: "0.55rem 0.75rem",
                    borderRadius: "6px",
                    border: "1px solid var(--border)",
                    background: "var(--bg)",
                    color: "var(--ink)",
                    fontSize: "0.88rem"
                  }}
                />
              </div>

              {/* Category & Priority Grid */}
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "0.75rem" }}>
                <div style={{ display: "flex", flexDirection: "column", gap: "0.3rem" }}>
                  <label style={{ fontSize: "0.78rem", fontWeight: 700, color: "var(--ink-muted)", textTransform: "uppercase" }}>Category</label>
                  <select
                    value={formData.category}
                    onChange={(e) => setFormData((s) => ({ ...s, category: e.target.value }))}
                    style={{
                      padding: "0.55rem 0.75rem",
                      borderRadius: "6px",
                      border: "1px solid var(--border)",
                      background: "var(--bg)",
                      color: "var(--ink)",
                      fontSize: "0.85rem"
                    }}
                  >
                    {TASK_CATEGORIES.filter(c => c.key !== "all").map((cat) => (
                      <option key={cat.key} value={cat.key}>{cat.icon} {cat.label}</option>
                    ))}
                  </select>
                </div>

                <div style={{ display: "flex", flexDirection: "column", gap: "0.3rem" }}>
                  <label style={{ fontSize: "0.78rem", fontWeight: 700, color: "var(--ink-muted)", textTransform: "uppercase" }}>Priority</label>
                  <select
                    value={formData.priority}
                    onChange={(e) => setFormData((s) => ({ ...s, priority: e.target.value }))}
                    style={{
                      padding: "0.55rem 0.75rem",
                      borderRadius: "6px",
                      border: "1px solid var(--border)",
                      background: "var(--bg)",
                      color: "var(--ink)",
                      fontSize: "0.85rem"
                    }}
                  >
                    <option value="low">Low</option>
                    <option value="medium">Medium</option>
                    <option value="high">High</option>
                    <option value="urgent">🚨 Urgent</option>
                  </select>
                </div>
              </div>

              {/* Status & Assigned User Grid */}
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "0.75rem" }}>
                <div style={{ display: "flex", flexDirection: "column", gap: "0.3rem" }}>
                  <label style={{ fontSize: "0.78rem", fontWeight: 700, color: "var(--ink-muted)", textTransform: "uppercase" }}>Status</label>
                  <select
                    value={formData.status}
                    onChange={(e) => setFormData((s) => ({ ...s, status: e.target.value }))}
                    style={{
                      padding: "0.55rem 0.75rem",
                      borderRadius: "6px",
                      border: "1px solid var(--border)",
                      background: "var(--bg)",
                      color: "var(--ink)",
                      fontSize: "0.85rem"
                    }}
                  >
                    <option value="todo">⏳ To Do</option>
                    <option value="in_progress">⚡ In Progress</option>
                    <option value="waiting">📞 Waiting / Follow-up</option>
                    <option value="completed">✅ Completed</option>
                  </select>
                </div>

                <div style={{ display: "flex", flexDirection: "column", gap: "0.3rem" }}>
                  <label style={{ fontSize: "0.78rem", fontWeight: 700, color: "var(--ink-muted)", textTransform: "uppercase" }}>Assigned To</label>
                  <select
                    value={formData.assigned_to}
                    onChange={(e) => setFormData((s) => ({ ...s, assigned_to: e.target.value }))}
                    style={{
                      padding: "0.55rem 0.75rem",
                      borderRadius: "6px",
                      border: "1px solid var(--border)",
                      background: "var(--bg)",
                      color: "var(--ink)",
                      fontSize: "0.85rem"
                    }}
                  >
                    <option value="">Unassigned</option>
                    {usersList.map((u) => (
                      <option key={u.id} value={u.id}>{u.name} ({u.role})</option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Dates Grid */}
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "0.75rem" }}>
                <div style={{ display: "flex", flexDirection: "column", gap: "0.3rem" }}>
                  <label style={{ fontSize: "0.78rem", fontWeight: 700, color: "var(--ink-muted)", textTransform: "uppercase" }}>
                    📞 Follow-up Date
                  </label>
                  <input
                    type="date"
                    value={formData.follow_up_date}
                    onChange={(e) => setFormData((s) => ({ ...s, follow_up_date: e.target.value }))}
                    style={{
                      padding: "0.55rem 0.75rem",
                      borderRadius: "6px",
                      border: "1px solid var(--border)",
                      background: "var(--bg)",
                      color: "var(--ink)",
                      fontSize: "0.85rem"
                    }}
                  />
                </div>

                <div style={{ display: "flex", flexDirection: "column", gap: "0.3rem" }}>
                  <label style={{ fontSize: "0.78rem", fontWeight: 700, color: "var(--ink-muted)", textTransform: "uppercase" }}>
                    📅 Task Due Date
                  </label>
                  <input
                    type="date"
                    value={formData.due_date}
                    onChange={(e) => setFormData((s) => ({ ...s, due_date: e.target.value }))}
                    style={{
                      padding: "0.55rem 0.75rem",
                      borderRadius: "6px",
                      border: "1px solid var(--border)",
                      background: "var(--bg)",
                      color: "var(--ink)",
                      fontSize: "0.85rem"
                    }}
                  />
                </div>
              </div>

              {/* Follow-up Contact & Load Linking */}
              <div style={{ background: "var(--bg)", border: "1px solid var(--border)", borderRadius: "8px", padding: "0.85rem", display: "flex", flexDirection: "column", gap: "0.75rem" }}>
                <div style={{ fontSize: "0.78rem", fontWeight: 700, color: "var(--clr-primary)", textTransform: "uppercase", letterSpacing: "0.04em" }}>
                  🔗 Linked Context & Contacts
                </div>

                <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "0.6rem" }}>
                  <div style={{ display: "flex", flexDirection: "column", gap: "0.2rem" }}>
                    <label style={{ fontSize: "0.72rem", color: "var(--ink-muted)" }}>Load #</label>
                    <input
                      type="text"
                      placeholder="e.g. 1045"
                      value={formData.load_id}
                      onChange={(e) => setFormData((s) => ({ ...s, load_id: e.target.value }))}
                      style={{ padding: "0.45rem 0.6rem", borderRadius: "5px", border: "1px solid var(--border)", background: "var(--panel)", color: "var(--ink)", fontSize: "0.82rem" }}
                    />
                  </div>

                  <div style={{ display: "flex", flexDirection: "column", gap: "0.2rem" }}>
                    <label style={{ fontSize: "0.72rem", color: "var(--ink-muted)" }}>Contact Name</label>
                    <input
                      type="text"
                      placeholder="e.g. Mark Robinson"
                      value={formData.contact_name}
                      onChange={(e) => setFormData((s) => ({ ...s, contact_name: e.target.value }))}
                      style={{ padding: "0.45rem 0.6rem", borderRadius: "5px", border: "1px solid var(--border)", background: "var(--panel)", color: "var(--ink)", fontSize: "0.82rem" }}
                    />
                  </div>
                </div>

                <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "0.6rem" }}>
                  <div style={{ display: "flex", flexDirection: "column", gap: "0.2rem" }}>
                    <label style={{ fontSize: "0.72rem", color: "var(--ink-muted)" }}>Contact Phone</label>
                    <input
                      type="tel"
                      placeholder="e.g. 555-432-1000"
                      value={formData.contact_phone}
                      onChange={(e) => setFormData((s) => ({ ...s, contact_phone: e.target.value }))}
                      style={{ padding: "0.45rem 0.6rem", borderRadius: "5px", border: "1px solid var(--border)", background: "var(--panel)", color: "var(--ink)", fontSize: "0.82rem" }}
                    />
                  </div>

                  <div style={{ display: "flex", flexDirection: "column", gap: "0.2rem" }}>
                    <label style={{ fontSize: "0.72rem", color: "var(--ink-muted)" }}>Contact Email</label>
                    <input
                      type="email"
                      placeholder="e.g. broker@freight.com"
                      value={formData.contact_email}
                      onChange={(e) => setFormData((s) => ({ ...s, contact_email: e.target.value }))}
                      style={{ padding: "0.45rem 0.6rem", borderRadius: "5px", border: "1px solid var(--border)", background: "var(--panel)", color: "var(--ink)", fontSize: "0.82rem" }}
                    />
                  </div>
                </div>
              </div>

              {/* Notes / Conversation Log */}
              <div style={{ display: "flex", flexDirection: "column", gap: "0.4rem" }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                  <label style={{ fontSize: "0.78rem", fontWeight: 700, color: "var(--ink-muted)", textTransform: "uppercase" }}>
                    Follow-up Notes & Conversation Log
                  </label>
                  <span style={{ fontSize: "0.72rem", color: "var(--ink-muted)" }}>Supports multiple entries</span>
                </div>

                {/* Quick Add Follow-up Note Bar */}
                <div style={{ display: "flex", gap: "0.4rem" }}>
                  <input
                    type="text"
                    placeholder="Type note (e.g. Called broker, offered $50/hr detention)..."
                    value={quickNote}
                    onChange={(e) => setQuickNote(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        e.preventDefault();
                        handleAppendQuickNote(quickNote);
                      }
                    }}
                    style={{
                      flex: 1,
                      padding: "0.45rem 0.65rem",
                      borderRadius: "6px",
                      border: "1px solid var(--border)",
                      background: "var(--bg)",
                      color: "var(--ink)",
                      fontSize: "0.82rem"
                    }}
                  />
                  <button
                    type="button"
                    onClick={() => handleAppendQuickNote(quickNote)}
                    style={{
                      padding: "0.45rem 0.8rem",
                      borderRadius: "6px",
                      border: "none",
                      background: "var(--clr-primary)",
                      color: "#fff",
                      fontSize: "0.78rem",
                      fontWeight: 700,
                      cursor: "pointer",
                      whiteSpace: "nowrap"
                    }}
                  >
                    + Add Note
                  </button>
                </div>

                <textarea
                  rows={5}
                  placeholder="Notes, conversation logs, detention requests, etc."
                  value={formData.description || ""}
                  onChange={(e) => setFormData((s) => ({ ...s, description: e.target.value }))}
                  style={{
                    padding: "0.55rem 0.75rem",
                    borderRadius: "6px",
                    border: "1px solid var(--border)",
                    background: "var(--bg)",
                    color: "var(--ink)",
                    fontSize: "0.85rem",
                    fontFamily: "inherit",
                    resize: "vertical",
                    lineHeight: 1.4
                  }}
                />
              </div>

              {/* Actions */}
              <div style={{ marginTop: "auto", paddingTop: "1rem", borderTop: "1px solid var(--border)", display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                {editingTodo ? (
                  <button
                    type="button"
                    onClick={() => handleDelete(editingTodo.id)}
                    style={{
                      background: "none",
                      color: "#ef4444",
                      border: "1px solid #ef4444",
                      borderRadius: "6px",
                      padding: "0.5rem 1rem",
                      cursor: "pointer",
                      fontSize: "0.82rem",
                      fontWeight: 600
                    }}
                  >
                    Delete Task
                  </button>
                ) : <div />}

                <div style={{ display: "flex", gap: "0.5rem" }}>
                  <button
                    type="button"
                    onClick={() => setDrawerOpen(false)}
                    style={{
                      padding: "0.5rem 1rem",
                      borderRadius: "6px",
                      border: "1px solid var(--border)",
                      background: "var(--bg)",
                      color: "var(--ink)",
                      cursor: "pointer",
                      fontSize: "0.82rem",
                      fontWeight: 600
                    }}
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={submitting}
                    style={{
                      padding: "0.5rem 1.4rem",
                      borderRadius: "6px",
                      border: "none",
                      background: "linear-gradient(180deg, #5b52ed 0%, #4338ca 100%)",
                      color: "#fff",
                      cursor: "pointer",
                      fontSize: "0.82rem",
                      fontWeight: 700,
                      opacity: submitting ? 0.7 : 1
                    }}
                  >
                    {submitting ? "Saving..." : editingTodo ? "Update Task" : "Create Task"}
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}