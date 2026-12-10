import React, { useState, useEffect, useRef } from "react";
import { useNavigate } from "react-router-dom";
import { apiRequest } from "../api";
import { useAppContext, ET_OPTS, formatInternalLoadNumber } from "../context/AppContext";

export default function QuickNotesDrawer({ load, isOpen, onClose, onNoteUpdate }) {
  const navigate = useNavigate();
  const { token } = useAppContext();

  const [notes, setNotes] = useState([]);
  const [loading, setLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [newNote, setNewNote] = useState("");

  const [editingNoteId, setEditingNoteId] = useState(null);
  const [editingMessage, setEditingMessage] = useState("");
  const [savingEdit, setSavingEdit] = useState(false);

  const textareaRef = useRef(null);

  // Fetch notes when drawer opens or load changes
  useEffect(() => {
    if (!isOpen || !load?.id || !token) return;

    let isMounted = true;
    setLoading(true);
    setError("");
    setEditingNoteId(null);
    setNewNote("");

    async function loadCommunications() {
      try {
        const data = await apiRequest(`/communications/${load.id}`, {}, token);
        if (isMounted) {
          const list = Array.isArray(data) ? data : (data.rows || []);
          setNotes(list);
          if (onNoteUpdate) {
            onNoteUpdate({
              loadId: load.id,
              count: list.length,
              latest: list[0] || null
            });
          }
        }
      } catch (err) {
        if (isMounted) setError(err.message || "Failed to load notes");
      } finally {
        if (isMounted) setLoading(false);
      }
    }

    loadCommunications();

    return () => {
      isMounted = false;
    };
  }, [isOpen, load?.id, token]);

  // Autofocus input when opened
  useEffect(() => {
    if (isOpen && !loading) {
      setTimeout(() => {
        textareaRef.current?.focus();
      }, 100);
    }
  }, [isOpen, loading]);

  // Close on Escape
  useEffect(() => {
    function handleKeyDown(e) {
      if (e.key === "Escape" && isOpen) {
        onClose();
      }
    }
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen || !load) return null;

  async function handleAddNote(e) {
    if (e) e.preventDefault();
    const trimmed = newNote.trim();
    if (!trimmed || submitting) return;

    setSubmitting(true);
    setError("");

    try {
      await apiRequest(
        "/communications",
        {
          method: "POST",
          body: JSON.stringify({
            load_id: load.id,
            message: trimmed,
            note_type: "note"
          })
        },
        token
      );

      // Re-fetch to get enriched user name
      const freshData = await apiRequest(`/communications/${load.id}`, {}, token);
      const updatedList = Array.isArray(freshData) ? freshData : (freshData.rows || []);
      setNotes(updatedList);
      setNewNote("");

      if (onNoteUpdate) {
        onNoteUpdate({
          loadId: load.id,
          count: updatedList.length,
          latest: updatedList[0] || null
        });
      }
    } catch (err) {
      setError(err.message || "Failed to add note");
    } finally {
      setSubmitting(false);
    }
  }

  async function handleSaveEdit(noteId) {
    const trimmed = editingMessage.trim();
    if (!trimmed || savingEdit) return;

    setSavingEdit(true);
    setError("");

    try {
      await apiRequest(
        `/communications/${noteId}`,
        {
          method: "PUT",
          body: JSON.stringify({ message: trimmed })
        },
        token
      );

      const updated = notes.map((n) =>
        n.id === noteId ? { ...n, message: trimmed, updated_at: new Date().toISOString() } : n
      );
      setNotes(updated);
      setEditingNoteId(null);
      setEditingMessage("");

      if (onNoteUpdate) {
        onNoteUpdate({
          loadId: load.id,
          count: updated.length,
          latest: updated[0] || null
        });
      }
    } catch (err) {
      setError(err.message || "Failed to update note");
    } finally {
      setSavingEdit(false);
    }
  }

  async function handleDeleteNote(note) {
    if (!window.confirm("Are you sure you want to delete this note?")) return;

    setError("");
    try {
      await apiRequest(`/communications/${note.id}`, { method: "DELETE" }, token);
      const remaining = notes.filter((n) => n.id !== note.id);
      setNotes(remaining);

      if (onNoteUpdate) {
        onNoteUpdate({
          loadId: load.id,
          count: remaining.length,
          latest: remaining[0] || null
        });
      }
    } catch (err) {
      setError(err.message || "Failed to delete note");
    }
  }

  function insertQuickTag(tag) {
    setNewNote((prev) => {
      const prefix = prev ? `${prev} ` : "";
      return `${prefix}[${tag}]: `;
    });
    textareaRef.current?.focus();
  }

  const QUICK_TAGS = ["Gate Code", "Detention", "Delayed", "Customs", "Checked In", "POD"];

  return (
    <div className="load-drawer-backdrop quick-notes-backdrop" onClick={onClose}>
      <aside
        className="load-drawer quick-notes-drawer"
        role="dialog"
        aria-modal="true"
        aria-label={`Notes for Load ${load.load_id}`}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Drawer Header */}
        <div className="quick-notes-header">
          <div className="quick-notes-title-group">
            <div className="quick-notes-badge-row">
              <span className="quick-notes-tag">Load #{load.load_id}</span>
              {load.internal_load_number && (
                <span className="quick-notes-internal-tag">
                  Int #{formatInternalLoadNumber(load.internal_load_number)}
                </span>
              )}
              <span className="quick-notes-stage-pill">{load.stage || "Active"}</span>
            </div>
            <div className="quick-notes-subinfo">
              <span><strong>Broker:</strong> {load.broker_name || "N/A"}</span>
              <span className="bullet-sep">•</span>
              <span><strong>Route:</strong> {load.pickup_city || "Origin"} ➔ {load.delivery_city || "Dest"}</span>
            </div>
          </div>

          <div className="quick-notes-header-actions">
            <button
              type="button"
              className="action-button workspace-link-btn"
              title="Open full load workspace"
              onClick={() => {
                onClose();
                navigate(`/loads/${load.id}`);
              }}
            >
              Full Workspace ↗
            </button>
            <button
              type="button"
              className="drawer-close-btn"
              onClick={onClose}
              aria-label="Close notes drawer"
            >
              ✕
            </button>
          </div>
        </div>

        {error && <div className="error-msg" style={{ marginBottom: "0.75rem" }}>{error}</div>}

        {/* Quick Add Note Area */}
        <div className="quick-notes-compose-card">
          <div className="quick-tags-row">
            <span className="quick-tags-label">Quick Tag:</span>
            {QUICK_TAGS.map((tag) => (
              <button
                key={tag}
                type="button"
                className="quick-tag-chip"
                onClick={() => insertQuickTag(tag)}
              >
                +{tag}
              </button>
            ))}
          </div>

          <textarea
            ref={textareaRef}
            className="quick-notes-textarea"
            placeholder="Type operational note... (e.g., Gate code 4492, detention starts at 14:00, customs clear)"
            value={newNote}
            onChange={(e) => setNewNote(e.target.value)}
            onKeyDown={(e) => {
              if ((e.ctrlKey || e.metaKey) && e.key === "Enter") {
                e.preventDefault();
                handleAddNote();
              }
            }}
            rows={3}
          />

          <div className="quick-notes-compose-footer">
            <span className="shortcut-hint">
              <kbd>Ctrl</kbd> + <kbd>Enter</kbd> to save
            </span>
            <button
              type="button"
              className="btn-primary quick-notes-submit-btn"
              disabled={submitting || !newNote.trim()}
              onClick={handleAddNote}
            >
              {submitting ? "Saving..." : "➕ Add Note"}
            </button>
          </div>
        </div>

        {/* Notes Feed */}
        <div className="quick-notes-feed-header">
          <h4 style={{ margin: 0, fontSize: "0.85rem", fontWeight: 700, color: "var(--ink)" }}>
            Note History ({notes.length})
          </h4>
        </div>

        <div className="quick-notes-feed">
          {loading ? (
            <div className="quick-notes-loading">
              <span className="inline-spinner" /> Loading notes...
            </div>
          ) : notes.length === 0 ? (
            <div className="quick-notes-empty">
              <span style={{ fontSize: "2rem", display: "block", marginBottom: "0.5rem" }}>📝</span>
              <p>No operational notes logged yet for Load #{load.load_id}.</p>
              <span className="subtext">Use the box above to log gate codes, driver updates, or broker alerts.</span>
            </div>
          ) : (
            notes.map((note) => {
              const isEditing = editingNoteId === note.id;
              const dateStr = note.created_at
                ? new Date(note.created_at).toLocaleString("en-CA", ET_OPTS)
                : "Unknown";

              return (
                <div key={note.id} className="quick-note-item">
                  <div className="quick-note-item-meta">
                    <div className="quick-note-author">
                      <span className="author-avatar">
                        {(note.created_by_name || "U")[0].toUpperCase()}
                      </span>
                      <strong className="author-name">{note.created_by_name || "User"}</strong>
                    </div>
                    <span className="quick-note-date">{dateStr}</span>
                  </div>

                  {isEditing ? (
                    <div className="quick-note-edit-box">
                      <textarea
                        className="quick-notes-textarea"
                        value={editingMessage}
                        onChange={(e) => setEditingMessage(e.target.value)}
                        onKeyDown={(e) => {
                          if ((e.ctrlKey || e.metaKey) && e.key === "Enter") {
                            e.preventDefault();
                            handleSaveEdit(note.id);
                          }
                        }}
                        rows={3}
                        autoFocus
                      />
                      <div className="quick-note-edit-actions">
                        <button
                          type="button"
                          className="action-button"
                          disabled={savingEdit}
                          onClick={() => handleSaveEdit(note.id)}
                        >
                          {savingEdit ? "Saving..." : "Save"}
                        </button>
                        <button
                          type="button"
                          className="action-button"
                          onClick={() => {
                            setEditingNoteId(null);
                            setEditingMessage("");
                          }}
                        >
                          Cancel
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="quick-note-content-row">
                      <div className="quick-note-text">{note.message}</div>
                      <div className="quick-note-actions">
                        <button
                          type="button"
                          className="text-button note-action-btn"
                          title="Edit note"
                          onClick={() => {
                            setEditingNoteId(note.id);
                            setEditingMessage(note.message);
                          }}
                        >
                          ✏️
                        </button>
                        <button
                          type="button"
                          className="text-button note-action-btn note-delete-btn"
                          title="Delete note"
                          onClick={() => handleDeleteNote(note)}
                        >
                          ✕
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>
      </aside>
    </div>
  );
}
