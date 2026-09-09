import React, { useCallback, useEffect, useState } from "react";
import {
  View,
  Text,
  StyleSheet,
  SafeAreaView,
  FlatList,
  RefreshControl,
  ActivityIndicator,
} from "react-native";
import { collection, getDocs } from "firebase/firestore";
import { db } from "../../services/firebase";
import { COLORS } from "../../utils/constants";
import { PassengerHeaderNav } from "../../components/ui/PassengerHeaderNav";
import { sortByDateDesc, toDateSafe } from "../../services/firestore";

export default function GestorTripsScreen() {
  const [trips, setTrips] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const loadTrips = useCallback(async () => {
    try {
      // Ordenação no cliente: um orderBy no servidor exclui silenciosamente
      // documentos sem o campo createdAt.
      const snap = await getDocs(collection(db, "trips"));
      const list = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
      setTrips(sortByDateDesc(list));
    } catch (err) {
      console.warn("Aviso ao buscar histórico global de viagens:", err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadTrips();
  }, [loadTrips]);

  const onRefresh = async () => {
    setRefreshing(true);
    await loadTrips();
    setRefreshing(false);
  };

  return (
    <SafeAreaView style={styles.safe}>
      <View style={{ flex: 1 }}>
        <PassengerHeaderNav title="Histórico Global de Viagens" subtitle={`${trips.length} corridas efetuadas`} showBack />

        {loading ? (
          <View style={styles.empty}>
            <ActivityIndicator size="large" color={COLORS.primary} />
            <Text style={{ marginTop: 10, color: "#64748B" }}>A carregar histórico global...</Text>
          </View>
        ) : (
          <FlatList
            data={trips}
            keyExtractor={(item) => item.id}
            contentContainerStyle={styles.list}
            refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} colors={[COLORS.primary]} />}
            ListEmptyComponent={
              <View style={styles.empty}>
                <Text style={styles.emptyIcon}>🚕</Text>
                <Text style={styles.emptyTitle}>Sem histórico de viagens</Text>
                <Text style={styles.emptySub}>As viagens efetuadas pelos motoristas aparecerão aqui.</Text>
              </View>
            }
            renderItem={({ item }) => (
              <View style={styles.card}>
                <View style={styles.cardHeader}>
                  <Text style={styles.routeText}>
                    📍 {item.originStopName || item.pickupLocation?.address || "Origem"} ➔ {item.destinationStopName || item.destinationLocation?.address || "Destino"}
                  </Text>
                  <View style={styles.badge}>
                    <Text style={styles.badgeText}>{item.status}</Text>
                  </View>
                </View>

                <Text style={styles.detailText}>👤 Passageiro: {item.passengerNome}</Text>
                <Text style={styles.detailText}>👨‍✈️ Motorista: {item.driverNome}</Text>
                <Text style={styles.detailText}>🚖 Viatura: {item.vehicleMatricula || "Não atribuída"}</Text>

                {item.rating && (
                  <View style={styles.ratingRow}>
                    <Text style={styles.starsText}>{"⭐".repeat(item.rating)}</Text>
                    <Text style={styles.tagText}>{item.ratingTags ? item.ratingTags.join(" • ") : "Avaliado pelo Passageiro"}</Text>
                    {item.ratingComment && <Text style={styles.commentText}>&quot;{item.ratingComment}&quot;</Text>}
                  </View>
                )}

                <View style={styles.footerRow}>
                  <Text style={styles.priceText}>💰 {item.tarifaKzs || item.estimatedCost || 300} Kzs</Text>
                  <Text style={styles.dateText}>{toDateSafe(item.createdAt)?.toLocaleString("pt-PT") || item.serviceDayId || "—"}</Text>
                </View>
              </View>
            )}
          />
        )}
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: "#F8FAFC" },
  list: { padding: 16, gap: 12 },
  empty: { flex: 1, alignItems: "center", justifyContent: "center", paddingTop: 80 },
  emptyIcon: { fontSize: 48, marginBottom: 12 },
  emptyTitle: { fontSize: 18, fontWeight: "700", color: "#1E293B" },
  emptySub: { fontSize: 13, color: "#64748B", marginTop: 4 },
  card: { backgroundColor: "#FFF", borderRadius: 14, padding: 16, borderWidth: 1, borderColor: "#E2E8F0" },
  cardHeader: { flexDirection: "row", justifyContent: "space-between", alignItems: "flex-start", marginBottom: 8 },
  routeText: { fontSize: 14, fontWeight: "800", color: "#0F172A", flex: 1, marginRight: 8 },
  badge: { backgroundColor: "#F0FDF4", paddingHorizontal: 8, paddingVertical: 4, borderRadius: 6 },
  badgeText: { fontSize: 11, fontWeight: "800", color: "#166534" },
  detailText: { fontSize: 12, fontWeight: "600", color: "#334155", marginTop: 2 },
  ratingRow: { backgroundColor: "#FFFBEB", padding: 8, borderRadius: 8, marginTop: 8 },
  starsText: { fontSize: 13 },
  tagText: { fontSize: 11, fontWeight: "700", color: "#D97706", marginTop: 2 },
  commentText: { fontSize: 11, fontStyle: "italic", color: "#451A03", marginTop: 2 },
  footerRow: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginTop: 10, paddingTop: 8, borderTopWidth: 1, borderTopColor: "#F1F5F9" },
  priceText: { fontSize: 16, fontWeight: "900", color: "#16A34A" },
  dateText: { fontSize: 11, color: "#64748B", fontWeight: "600" },
});
