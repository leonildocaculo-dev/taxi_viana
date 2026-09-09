import React, { useEffect, useState, useCallback, useRef } from "react";
import * as Haptics from "expo-haptics";
import {
  View,
  Text,
  StyleSheet,
  SafeAreaView,
  ScrollView,
  TouchableOpacity,
  Alert,
  Switch,
} from "react-native";
import { useAuth } from "../../context/AuthContext";
import { useLocation } from "../../context/LocationContext";
import { COLORS } from "../../utils/constants";
import { CapacityGauge } from "../../components/ui/CapacityGauge";
import { SOSButton } from "../../components/ui/SOSButton";
import { Button } from "../../components/ui/Button";
import { CreateOccurrenceModal } from "../../components/ui/CreateOccurrenceModal";
import { NewRequestBanner } from "../../components/ui/NewRequestBanner";
import { PassengerHeaderNav } from "../../components/ui/PassengerHeaderNav";
import { useToast } from "../../context/ToastContext";
import { collection, query, where, onSnapshot, doc, getDoc } from "firebase/firestore";
import { db } from "../../services/firebase";
import {
  acceptTripRequestAtomic,
  updateTripLifecycleStatus,
  setUserOnlinePresence,
  normalizeTripStatus,
  processRidePayment,
  ACTIVE_TRIP_STATUSES,
  TripLifecycleStatus,
} from "../../services/firestore";
import { useRouter } from "expo-router";

const STATUS_LABELS: Record<string, string> = {
  driver_on_the_way: "A caminho da paragem",
  arrived: "Na paragem de embarque",
  passenger_onboard: "Passageiro a bordo",
  started: "Viagem iniciada",
  in_progress: "Em trânsito",
  completed: "Concluída",
  cancelled: "Cancelada",
};

