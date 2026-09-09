import { useCallback, useEffect, useState } from "react";
import {
  View,
  Text,
  FlatList,
  StyleSheet,
  SafeAreaView,
  ActivityIndicator,
  TouchableOpacity,
  RefreshControl,
  Alert,
  TextInput,
  ScrollView,
  Dimensions,
  Linking,
} from "react-native";
import { Ocorrencia } from "../../types/ocorrencia.types";
import { fetchReports, resolveOccurrence } from "../../services/firestore";
import { buildMapsUrl } from "../../services/location.service";
import { useToast } from "../../context/ToastContext";
import { COLORS, SHADOWS } from "../../utils/constants";
import { SidebarNav } from "../../components/ui/SidebarNav";
import { PassengerHeaderNav } from "../../components/ui/PassengerHeaderNav";

const STATUS_COLOR: Record<string, string> = {
  pendente: COLORS.warning,
  resolvido: COLORS.success,
};

const TIPO_LABEL: Record<string, string> = {
  normal: "📋 Ocorrência Operacional",
  emergencia: "🚨 Alerta de Emergência / SOS",
};

function formatDate(dateStr: any) {
  if (!dateStr) return "Data recente";
  const d = dateStr.toDate ? dateStr.toDate() : new Date(dateStr);
  if (isNaN(d.getTime())) return "Data recente";
  return d.toLocaleString("pt-PT", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

type StatusFilter = "todos" | "pendente" | "resolvido";
type TipoFilter = "todos" | "emergencia" | "normal";

export default function Reports() {
  const { showError } = useToast();
  const [reportsList, setReportsList] = useState<Ocorrencia[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("todos");
  const [tipoFilter, setTipoFilter] = useState<TipoFilter>("todos");

  const loadReports = useCallback(async () => {
    try {
      const ocorrencias = await fetchReports();
      setReportsList(ocorrencias || []);
    } catch (err: any) {
      console.error("Erro ao carregar relatórios:", err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadReports();
  }, [loadReports]);

  const onRefresh = async () => {
    setRefreshing(true);
    await loadReports();
    setRefreshing(false);
  };

  const handleOpenLocation = async (latitude: number, longitude: number, label?: string) => {
    const url = buildMapsUrl(latitude, longitude, label || "Alerta de emergência");
    try {
      const supported = await Linking.canOpenURL(url);
      if (!supported) {
        showError("Nenhuma aplicação de mapas disponível neste dispositivo.");
        return;
      }
      await Linking.openURL(url);
    } catch (err) {
      console.warn("Aviso ao abrir a localização:", err);
      showError("Não foi possível abrir a localização.");
    }
  };

  const handleResolve = async (id: string) => {
    Alert.alert("✅ Resolver Ocorrência", "Tens a certeza que queres marcar este incidente como resolvido?", [
      { text: "Cancelar", style: "cancel" },
      {
        text: "Marcar Resolvido",
        onPress: async () => {
          // Atualização imediata do estado local
          setReportsList((prev) =>
            prev.map((item) => (item.id === id ? { ...item, status: "resolvido" } : item))
          );
          try {
            await resolveOccurrence(id);
          } catch (err) {
            console.warn("Atualizado localmente (aviso Firestore):", err);
          }
        },
      },
    ]);
  };

  // Filtragem Avançada
  const filteredReports = reportsList.filter((item) => {
    const matchesSearch =
      (item.descricao || "").toLowerCase().includes(searchQuery.toLowerCase()) ||
      (item.envolvidoNome || "").toLowerCase().includes(searchQuery.toLowerCase()) ||
      (item.localizacao || "").toLowerCase().includes(searchQuery.toLowerCase());

    if (!matchesSearch) return false;
    if (statusFilter !== "todos" && item.status !== statusFilter) return false;
    if (tipoFilter !== "todos" && item.tipo !== tipoFilter) return false;
    return true;
  });

  const pendentesCount = reportsList.filter((o) => o.status === "pendente").length;
  const emergenciasCount = reportsList.filter((o) => o.tipo === "emergencia").length;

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
          <PassengerHeaderNav title="📊 Relatórios & SOS" subtitle="Ocorrências e alertas da frota" />
      {/* HEADER */}
      <View style={styles.header}>
        <View style={{ flex: 1 }}>
          <Text style={styles.headerTitle}>Relatórios & Alertas SOS</Text>
          <Text style={styles.headerSub}>Gestão Operacional de Viana</Text>
        </View>
      </View>

      {/* PAINEL DE ESTATÍSTICAS */}
      <View style={styles.summary}>
        <View style={[styles.summaryCard, SHADOWS.small]}>
          <Text style={styles.summaryNumber}>{reportsList.length}</Text>
          <Text style={styles.summaryLabel}>Total Ocorrências</Text>
        </View>
        <View style={[styles.summaryCard, SHADOWS.small, { borderColor: COLORS.warning }]}>
          <Text style={[styles.summaryNumber, { color: COLORS.warning }]}>{pendentesCount}</Text>
          <Text style={styles.summaryLabel}>Pendentes</Text>
        </View>
        <View style={[styles.summaryCard, SHADOWS.small, { borderColor: COLORS.danger }]}>
          <Text style={[styles.summaryNumber, { color: COLORS.danger }]}>{emergenciasCount}</Text>
          <Text style={styles.summaryLabel}>Alertas SOS</Text>
        </View>
      </View>

      {/* BARRA DE PESQUISA E FILTROS AVANÇADOS */}
      <View style={styles.filterSection}>
        <View style={styles.searchInputWrapper}>
          <Text style={{ fontSize: 16, marginRight: 8 }}>🔍</Text>
          <TextInput
            style={styles.searchInput}
            placeholder="Filtrar por envolvido, localização ou descrição..."
            placeholderTextColor={COLORS.textMuted}
            value={searchQuery}
            onChangeText={setSearchQuery}
          />
        </View>

        {/* CHIPS DE FILTRO POR STATUS E TIPO */}
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ flexDirection: "row", gap: 6 }}>
          {(["todos", "pendente", "resolvido"] as StatusFilter[]).map((s) => (
            <TouchableOpacity
              key={s}
              style={[styles.filterChip, statusFilter === s && styles.filterChipActive]}
              onPress={() => setStatusFilter(s)}
            >
              <Text style={[styles.filterChipText, statusFilter === s && styles.filterChipTextActive]}>
                {s === "todos" ? "Todos os Status" : s === "pendente" ? "🟡 Pendentes" : "🟢 Resolvidos"}
              </Text>
            </TouchableOpacity>
          ))}

          {(["todos", "emergencia", "normal"] as TipoFilter[]).map((t) => (
            <TouchableOpacity
              key={t}
              style={[styles.filterChip, tipoFilter === t && styles.filterChipActive]}
              onPress={() => setTipoFilter(t)}
            >
              <Text style={[styles.filterChipText, tipoFilter === t && styles.filterChipTextActive]}>
                {t === "todos" ? "Todos os Tipos" : t === "emergencia" ? "🚨 SOS / Emergência" : "📋 Operacionais"}
              </Text>
            </TouchableOpacity>
          ))}
        </ScrollView>
      </View>

      {/* LISTA DE RELATÓRIOS E OCORRÊNCIAS */}
      <FlatList
        data={filteredReports}
        keyExtractor={(item) => item.id}
        contentContainerStyle={filteredReports.length === 0 ? styles.emptyContainer : styles.list}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={onRefresh} colors={[COLORS.primary]} />
        }
        ListEmptyComponent={
          <View style={styles.empty}>
            <Text style={styles.emptyIcon}>📊</Text>
            <Text style={styles.emptyTitle}>Sem informação disponível</Text>
            <Text style={styles.emptySubtitle}>
              Altera os filtros ou a pesquisa para consultar relatórios registados na frota de Viana.
            </Text>
          </View>
        }
        renderItem={({ item }) => (
          <View style={[styles.card, SHADOWS.small, item.tipo === "emergencia" && { borderColor: COLORS.danger, borderWidth: 1.5 }]}>
            <View style={styles.cardHeader}>
              <Text style={styles.cardTipo}>{TIPO_LABEL[item.tipo] || item.tipo}</Text>
              <View style={[styles.badge, { backgroundColor: STATUS_COLOR[item.status] || COLORS.textMuted }]}>
                <Text style={styles.badgeText}>{item.status}</Text>
              </View>
            </View>

            {/* DETALHES DO ENVOLVIDO E LOCALIZAÇÃO */}
            {item.envolvidoNome && (
              <View style={styles.metaBox}>
                <Text style={styles.metaText}>👤 <Text style={{ fontWeight: "800" }}>{item.envolvidoNome}</Text> {item.envolvidoTelefone ? `(${item.envolvidoTelefone})` : ""}</Text>
                {item.localizacao && <Text style={styles.metaSub}>📍 Localização: {item.localizacao}</Text>}
              </View>
            )}

            <Text style={styles.desc}>{item.descricao}</Text>

            {/* Coordenadas do alerta SOS: fecham o circuito entre quem aciona a
                emergência e a central, sem precisar de mapa embebido. */}
            {typeof item.latitude === "number" && typeof item.longitude === "number" ? (
              <TouchableOpacity
                style={styles.gpsBtn}
                onPress={() => handleOpenLocation(item.latitude!, item.longitude!, item.envolvidoNome)}
                activeOpacity={0.85}
              >
                <Text style={styles.gpsBtnText}>
                  🛰️ {item.latitude.toFixed(5)}, {item.longitude.toFixed(5)} · Abrir no mapa
                </Text>
              </TouchableOpacity>
            ) : null}

            <View style={styles.cardFooter}>
              <Text style={styles.date}>🕒 {formatDate(item.createdAt)}</Text>

              {item.status === "pendente" ? (
                <TouchableOpacity
                  style={styles.resolveBtn}
                  onPress={() => handleResolve(item.id)}
                >
                  <Text style={styles.resolveBtnText}>✅ Marcar Resolvido</Text>
                </TouchableOpacity>
              ) : (
                <View style={styles.resolvedBadge}>
                  <Text style={styles.resolvedBadgeText}>✓ Incidentes Resolvido</Text>
                </View>
              )}
            </View>
          </View>
        )}
      />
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
    gap: 14,
  },
  backBtn: { padding: 4 },
  backText: { color: "#fff", fontWeight: "700" },
  headerTitle: { color: "#fff", fontSize: 16, fontWeight: "800" },
  headerSub: { color: "rgba(255,255,255,0.7)", fontSize: 11 },
  summary: { flexDirection: "row", gap: 10, padding: 16, backgroundColor: "#FFF", borderBottomWidth: 1, borderColor: COLORS.border },
  summaryCard: {
    flex: 1,
    backgroundColor: "#fff",
    borderRadius: 14,
    padding: 12,
    alignItems: "center",
    borderWidth: 1.5,
    borderColor: COLORS.border,
  },
  summaryNumber: { fontSize: 20, fontWeight: "800", color: COLORS.primary, marginBottom: 2 },
  summaryLabel: { fontSize: 11, color: COLORS.textSecondary, fontWeight: "600" },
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
  card: { backgroundColor: "#fff", borderRadius: 16, padding: 16, borderWidth: 1, borderColor: COLORS.border },
  cardHeader: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: 8 },
  cardTipo: { fontSize: 14, fontWeight: "800", color: COLORS.textPrimary },
  badge: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 12 },
  badgeText: { color: "#fff", fontSize: 11, fontWeight: "700", textTransform: "capitalize" },
  metaBox: { backgroundColor: COLORS.surface, padding: 10, borderRadius: 10, marginBottom: 8 },
  metaText: { fontSize: 12, color: COLORS.textPrimary },
  metaSub: { fontSize: 11, color: COLORS.textSecondary, marginTop: 2 },
  desc: { fontSize: 13, color: COLORS.textSecondary, marginBottom: 12, lineHeight: 18 },
  cardFooter: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginTop: 4 },
  date: { fontSize: 11, color: COLORS.textMuted },
  resolveBtn: { backgroundColor: COLORS.successBg, paddingHorizontal: 12, paddingVertical: 8, borderRadius: 10, borderWidth: 1, borderColor: COLORS.success },
  gpsBtn: {
    marginTop: 10,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.danger,
    borderRadius: 10,
    paddingVertical: 10,
    paddingHorizontal: 12,
    alignItems: "center",
  },
  gpsBtnText: { fontSize: 12, fontWeight: "800", color: COLORS.danger },
  resolveBtnText: { color: COLORS.success, fontWeight: "800", fontSize: 12 },
  resolvedBadge: { backgroundColor: COLORS.surface, paddingHorizontal: 10, paddingVertical: 4, borderRadius: 8 },
  resolvedBadgeText: { color: COLORS.success, fontWeight: "700", fontSize: 11 },
});