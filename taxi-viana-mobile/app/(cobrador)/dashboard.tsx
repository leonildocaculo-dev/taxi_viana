import React, { useEffect, useState, useCallback } from "react";
import {
  View,
  Text,
  StyleSheet,
  SafeAreaView,
  ScrollView,
  TouchableOpacity,
  Alert,
} from "react-native";
import { useRouter } from "expo-router";
import { useAuth } from "../../context/AuthContext";
import { useLocation } from "../../context/LocationContext";
import { COLORS, SHADOWS } from "../../utils/constants";
import { CapacityGauge } from "../../components/ui/CapacityGauge";
import { SOSButton } from "../../components/ui/SOSButton";
import { Button } from "../../components/ui/Button";
import { CreateOccurrenceModal } from "../../components/ui/CreateOccurrenceModal";
import { PassengerHeaderNav } from "../../components/ui/PassengerHeaderNav";
import { doc, getDoc, collection, query, where, onSnapshot } from "firebase/firestore";
import { db } from "../../services/firebase";
import {
  acceptTripRequestAtomic,
  updateTripLifecycleStatus,
  setUserOnlinePresence,
  normalizeTripStatus,
  ACTIVE_TRIP_STATUSES,
  TripLifecycleStatus,
  fetchConductorCashbox,
  processRidePayment,
} from "../../services/firestore";

const STATUS_LABELS: Record<string, string> = {
  driver_on_the_way: "A caminho da paragem",
  arrived: "Na paragem de embarque",
  passenger_onboard: "Passageiro a bordo",
  started: "Viagem iniciada",
  in_progress: "Em trânsito",
  completed: "Concluída",
  cancelled: "Cancelada",
};

