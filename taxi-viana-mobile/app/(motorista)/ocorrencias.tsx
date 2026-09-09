import { useCallback, useEffect, useState } from "react";
import {
  View,
  Text,
  FlatList,
  RefreshControl,
  StyleSheet,
  SafeAreaView,
  ActivityIndicator,
  Platform,
} from "react-native";
import { useAuth } from "../../context/AuthContext";
import { Ocorrencia } from "../../types/ocorrencia.types";
import { fetchDriverOccurrences, toDateSafe } from "../../services/firestore";
import { COLORS } from "../../utils/constants";

const STATUS_COLOR: Record<string, string> = {
  pendente: "#FF9800",
  resolvido: "#4CAF50",
};

const STATUS_LABEL: Record<string, string> = {
  pendente: "Pendente",
  resolvido: "Resolvido",
};

const TIPO_LABEL: Record<string, string> = {
  normal: "Ocorrência",
  emergencia: "🚨 Emergência",
};

// `createdAt` chega do Firestore como Timestamp; `new Date(timestamp)` produzia
// sempre "Invalid Date" no ecrã.
function formatDate(value: any) {
  const d = toDateSafe(value);
  if (!d) return "Data indisponível";
  return d.toLocaleString("pt-PT", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export default function Ocorrencias() {
  const { user } = useAuth();
  const [ocorrencias, setOcorrencias] = useState<Ocorrencia[]>([]);
  const [refreshing, setRefreshing] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadOcorrencias = useCallback(async () => {
    if (!user?.uid) return;
    setError(null);
    try {
      const occurrences = await fetchDriverOccurrences(user.uid);
      setOcorrencias(occurrences);
    } catch (err: any) {
      setError("Não foi possível carregar as ocorrências. Tenta novamente.");
      console.log("Erro ao carregar ocorrências:", err);
    } finally {
      setLoading(false);
    }
  }, [user?.uid]);

  useEffect(() => {
    loadOcorrencias();
  }, [loadOcorrencias]);

  const onRefresh = async () => {
    setRefreshing(true);
    await loadOcorrencias();
    setRefreshing(false);
  };

  if (loading) {
    return (
      <View style={styles.centered}>
        <ActivityIndicator size="large" color={COLORS.primary} />
      </View>
    );
  }

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.header}>
        <Text style={styles.headerTitle}>Minhas Ocorrências</Text>
        <Text style={styles.headerCount}>{ocorrencias.length} registos</Text>
      </View>

      {error && (
        <View style={styles.errorBox}>
          <Text style={styles.errorText}>{error}</Text>
        </View>
      )}

      <FlatList
        data={ocorrencias}
        keyExtractor={(item) => item.id}
        contentContainerStyle={ocorrencias.length === 0 ? styles.emptyContainer : styles.list}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={onRefresh}
            colors={[COLORS.primary]}
          />
        }
        ListEmptyComponent={
          <View style={styles.empty}>
            <Text style={styles.emptyIcon}>📋</Text>
            <Text style={styles.emptyTitle}>Sem ocorrências</Text>
            <Text style={styles.emptySubtitle}>
              Ainda não tens nenhuma ocorrência registada.
            </Text>
          </View>
        }
        renderItem={({ item }) => (
          <View style={styles.card}>
            <View style={styles.cardHeader}>
              <Text style={styles.cardTipo}>
                {TIPO_LABEL[item.tipo] ?? item.tipo}
              </Text>
              <View
                style={[
                  styles.statusBadge,
                  { backgroundColor: STATUS_COLOR[item.status] ?? "#999" },
                ]}
              >
                <Text style={styles.statusText}>
                  {STATUS_LABEL[item.status] ?? item.status}
                </Text>
              </View>
            </View>

            {item.descricao && (
              <Text style={styles.cardDesc}>{item.descricao}</Text>
            )}

            <Text style={styles.cardDate}>{formatDate(item.createdAt)}</Text>
          </View>
        )}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#F5F7FA" },
  centered: { flex: 1, justifyContent: "center", alignItems: "center" },
  header: {
    backgroundColor: COLORS.primary,
    paddingHorizontal: 20,
    paddingVertical: 20,
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-end",
  },
  headerTitle: { color: "#fff", fontSize: 20, fontWeight: "700" },
  headerCount: { color: "rgba(255,255,255,0.7)", fontSize: 13 },
  errorBox: {
    backgroundColor: "#FFEBEE",
    margin: 16,
    padding: 12,
    borderRadius: 8,
    borderLeftWidth: 4,
    borderLeftColor: "#D32F2F",
  },
  errorText: { color: "#B71C1C", fontSize: 14 },
  list: { padding: 16, gap: 12 },
  emptyContainer: { flex: 1 },
  empty: { flex: 1, alignItems: "center", justifyContent: "center", paddingTop: 80 },
  emptyIcon: { fontSize: 48, marginBottom: 16 },
  emptyTitle: { fontSize: 18, fontWeight: "600", color: "#333", marginBottom: 8 },
  emptySubtitle: { fontSize: 14, color: "#888", textAlign: "center" },
  card: {
    backgroundColor: "#fff",
    borderRadius: 12,
    padding: 16,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.06,
    shadowRadius: 4,
    elevation: 2,
    ...Platform.select({
      web: { boxShadow: "0px 2px 8px rgba(0,0,0,0.06)" } as any,
    }),
  },
  cardHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 8,
  },
  cardTipo: { fontSize: 15, fontWeight: "700", color: COLORS.black },
  statusBadge: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 20,
  },
  statusText: { color: "#fff", fontSize: 12, fontWeight: "600" },
  cardDesc: { fontSize: 14, color: "#555", marginBottom: 8, lineHeight: 20 },
  cardDate: { fontSize: 12, color: "#999" },
});