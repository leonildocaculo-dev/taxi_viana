import { useEffect, useState } from "react";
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
} from "react-native";
import { fetchFixedRoutes, saveFixedRoute, deleteFixedRoute } from "../../services/firestore";
import { FixedRoute } from "../../types/route.types";
import { COLORS, SHADOWS } from "../../utils/constants";
import { Button } from "../../components/ui/Button";
import { SidebarNav } from "../../components/ui/SidebarNav";
import { PassengerHeaderNav } from "../../components/ui/PassengerHeaderNav";

export default function GestorRoutes() {
  const [routes, setRoutes] = useState<FixedRoute[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  // Modal State
  const [modalVisible, setModalVisible] = useState(false);
  const [editingRouteId, setEditingRouteId] = useState<string | null>(null);
  const [origem, setOrigem] = useState("");
  const [destino, setDestino] = useState("");
  const [tarifaFixa, setTarifaFixa] = useState("");
  const [duracao, setDuracao] = useState("20");
  const [saving, setSaving] = useState(false);

  const loadRoutes = async () => {
    try {
      const data = await fetchFixedRoutes();
      setRoutes(data || []);
    } catch (err) {
      console.error("Erro ao carregar rotas fixas:", err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadRoutes();
  }, []);

  const onRefresh = async () => {
    setRefreshing(true);
    await loadRoutes();
    setRefreshing(false);
  };

  const handleOpenAddModal = () => {
    setEditingRouteId(null);
    setOrigem("");
    setDestino("");
    setTarifaFixa("200");
    setDuracao("20");
    setModalVisible(true);
  };

  const handleOpenEditModal = (routeItem: FixedRoute) => {
    setEditingRouteId(routeItem.id);
    setOrigem(routeItem.origem);
    setDestino(routeItem.destino);
    setTarifaFixa(String(routeItem.tarifaFixa));
    setDuracao(String(routeItem.duracaoEstimadaMinutos || 20));
    setModalVisible(true);
  };

  const handleSaveRoute = async () => {
    if (!origem || !destino || !tarifaFixa) {
      Alert.alert("Campos obrigatórios", "Preenche a origem, destino e a tarifa fixa.");
      return;
    }

    const price = parseFloat(tarifaFixa);
    if (isNaN(price) || price <= 0) {
      Alert.alert("Valor inválido", "Insere um valor de tarifa válido em Kwanzas.");
      return;
    }

    setSaving(true);
    try {
      await saveFixedRoute(
        {
          origem,
          destino,
          tarifaFixa: price,
          duracaoEstimadaMinutos: parseInt(duracao) || 20,
          status: "ativa",
        },
        editingRouteId || undefined
      );

      Alert.alert("✅ Sucesso", editingRouteId ? "Rota atualizada!" : "Nova rota criada!");
      setModalVisible(false);
      loadRoutes();
    } catch (err) {
      console.error("Erro ao guardar rota:", err);
      Alert.alert("Erro", "Falha ao guardar rota.");
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteRoute = (routeId: string) => {
    Alert.alert("Eliminar Rota", "Tens a certeza que queres remover esta rota?", [
      { text: "Cancelar", style: "cancel" },
      {
        text: "Eliminar",
        style: "destructive",
        onPress: async () => {
          try {
            await deleteFixedRoute(routeId);
            loadRoutes();
          } catch (err) {
            console.error("Erro ao eliminar rota:", err);
            Alert.alert("Erro", "Não foi possível remover a rota.");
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
          <PassengerHeaderNav title="📍 Rotas e Tarifas" subtitle="Rotas fixas do município de Viana" />
      <View style={styles.header}>
        <Text style={styles.headerTitle}>Rotas Fixas de Viana</Text>
        <TouchableOpacity onPress={handleOpenAddModal} style={styles.addBtn}>
          <Text style={styles.addBtnText}>+ Nova Rota</Text>
        </TouchableOpacity>
      </View>

      <FlatList
        data={routes}
        keyExtractor={(item) => item.id}
        contentContainerStyle={routes.length === 0 ? styles.emptyContainer : styles.list}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={onRefresh} colors={[COLORS.primary]} />
        }
        ListEmptyComponent={
          <View style={styles.empty}>
            <Text style={styles.emptyIcon}>📍</Text>
            <Text style={styles.emptyTitle}>Sem informação disponível</Text>
            <Text style={styles.emptySubtitle}>
              Nenhuma rota fixa cadastrada na Firestore para o município de Viana.
            </Text>
          </View>
        }
        renderItem={({ item }) => (
          <View style={[styles.card, SHADOWS.small]}>
            <View style={{ flex: 1 }}>
              <Text style={styles.routeName}>
                📍 {item.origem} ➔ {item.destino}
              </Text>
              <Text style={styles.routePrice}>{item.tarifaFixa} Kzs</Text>
              <Text style={styles.routeDuration}>
                ⏱️ {item.duracaoEstimadaMinutos || 20} minutos estimados
              </Text>
            </View>

            <View style={styles.cardActions}>
              <TouchableOpacity onPress={() => handleOpenEditModal(item)} style={styles.editBtn}>
                <Text style={styles.editBtnText}>✏️ Editar</Text>
              </TouchableOpacity>

              <TouchableOpacity onPress={() => handleDeleteRoute(item.id)} style={styles.deleteBtn}>
                <Text style={styles.deleteBtnText}>🗑️</Text>
              </TouchableOpacity>
            </View>
          </View>
        )}
      />

      {/* MODAL ADICIONAR / EDITAR ROTA */}
      <Modal visible={modalVisible} animationType="fade" transparent>
        <View style={styles.modalBg}>
          <View style={[styles.modalCard, SHADOWS.large]}>
            <Text style={styles.modalTitle}>
              {editingRouteId ? "Editar Rota Fixa" : "Nova Rota Fixa de Viana"}
            </Text>

            <Text style={styles.label}>Ponto de Origem</Text>
            <TextInput
              style={styles.input}
              placeholder="Ex: Viana Sede"
              placeholderTextColor={COLORS.textMuted}
              value={origem}
              onChangeText={setOrigem}
            />

            <Text style={styles.label}>Ponto de Destino</Text>
            <TextInput
              style={styles.input}
              placeholder="Ex: Zango 0"
              placeholderTextColor={COLORS.textMuted}
              value={destino}
              onChangeText={setDestino}
            />

            <Text style={styles.label}>Tarifa Fixa (em Kwanzas - Kzs)</Text>
            <TextInput
              style={styles.input}
              placeholder="200"
              placeholderTextColor={COLORS.textMuted}
              keyboardType="numeric"
              value={tarifaFixa}
              onChangeText={setTarifaFixa}
            />

            <Text style={styles.label}>Duração Estimada (minutos)</Text>
            <TextInput
              style={styles.input}
              placeholder="20"
              placeholderTextColor={COLORS.textMuted}
              keyboardType="numeric"
              value={duracao}
              onChangeText={setDuracao}
            />

            <View style={styles.modalButtons}>
              <Button
                title="Cancelar"
                variant="secondary"
                onPress={() => setModalVisible(false)}
                style={{ flex: 1 }}
              />
              <Button
                title="Guardar Rota"
                onPress={handleSaveRoute}
                loading={saving}
                style={{ flex: 1 }}
              />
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
  headerTitle: { color: "#fff", fontSize: 17, fontWeight: "700" },
  addBtn: {
    backgroundColor: COLORS.accent,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 12,
  },
  addBtnText: { color: "#fff", fontWeight: "800", fontSize: 13 },
  list: { padding: 16, gap: 12 },
  emptyContainer: { flex: 1 },
  empty: { flex: 1, alignItems: "center", justifyContent: "center", paddingTop: 60 },
  emptyIcon: { fontSize: 48, marginBottom: 16 },
  emptyTitle: { fontSize: 18, fontWeight: "700", color: COLORS.textPrimary, marginBottom: 8 },
  emptySubtitle: { fontSize: 14, color: COLORS.textSecondary, textAlign: "center", paddingHorizontal: 20 },
  card: {
    backgroundColor: "#fff",
    borderRadius: 16,
    padding: 16,
    flexDirection: "row",
    alignItems: "center",
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  routeName: { fontSize: 15, fontWeight: "800", color: COLORS.textPrimary, marginBottom: 4 },
  routePrice: { fontSize: 16, fontWeight: "800", color: COLORS.primary },
  routeDuration: { fontSize: 12, color: COLORS.textSecondary, marginTop: 2 },
  cardActions: { flexDirection: "row", gap: 8, alignItems: "center" },
  editBtn: { backgroundColor: COLORS.surface, paddingHorizontal: 12, paddingVertical: 8, borderRadius: 10 },
  editBtnText: { fontSize: 12, fontWeight: "700", color: COLORS.textPrimary },
  deleteBtn: { backgroundColor: COLORS.dangerBg, paddingHorizontal: 12, paddingVertical: 8, borderRadius: 10 },
  deleteBtnText: { fontSize: 13 },
  modalBg: { flex: 1, backgroundColor: "rgba(15, 23, 42, 0.6)", justifyContent: "center", padding: 20 },
  modalCard: { backgroundColor: "#fff", borderRadius: 24, padding: 24 },
  modalTitle: { fontSize: 18, fontWeight: "800", color: COLORS.textPrimary, marginBottom: 16 },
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
});
