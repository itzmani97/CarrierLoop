import React, { useEffect, useState } from "react";
import { 
  StyleSheet, 
  Text, 
  View, 
  ScrollView, 
  ActivityIndicator, 
  TouchableOpacity, 
  Modal, 
  TextInput 
} from "react-native";
import { request } from "../api/client";
import { useAuth } from "../context/AuthContext";

const LOAD_STAGES = [
  "Booked",
  "Going to pickup",
  "at pickup",
  "Manifest pending",
  "Entry pending",
  "in yard",
  "Going to delivery",
  "At Delivery",
  "Delivered",
  "invoiced",
  "Cancelled"
];

export default function DashboardScreen() {
  const { logout, user } = useAuth();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  
  // Dashboard list tab state
  const [activeTab, setActiveTab] = useState("pickups");
  
  // Details & Edit modal state
  const [selectedLoad, setSelectedLoad] = useState(null);
  const [detailsVisible, setDetailsVisible] = useState(false);
  const [isEditing, setIsEditing] = useState(false);
  const [editBroker, setEditBroker] = useState("");
  const [editRate, setEditRate] = useState("");
  const [editStage, setEditStage] = useState("");
  const [editPuNumber, setEditPuNumber] = useState("");
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState("");

  const fetchDashboardData = async () => {
    setLoading(true);
    setError("");
    try {
      const summary = await request("/dashboard/summary");
      setData(summary);
    } catch (err) {
      setError(err.message || "Failed to load dashboard data");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchDashboardData();
  }, []);

  const openDetails = (load) => {
    setSelectedLoad(load);
    setDetailsVisible(true);
    
    // Pre-populate edit states
    setEditBroker(load.broker_name || "");
    setEditRate(String(load.rate || "0"));
    setEditStage(load.stage || "Booked");
    setEditPuNumber(load.pu_number || "");
    setIsEditing(false);
    setSaveError("");
  };

  const closeDetails = () => {
    setSelectedLoad(null);
    setDetailsVisible(false);
    setIsEditing(false);
    setSaveError("");
  };

  const handleSaveChanges = async () => {
    setSaving(true);
    setSaveError("");
    try {
      const rateNum = Number(editRate);
      if (isNaN(rateNum) || rateNum < 0) {
        throw new Error("Invalid rate amount");
      }

      // Merge updated values into the original load object for PUT
      const updatedBody = {
        load_id: selectedLoad.load_id,
        internal_load_number: selectedLoad.internal_load_number,
        pu_number: editPuNumber,
        broker_name: editBroker,
        pickup_city: selectedLoad.pickup_city,
        pickup_address: selectedLoad.pickup_address,
        pickup_datetime: selectedLoad.pickup_datetime,
        pickup_window_end: selectedLoad.pickup_window_end,
        delivery_city: selectedLoad.delivery_city,
        delivery_address: selectedLoad.delivery_address,
        delivery_datetime: selectedLoad.delivery_datetime,
        delivery_window_end: selectedLoad.delivery_window_end,
        rate: rateNum,
        currency: selectedLoad.currency || "USD",
        miles: Number(selectedLoad.miles) || 0,
        pars_paps: selectedLoad.pars_paps,
        customs_broker: selectedLoad.customs_broker,
        assigned_truck: selectedLoad.assigned_truck ? Number(selectedLoad.assigned_truck) : null,
        assigned_trailer: selectedLoad.assigned_trailer ? Number(selectedLoad.assigned_trailer) : null,
        assigned_driver: selectedLoad.assigned_driver ? Number(selectedLoad.assigned_driver) : null,
        stage: editStage,
        border_eta: selectedLoad.border_eta,
        customs_cleared_at: selectedLoad.customs_cleared_at,
        is_reefer: !!selectedLoad.is_reefer,
        is_hazmat: !!selectedLoad.is_hazmat,
        is_team: !!selectedLoad.is_team,
        is_high_priority: !!selectedLoad.is_high_priority,
        is_border_crossing: !!selectedLoad.is_border_crossing,
        is_split: !!selectedLoad.is_split,
        customer_id: selectedLoad.customer_id ? Number(selectedLoad.customer_id) : null
      };

      await request(`/loads/${selectedLoad.id}`, {
        method: "PUT",
        body: updatedBody
      });

      // Update local state view
      const updatedLoad = {
        ...selectedLoad,
        broker_name: editBroker,
        rate: rateNum,
        stage: editStage,
        pu_number: editPuNumber
      };
      setSelectedLoad(updatedLoad);
      setIsEditing(false);
      
      // Refresh Dashboard summary counts and lists
      fetchDashboardData();
    } catch (err) {
      setSaveError(err.message || "Failed to update load");
    } finally {
      setSaving(false);
    }
  };

  const getStageColor = (stage) => {
    switch (stage) {
      case "Booked": return "#3b82f6";
      case "Delivered": return "#10b981";
      case "invoiced": return "#6366f1";
      case "Cancelled": return "#64748b";
      default: return "#f59e0b";
    }
  };

  const getActiveList = () => {
    if (!data) return [];
    if (activeTab === "pickups") return data.pickups_today || [];
    if (activeTab === "deliveries") return data.deliveries_today || [];
    if (activeTab === "transit") return data.active_transit_loads || [];
    return [];
  };

  if (loading && !data) {
    return (
      <View style={styles.centerContainer}>
        <ActivityIndicator size="large" color="#dc2626" />
      </View>
    );
  }

  if (error) {
    return (
      <View style={styles.centerContainer}>
        <Text style={styles.errorText}>{error}</Text>
        <TouchableOpacity style={styles.retryButton} onPress={fetchDashboardData}>
          <Text style={styles.retryButtonText}>Retry</Text>
        </TouchableOpacity>
      </View>
    );
  }

  const activeList = getActiveList();

  return (
    <ScrollView style={styles.container} nestedScrollEnabled={true}>
      <View style={styles.header}>
        <Text style={styles.welcomeText}>Welcome,</Text>
        <Text style={styles.orgText}>{user?.organization_name || "Administrator"}</Text>
      </View>

      {/* KPI Cards Grid */}
      <View style={styles.grid}>
        <View style={styles.card}>
          <Text style={styles.cardTitle}>On-Time Delivery</Text>
          <Text style={[styles.cardValue, { color: "#10b981" }]}>
            {data?.on_time_percentage ?? "100"}%
          </Text>
        </View>

        <View style={styles.card}>
          <Text style={styles.cardTitle}>Idle Trucks</Text>
          <Text style={[styles.cardValue, { color: "#f59e0b" }]}>
            {data?.trucks_idle ?? "0"}
          </Text>
        </View>

        <View style={styles.card}>
          <Text style={styles.cardTitle}>Loads at Risk</Text>
          <Text style={[styles.cardValue, { color: "#ef4444" }]}>
            {data?.loads_at_risk ?? "0"}
          </Text>
        </View>

        <View style={styles.card}>
          <Text style={styles.cardTitle}>Monthly Revenue</Text>
          <Text style={[styles.cardValue, { color: "#3b82f6" }]}>
            ${data?.monthly_revenue?.toLocaleString() ?? "0"}
          </Text>
        </View>
      </View>

      {/* Sub Navigation Bar for lists */}
      <View style={styles.tabContainer}>
        {[
          { key: "pickups", label: `Pickups (${data?.pickups_today?.length || 0})` },
          { key: "deliveries", label: `Deliveries (${data?.deliveries_today?.length || 0})` },
          { key: "transit", label: `In Transit (${data?.active_transit_loads?.length || 0})` },
          { key: "border", label: "Border Balance" }
        ].map((tab) => (
          <TouchableOpacity
            key={tab.key}
            style={[styles.tabButton, activeTab === tab.key && styles.tabButtonActive]}
            onPress={() => setActiveTab(tab.key)}
          >
            <Text style={[styles.tabText, activeTab === tab.key && styles.tabTextActive]}>
              {tab.label}
            </Text>
          </TouchableOpacity>
        ))}
      </View>

      {/* List / Table Contents */}
      {activeTab === "border" ? (
        <View style={styles.balanceContainer}>
          <Text style={styles.sectionHeader}>Cross-Border Balance</Text>
          {data?.cross_border_balance && data.cross_border_balance.length > 0 ? (
            data.cross_border_balance.map((item, idx) => (
              <View key={idx} style={styles.balanceRow}>
                <View>
                  <Text style={styles.balanceSideText}>{item.side === "US" ? "🇺🇸 Heading to US" : "🇨🇦 Heading to Canada"}</Text>
                  <Text style={styles.balanceStatusText}>{item.status}</Text>
                </View>
                <View style={styles.balanceCounts}>
                  <Text style={styles.balanceCountDetail}>Pickups: {item.pickups}</Text>
                  <Text style={styles.balanceCountDetail}>Deliveries: {item.deliveries}</Text>
                </View>
              </View>
            ))
          ) : (
            <Text style={styles.noDataText}>No cross border balance data available</Text>
          )}
        </View>
      ) : (
        <View style={{ marginBottom: 20 }}>
          {activeList.length > 0 ? (
            activeList.map((item) => (
              <TouchableOpacity key={item.id} style={styles.loadItemCard} onPress={() => openDetails(item)}>
                <View style={styles.loadItemHeader}>
                  <Text style={styles.loadItemTitle}>Load #{item.internal_load_number || item.load_id}</Text>
                  <View style={[styles.stageBadge, { backgroundColor: getStageColor(item.stage) }]}>
                    <Text style={styles.stageText}>{item.stage}</Text>
                  </View>
                </View>
                
                <Text style={styles.loadItemRoute}>
                  {item.pickup_city} ➔ {item.delivery_city}
                </Text>

                <View style={styles.loadItemFooter}>
                  <Text style={styles.loadItemBroker}>{item.broker_name || "Direct Shipper"}</Text>
                  <Text style={styles.loadItemDriver}>
                    Driver: {item.driver_name || "Unassigned"}
                  </Text>
                </View>
              </TouchableOpacity>
            ))
          ) : (
            <View style={styles.emptyContainer}>
              <Text style={styles.noDataText}>No {activeTab} for today</Text>
            </View>
          )}
        </View>
      )}

      <TouchableOpacity style={styles.logoutButton} onPress={logout}>
        <Text style={styles.logoutButtonText}>Sign Out</Text>
      </TouchableOpacity>

      {/* Details / Edit Modal */}
      <Modal
        visible={detailsVisible}
        animationType="slide"
        transparent={true}
        onRequestClose={closeDetails}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalContent}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>
                {isEditing ? "Edit Load" : `Load Details #${selectedLoad?.internal_load_number || selectedLoad?.load_id}`}
              </Text>
              <View style={{ flexDirection: "row", alignItems: "center" }}>
                {!isEditing && (
                  <TouchableOpacity style={styles.editToggleBtn} onPress={() => setIsEditing(true)}>
                    <Text style={styles.editToggleBtnText}>Edit</Text>
                  </TouchableOpacity>
                )}
                <TouchableOpacity style={styles.closeButton} onPress={closeDetails}>
                  <Text style={styles.closeButtonText}>✕</Text>
                </TouchableOpacity>
              </View>
            </View>

            <ScrollView style={styles.modalBody}>
              {saveError ? <Text style={styles.saveErrorText}>{saveError}</Text> : null}

              {isEditing ? (
                // Edit Form
                <View style={styles.editForm}>
                  <Text style={styles.inputLabel}>Stage / Status</Text>
                  <View style={styles.stagePickerContainer}>
                    {LOAD_STAGES.map((s) => (
                      <TouchableOpacity
                        key={s}
                        style={[styles.stageSelectOption, editStage === s && styles.stageSelectOptionActive]}
                        onPress={() => setEditStage(s)}
                      >
                        <Text style={[styles.stageSelectText, editStage === s && styles.stageSelectTextActive]}>
                          {s}
                        </Text>
                      </TouchableOpacity>
                    ))}
                  </View>

                  <Text style={styles.inputLabel}>Broker / Customer Name</Text>
                  <TextInput
                    style={styles.input}
                    value={editBroker}
                    onChangeText={setEditBroker}
                    placeholder="Broker Name"
                    placeholderTextColor="#64748b"
                  />

                  <Text style={styles.inputLabel}>Rate Amount ({selectedLoad?.currency || "USD"})</Text>
                  <TextInput
                    style={styles.input}
                    value={editRate}
                    onChangeText={setEditRate}
                    keyboardType="numeric"
                    placeholder="Rate"
                    placeholderTextColor="#64748b"
                  />

                  <Text style={styles.inputLabel}>PU Number</Text>
                  <TextInput
                    style={styles.input}
                    value={editPuNumber}
                    onChangeText={setEditPuNumber}
                    placeholder="PU Number"
                    placeholderTextColor="#64748b"
                  />

                  <View style={styles.editActions}>
                    <TouchableOpacity 
                      style={[styles.actionBtn, styles.cancelBtn]} 
                      onPress={() => setIsEditing(false)}
                      disabled={saving}
                    >
                      <Text style={styles.actionBtnText}>Cancel</Text>
                    </TouchableOpacity>
                    <TouchableOpacity 
                      style={[styles.actionBtn, styles.saveBtn]} 
                      onPress={handleSaveChanges}
                      disabled={saving}
                    >
                      {saving ? (
                        <ActivityIndicator color="#fff" />
                      ) : (
                        <Text style={styles.actionBtnText}>Save</Text>
                      )}
                    </TouchableOpacity>
                  </View>
                </View>
              ) : (
                // Display Details
                <View>
                  <View style={styles.detailRow}>
                    <Text style={styles.detailLabel}>Stage:</Text>
                    <View style={[styles.stageBadge, { backgroundColor: getStageColor(selectedLoad?.stage) }]}>
                      <Text style={styles.stageText}>{selectedLoad?.stage}</Text>
                    </View>
                  </View>

                  <View style={styles.detailRow}>
                    <Text style={styles.detailLabel}>Broker/Shipper:</Text>
                    <Text style={styles.detailValue}>{selectedLoad?.broker_name || "-"}</Text>
                  </View>

                  <View style={styles.detailRow}>
                    <Text style={styles.detailLabel}>PU Number:</Text>
                    <Text style={styles.detailValue}>{selectedLoad?.pu_number || "-"}</Text>
                  </View>

                  <View style={styles.detailRow}>
                    <Text style={styles.detailLabel}>Rate:</Text>
                    <Text style={styles.detailValue}>
                      ${Number(selectedLoad?.rate).toLocaleString()} {selectedLoad?.currency || "USD"}
                    </Text>
                  </View>

                  <View style={styles.detailSection}>
                    <Text style={styles.sectionHeader}>Route Schedule</Text>
                    <Text style={styles.routeHeaderLabel}>Pickup:</Text>
                    <Text style={styles.routeAddress}>{selectedLoad?.pickup_address || selectedLoad?.pickup_city}</Text>
                    <Text style={styles.routeDate}>{selectedLoad?.pickup_datetime ? new Date(selectedLoad.pickup_datetime).toLocaleString() : ""}</Text>

                    <Text style={[styles.routeHeaderLabel, { marginTop: 12 }]}>Delivery:</Text>
                    <Text style={styles.routeAddress}>{selectedLoad?.delivery_address || selectedLoad?.delivery_city}</Text>
                    <Text style={styles.routeDate}>{selectedLoad?.delivery_datetime ? new Date(selectedLoad.delivery_datetime).toLocaleString() : ""}</Text>
                  </View>

                  <View style={styles.detailSection}>
                    <Text style={styles.sectionHeader}>Equipment & Crew</Text>
                    <View style={styles.detailRow}>
                      <Text style={styles.detailLabel}>Assigned Driver:</Text>
                      <Text style={styles.detailValue}>{selectedLoad?.driver_name || "Unassigned"}</Text>
                    </View>
                    <View style={styles.detailRow}>
                      <Text style={styles.detailLabel}>Assigned Truck Unit:</Text>
                      <Text style={styles.detailValue}>{selectedLoad?.truck_unit || "Unassigned"}</Text>
                    </View>
                    <View style={styles.detailRow}>
                      <Text style={styles.detailLabel}>Assigned Trailer:</Text>
                      <Text style={styles.detailValue}>{selectedLoad?.trailer_number || "Unassigned"}</Text>
                    </View>
                  </View>
                </View>
              )}
            </ScrollView>
          </View>
        </View>
      </Modal>
    </ScrollView>
  );
}

  // ═══════════════════════════════════════════════════════════════════════════
  // STYLES
  // ═══════════════════════════════════════════════════════════════════════════

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#0a0f1d",
    padding: 16,
  },
  centerContainer: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    backgroundColor: "#0a0f1d",
    padding: 24,
  },
  header: {
    marginBottom: 20,
    marginTop: 8,
  },
  welcomeText: {
    fontSize: 13,
    color: "#94a3b8",
    fontWeight: "500",
  },
  orgText: {
    fontSize: 20,
    fontWeight: "800",
    color: "#fff",
    marginTop: 2,
  },
  grid: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "space-between",
    marginBottom: 16,
  },
  card: {
    width: "48%",
    backgroundColor: "#1e293b",
    borderColor: "#334155",
    borderWidth: 1,
    borderRadius: 12,
    padding: 14,
    marginBottom: 12,
    justifyContent: "center",
  },
  cardTitle: {
    fontSize: 11,
    color: "#94a3b8",
    fontWeight: "600",
    textTransform: "uppercase",
    letterSpacing: 0.5,
  },
  cardValue: {
    fontSize: 18,
    fontWeight: "800",
    color: "#fff",
    marginTop: 6,
  },
  tabContainer: {
    flexDirection: "row",
    backgroundColor: "#1e293b",
    borderRadius: 8,
    padding: 3,
    marginBottom: 16,
    flexWrap: "wrap",
  },
  tabButton: {
    width: "50%",
    paddingVertical: 8,
    alignItems: "center",
    borderRadius: 6,
  },
  tabButtonActive: {
    backgroundColor: "#0f172a",
  },
  tabText: {
    fontSize: 12,
    fontWeight: "600",
    color: "#94a3b8",
  },
  tabTextActive: {
    color: "#fff",
  },
  balanceContainer: {
    backgroundColor: "#1e293b",
    borderRadius: 12,
    padding: 16,
    borderWidth: 1,
    borderColor: "#334155",
    marginBottom: 20,
  },
  sectionHeader: {
    fontSize: 12,
    color: "#dc2626",
    fontWeight: "800",
    textTransform: "uppercase",
    letterSpacing: 0.5,
    marginBottom: 12,
    borderBottomWidth: 1,
    borderBottomColor: "#334155",
    paddingBottom: 4,
  },
  balanceRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: "#334155",
  },
  balanceSideText: {
    fontSize: 14,
    fontWeight: "700",
    color: "#fff",
  },
  balanceStatusText: {
    fontSize: 12,
    color: "#94a3b8",
    marginTop: 2,
    fontWeight: "500",
  },
  balanceCounts: {
    alignItems: "flex-end",
  },
  balanceCountDetail: {
    fontSize: 12,
    color: "#fff",
    fontWeight: "600",
  },
  loadItemCard: {
    backgroundColor: "#1e293b",
    borderColor: "#334155",
    borderWidth: 1,
    borderRadius: 12,
    padding: 14,
    marginBottom: 10,
  },
  loadItemHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 8,
  },
  loadItemTitle: {
    fontSize: 14,
    fontWeight: "800",
    color: "#fff",
  },
  stageBadge: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 4,
  },
  stageText: {
    color: "#fff",
    fontSize: 10,
    fontWeight: "700",
    textTransform: "uppercase",
  },
  loadItemRoute: {
    fontSize: 13,
    fontWeight: "700",
    color: "#3b82f6",
    marginVertical: 4,
  },
  loadItemFooter: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginTop: 6,
    borderTopWidth: 1,
    borderTopColor: "#334155",
    paddingTop: 6,
  },
  loadItemBroker: {
    fontSize: 11,
    color: "#94a3b8",
    fontWeight: "500",
  },
  loadItemDriver: {
    fontSize: 11,
    color: "#94a3b8",
    fontWeight: "600",
  },
  emptyContainer: {
    padding: 30,
    alignItems: "center",
    backgroundColor: "#1e293b",
    borderRadius: 12,
    borderWidth: 1,
    borderColor: "#334155",
  },
  noDataText: {
    color: "#94a3b8",
    fontSize: 13,
    textAlign: "center",
  },
  errorText: {
    color: "#ef4444",
    fontSize: 15,
    fontWeight: "600",
    textAlign: "center",
    marginBottom: 16,
  },
  retryButton: {
    backgroundColor: "#1e293b",
    paddingVertical: 10,
    paddingHorizontal: 20,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: "#334155",
  },
  retryButtonText: {
    color: "#fff",
    fontSize: 14,
    fontWeight: "700",
  },
  logoutButton: {
    backgroundColor: "#1e293b",
    borderColor: "#ef4444",
    borderWidth: 1,
    borderRadius: 8,
    height: 48,
    justifyContent: "center",
    alignItems: "center",
    marginTop: 16,
    marginBottom: 40,
  },
  logoutButtonText: {
    color: "#ef4444",
    fontSize: 14,
    fontWeight: "700",
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: "rgba(0, 0, 0, 0.7)",
    justify("flex-end"),
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: "rgba(0, 0, 0, 0.7)",
    justifyContent: "flex-end",
  },
  modalContent: {
    backgroundColor: "#0f172a",
    borderTopLeftRadius: 16,
    borderTopRightRadius: 16,
    padding: 20,
    maxHeight: "85%",
  },
  modalHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    borderBottomWidth: 1,
    borderBottomColor: "#334155",
    paddingBottom: 16,
    marginBottom: 16,
  },
  modalTitle: {
    fontSize: 18,
    fontWeight: "800",
    color: "#fff",
    flex: 1,
  },
  editToggleBtn: {
    backgroundColor: "#1e293b",
    paddingVertical: 6,
    paddingHorizontal: 16,
    borderRadius: 6,
    marginRight: 10,
    borderColor: "#334155",
    borderWidth: 1,
  },
  editToggleBtnText: {
    color: "#3b82f6",
    fontSize: 13,
    fontWeight: "700",
  },
  closeButton: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: "#1e293b",
    justifyContent: "center",
    alignItems: "center",
  },
  closeButtonText: {
    color: "#94a3b8",
    fontSize: 14,
    fontWeight: "700",
  },
  modalBody: {
    marginBottom: 20,
  },
  saveErrorText: {
    color: "#ef4444",
    backgroundColor: "rgba(239, 68, 68, 0.1)",
    padding: 10,
    borderRadius: 8,
    fontSize: 13,
    fontWeight: "600",
    marginBottom: 16,
    textAlign: "center",
  },
  detailRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 12,
  },
  detailLabel: {
    fontSize: 13,
    color: "#94a3b8",
    fontWeight: "500",
  },
  detailValue: {
    fontSize: 14,
    fontWeight: "700",
    color: "#fff",
  },
  detailSection: {
    backgroundColor: "#1e293b",
    borderRadius: 10,
    padding: 14,
    marginVertical: 12,
    borderWidth: 1,
    borderColor: "#334155",
  },
  routeHeaderLabel: {
    fontSize: 11,
    color: "#94a3b8",
    fontWeight: "700",
  },
  routeAddress: {
    fontSize: 13,
    color: "#fff",
    fontWeight: "600",
    marginTop: 2,
  },
  routeDate: {
    fontSize: 12,
    color: "#64748b",
    marginTop: 2,
  },
  editForm: {
    width: "100%",
  },
  inputLabel: {
    fontSize: 12,
    color: "#94a3b8",
    fontWeight: "700",
    textTransform: "uppercase",
    marginBottom: 6,
    marginTop: 10,
  },
  input: {
    backgroundColor: "#1e293b",
    color: "#fff",
    height: 48,
    borderRadius: 8,
    paddingHorizontal: 12,
    fontSize: 14,
    borderWidth: 1,
    borderColor: "#334155",
    marginBottom: 12,
  },
  stagePickerContainer: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
    marginBottom: 12,
  },
  stageSelectOption: {
    backgroundColor: "#1e293b",
    borderColor: "#334155",
    borderWidth: 1,
    paddingVertical: 6,
    paddingHorizontal: 12,
    borderRadius: 16,
  },
  stageSelectOptionActive: {
    backgroundColor: "#3b82f6",
    borderColor: "#3b82f6",
  },
  stageSelectText: {
    color: "#94a3b8",
    fontSize: 12,
    fontWeight: "600",
  },
  stageSelectTextActive: {
    color: "#fff",
    fontWeight: "700",
  },
  editActions: {
    flexDirection: "row",
    justifyContent: "space-between",
    marginTop: 16,
    gap: 12,
  },
  actionBtn: {
    flex: 1,
    height: 48,
    borderRadius: 8,
    justifyContent: "center",
    alignItems: "center",
  },
  cancelBtn: {
    backgroundColor: "#1e293b",
    borderWidth: 1,
    borderColor: "#334155",
  },
  saveBtn: {
    backgroundColor: "#dc2626",
  },
  actionBtnText: {
    color: "#fff",
    fontSize: 14,
    fontWeight: "700",
  },
});