export default function DashboardMotorista() {
  const router = useRouter();
  const { user, logout } = useAuth();
  const { showSuccess, showError } = useToast();
  const { location } = useLocation();
  const [vehicle, setVehicle] = useState<any>(null);
  const [pendingRequests, setPendingRequests] = useState<any[]>([]);
  const [activeRide, setActiveRide] = useState<any>(null);
  const [loading, setLoading] = useState(false);
  const [occurrenceModalVisible, setOccurrenceModalVisible] = useState(false);
  const [isOnline, setIsOnline] = useState(true);

  // Alerta de nova chamada
  const [incomingRequest, setIncomingRequest] = useState<any>(null);
  const isFirstPendingSnapshot = useRef(true);
  const dismissedRequestIds = useRef<Set<string>>(new Set());

  const fetchVehicle = useCallback(async () => {
    try {
      if (user?.veiculoId) {
        const vSnap = await getDoc(doc(db, "vehicles", user.veiculoId));
        if (vSnap.exists()) {
          setVehicle(vSnap.data());
          return;
        }
      }

      if (user?.uid) {
        const { getDocs } = await import("firebase/firestore");
        const qMot = query(collection(db, "vehicles"), where("motoristaId", "==", user.uid));
        const motSnap = await getDocs(qMot);
        if (!motSnap.empty) {
          setVehicle(motSnap.docs[0].data());
          return;
        }
      }
    } catch (error) {
      console.error("Erro ao buscar viatura:", error);
    }
  }, [user?.veiculoId, user?.uid]);

  useEffect(() => {
    fetchVehicle();
  }, [fetchVehicle]);

  // Presença/telemetria: atualizada a cada nova posição GPS, sem recriar listeners.
  useEffect(() => {
    if (!user?.uid) return;
    setUserOnlinePresence(
      user,
      isOnline,
      location ? { latitude: location.coords.latitude, longitude: location.coords.longitude } : undefined,
      vehicle?.rotaAtual || undefined
    );
  }, [user, isOnline, location, vehicle?.rotaAtual]);

  // Listeners em tempo real: dependem apenas do utilizador (antes eram recriados
  // a cada atualização de GPS, o que fazia o motorista "piscar" entre online/offline).
  useEffect(() => {
    if (!user?.uid) return;

    const qPending = query(collection(db, "trip_requests"), where("status", "==", "waiting"));
    const unsubscribePending = onSnapshot(
      qPending,
      (snapshot) => {
        const list = snapshot.docs.map((docSnap) => ({ id: docSnap.id, ...docSnap.data() }));
        setPendingRequests(list);

        // Alerta de nova chamada: `docChanges` diz-nos exatamente quais os
        // pedidos que ACABARAM de entrar, evitando repetir o aviso em cada
        // atualização do snapshot. A primeira leitura é ignorada para não
        // disparar o banner com chamadas antigas ao abrir o painel.
        if (isFirstPendingSnapshot.current) {
          isFirstPendingSnapshot.current = false;
          return;
        }

        const added = snapshot
          .docChanges()
          .filter((change) => change.type === "added")
          .map((change) => ({ id: change.doc.id, ...change.doc.data() }) as any)
          .filter((req) => !dismissedRequestIds.current.has(req.id));

        if (added.length > 0) {
          setIncomingRequest(added[added.length - 1]);
          Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
        }
      },
      (err) => console.warn("Aviso ao escutar chamadas pendentes:", err)
    );

    const qActive = query(
      collection(db, "trips"),
      where("driverId", "==", user.uid),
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

  // Marca o motorista como offline ao sair do painel.
  useEffect(() => {
    return () => {
      if (user?.uid) setUserOnlinePresence(user, false);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.uid]);

  // Se a chamada em destaque deixar de estar pendente (aceite por outra viatura
  // ou cancelada pelo passageiro), o banner desaparece sozinho.
  useEffect(() => {
    if (!incomingRequest) return;
    const stillPending = pendingRequests.some((req) => req.id === incomingRequest.id);
    if (!stillPending) setIncomingRequest(null);
  }, [pendingRequests, incomingRequest]);

  // A presença é sincronizada pelo efeito acima assim que `isOnline` muda.
  const handleToggleOnline = (val: boolean) => setIsOnline(val);

  const handleAcceptTrip = async (requestId: string) => {
    if (!user) return;

    const vehicleId = vehicle?.id || user.veiculoId;
    if (!vehicleId) {
      showError("Só podes aceitar chamadas depois de o Gestor te atribuir uma viatura.");
      return;
    }

    setLoading(true);
    try {
      await acceptTripRequestAtomic(requestId, user, vehicleId);
      dismissedRequestIds.current.add(requestId);
      setIncomingRequest(null);
      showSuccess("Chamada aceite! Desloca-te até à paragem para recolher o passageiro.");
    } catch (error: any) {
      showError(error?.message || "Esta chamada já foi aceite por outra viatura ou foi cancelada.");
    } finally {
      setLoading(false);
    }
  };

  const handleDismissIncoming = () => {
    if (incomingRequest?.id) dismissedRequestIds.current.add(incomingRequest.id);
    setIncomingRequest(null);
  };

  const activeStatus = normalizeTripStatus(activeRide?.status);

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

      // Quando não há cobrador na tripulação, é o motorista que fecha a cobrança;
      // caso contrário o pagamento é registado pelo painel do cobrador.
      if (normalizeTripStatus(nextStatus) === "completed" && !activeRide.conductorId) {
        await processRidePayment(
          activeRide.id,
          activeRide.passengerId || "passageiro",
          Number(activeRide.tarifaKzs ?? activeRide.estimatedCost ?? 0),
          activeRide.metodoPagamento || "dinheiro"
        );
        Alert.alert(
          "✅ Viagem Concluída",
          `Tarifa de ${activeRide.tarifaKzs ?? activeRide.estimatedCost ?? 0} Kzs registada.`
        );
        return;
      }

      Alert.alert(
        "✅ Estado Atualizado",
        `Progresso da viagem: ${STATUS_LABELS[normalizeTripStatus(nextStatus)] || nextStatus}`
      );
    } catch (err: any) {
      console.error("Erro ao atualizar viagem:", err);
      Alert.alert("Erro", err?.message || "Não foi possível atualizar o estado.");
    }
  };

  return (
    <SafeAreaView style={styles.safe}>
      {/* Cabecalho comum: da acesso ao menu completo do Motorista, as
          notificacoes e ao perfil a partir de qualquer ecra. */}
      <PassengerHeaderNav
        title="Painel do Motorista"
        subtitle={user?.nome || user?.email || "Turno de serviço"}
      />

      <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
        {/* ESTADO DO TURNO */}
        <View style={styles.header}>
          <View>
            <Text style={styles.greeting}>Turno de serviço</Text>
            <Text style={styles.name}>{vehicle?.matricula || "Sem viatura atribuída"}</Text>
          </View>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
            <SOSButton />
            <TouchableOpacity onPress={logout} style={styles.logoutBtn}>
              <Text style={styles.logoutText}>Sair</Text>
            </TouchableOpacity>
          </View>
        </View>

        {/* ALERTA DE NOVA CHAMADA */}
        {incomingRequest && !activeRide ? (
          <NewRequestBanner
            request={incomingRequest}
            accepting={loading}
            onAccept={() => handleAcceptTrip(incomingRequest.id)}
            onDismiss={handleDismissIncoming}
          />
        ) : null}

        {/* ESTADO EM SERVIÇO & TELEMETRIA */}
        <View style={styles.card}>
          <View style={styles.statusHeaderRow}>
            <View style={{ flexDirection: "row", alignItems: "center" }}>
              <View style={[styles.statusDot, { backgroundColor: isOnline ? "#4CAF50" : "#94A3B8" }]} />
              <Text style={styles.statusText}>{isOnline ? "EM SERVIÇO (ONLINE)" : "FORA DE SERVIÇO"}</Text>
            </View>
            <Switch
              value={isOnline}
              onValueChange={handleToggleOnline}
              trackColor={{ false: "#CBD5E1", true: "#86EFAC" }}
              thumbColor={isOnline ? "#16A34A" : "#94A3B8"}
            />
          </View>

          {vehicle ? (
            <View style={styles.vehicleInfo}>
              <Text style={styles.vehicleLabel}>Viatura & Parceria de Turno:</Text>
              <Text style={styles.vehicleData}>
                🚖 {vehicle.modelo || "Viatura"} | Matrícula: {vehicle.matricula || "—"}
              </Text>
              <Text style={styles.conductorData}>
                👥 Cobrador Parceiro: {vehicle.cobradorNome || "Sem cobrador atribuído"}
              </Text>
              <Text style={styles.routeData}>
                📍 Rota Oficial: {vehicle.rotaAtual || "Sem rota atribuída"}
              </Text>
            </View>
          ) : (
            <Text style={styles.noVehicle}>
              ⚠️ Ainda não tens viatura atribuída. Contacta o Gestor da frota.
            </Text>
          )}

          {/* LOTAÇÃO EM TEMPO REAL */}
          <CapacityGauge current={activeRide?.lotacaoAtual || 0} max={vehicle?.capacidade || 15} />
        </View>

        {/* VIAGEM EM CURSO */}
        {activeRide && (
          <View style={[styles.section, styles.activeRideCard]}>
            <Text style={styles.activeRideTitle}>🚖 Viagem em Marcha ({STATUS_LABELS[activeStatus] || activeStatus})</Text>
            <Text style={styles.activeRidePassenger}>👤 Passageiro: {activeRide.passengerNome}</Text>
            <Text style={styles.activeRideRoute}>
              📍 Origem: {activeRide.originStopName || activeRide.pickupLocation?.address || "Paragem Origem"}
            </Text>
            <Text style={styles.activeRideRoute}>
              🏁 Destino: {activeRide.destinationStopName || activeRide.destinationLocation?.address || "Paragem Destino"}
            </Text>
            <Text style={styles.activeRideRoute}>
              💰 Tarifa: {activeRide.tarifaKzs ?? activeRide.estimatedCost ?? 0} Kzs
            </Text>

            <View style={{ gap: 8, marginTop: 12 }}>
              {activeStatus === "driver_on_the_way" && (
                <Button
                  title="📍 CHEGUEI À PARAGEM DE EMBARQUE"
                  onPress={() => handleUpdateTripStage("ARRIVED")}
                  style={{ backgroundColor: COLORS.primary }}
                />
              )}
              {(activeStatus === "arrived" || activeStatus === "passenger_onboard") && (
                <Button
                  title="👥 CONFIRMAR EMBARQUE & INICIAR MARCHA"
                  onPress={() => handleUpdateTripStage("TRIP_STARTED")}
                  style={{ backgroundColor: COLORS.accent }}
                />
              )}
              {(activeStatus === "started" || activeStatus === "in_progress") && (
                <Button
                  title="🏁 CONCLUIR VIAGEM NA PARAGEM DESTINO"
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
                ? `🚨 Chamadas em Tempo Real (${pendingRequests.length})`
                : "Sem chamadas pendentes"}
            </Text>
            {pendingRequests.length === 0 ? (
              <Text style={{ fontSize: 13, color: COLORS.textMuted, fontStyle: "italic" }}>
                Aguardando chamadas de passageiros nas paragens de Viana...
              </Text>
            ) : (
              pendingRequests.map((req: any) => (
                <View key={req.id} style={styles.rideCard}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.passengerName}>👤 {req.passengerNome}</Text>
                    <Text style={styles.rideRoute}>
                      📍 {req.originStopName || "Origem"} ➔ {req.destinationStopName || "Destino"}
                    </Text>
                    <Text style={styles.ridePrice}>💰 {req.estimatedCost || 300} Kzs</Text>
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

        {/* ATALHOS OPERACIONAIS */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Operações do Turno</Text>
          <View style={styles.gridNav}>
            <TouchableOpacity
              style={styles.navCard}
              onPress={() => router.push("/(motorista)/requests" as any)}
            >
              <Text style={styles.navIcon}>📋</Text>
              <Text style={styles.navTitle}>Chamadas</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.navCard}
              onPress={() => router.push("/(motorista)/vehicle-status" as any)}
            >
              <Text style={styles.navIcon}>🔧</Text>
              <Text style={styles.navTitle}>Viatura</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.navCard}
              onPress={() => setOccurrenceModalVisible(true)}
            >
              <Text style={styles.navIcon}>⚠️</Text>
              <Text style={styles.navTitle}>Ocorrência</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.navCard}
              onPress={() => router.push("/(motorista)/history" as any)}
            >
              <Text style={styles.navIcon}>📊</Text>
              <Text style={styles.navTitle}>Histórico</Text>
            </TouchableOpacity>
          </View>
        </View>
      </ScrollView>

      {/* MODAL DE OCORRÊNCIAS */}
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
    backgroundColor: COLORS.primary,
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
    margin: 16,
    borderRadius: 16,
    padding: 16,
    elevation: 2,
    borderWidth: 1,
    borderColor: "#E2E8F0",
  },
  statusHeaderRow: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: 12 },
  statusDot: { width: 10, height: 10, borderRadius: 5, marginRight: 8 },
  statusText: { fontSize: 13, fontWeight: "800", color: "#1E293B" },
  vehicleInfo: { backgroundColor: "#F1F5F9", padding: 12, borderRadius: 10 },
  vehicleLabel: { fontSize: 11, color: "#64748B", fontWeight: "700", marginBottom: 2 },
  vehicleData: { fontSize: 14, fontWeight: "800", color: "#0F172A" },
  conductorData: { fontSize: 12, fontWeight: "700", color: "#334155", marginTop: 2 },
  routeData: { fontSize: 12, color: COLORS.primary, fontWeight: "700", marginTop: 2 },
  noVehicle: { color: "#64748B", fontStyle: "italic", fontSize: 13 },
  section: { paddingHorizontal: 16, marginBottom: 16 },
  sectionTitle: { fontSize: 16, fontWeight: "800", color: "#0F172A", marginBottom: 10 },
  activeRideCard: { backgroundColor: "#F0FDF4", padding: 16, borderRadius: 14, borderWidth: 1.5, borderColor: "#86EFAC" },
  activeRideTitle: { fontSize: 15, fontWeight: "800", color: "#166534", marginBottom: 4 },
  activeRidePassenger: { fontSize: 14, fontWeight: "700", color: "#0F172A" },
  activeRideRoute: { fontSize: 12, color: "#475569", marginTop: 2 },
  completeBtn: { backgroundColor: "#16A34A", marginTop: 10 },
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
  passengerName: { fontSize: 15, fontWeight: "700", color: "#0F172A" },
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
