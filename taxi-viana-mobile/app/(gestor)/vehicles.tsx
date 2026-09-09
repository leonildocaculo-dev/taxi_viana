import { useEffect, useState, useCallback } from "react";
import {
  View,
  Text,
  FlatList,
  StyleSheet,
  SafeAreaView,
  ActivityIndicator,
  TouchableOpacity,
  RefreshControl,
  TextInput,
  Modal,
  Alert,
  ScrollView,
  Dimensions,
} from "react-native";
import {
  fetchVehicles,
  saveVehicle,
  deleteVehicle,
  fetchUsers,
  assignDriverToVehicle,
  assignConductorToVehicle,
  AppUserProfile,
} from "../../services/firestore";
import { Vehicle } from "../../types/vehicle.types";
import { COLORS, SHADOWS } from "../../utils/constants";
import { Button } from "../../components/ui/Button";
import { SidebarNav } from "../../components/ui/SidebarNav";
import { PassengerHeaderNav } from "../../components/ui/PassengerHeaderNav";

const STATUS_COLOR: Record<string, string> = {
  ativo: COLORS.success,
  inativo: COLORS.textMuted,
};

export default function Vehicles() {
  const [vehicles, setVehicles] = useState<Vehicle[]>([]);
  const [drivers, setDrivers] = useState<AppUserProfile[]>([]);
  const [conductors, setConductors] = useState<AppUserProfile[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  // Modal de Criação / Edição de Viatura
  const [modalVisible, setModalVisible] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [modelo, setModelo] = useState("");
  const [matricula, setMatricula] = useState("");
  const [capacidade, setCapacidade] = useState("15");
  const [saving, setSaving] = useState(false);

  // Modal de Troca / Atribuição de Motorista
  const [assignModalVisible, setAssignModalVisible] = useState(false);
  const [selectedVehicle, setSelectedVehicle] = useState<Vehicle | null>(null);
  const [assigningDriver, setAssigningDriver] = useState(false);
  const [assignTab, setAssignTab] = useState<"motorista" | "cobrador">("motorista");

  const loadData = useCallback(async () => {
    try {
      const [vehiclesData, usersData] = await Promise.all([fetchVehicles(), fetchUsers()]);
      setVehicles(vehiclesData || []);
      setDrivers((usersData || []).filter((u) => u.tipo === "motorista"));
      setConductors((usersData || []).filter((u) => u.tipo === "cobrador"));
    } catch (err: any) {
      console.error("Erro ao carregar viaturas ou motoristas:", err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const onRefresh = async () => {
    setRefreshing(true);
    await loadData();
    setRefreshing(false);
  };

  const handleOpenAddModal = () => {
    setEditingId(null);
    setModelo("");
    setMatricula("");
    setCapacidade("15");
    setModalVisible(true);
  };

  const handleOpenEditModal = (v: Vehicle) => {
    setEditingId(v.id);
    setModelo(v.modelo);
    setMatricula(v.matricula);
    setCapacidade(String(v.capacidade));
    setModalVisible(true);
  };

  const handleSaveVehicle = async () => {
    if (!modelo.trim() || !matricula.trim()) {
      Alert.alert("Campos Obrigatórios", "Insere o modelo e a matrícula.");
      return;
    }

    setSaving(true);
    try {
      await saveVehicle(
        {
          modelo: modelo.trim(),
          matricula: matricula.trim().toUpperCase(),
          capacidade: parseInt(capacidade) || 15,
          status: "ativo",
        },
        editingId || undefined
      );

      Alert.alert("✅ Sucesso", editingId ? "Viatura atualizada!" : "Viatura adicionada com sucesso!");
      setModalVisible(false);
      loadData();
    } catch (err) {
      console.error("Erro ao guardar viatura:", err);
      Alert.alert("Erro", "Falha ao guardar viatura.");
    } finally {
      setSaving(false);
    }
  };

  const handleOpenAssignModal = (v: Vehicle) => {
    setSelectedVehicle(v);
    setAssignTab("motorista");
    setAssignModalVisible(true);
  };

  // O cobrador tem de ficar ligado à viatura para que as viagens da tripulação
  // apareçam no painel dele (é por aqui que trips.conductorId é preenchido).
  const handleAssignConductor = async (conductor: AppUserProfile | null) => {
    if (!selectedVehicle) return;
    setAssigningDriver(true);
    try {
      await assignConductorToVehicle(
        selectedVehicle.id,
        conductor?.uid || null,
        conductor?.nome || conductor?.email || null
      );
      Alert.alert(
        "✅ Cobrador Atualizado",
        conductor ? "Cobrador associado com sucesso a esta viatura!" : "Cobrador removido da viatura."
      );
      setAssignModalVisible(false);
      setSelectedVehicle(null);
      loadData();
    } catch (err: any) {
      console.error("Erro ao atribuir cobrador:", err);
      Alert.alert("Erro", "Não foi possível atribuir o cobrador.");
    } finally {
      setAssigningDriver(false);
    }
  };

  const handleAssignDriver = async (driverUid: string | null) => {
    if (!selectedVehicle) return;
    setAssigningDriver(true);

    try {
      await assignDriverToVehicle(selectedVehicle.id, driverUid, selectedVehicle.motoristaId);
      Alert.alert("✅ Motorista Atribuído", driverUid ? "Motorista associado com sucesso a esta viatura!" : "Viatura desvinculada.");
      setAssignModalVisible(false);
      setSelectedVehicle(null);
      loadData();
    } catch (err: any) {
      console.error("Erro ao atribuir motorista:", err);
      Alert.alert("Erro", "Não foi possível atribuir o motorista.");
    } finally {
      setAssigningDriver(false);
    }
  };

  const handleDeleteVehicle = (id: string) => {
    Alert.alert("Eliminar Viatura", "Tens a certeza que queres desativar esta viatura?", [
      { text: "Cancelar", style: "cancel" },
      {
        text: "Eliminar",
        style: "destructive",
        onPress: async () => {
          try {
            await deleteVehicle(id);
            loadData();
          } catch (err) {
            console.error("Erro ao eliminar viatura:", err);
            Alert.alert("Erro", "Falha ao remover viatura.");
          }
        },
      },
    ]);
  };

  if (loading) {
    return (
      <View style={styles.centered}>
        <ActivityIndicator size="large" color={COLORS.primary} />
      </View>
    );
  }

  const { width } = Dimensions.get("window");
  const isLargeScreen = width >= 768;

  return (
    <SafeAreaView style={styles.container}>
      <View style={{ flex: 1, flexDirection: isLargeScreen ? "row" : "column" }}>
        <SidebarNav />
        <View style={{ flex: 1 }}>
          {/* No telemovel o SidebarNav nao aparece: e este cabecalho que
              da acesso ao menu completo do Gestor. */}
          <PassengerHeaderNav title="🚕 Viaturas & Tripulação" subtitle="Frota e atribuição de equipas" />
      {/* HEADER */}
      <View style={styles.header}>
        <Text style={styles.headerTitle}>Gestão de Viaturas & Trocas</Text>
        <TouchableOpacity onPress={handleOpenAddModal} style={styles.addBtn}>
          <Text style={styles.addBtnText}>+ Adicionar</Text>
        </TouchableOpacity>
      </View>

      {/* LISTA DE VIATURAS */}
      <FlatList
        data={vehicles}
        keyExtractor={(item) => item.id}
        contentContainerStyle={vehicles.length === 0 ? styles.emptyContainer : styles.list}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={onRefresh} colors={[COLORS.primary]} />
        }
        ListEmptyComponent={
          <View style={styles.empty}>
            <Text style={styles.emptyIcon}>🚕</Text>
            <Text style={styles.emptyTitle}>Sem informação disponível</Text>
            <Text style={styles.emptySubtitle}>
              Nenhuma viatura cadastrada na Firestore para a frota do município de Viana.
            </Text>
          </View>
        }
        renderItem={({ item }) => (
          <View style={[styles.card, SHADOWS.small]}>
            <View style={styles.cardMain}>
              <View style={styles.cardHeaderRow}>
                <Text style={styles.modelo}>{item.modelo}</Text>
                <View style={[styles.statusBadge, { backgroundColor: STATUS_COLOR[item.status] || COLORS.textMuted }]}>
                  <Text style={styles.statusText}>{item.status}</Text>
                </View>
              </View>

              <Text style={styles.matricula}>🚘 Matrícula: {item.matricula}</Text>
              <Text style={styles.capacidade}>👥 Capacidade: {item.capacidade} Lugares</Text>

              {/* TRIPULAÇÃO ATRIBUÍDA */}
              <View style={styles.driverBox}>
                <Text style={styles.driverBoxTitle}>👤 Motorista:</Text>
                <Text style={styles.driverBoxName}>
                  {item.motoristaId ? `🚘 ${item.motoristaNome || "Atribuído"}` : "⚠️ Sem Motorista Atribuído"}
                </Text>
                <Text style={styles.driverBoxTitle}>🎟️ Cobrador:</Text>
                <Text style={styles.driverBoxName}>
                  {item.cobradorId ? `🎟️ ${(item as any).cobradorNome || "Atribuído"}` : "⚠️ Sem Cobrador Atribuído"}
                </Text>
              </View>

              {/* AÇÕES DE GESTÃO */}
              <View style={styles.cardActionsRow}>
                <TouchableOpacity onPress={() => handleOpenAssignModal(item)} style={styles.assignBtn}>
                  <Text style={styles.assignBtnText}>🔄 Gerir Tripulação</Text>
                </TouchableOpacity>

                <View style={{ flexDirection: "row", gap: 6 }}>
                  <TouchableOpacity onPress={() => handleOpenEditModal(item)} style={styles.iconBtn}>
                    <Text style={{ fontSize: 14 }}>✏️</Text>
                  </TouchableOpacity>
                  <TouchableOpacity onPress={() => handleDeleteVehicle(item.id)} style={[styles.iconBtn, { backgroundColor: COLORS.dangerBg }]}>
                    <Text style={{ fontSize: 14 }}>🗑️</Text>
                  </TouchableOpacity>
                </View>
              </View>
            </View>
          </View>
        )}
      />

      {/* MODAL ADICIONAR / EDITAR VIATURA */}
      <Modal visible={modalVisible} animationType="fade" transparent>
        <View style={styles.modalBg}>
          <View style={[styles.modalCard, SHADOWS.large]}>
            <Text style={styles.modalTitle}>
              {editingId ? "✏️ Editar Viatura" : "+ Nova Viatura da Frota"}
            </Text>

            <Text style={styles.label}>Modelo da Viatura</Text>
            <TextInput
              style={styles.input}
              placeholder="Ex: Toyota Hiace (Candongueiro)"
              placeholderTextColor={COLORS.textMuted}
              value={modelo}
              onChangeText={setModelo}
            />

            <Text style={styles.label}>Matrícula</Text>
            <TextInput
              style={styles.input}
              placeholder="Ex: LD-00-00-XX"
              placeholderTextColor={COLORS.textMuted}
              value={matricula}
              onChangeText={setMatricula}
            />

            <Text style={styles.label}>Capacidade (Lugares)</Text>
            <TextInput
              style={styles.input}
              placeholder="15"
              placeholderTextColor={COLORS.textMuted}
              keyboardType="numeric"
              value={capacidade}
              onChangeText={setCapacidade}
            />

            <View style={styles.modalButtons}>
              <Button
                title="Cancelar"
                variant="secondary"
                onPress={() => setModalVisible(false)}
                style={{ flex: 1 }}
              />
              <Button
                title="Guardar"
                onPress={handleSaveVehicle}
                loading={saving}
                style={{ flex: 1 }}
              />
            </View>
          </View>
        </View>
      </Modal>

      {/* MODAL DE ATRIBUIÇÃO / TROCA DE MOTORISTA */}
      <Modal visible={assignModalVisible} animationType="slide" transparent>
        <View style={styles.modalBg}>
          <View style={[styles.modalCard, SHADOWS.large, { maxHeight: 520 }]}>
            <Text style={styles.modalTitle}>🔄 Gerir Tripulação da Viatura</Text>
            <Text style={{ fontSize: 13, color: COLORS.textSecondary, marginBottom: 12 }}>
              Viatura: <Text style={{ fontWeight: "800", color: COLORS.primary }}>{selectedVehicle?.modelo} ({selectedVehicle?.matricula})</Text>
            </Text>

            {assigningDriver ? (
              <ActivityIndicator color={COLORS.primary} style={{ marginVertical: 30 }} />
            ) : (
              <ScrollView showsVerticalScrollIndicator={false} style={{ maxHeight: 320 }}>
                <View style={{ flexDirection: "row", gap: 8, marginBottom: 12 }}>
                  <TouchableOpacity
                    style={[styles.tabChip, assignTab === "motorista" && styles.tabChipActive]}
                    onPress={() => setAssignTab("motorista")}
                  >
                    <Text style={[styles.tabChipText, assignTab === "motorista" && styles.tabChipTextActive]}>
                      🚘 Motorista
                    </Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={[styles.tabChip, assignTab === "cobrador" && styles.tabChipActive]}
                    onPress={() => setAssignTab("cobrador")}
                  >
                    <Text style={[styles.tabChipText, assignTab === "cobrador" && styles.tabChipTextActive]}>
                      🎟️ Cobrador
                    </Text>
                  </TouchableOpacity>
                </View>

                {assignTab === "motorista" ? (
                  <>
                    <TouchableOpacity
                      style={styles.driverChoiceChip}
                      onPress={() => handleAssignDriver(null)}
                    >
                      <Text style={{ fontWeight: "700", color: COLORS.danger }}>
                        ⚠️ Remover Motorista Atual (Deixar Viatura Livre)
                      </Text>
                    </TouchableOpacity>

                    <Text style={styles.pickerHint}>SELECIONA O MOTORISTA:</Text>

                    {drivers.length === 0 ? (
                      <Text style={styles.pickerEmpty}>Nenhum motorista registado.</Text>
                    ) : (
                      drivers.map((d) => {
                        const isSelected = selectedVehicle?.motoristaId === d.uid;
                        return (
                          <TouchableOpacity
                            key={d.uid}
                            style={[styles.driverChoiceChip, isSelected && styles.driverChoiceChipActive]}
                            onPress={() => handleAssignDriver(d.uid)}
                          >
                            <View>
                              <Text style={{ fontWeight: "800", fontSize: 14, color: isSelected ? "#FFF" : COLORS.textPrimary }}>
                                🚘 {d.nome || "Sem Nome"}
                              </Text>
                              <Text style={{ fontSize: 12, color: isSelected ? "rgba(255,255,255,0.8)" : COLORS.textSecondary }}>
                                {d.email} {d.telefone ? `| 📞 ${d.telefone}` : ""}
                              </Text>
                            </View>
                          </TouchableOpacity>
                        );
                      })
                    )}
                  </>
                ) : (
                  <>
                    <TouchableOpacity
                      style={styles.driverChoiceChip}
                      onPress={() => handleAssignConductor(null)}
                    >
                      <Text style={{ fontWeight: "700", color: COLORS.danger }}>
                        ⚠️ Remover Cobrador Atual
                      </Text>
                    </TouchableOpacity>

                    <Text style={styles.pickerHint}>SELECIONA O COBRADOR:</Text>

                    {conductors.length === 0 ? (
                      <Text style={styles.pickerEmpty}>Nenhum cobrador registado.</Text>
                    ) : (
                      conductors.map((c) => {
                        const isSelected = (selectedVehicle as any)?.cobradorId === c.uid;
                        return (
                          <TouchableOpacity
                            key={c.uid}
                            style={[styles.driverChoiceChip, isSelected && styles.driverChoiceChipActive]}
                            onPress={() => handleAssignConductor(c)}
                          >
                            <View>
                              <Text style={{ fontWeight: "800", fontSize: 14, color: isSelected ? "#FFF" : COLORS.textPrimary }}>
                                🎟️ {c.nome || "Sem Nome"}
                              </Text>
                              <Text style={{ fontSize: 12, color: isSelected ? "rgba(255,255,255,0.8)" : COLORS.textSecondary }}>
                                {c.email} {c.telefone ? `| 📞 ${c.telefone}` : ""}
                              </Text>
                            </View>
                          </TouchableOpacity>
                        );
                      })
                    )}
                  </>
                )}
              </ScrollView>
            )}

            <View style={{ marginTop: 16 }}>
              <Button title="Fechar" variant="secondary" onPress={() => setAssignModalVisible(false)} />
            </View>
          </View>
        </View>
      </Modal>
        </View>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.background },
  centered: { flex: 1, justifyContent: "center", alignItems: "center" },
  header: {
    backgroundColor: COLORS.primaryDark,
    paddingHorizontal: 20,
    paddingVertical: 20,
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  backBtn: { padding: 4 },
  backText: { color: "#fff", fontWeight: "600" },
  headerTitle: { color: "#fff", fontSize: 16, fontWeight: "700" },
  addBtn: { backgroundColor: COLORS.accent, paddingHorizontal: 14, paddingVertical: 8, borderRadius: 12 },
  addBtnText: { color: "#fff", fontWeight: "800", fontSize: 13 },
  list: { padding: 16, gap: 12 },
  emptyContainer: { flex: 1 },
  empty: { flex: 1, alignItems: "center", justifyContent: "center", paddingTop: 80 },
  emptyIcon: { fontSize: 48, marginBottom: 16 },
  emptyTitle: { fontSize: 18, fontWeight: "700", color: COLORS.textPrimary, marginBottom: 8 },
  emptySubtitle: { fontSize: 14, color: COLORS.textSecondary, textAlign: "center", paddingHorizontal: 20 },
  card: {
    backgroundColor: "#fff",
    borderRadius: 16,
    padding: 16,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  cardMain: { gap: 6 },
  cardHeaderRow: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  modelo: { fontSize: 16, fontWeight: "800", color: COLORS.textPrimary },
  matricula: { fontSize: 14, color: COLORS.primary, fontWeight: "700" },
  capacidade: { fontSize: 13, color: COLORS.textSecondary },
  statusBadge: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 8 },
  statusText: { color: "#fff", fontSize: 11, fontWeight: "700", textTransform: "capitalize" },
  driverBox: { backgroundColor: COLORS.surface, padding: 10, borderRadius: 10, marginTop: 4 },
  driverBoxTitle: { fontSize: 11, fontWeight: "700", color: COLORS.textSecondary },
  driverBoxName: { fontSize: 13, fontWeight: "800", color: COLORS.primaryDark, marginTop: 2 },
  cardActionsRow: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginTop: 8 },
  assignBtn: { backgroundColor: COLORS.accentLight, paddingHorizontal: 12, paddingVertical: 8, borderRadius: 8, borderWidth: 1, borderColor: COLORS.accent },
  assignBtnText: { fontSize: 12, fontWeight: "800", color: COLORS.primaryDark },
  iconBtn: { backgroundColor: COLORS.surface, padding: 8, borderRadius: 10 },
  modalBg: { flex: 1, backgroundColor: "rgba(15, 23, 42, 0.6)", justifyContent: "center", padding: 20 },
  modalCard: { backgroundColor: "#fff", borderRadius: 24, padding: 24 },
  modalTitle: { fontSize: 18, fontWeight: "800", color: COLORS.textPrimary, marginBottom: 10 },
  label: { fontSize: 12, fontWeight: "700", color: COLORS.textSecondary, marginBottom: 6, marginTop: 10 },
  input: {
    backgroundColor: COLORS.surface,
    borderRadius: 12,
    borderWidth: 1.5,
    borderColor: COLORS.border,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 15,
    color: COLORS.textPrimary,
  },
  modalButtons: { flexDirection: "row", gap: 12, marginTop: 24 },
  driverChoiceChip: {
    padding: 12,
    borderRadius: 12,
    backgroundColor: COLORS.surface,
    borderWidth: 1.5,
    borderColor: COLORS.border,
    marginBottom: 8,
  },
  driverChoiceChipActive: { backgroundColor: COLORS.primary, borderColor: COLORS.primary },
  tabChip: {
    flex: 1,
    paddingVertical: 10,
    borderRadius: 10,
    alignItems: "center",
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  tabChipActive: { backgroundColor: COLORS.primary, borderColor: COLORS.primary },
  tabChipText: { fontSize: 13, fontWeight: "800", color: COLORS.textSecondary },
  tabChipTextActive: { color: "#FFFFFF" },
  pickerHint: { fontSize: 12, fontWeight: "700", color: COLORS.textMuted, marginTop: 12, marginBottom: 6 },
  pickerEmpty: { fontSize: 12, color: COLORS.textMuted, fontStyle: "italic" },
});
