import React, { useEffect, useState } from "react";
import { 
  StyleSheet, 
  Text, 
  View, 
  FlatList, 
  ActivityIndicator, 
  TouchableOpacity, 
  Modal, 
  ScrollView,
  TextInput
} from "react-native";
import { request } from "../api/client";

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

export default function LoadsScreen() {
  const [loads, setLoads] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [selectedLoad, setSelectedLoad] = useState(null);
  const [detailsVisible, setDetailsVisible] = useState(false);
  
  // Edit mode states
  const [isEditing, setIsEditing] = useState(false);
  const [editBroker, setEditBroker] = useState("");
  const [editRate, setEditRate] = useState("");
  const [editStage, setEditStage] = useState("");
  const [editPuNumber, setEditPuNumber] = useState("");
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState("");

  const fetchLoads = async () => {
    setLoading(true);
    setError("");
    try {
      const data = await request("/loads?limit=50");
      const list = Array.isArray(data) ? data : data.rows || data.loads || [];
      setLoads(list);
    } catch (err) {
      setError(err.message || "Failed to load loads");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchLoads();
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

      // Merge updated values into the original load object to satisfy Zod validation schema (PUT requires full object)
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

      // Update local state views
      const updatedLoad = {
        ...selectedLoad,
        broker_name: editBroker,
        rate: rateNum,
        stage: editStage,
        pu_number: editPuNumber
      };
      setSelectedLoad(updatedLoad);
      setIsEditing(false);
      
      // Refresh loads list
      fetchLoads();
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

  if (loading && loads.length === 0) {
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
        <TouchableOpacity style={styles.retryButton} onPress={fetchLoads}>
          <Text style={styles.retryButtonText}>Retry</Text>
        </TouchableOpacity>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <FlatList
        data={loads}
        keyExtractor={(item) => String(item.id)}
        refreshing={loading}
        onRefresh={fetchLoads}
        renderItem={({ item }) => (
          <TouchableOpacity style={styles.card} onPress={() => openDetails(item)}>
            <View style={styles.cardHeader}>
              <Text style={styles.loadNumber}>Load #{item.internal_load_number || item.load_id}</Text>
              <View style={[styles.stageBadge, { backgroundColor: getStageColor(item.stage) }]}>
                <Text style={styles.stageText}>{item.stage}</Text>
              </View>
            </View>

            <View style={styles.routeContainer}>
              <View style={styles.routePoint}>
                <Text style={styles.routeLabel}>Origin</Text>
                <Text style={styles.routeText}>{item.pickup_city}</Text>
              </View>
              <Text style={styles.arrow}>➔</Text>
              <View style={styles.routePoint}>
                <Text style={styles.routeLabel}>Destination</Text>
                <Text style={styles.routeText}>{item.delivery_city}</Text>
              </View>
            </View>

            <View style={styles.cardFooter}>
              <Text style={styles.brokerText}>{item.broker_name || "Direct Shipper"}</Text>
              <Text style={styles.rateText}>
                ${Number(item.rate).toLocaleString()} {item.currency || "USD"}
              </Text>
            </View>
          </TouchableOpacity>
        )}
        ListEmptyComponent={
          <View style={styles.emptyContainer}>
            <Text style={styles.emptyText}>No loads found</Text>
          </View>
        }
      />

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
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#0a0f1d",
    padding: 12,
  },
  centerContainer: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    backgroundColor: "#0a0f1d",
    padding: 24,
  },
  card: {
    backgroundColor: "#1e293b",
    borderColor: "#334155",
    borderWidth: 1,
    borderRadius: 12,
    padding: 16,
    marginBottom: 12,
  },
  cardHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 12,
  },
  loadNumber: {
    fontSize: 16,
    fontWeight: "800",
    color: "#fff",
  },
  stageBadge: {
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 6,
  },
  stageText: {
    color: "#fff",
    fontSize: 11,
    fontWeight: "700",
    textTransform: "uppercase",
  },
  routeContainer: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    backgroundColor: "#0f172a",
    padding: 12,
    borderRadius: 8,
    marginBottom: 12,
  },
  routePoint: {
    flex: 1,
  },
  routeLabel: {
    fontSize: 10,
    color: "#64748b",
    fontWeight: "600",
    textTransform: "uppercase",
  },
  routeText: {
    fontSize: 13,
    fontWeight: "700",
    color: "#fff",
    marginTop: 2,
  },
  arrow: {
    color: "#64748b",
    fontSize: 16,
    marginHorizontal: 12,
  },
  cardFooter: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  brokerText: {
    fontSize: 12,
    color: "#94a3b8",
    fontWeight: "500",
  },
  rateText: {
    fontSize: 14,
    fontWeight: "700",
    color: "#fff",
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
  emptyContainer: {
    padding: 40,
    alignItems: "center",
  },
  emptyText: {
    color: "#94a3b8",
    fontSize: 14,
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
  sectionHeader: {
    fontSize: 12,
    color: "#dc2626",
    fontWeight: "800",
    textTransform: "uppercase",
    letterSpacing: 0.5,
    marginBottom: 10,
    borderBottomWidth: 1,
    borderBottomColor: "#334155",
    paddingBottom: 4,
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
