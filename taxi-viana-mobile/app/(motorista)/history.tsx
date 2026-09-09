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
import { collection, query, where, getDocs } from "firebase/firestore";
import { db } from "../../services/firebase";
import { useAuth } from "../../context/AuthContext";
import { COLORS } from "../../utils/constants";
import { PassengerHeaderNav } from "../../components/ui/PassengerHeaderNav";

export default function DriverHistoryScreen() {
  const { user } = useAuth();
  const [trips, setTrips] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const loadHistory = useCallback(async () => {
    if (!user?.uid) return;
    try {
      const q = query(
        collection(db, "trips"),
        where("driverId", "==", user.uid)
      );
      const snap = await getDocs(q);
      const list: any[] = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
      setTrips(list.sort((a, b) => (b.createdAt?.seconds || 0) - (a.createdAt?.seconds || 0)));
    } catch (err) {
      console.warn("Aviso ao buscar histórico do motorista:", err);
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

  return (
    <SafeAreaView style={styles.safe}>
      <View style={{ flex: 1 }}>
        <PassengerHeaderNav title="Minhas Viagens Concluídas" subtitle={`${trips.length} corridas efetuadas`} showBack />

        {loading ? (
          <View style={styles.empty}>
            <ActivityIndicator size="large" color={COLORS.primary} />
            <Text style={{ marginTop: 10, color: "#64748B" }}>A carregar histórico...</Text>
          </View>
        ) : (
          <FlatList
            data={trips}
            keyExtractor={(item) => item.id}
            contentContainerStyle={styles.list}
            refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} colors={[COLORS.primary]} />}
            ListEmptyComponent={
              <View style={styles.empty}>
                <Text style={styles.emptyIcon}>🚖</Text>
                <Text style={styles.emptyTitle}>Sem histórico de viagens</Text>
                <Text style={styles.emptySub}>As corridas concluídas no teu Toyota Hiace aparecerão aqui.</Text>
              </View>
            }
            renderItem={({ item }) => (
              <View style={styles.card}>
                <View style={styles.cardHeader}>
                  <Text style={styles.routeText}>
                    📍 {item.originStopName || "Origem"} ➔ {item.destinationStopName || "Destino"}
                  </Text>
                  <View style={styles.badge}>
                    <Text style={styles.badgeText}>{item.status}</Text>
                  </View>
                </View>

                <Text style={styles.passengerText}>👤 Passageiro: {item.passengerNome}</Text>
                <Text style={styles.priceText}>💰 {item.tarifaKzs || item.estimatedCost || 300} Kzs</Text>

                {item.rating && (
                  <View style={styles.ratingRow}>
                    <Text style={styles.starsText}>{"⭐".repeat(item.rating)}</Text>
                    <Text style={styles.tagText}>{item.ratingTags ? item.ratingTags.join(" • ") : "Avaliado"}</Text>
                    {item.ratingComment && <Text style={styles.commentText}>&quot;{item.ratingComment}&quot;</Text>}
                  </View>
                )}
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
  badgeText: { fontSize: 10, fontWeight: "800", color: "#166534" },
  passengerText: { fontSize: 13, fontWeight: "700", color: "#334155", marginTop: 2 },
  priceText: { fontSize: 16, fontWeight: "900", color: "#16A34A", marginTop: 4 },
  ratingRow: { backgroundColor: "#FFFBEB", padding: 8, borderRadius: 8, marginTop: 8 },
  starsText: { fontSize: 12 },
  tagText: { fontSize: 11, fontWeight: "700", color: "#D97706", marginTop: 2 },
  commentText: { fontSize: 11, fontStyle: "italic", color: "#451A03", marginTop: 2 },
});
