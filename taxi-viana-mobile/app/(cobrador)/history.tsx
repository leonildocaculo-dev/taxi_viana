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

export default function ConductorHistoryScreen() {
  const { user } = useAuth();
  const [payments, setPayments] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const loadHistory = useCallback(async () => {
    if (!user?.uid) return;
    try {
      const q = query(
        collection(db, "payments"),
        where("conductorId", "==", user.uid)
      );
      const snap = await getDocs(q);
      const list: any[] = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
      setPayments(list.sort((a, b) => (b.createdAt?.seconds || 0) - (a.createdAt?.seconds || 0)));
    } catch (err) {
      console.warn("Aviso ao buscar histórico de cobranças do cobrador:", err);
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
        <PassengerHeaderNav title="Histórico de Cobranças" subtitle={`${payments.length} recibos emitidos`} showBack />

        {loading ? (
          <View style={styles.empty}>
            <ActivityIndicator size="large" color={COLORS.primary} />
            <Text style={{ marginTop: 10, color: "#64748B" }}>A carregar histórico...</Text>
          </View>
        ) : (
          <FlatList
            data={payments}
            keyExtractor={(item) => item.id}
            contentContainerStyle={styles.list}
            refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} colors={[COLORS.primary]} />}
            ListEmptyComponent={
              <View style={styles.empty}>
                <Text style={styles.emptyIcon}>💵</Text>
                <Text style={styles.emptyTitle}>Sem registo de cobranças</Text>
                <Text style={styles.emptySub}>As cobranças de bilheteira efetuadas na paragem aparecerão aqui.</Text>
              </View>
            }
            renderItem={({ item }) => (
              <View style={styles.card}>
                <View style={styles.cardHeader}>
                  <Text style={styles.priceText}>💰 {item.valorKzs} Kzs</Text>
                  <View style={styles.badge}>
                    <Text style={styles.badgeText}>{item.metodoPagamento === "express" ? "💳 Express" : "💵 Dinheiro"}</Text>
                  </View>
                </View>

                <Text style={styles.detailText}>👤 Passageiro: {item.passengerId || "Paragem de Viana"}</Text>
                <Text style={styles.detailText}>📅 Data: {item.createdAt ? new Date(item.createdAt.seconds * 1000).toLocaleString("pt-PT") : "Hoje"}</Text>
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
  cardHeader: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: 8 },
  priceText: { fontSize: 18, fontWeight: "900", color: "#16A34A" },
  badge: { backgroundColor: "#EFF6FF", paddingHorizontal: 8, paddingVertical: 4, borderRadius: 6 },
  badgeText: { fontSize: 10, fontWeight: "800", color: COLORS.primary },
  detailText: { fontSize: 12, fontWeight: "600", color: "#334155", marginTop: 2 },
});
