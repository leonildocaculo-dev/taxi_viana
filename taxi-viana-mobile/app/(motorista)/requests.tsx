import React, { useEffect, useState } from "react";
import {
  View,
  Text,
  StyleSheet,
  SafeAreaView,
  FlatList,
  TouchableOpacity,
  Alert,
  ActivityIndicator,
} from "react-native";
import { useAuth } from "../../context/AuthContext";
import { COLORS } from "../../utils/constants";
import { PassengerHeaderNav } from "../../components/ui/PassengerHeaderNav";
import { collection, query, where, onSnapshot } from "firebase/firestore";
import { db } from "../../services/firebase";
import { acceptTripRequestAtomic } from "../../services/firestore";

export default function DriverRequestsScreen() {
  const { user } = useAuth();
  const [requests, setRequests] = useState<any[]>([]);
  // Identificador da chamada a ser aceite: antes um único `loading` global
  // bloqueava e punha spinner em TODOS os cartões da lista.
  const [acceptingId, setAcceptingId] = useState<string | null>(null);

  useEffect(() => {
    // Escutar chamadas pendentes em tempo real nas paragens de Viana
    const qPending = query(collection(db, "trip_requests"), where("status", "==", "waiting"));
    const unsubscribe = onSnapshot(
      qPending,
      (snapshot) => {
        setRequests(snapshot.docs.map((docSnap) => ({ id: docSnap.id, ...docSnap.data() })));
      },
      (err) => console.warn("Aviso ao escutar chamadas:", err)
    );

    return () => unsubscribe();
  }, []);

  const handleAccept = async (requestId: string) => {
    if (!user) return;

    if (!user.veiculoId) {
      Alert.alert(
        "Sem viatura atribuída",
        "Só podes aceitar chamadas depois de o Gestor te atribuir uma viatura."
      );
      return;
    }

    setAcceptingId(requestId);
    try {
      await acceptTripRequestAtomic(requestId, user, user.veiculoId);
      Alert.alert("✅ Chamada Aceite!", "Desloca-te até à paragem para recolher o passageiro.");
    } catch (err: any) {
      Alert.alert("Aviso", err?.message || "Esta chamada já foi aceite ou cancelada.");
    } finally {
      setAcceptingId(null);
    }
  };

  return (
    <SafeAreaView style={styles.safe}>
      <View style={{ flex: 1 }}>
        <PassengerHeaderNav title="Chamadas nas Paragens" subtitle={`${requests.length} solicitações em tempo real`} showBack />

        <FlatList
          data={requests}
          keyExtractor={(item) => item.id}
          contentContainerStyle={styles.list}
          ListEmptyComponent={
            <View style={styles.empty}>
              <Text style={styles.emptyIcon}>🚕</Text>
              <Text style={styles.emptyTitle}>Sem chamadas pendentes</Text>
              <Text style={styles.emptySub}>Aguardando novos passageiros nas paragens de Viana...</Text>
            </View>
          }
          renderItem={({ item }) => (
            <View style={styles.card}>
              <View style={styles.cardHeader}>
                <Text style={styles.passengerName}>👤 {item.passengerNome}</Text>
                <View style={styles.priorityBadge}>
                  <Text style={styles.priorityText}>{item.prioridade || "NORMAL"}</Text>
                </View>
              </View>

              <Text style={styles.routeText}>
                📍 Origem: {item.originStopName || item.pickupLocation?.address || "Paragem Origem"}
              </Text>
              <Text style={styles.routeText}>
                🏁 Destino: {item.destinationStopName || item.destinationLocation?.address || "Paragem Destino"}
              </Text>

              <View style={styles.footerRow}>
                <Text style={styles.priceText}>💰 {item.estimatedCost || 300} Kzs</Text>
                <TouchableOpacity
                  style={[styles.acceptBtn, acceptingId !== null && { opacity: 0.6 }]}
                  onPress={() => handleAccept(item.id)}
                  disabled={acceptingId !== null}
                >
                  {acceptingId === item.id ? (
                    <ActivityIndicator color="#FFF" size="small" />
                  ) : (
                    <Text style={styles.acceptBtnText}>ACEITAR CHAMADA</Text>
                  )}
                </TouchableOpacity>
              </View>
            </View>
          )}
        />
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
  passengerName: { fontSize: 16, fontWeight: "800", color: "#0F172A" },
  priorityBadge: { backgroundColor: "#EFF6FF", paddingHorizontal: 8, paddingVertical: 4, borderRadius: 6 },
  priorityText: { fontSize: 10, fontWeight: "800", color: COLORS.primary },
  routeText: { fontSize: 13, color: "#334155", marginTop: 2 },
  footerRow: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginTop: 14 },
  priceText: { fontSize: 18, fontWeight: "900", color: "#16A34A" },
  acceptBtn: { backgroundColor: "#16A34A", paddingHorizontal: 16, paddingVertical: 10, borderRadius: 8 },
  acceptBtnText: { color: "#FFF", fontSize: 12, fontWeight: "800" },
});