export default function DashboardCobrador() {
  const router = useRouter();
  const { user, logout } = useAuth();
  const { location } = useLocation();

  const [vehicle, setVehicle] = useState<any>(null);
  const [pendingRequests, setPendingRequests] = useState<any[]>([]);
  const [activeRide, setActiveRide] = useState<any>(null);
  const [cashbox, setCashbox] = useState<{ totalKzs: number; totalViagens: number }>({ totalKzs: 0, totalViagens: 0 });
  const [loading, setLoading] = useState(false);
  const [occurrenceModalVisible, setOccurrenceModalVisible] = useState(false);

  const fetchVehicle = useCallback(async () => {
    try {
      if (user?.veiculoId) {
        const vSnap = await getDoc(doc(db, "vehicles", user.veiculoId));
        if (vSnap.exists()) {
          setVehicle({ id: vSnap.id, ...vSnap.data() });
          return;
        }
      }

      if (user?.uid) {
        const { getDocs } = await import("firebase/firestore");
        const qCob = query(collection(db, "vehicles"), where("cobradorId", "==", user.uid));
        const cobSnap = await getDocs(qCob);
        if (!cobSnap.empty) {
          setVehicle({ id: cobSnap.docs[0].id, ...cobSnap.docs[0].data() });
          return;
        }

        const qMot = query(collection(db, "vehicles"), where("motoristaId", "==", user.uid));
        const motSnap = await getDocs(qMot);
        if (!motSnap.empty) {
          setVehicle({ id: motSnap.docs[0].id, ...motSnap.docs[0].data() });
          return;
        }
      }
    } catch (error) {
      console.error("Erro ao buscar viatura no Firestore:", error);
    }
  }, [user?.veiculoId, user?.uid]);

  useEffect(() => {
    fetchVehicle();
  }, [fetchVehicle]);

  useEffect(() => {
    if (!user?.uid) return;
    setUserOnlinePresence(
      user,
      true,
      location ? { latitude: location.coords.latitude, longitude: location.coords.longitude } : undefined
    );
  }, [user, location]);

  useEffect(() => {
    if (!user?.uid) return;
    fetchConductorCashbox(user.uid).then(setCashbox);
  }, [user?.uid]);

  useEffect(() => {
    if (!user?.uid) return;

    const qPending = query(collection(db, "trip_requests"), where("status", "==", "waiting"));
    const unsubscribePending = onSnapshot(
      qPending,
      (snapshot) => {
        setPendingRequests(snapshot.docs.map((docSnap) => ({ id: docSnap.id, ...docSnap.data() })));
      },
      (err) => console.warn("Aviso ao escutar chamadas pendentes:", err)
    );

    // A viagem ativa é filtrada pelo cobrador da tripulação. Antes, esta query
    // devolvia QUALQUER viagem ativa do sistema e o cobrador via/cobrava
    // viagens de outras equipas.
    const qActive = query(
      collection(db, "trips"),
      where("conductorId", "==", user.uid),
      where("status", "in", ACTIVE_TRIP_STATUSES)
    );
    const unsubscribeActive = onSnapshot(
      qActive,
      (snapshot) => {
        if (!snapshot.empty) {
          const docSnap = snapshot.docs[0];
          setActiveRide({ id: docSnap.id, ...docSnap.data() });
        } else {
          setActiveRide(null);
        }
      },
      (err) => console.warn("Aviso ao escutar a viagem ativa:", err)
    );

    return () => {
      unsubscribePending();
      unsubscribeActive();
    };
  }, [user?.uid]);

  useEffect(() => {
    return () => {
      if (user?.uid) setUserOnlinePresence(user, false);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.uid]);

  const handleAcceptTrip = async (requestId: string) => {
    if (!user) return;

    const vehicleId = vehicle?.id || user.veiculoId;
    if (!vehicleId) {
      Alert.alert(
        "Sem viatura associada",
        "Só podes aceitar chamadas depois de estares associado a uma viatura da frota."
      );
      return;
    }

    setLoading(true);
    try {
      await acceptTripRequestAtomic(requestId, user, vehicleId);
      Alert.alert("✅ Chamada Aceite!", "Passageiro notificado! Viatura em deslocação.");
    } catch (error: any) {
      Alert.alert("Aviso", error?.message || "Falha ao aceitar corrida.");
    } finally {
      setLoading(false);
    }
  };

  const activeStatus = normalizeTripStatus(activeRide?.status);
  const activeFare = Number(activeRide?.tarifaKzs ?? activeRide?.estimatedCost ?? 0);

  const handleUpdateTripStage = async (nextStatus: TripLifecycleStatus) => {
    if (!activeRide || !user) return;
    try {
      await updateTripLifecycleStatus(
        activeRide.tripRequestId || activeRide.requestId || activeRide.id,
        activeRide.id,
        nextStatus,
        user,
        location ? { latitude: location.coords.latitude, longitude: location.coords.longitude } : undefined
      );

      if (normalizeTripStatus(nextStatus) === "completed") {
        await processRidePayment(
          activeRide.id,
          activeRide.passengerId || "passageiro",
          activeFare,
          activeRide.metodoPagamento || "dinheiro",
          user.uid
        );
        const updatedBox = await fetchConductorCashbox(user.uid);
        setCashbox(updatedBox);
        Alert.alert("✅ Viagem Concluída!", `Tarifa de ${activeFare} Kzs registada na Caixa do Cobrador.`);
      } else {
        Alert.alert("✅ Estado Atualizado", `Progresso da viagem: ${nextStatus}`);
      }
    } catch (err: any) {
      console.error("Erro ao atualizar viagem:", err);
      Alert.alert("Erro", err?.message || "Não foi possível atualizar o estado.");
    }
  };

  return (
    <SafeAreaView style={styles.safe}>
      {/* Cabecalho comum: menu completo do Cobrador, notificacoes e perfil. */}
      <PassengerHeaderNav
        title="Painel do Cobrador"
        subtitle={user?.nome || user?.email || "Turno de serviço"}
      />

      <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
        {/* ESTADO DO TURNO */}
        <View style={styles.header}>
          <View>
            <Text style={styles.greeting}>Turno de serviço</Text>
            <Text style={styles.name}>{vehicle?.matricula || "Sem viatura associada"}</Text>
          </View>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
            <SOSButton />
            <TouchableOpacity onPress={logout} style={styles.logoutBtn}>
              <Text style={styles.logoutText}>Sair</Text>
            </TouchableOpacity>
          </View>
        </View>

        {/* CAIXA DO DIA & PARCERIA */}
        <View style={[styles.card, SHADOWS.small]}>
          <Text style={styles.cardTitle}>💼 Caixa Diária do Turno (Kz)</Text>
          <View style={styles.cashHeaderRow}>
            <View>
              <Text style={{ fontSize: 12, color: "#64748B" }}>Total Arrecadado:</Text>
              <Text style={{ fontSize: 24, fontWeight: "900", color: "#16A34A" }}>{cashbox.totalKzs} Kzs</Text>
            </View>
            <View style={{ alignItems: "flex-end" }}>
              <Text style={{ fontSize: 12, color: "#64748B" }}>Cobranças Efetuadas:</Text>
              <Text style={{ fontSize: 22, fontWeight: "800", color: COLORS.primary }}>{cashbox.totalViagens}</Text>
            </View>
          </View>

          {vehicle ? (
            <View style={styles.vehicleInfo}>
              <Text style={styles.vehicleLabel}>Equipa do Candongueiro:</Text>
              <Text style={styles.vehicleData}>
                🚖 {vehicle.modelo || "Viatura"} | {vehicle.matricula || "—"}
              </Text>
              <Text style={styles.driverData}>
                👨‍✈️ Motorista Parceiro: {vehicle.motoristaNome || "Sem motorista atribuído"}
              </Text>
              <Text style={styles.routeData}>📍 Rota: {vehicle.rotaAtual || "Sem rota atribuída"}</Text>
            </View>
          ) : (
            <Text style={styles.noVehicle}>
              ⚠️ Ainda não estás associado a nenhuma viatura. Contacta o Gestor da frota.
            </Text>
          )}

          {/* LOTAÇÃO EM TEMPO REAL */}
          <CapacityGauge current={activeRide?.lotacaoAtual || 0} max={vehicle?.capacidade || 15} />
        </View>

        {/* VIAGEM EM CURSO */}
        {activeRide && (
          <View style={[styles.section, styles.activeRideCard]}>
            <Text style={styles.activeRideTitle}>🚖 Viagem Ativa na Rota ({STATUS_LABELS[activeStatus] || activeStatus})</Text>
            <Text style={styles.activeRidePassenger}>👤 Passageiro: {activeRide.passengerNome}</Text>
            <Text style={styles.activeRideRoute}>
              📍 Origem: {activeRide.originStopName || "Paragem Origem"} ➔ 🏁 Destino: {activeRide.destinationStopName || "Paragem Destino"}
            </Text>
            <Text style={styles.activeRidePrice}>
              Tarifa a Cobrar: {activeFare} Kzs ({activeRide.metodoPagamento === "express" ? "💳 Multicaixa Express" : "💵 Dinheiro Físico"})
            </Text>

            <View style={{ gap: 8, marginTop: 12 }}>
              {activeStatus === "arrived" && (
                <Button
                  title="👥 CONFIRMAR EMBARQUE DE PASSAGEIRO"
                  onPress={() => handleUpdateTripStage("PASSENGER_ONBOARD")}
                  style={{ backgroundColor: COLORS.accent }}
                />
              )}
              {(activeStatus === "passenger_onboard" || activeStatus === "started" || activeStatus === "in_progress") && (
                <Button
                  title="🏁 RECEBER TARIFA & CONCLUIR VIAGEM"
                  onPress={() => handleUpdateTripStage("TRIP_COMPLETED")}
                  style={styles.completeBtn}
                />
              )}
            </View>
          </View>
        )}

        {/* CHAMADAS EM TEMPO REAL */}
        {!activeRide && (
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>
              {pendingRequests.length > 0
                ? `📥 Chamadas de Passageiros (${pendingRequests.length})`
                : "Sem chamadas pendentes"}
            </Text>
            {pendingRequests.length === 0 ? (
              <Text style={{ fontSize: 13, color: COLORS.textMuted, fontStyle: "italic" }}>
                Aguardando solicitações de transporte nas paragens...
              </Text>
            ) : (
              pendingRequests.map((req: any) => (
                <View key={req.id} style={[styles.rideCard, SHADOWS.small]}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.passengerName}>👤 {req.passengerNome}</Text>
                    <Text style={styles.rideRoute}>
                      📍 {req.originStopName || "Origem"} ➔ {req.destinationStopName || "Destino"}
                    </Text>
                    <Text style={styles.ridePrice}>
                      💰 {req.estimatedCost || 300} Kzs | {req.metodoPagamento === "express" ? "💳 MCX" : "💵 Dinheiro"}
                    </Text>
                  </View>

                  <Button
                    title="ACEITAR"
                    onPress={() => handleAcceptTrip(req.id)}
                    loading={loading}
                    style={styles.acceptBtn}
                    textStyle={{ fontSize: 12 }}
                  />
                </View>
              ))
            )}
          </View>
        )}

        {/* OPERAÇÕES DO COBRADOR */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Operações de Bilheteira & Caixa</Text>
          <View style={styles.gridNav}>
            <TouchableOpacity
              style={styles.navCard}
              onPress={() => router.push("/(cobrador)/passengers" as any)}
            >
              <Text style={styles.navIcon}>💺</Text>
              <Text style={styles.navTitle}>Passageiros</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.navCard}
              onPress={() => router.push("/(cobrador)/collections" as any)}
            >
              <Text style={styles.navIcon}>💵</Text>
              <Text style={styles.navTitle}>Cobranças</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.navCard}
              onPress={() => router.push("/(cobrador)/cashbox" as any)}
            >
              <Text style={styles.navIcon}>💼</Text>
              <Text style={styles.navTitle}>Caixa Diária</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.navCard}
              onPress={() => setOccurrenceModalVisible(true)}
            >
              <Text style={styles.navIcon}>⚠️</Text>
              <Text style={styles.navTitle}>Ocorrência</Text>
            </TouchableOpacity>
          </View>
        </View>
      </ScrollView>

      <CreateOccurrenceModal
        visible={occurrenceModalVisible}
        onClose={() => setOccurrenceModalVisible(false)}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: "#F8FAFC" },
  scroll: { paddingBottom: 40 },
  header: {
    backgroundColor: COLORS.primaryDark,
    padding: 20,
    paddingTop: 36,
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  greeting: { color: "rgba(255,255,255,0.8)", fontSize: 13, fontWeight: "600" },
  name: { color: "#FFFFFF", fontSize: 20, fontWeight: "800" },
  logoutBtn: { backgroundColor: "rgba(255,255,255,0.2)", paddingHorizontal: 10, paddingVertical: 6, borderRadius: 8 },
  logoutText: { color: "#FFFFFF", fontWeight: "700", fontSize: 12 },
  card: {
    backgroundColor: "#FFFFFF",
    marginHorizontal: 16,
    marginTop: 16,
    borderRadius: 16,
    padding: 16,
    borderWidth: 1,
    borderColor: "#E2E8F0",
  },
  cardTitle: { fontSize: 15, fontWeight: "800", color: "#1E293B", marginBottom: 8 },
  cashHeaderRow: { flexDirection: "row", justifyContent: "space-between", marginBottom: 12 },
  vehicleInfo: { backgroundColor: "#F1F5F9", padding: 12, borderRadius: 10, marginBottom: 8 },
  vehicleLabel: { fontSize: 11, color: "#64748B", fontWeight: "700", marginBottom: 2 },
  vehicleData: { fontSize: 14, fontWeight: "800", color: "#0F172A" },
  driverData: { fontSize: 12, fontWeight: "700", color: "#334155", marginTop: 2 },
  routeData: { fontSize: 12, color: COLORS.primary, fontWeight: "700", marginTop: 2 },
  noVehicle: { color: "#64748B", fontStyle: "italic", fontSize: 12, marginBottom: 8 },
  activeRideCard: { backgroundColor: "#F0FDF4", padding: 16, borderRadius: 14, borderWidth: 1.5, borderColor: "#86EFAC" },
  activeRideTitle: { fontSize: 15, fontWeight: "800", color: "#166534", marginBottom: 4 },
  activeRidePassenger: { fontSize: 14, fontWeight: "700", color: "#0F172A" },
  activeRideRoute: { fontSize: 12, color: "#475569", marginTop: 2 },
  activeRidePrice: { fontSize: 13, fontWeight: "800", color: COLORS.primary, marginTop: 4 },
  completeBtn: { backgroundColor: "#16A34A", marginTop: 10 },
  section: { paddingHorizontal: 16, marginTop: 16 },
  sectionTitle: { fontSize: 16, fontWeight: "800", color: "#0F172A", marginBottom: 10 },
  rideCard: {
    backgroundColor: "#FFFFFF",
    borderRadius: 12,
    padding: 14,
    flexDirection: "row",
    alignItems: "center",
    marginBottom: 8,
    borderWidth: 1,
    borderColor: "#E2E8F0",
  },
  passengerName: { fontSize: 15, fontWeight: "800", color: "#0F172A" },
  rideRoute: { fontSize: 12, color: "#64748B", marginTop: 2 },
  ridePrice: { fontSize: 13, fontWeight: "800", color: COLORS.primary, marginTop: 2 },
  acceptBtn: { height: 38, paddingHorizontal: 12, marginLeft: 10, backgroundColor: "#16A34A" },
  gridNav: { flexDirection: "row", flexWrap: "wrap", gap: 10, justifyContent: "space-between" },
  navCard: {
    width: "48%",
    backgroundColor: "#FFFFFF",
    padding: 16,
    borderRadius: 12,
    alignItems: "center",
    borderWidth: 1,
    borderColor: "#E2E8F0",
  },
  navIcon: { fontSize: 24, marginBottom: 6 },
  navTitle: { fontSize: 13, fontWeight: "700", color: "#1E293B" },
});

