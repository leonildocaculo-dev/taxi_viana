import React, { useEffect, useState } from "react";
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
  Dimensions,
  ScrollView,
} from "react-native";
import { fetchStops, saveStop, deleteStop } from "../../services/firestore";
import { Stop, StopLevel } from "../../types/stop.types";
import { COLORS, SHADOWS } from "../../utils/constants";
import { Button } from "../../components/ui/Button";
import { SidebarNav } from "../../components/ui/SidebarNav";
import { PassengerHeaderNav } from "../../components/ui/PassengerHeaderNav";

const LEVEL_LABELS: Record<StopLevel, { title: string; color: string; badge: string }> = {
  nivel_1: { title: "Nível 1 (Grande Terminal)", color: COLORS.danger, badge: "🔴 Terminal Principal" },
  nivel_2: { title: "Nível 2 (Distribuição Regional)", color: COLORS.warning, badge: "🟡 Regional" },
  nivel_3: { title: "Nível 3 (Distribuição Local)", color: COLORS.primary, badge: "🔵 Local" },
};

export default function GestorStops() {
  const [stops, setStops] = useState<Stop[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [filterLevel, setFilterLevel] = useState<"todos" | StopLevel>("todos");
  const [searchQuery, setSearchQuery] = useState("");

  // Modal State
  const [modalVisible, setModalVisible] = useState(false);
  const [editingStopId, setEditingStopId] = useState<string | null>(null);
  const [nome, setNome] = useState("");
  const [bairro, setBairro] = useState("");
  const [nivel, setNivel] = useState<StopLevel>("nivel_1");
  const [destinosText, setDestinosText] = useState("");
  const [saving, setSaving] = useState(false);

  const loadStops = async () => {
    try {
      const data = await fetchStops();
      setStops(data || []);
    } catch (err) {
      console.error("Erro ao carregar paragens:", err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadStops();
  }, []);

  const onRefresh = async () => {
    setRefreshing(true);
    await loadStops();
    setRefreshing(false);
  };

  const handleOpenAddModal = () => {
    setEditingStopId(null);
    setNome("");
    setBairro("");
    setNivel("nivel_1");
    setDestinosText("");
    setModalVisible(true);
  };

  const handleOpenEditModal = (item: Stop) => {
    setEditingStopId(item.id);
    setNome(item.nome);
    setBairro(item.bairro || "");
    setNivel(item.nivel);
    setDestinosText((item.destinos || []).join(", "));
    setModalVisible(true);
  };

  const handleSaveStop = async () => {
    if (!nome.trim()) {
      Alert.alert("Campo obrigatório", "Por favor insere o nome da paragem.");
      return;
    }

    const destinos = destinosText
      .split(",")
      .map((d) => d.trim())
      .filter((d) => d.length > 0);

    setSaving(true);
    try {
      await saveStop(
        {
          nome: nome.trim(),
          bairro: bairro.trim() || nome.trim(),
          municipio: "Viana",
          nivel,
          destinos,
          status: "ativa",
        },
        editingStopId || undefined
      );

      Alert.alert("✅ Sucesso", editingStopId ? "Paragem atualizada!" : "Nova paragem criada!");
      setModalVisible(false);
      loadStops();
    } catch (err) {
      console.error("Erro ao guardar paragem:", err);
      Alert.alert("Erro", "Falha ao guardar paragem.");
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteStop = (id: string) => {
    Alert.alert("Eliminar Paragem", "Tens a certeza que queres remover esta paragem da frota?", [
      { text: "Cancelar", style: "cancel" },
      {
        text: "Eliminar",
        style: "destructive",
        onPress: async () => {
          try {
            await deleteStop(id);
            loadStops();
          } catch (err) {
            console.error("Erro ao eliminar paragem:", err);
            Alert.alert("Erro", "Não foi possível remover a paragem.");
          }
        },
      },
    ]);
  };

  const filteredStops = stops.filter((s) => {
    const matchesSearch =
      s.nome.toLowerCase().includes(searchQuery.toLowerCase()) ||
      (s.bairro || "").toLowerCase().includes(searchQuery.toLowerCase()) ||
      (s.destinos || []).some((d) => d.toLowerCase().includes(searchQuery.toLowerCase()));

    if (!matchesSearch) return false;
    if (filterLevel !== "todos" && s.nivel !== filterLevel) return false;
    return true;
  });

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
          <PassengerHeaderNav title="🚏 Terminais & Paragens" subtitle="Hierarquia oficial de Viana" />
          {/* HEADER */}
          <View style={styles.header}>
            <View style={{ flex: 1 }}>
              <Text style={styles.headerTitle}>📍 Gestão de Paragens & Terminais</Text>
              <Text style={styles.headerSub}>Hierarquia Oficial do Município de Viana</Text>
            </View>
            <TouchableOpacity onPress={handleOpenAddModal} style={styles.addBtn}>
              <Text style={styles.addBtnText}>+ Nova Paragem</Text>
            </TouchableOpacity>
          </View>

          {/* FILTROS E PESQUISA */}
          <View style={styles.filterSection}>
            <View style={styles.searchInputWrapper}>
              <Text style={{ fontSize: 16, marginRight: 8 }}>🔍</Text>
              <TextInput
                style={styles.searchInput}
                placeholder="Pesquisar por paragem, bairro ou destino..."
                placeholderTextColor={COLORS.textMuted}
                value={searchQuery}
                onChangeText={setSearchQuery}
              />
            </View>

            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ flexDirection: "row" }}>
              <TouchableOpacity
                style={[styles.filterChip, filterLevel === "todos" && styles.filterChipActive]}
                onPress={() => setFilterLevel("todos")}
              >
                <Text style={[styles.filterChipText, filterLevel === "todos" && styles.filterChipTextActive]}>
                  Todas ({stops.length})
                </Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.filterChip, filterLevel === "nivel_1" && styles.filterChipActive]}
                onPress={() => setFilterLevel("nivel_1")}
              >
                <Text style={[styles.filterChipText, filterLevel === "nivel_1" && styles.filterChipTextActive]}>
                  🔴 Nível 1 (Terminais)
                </Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.filterChip, filterLevel === "nivel_2" && styles.filterChipActive]}
                onPress={() => setFilterLevel("nivel_2")}
              >
                <Text style={[styles.filterChipText, filterLevel === "nivel_2" && styles.filterChipTextActive]}>
                  🟡 Nível 2 (Regional)
                </Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.filterChip, filterLevel === "nivel_3" && styles.filterChipActive]}
                onPress={() => setFilterLevel("nivel_3")}
              >
                <Text style={[styles.filterChipText, filterLevel === "nivel_3" && styles.filterChipTextActive]}>
                  🔵 Nível 3 (Local)
                </Text>
              </TouchableOpacity>
            </ScrollView>
          </View>

          {/* LISTA DE PARAGENS */}
          <FlatList
            data={filteredStops}
            keyExtractor={(item) => item.id}
            contentContainerStyle={filteredStops.length === 0 ? styles.emptyContainer : styles.list}
            refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} colors={[COLORS.primary]} />}
            ListEmptyComponent={
              <View style={styles.empty}>
                <Text style={styles.emptyIcon}>📍</Text>
                <Text style={styles.emptyTitle}>Sem informação disponível</Text>
                <Text style={styles.emptySubtitle}>
                  Nenhuma paragem registada na base de dados para o filtro selecionado.
                </Text>
              </View>
            }
            renderItem={({ item }) => {
              const lvlInfo = LEVEL_LABELS[item.nivel] || LEVEL_LABELS.nivel_3;
              return (
                <View style={[styles.card, SHADOWS.small, { borderLeftColor: lvlInfo.color, borderLeftWidth: 4 }]}>
                  <View style={{ flex: 1 }}>
                    <View style={styles.cardHeader}>
                      <Text style={styles.stopName}>🚏 {item.nome}</Text>
                      <View style={[styles.badge, { backgroundColor: lvlInfo.color }]}>
                        <Text style={styles.badgeText}>{lvlInfo.badge}</Text>
                      </View>
                    </View>

                    <Text style={styles.stopBairro}>📍 Bairro / Zona: {item.bairro || item.nome}</Text>

                    <Text style={styles.destinosTitle}>Principais Destinos / Rotas Conectadas:</Text>
                    <View style={styles.destinosContainer}>
                      {(item.destinos || []).map((dest, idx) => (
                        <View key={idx} style={styles.destChip}>
                          <Text style={styles.destChipText}>➔ {dest}</Text>
                        </View>
                      ))}
                    </View>
                  </View>

                  <View style={styles.cardActions}>
                    <TouchableOpacity onPress={() => handleOpenEditModal(item)} style={styles.editBtn}>
                      <Text style={styles.editBtnText}>✏️ Editar</Text>
                    </TouchableOpacity>
                    <TouchableOpacity onPress={() => handleDeleteStop(item.id)} style={styles.deleteBtn}>
                      <Text style={styles.deleteBtnText}>🗑️</Text>
                    </TouchableOpacity>
                  </View>
                </View>
              );
            }}
          />

          {/* MODAL ADICIONAR / EDITAR PARAGEM */}
          <Modal visible={modalVisible} animationType="fade" transparent>
            <View style={styles.modalBg}>
              <View style={[styles.modalCard, SHADOWS.large]}>
                <Text style={styles.modalTitle}>
                  {editingStopId ? "Editar Paragem / Terminal" : "Nova Paragem de Viana"}
                </Text>

                <Text style={styles.label}>Nome da Paragem / Terminal</Text>
                <TextInput
                  style={styles.input}
                  placeholder="Ex: Paragem da Estalagem"
                  placeholderTextColor={COLORS.textMuted}
                  value={nome}
                  onChangeText={setNome}
                />

                <Text style={styles.label}>Bairro / Zona</Text>
                <TextInput
                  style={styles.input}
                  placeholder="Ex: Estalagem, Zango 0, Calemba 2"
                  placeholderTextColor={COLORS.textMuted}
                  value={bairro}
                  onChangeText={setBairro}
                />

                <Text style={styles.label}>Nível Hierárquico</Text>
                <View style={{ flexDirection: "row", gap: 6, marginBottom: 12 }}>
                  <TouchableOpacity
                    style={[styles.levelChip, nivel === "nivel_1" && styles.levelChipActive]}
                    onPress={() => setNivel("nivel_1")}
                  >
                    <Text style={[styles.levelChipText, nivel === "nivel_1" && styles.levelChipTextActive]}>
                      Nível 1 (Grande)
                    </Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={[styles.levelChip, nivel === "nivel_2" && styles.levelChipActive]}
                    onPress={() => setNivel("nivel_2")}
                  >
                    <Text style={[styles.levelChipText, nivel === "nivel_2" && styles.levelChipTextActive]}>
                      Nível 2 (Regional)
                    </Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={[styles.levelChip, nivel === "nivel_3" && styles.levelChipActive]}
                    onPress={() => setNivel("nivel_3")}
                  >
                    <Text style={[styles.levelChipText, nivel === "nivel_3" && styles.levelChipTextActive]}>
                      Nível 3 (Local)
                    </Text>
                  </TouchableOpacity>
                </View>

                <Text style={styles.label}>Principais Destinos (separados por vírgula)</Text>
                <TextInput
                  style={[styles.input, { height: 70, textAlignVertical: "top" }]}
                  placeholder="Ex: Mutamba, Benfica, Zango 0, Kilamba"
                  placeholderTextColor={COLORS.textMuted}
                  multiline
                  value={destinosText}
                  onChangeText={setDestinosText}
                />

                <View style={styles.modalButtons}>
                  <Button title="Cancelar" variant="secondary" onPress={() => setModalVisible(false)} style={{ flex: 1 }} />
                  <Button title="Guardar Paragem" onPress={handleSaveStop} loading={saving} style={{ flex: 1 }} />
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
    paddingVertical: 18,
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  backBtn: { padding: 4 },
  backText: { color: "#fff", fontWeight: "700" },
  headerTitle: { color: "#fff", fontSize: 16, fontWeight: "800" },
  headerSub: { color: "rgba(255,255,255,0.7)", fontSize: 11 },
  addBtn: {
    backgroundColor: COLORS.accent,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 10,
  },
  addBtnText: { color: COLORS.primaryDark, fontWeight: "800", fontSize: 12 },
  filterSection: { padding: 16, backgroundColor: "#FFF", borderBottomWidth: 1, borderColor: COLORS.border },
  searchInputWrapper: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: COLORS.surface,
    borderRadius: 12,
    paddingHorizontal: 12,
    borderWidth: 1,
    borderColor: COLORS.border,
    marginBottom: 10,
  },
  searchInput: { flex: 1, paddingVertical: 10, fontSize: 13, color: COLORS.textPrimary },
  filterChip: { paddingHorizontal: 12, paddingVertical: 6, borderRadius: 8, backgroundColor: COLORS.surface, marginRight: 6, borderWidth: 1, borderColor: COLORS.border },
  filterChipActive: { backgroundColor: COLORS.primary, borderColor: COLORS.primary },
  filterChipText: { fontSize: 11, fontWeight: "700", color: COLORS.textSecondary },
  filterChipTextActive: { color: "#FFF" },
  list: { padding: 16, gap: 12 },
  emptyContainer: { flex: 1 },
  empty: { flex: 1, alignItems: "center", justifyContent: "center", paddingTop: 60 },
  emptyIcon: { fontSize: 48, marginBottom: 16 },
  emptyTitle: { fontSize: 18, fontWeight: "700", color: COLORS.textPrimary, marginBottom: 8 },
  emptySubtitle: { fontSize: 14, color: COLORS.textSecondary, textAlign: "center", paddingHorizontal: 20 },
  card: { backgroundColor: "#fff", borderRadius: 16, padding: 16, flexDirection: "row", alignItems: "flex-start", borderWidth: 1, borderColor: COLORS.border },
  cardHeader: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: 6 },
  stopName: { fontSize: 16, fontWeight: "800", color: COLORS.textPrimary },
  badge: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 8 },
  badgeText: { color: "#FFF", fontSize: 10, fontWeight: "800" },
  stopBairro: { fontSize: 12, color: COLORS.textSecondary, marginBottom: 10 },
  destinosTitle: { fontSize: 11, fontWeight: "700", color: COLORS.textMuted, marginBottom: 6 },
  destinosContainer: { flexDirection: "row", flexWrap: "wrap", gap: 6 },
  destChip: { backgroundColor: COLORS.surface, paddingHorizontal: 8, paddingVertical: 4, borderRadius: 6, borderWidth: 1, borderColor: COLORS.border },
  destChipText: { fontSize: 11, fontWeight: "600", color: COLORS.textPrimary },
  cardActions: { flexDirection: "column", gap: 8, marginLeft: 12, justifyContent: "center" },
  editBtn: { backgroundColor: COLORS.surface, paddingHorizontal: 10, paddingVertical: 6, borderRadius: 8 },
  editBtnText: { fontSize: 11, fontWeight: "700", color: COLORS.textPrimary },
  deleteBtn: { backgroundColor: COLORS.dangerBg, paddingHorizontal: 10, paddingVertical: 6, borderRadius: 8, alignItems: "center" },
  deleteBtnText: { fontSize: 12 },
  modalBg: { flex: 1, backgroundColor: "rgba(15, 23, 42, 0.6)", justifyContent: "center", padding: 20 },
  modalCard: { backgroundColor: "#fff", borderRadius: 24, padding: 24 },
  modalTitle: { fontSize: 18, fontWeight: "800", color: COLORS.textPrimary, marginBottom: 16 },
  label: { fontSize: 12, fontWeight: "700", color: COLORS.textSecondary, marginBottom: 6, marginTop: 8 },
  input: { backgroundColor: COLORS.surface, borderRadius: 12, borderWidth: 1.5, borderColor: COLORS.border, paddingHorizontal: 14, paddingVertical: 10, fontSize: 14, color: COLORS.textPrimary },
  levelChip: { flex: 1, paddingVertical: 8, borderRadius: 8, backgroundColor: COLORS.surface, borderWidth: 1, borderColor: COLORS.border, alignItems: "center" },
  levelChipActive: { backgroundColor: COLORS.primary, borderColor: COLORS.primary },
  levelChipText: { fontSize: 10, fontWeight: "700", color: COLORS.textSecondary },
  levelChipTextActive: { color: "#FFF" },
  modalButtons: { flexDirection: "row", gap: 12, marginTop: 20 },
});
