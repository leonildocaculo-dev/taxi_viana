import { useEffect, useState } from "react";
import {
  View,
  Text,
  FlatList,
  StyleSheet,
  SafeAreaView,
  TouchableOpacity,
  ActivityIndicator,
  RefreshControl,
} from "react-native";
import { collection, onSnapshot, query, where } from "firebase/firestore";
import { db } from "../../services/firebase";
import { COLORS, SHADOWS } from "../../utils/constants";
import { useRouter } from "expo-router";
import { PassengerHeaderNav } from "../../components/ui/PassengerHeaderNav";

export default function PassengerActiveTaxis() {
  const router = useRouter();
  const [activeTaxis, setActiveTaxis] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  useEffect(() => {
    // "ativo" é gravado pela telemetria GPS e "online" pelo interruptor de serviço:
    // ambos representam uma viatura disponível.
    const q = query(collection(db, "active_taxis"), where("status", "in", ["ativo", "online"]));
    const unsubscribe = onSnapshot(
      q,
      (snapshot) => {
        setActiveTaxis(snapshot.docs.map((docSnap) => ({ id: docSnap.id, ...docSnap.data() })));
        setLoading(false);
      },
      (err) => {
        console.warn("Aviso ao carregar táxis ativos:", err);
        setActiveTaxis([]);
        setLoading(false);
      }
    );

    return () => unsubscribe();
  }, []);

  // A lista já é atualizada em tempo real; o "puxar para atualizar" serve apenas
  // de confirmação visual (antes criava um listener novo a cada toque).
  const onRefresh = () => {
    setRefreshing(true);
    setTimeout(() => setRefreshing(false), 400);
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
          title="🚖 Táxis Ativos em Viana"
          subtitle={`${activeTaxis.length} viaturas em circulação`}
          showBack={true}
        />

        <View style={{ flex: 1 }}>

          <FlatList
            data={activeTaxis}
            keyExtractor={(item) => item.id}
            contentContainerStyle={styles.list}
            ListEmptyComponent={
              <View style={{ alignItems: "center", paddingVertical: 60 }}>
                <Text style={{ fontSize: 44, marginBottom: 10 }}>🚖</Text>
                <Text style={{ fontSize: 16, fontWeight: "800", color: "#1E293B" }}>
                  Nenhum táxi em circulação
                </Text>
                <Text style={{ fontSize: 13, color: "#64748B", marginTop: 4, textAlign: "center" }}>
                  Assim que um motorista entrar em serviço, aparece aqui em tempo real.
                </Text>
              </View>
            }
            refreshControl={
              <RefreshControl refreshing={refreshing} onRefresh={onRefresh} colors={[COLORS.primary]} />
            }
            renderItem={({ item }) => (
              <View style={[styles.card, SHADOWS.medium]}>
                <View style={styles.cardHeader}>
                  <View style={styles.iconBg}>
                    <Text style={{ fontSize: 24 }}>🚖</Text>
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.driverName}>{item.nome || item.motoristaNome || "Motorista Viana"}</Text>
                    <Text style={styles.plateText}>{item.matricula || "LD-XX-XX-XX"} • {item.modelo || "Toyota Hiace"}</Text>
                  </View>
                  <View style={styles.statusBadge}>
                    <Text style={styles.statusBadgeText}>● Ativo</Text>
                  </View>
                </View>

                {(item.routeName || item.rota) && (
                  <View style={styles.routeBox}>
                    <Text style={styles.routeText}>📍 Rota: {item.routeName || item.rota}</Text>
                    {item.tarifa && <Text style={styles.priceText}>{item.tarifa} Kzs</Text>}
                  </View>
                )}

                <TouchableOpacity
                  style={styles.requestBtn}
                  onPress={() => router.push("/(passenger)/request-ride" as any)}
                >
                  <Text style={styles.requestBtnText}>Solicitar Viagem Nesta Rota</Text>
                </TouchableOpacity>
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
  list: { padding: 16, gap: 12 },
  card: { backgroundColor: "#fff", borderRadius: 16, padding: 16, borderWidth: 1, borderColor: COLORS.border },
  cardHeader: { flexDirection: "row", alignItems: "center", gap: 12 },
  iconBg: { width: 44, height: 44, borderRadius: 12, backgroundColor: "#EEF2FF", justifyContent: "center", alignItems: "center" },
  driverName: { fontSize: 15, fontWeight: "800", color: COLORS.textPrimary },
  plateText: { fontSize: 12, color: COLORS.textSecondary, marginTop: 2 },
  statusBadge: { backgroundColor: COLORS.successBg, paddingHorizontal: 8, paddingVertical: 4, borderRadius: 8 },
  statusBadgeText: { color: COLORS.success, fontWeight: "800", fontSize: 11 },
  routeBox: { backgroundColor: COLORS.surface, padding: 10, borderRadius: 10, marginTop: 12, flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  routeText: { fontSize: 12, fontWeight: "700", color: COLORS.textPrimary },
  priceText: { fontSize: 13, fontWeight: "800", color: COLORS.primary },
  requestBtn: { backgroundColor: COLORS.primary, marginTop: 12, paddingVertical: 10, borderRadius: 10, alignItems: "center" },
  requestBtnText: { color: "#fff", fontWeight: "800", fontSize: 13 },
});
