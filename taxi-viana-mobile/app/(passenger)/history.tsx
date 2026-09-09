import { useCallback, useEffect, useState } from "react";
import {
  View,
  Text,
  FlatList,
  StyleSheet,
  SafeAreaView,
  ActivityIndicator,
  RefreshControl,
} from "react-native";
import { collection, getDocs, query, where } from "firebase/firestore";
import { db } from "../../services/firebase";
import { useAuth } from "../../context/AuthContext";
import { COLORS } from "../../utils/constants";
import { normalizeTripStatus } from "../../services/firestore";
import { PassengerHeaderNav } from "../../components/ui/PassengerHeaderNav";

// Rótulos alinhados com os estados canónicos gravados pela máquina de estados.
const STATUS_LABEL: Record<string, string> = {
  waiting: "À espera de táxi",
  driver_on_the_way: "Táxi a caminho",
  arrived: "Táxi na paragem",
  passenger_onboard: "A bordo",
  started: "Em viagem",
  in_progress: "Em viagem",
  completed: "Concluída",
  cancelled: "Cancelada",
};

const STATUS_COLOR: Record<string, string> = {
  waiting: "#FF9800",
  driver_on_the_way: "#2196F3",
  arrived: "#0EA5E9",
  passenger_onboard: "#9C27B0",
  started: "#9C27B0",
  in_progress: "#9C27B0",
  completed: "#4CAF50",
  cancelled: "#F44336",
};

export default function PassengerHistory() {
  const { user } = useAuth();
  const [rides, setRides] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const loadHistory = useCallback(async () => {
    if (!user?.uid) return;
    try {
      // Buscar viagens ativas e concluídas na coleção trips (Fase 21)
      const qTrips = query(collection(db, "trips"), where("passengerId", "==", user.uid));
      const snapTrips = await getDocs(qTrips);
      const listTrips: any[] = snapTrips.docs.map((d) => ({ id: d.id, ...d.data() }));

      // Buscar chamadas pendentes/canceladas na coleção trip_requests
      const qRequests = query(collection(db, "trip_requests"), where("passengerId", "==", user.uid));
      const snapRequests = await getDocs(qRequests);
      const listRequests: any[] = snapRequests.docs
        .filter((d) => !listTrips.some((t) => t.tripRequestId === d.id))
        .map((d) => ({ id: d.id, ...d.data() }));

      const merged: any[] = [...listTrips, ...listRequests];
      setRides(merged.sort((a, b) => (b.createdAt?.seconds || 0) - (a.createdAt?.seconds || 0)));
    } catch (err) {
      console.error("Erro ao buscar histórico de viagens:", err);
    } finally {
      setLoading(false);
    }
  }, [user?.uid]);

  useEffect(() => {
    loadHistory();
  }, [loadHistory]);

  const onRefresh = async () => {
    setRefreshing(true);
    await loadHistory();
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
      <View style={{ flex: 1 }}>
        <PassengerHeaderNav
          title="Histórico de Viagens"
          subtitle={`${rides.length} registos efetuados`}
          showBack={true}
        />

        <View style={{ flex: 1 }}>

      <FlatList
        data={rides}
        keyExtractor={(item) => item.id}
        contentContainerStyle={rides.length === 0 ? styles.emptyContainer : styles.list}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={onRefresh} colors={[COLORS.primary]} />
        }
        ListEmptyComponent={
          <View style={styles.empty}>
            <Text style={styles.emptyIcon}>🚕</Text>
            <Text style={styles.emptyTitle}>Sem histórico</Text>
            <Text style={styles.emptySubtitle}>Ainda não solicitaste viagens na aplicação.</Text>
          </View>
        }
        renderItem={({ item }) => (
          <View style={styles.card}>
            <View style={styles.cardHeader}>
              <Text style={styles.routeText}>
                📍 {item.originStopName || item.pickupLocation?.address || "Origem Viana"} ➔ {item.destinationStopName || item.destinationLocation?.address || "Destino Viana"}
              </Text>
              <View
                style={[
                  styles.badge,
                  { backgroundColor: STATUS_COLOR[normalizeTripStatus(item.status)] || COLORS.primary },
                ]}
              >
                <Text style={styles.badgeText}>
                  {STATUS_LABEL[normalizeTripStatus(item.status)] || item.status}
                </Text>
              </View>
            </View>

            {item.rating && (
              <View style={styles.ratingRow}>
                <Text style={styles.starsText}>{"⭐".repeat(item.rating)}</Text>
                <Text style={styles.tagText}>{item.ratingTags ? item.ratingTags.join(" • ") : "Avaliado"}</Text>
              </View>
            )}

            <View style={styles.cardFooter}>
              <Text style={styles.priceText}>{item.tarifaKzs ?? item.estimatedCost ?? 0} Kzs</Text>
              {item.driverNome && <Text style={styles.driverText}>👨‍✈️ Motorista: {item.driverNome}</Text>}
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
  container: { flex: 1, backgroundColor: "#F5F7FA" },
  centered: { flex: 1, justifyContent: "center", alignItems: "center" },
  header: {
    backgroundColor: COLORS.primary,
    paddingHorizontal: 20,
    paddingVertical: 20,
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  backBtn: { padding: 4 },
  backText: { color: "#fff", fontWeight: "600" },
  headerTitle: { color: "#fff", fontSize: 18, fontWeight: "700" },
  countText: { color: "rgba(255,255,255,0.7)", fontSize: 12 },
  list: { padding: 16, gap: 12 },
  emptyContainer: { flex: 1 },
  empty: { flex: 1, alignItems: "center", justifyContent: "center", paddingTop: 80 },
  emptyIcon: { fontSize: 48, marginBottom: 16 },
  emptyTitle: { fontSize: 18, fontWeight: "600", color: "#333", marginBottom: 8 },
  emptySubtitle: { fontSize: 14, color: "#888", textAlign: "center" },
  card: { backgroundColor: "#fff", borderRadius: 14, padding: 16, elevation: 2 },
  cardHeader: { flexDirection: "row", justifyContent: "space-between", alignItems: "flex-start", marginBottom: 12 },
  routeText: { fontSize: 14, fontWeight: "700", color: "#1A1D2E", flex: 1, marginRight: 8 },
  badge: { paddingHorizontal: 8, paddingVertical: 4, borderRadius: 8 },
  badgeText: { color: "#fff", fontSize: 11, fontWeight: "700" },
  cardFooter: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  priceText: { fontSize: 16, fontWeight: "800", color: COLORS.primary },
  driverText: { fontSize: 12, color: "#8A94A6" },
  ratingRow: { flexDirection: "row", alignItems: "center", gap: 6, marginBottom: 8, backgroundColor: "#FFFBEB", padding: 6, borderRadius: 8 },
  starsText: { fontSize: 12 },
  tagText: { fontSize: 11, color: "#D97706", fontWeight: "700" },
});
