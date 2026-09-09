import React, { useEffect, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { useLocalSearchParams, useRouter } from "expo-router";
import { doc, onSnapshot } from "firebase/firestore";
import { db } from "../../services/firebase";
import { normalizeTripStatus } from "../../services/firestore";
import { useAuth } from "../../context/AuthContext";
import { useToast } from "../../context/ToastContext";
import { COLORS, SHADOWS } from "../../utils/constants";
import { PassengerHeaderNav } from "../../components/ui/PassengerHeaderNav";
import { TripRatingModal } from "../../components/ui/TripRatingModal";
import { ToBemButton } from "../../components/ui/ToBemButton";
import { KotaAssistant } from "../../components/ui/KotaAssistant";
import { SOSButton } from "../../components/ui/SOSButton";

/**
 * Etapas da viagem no modelo de táxi de lotação. A posição do estado atual
 * nesta lista é o que substitui o mapa: o passageiro percebe onde está o táxi
 * sem precisar de o ver a mover-se num mapa.
 */
const TIMELINE: { status: string; label: string; hint: string }[] = [
  { status: "waiting", label: "Chamada enviada", hint: "A avisar os táxis da rota" },
  { status: "driver_on_the_way", label: "Táxi a caminho", hint: "O motorista aceitou a chamada" },
  { status: "arrived", label: "Táxi na paragem", hint: "Podes embarcar" },
  { status: "passenger_onboard", label: "A bordo", hint: "Embarque confirmado pelo cobrador" },
  { status: "started", label: "Em viagem", hint: "A caminho do destino" },
  { status: "completed", label: "Viagem concluída", hint: "Obrigado por viajar connosco" },
];

const STATUS_BANNER: Record<string, { text: string; bg: string; color: string }> = {
  waiting: { text: "⏳ A notificar os táxis da tua paragem...", bg: "#FEF3C7", color: "#B45309" },
  driver_on_the_way: { text: "🚚 O TÁXI ESTÁ A CAMINHO DA TUA PARAGEM", bg: "#DBEAFE", color: "#1D4ED8" },
  arrived: { text: "📍 O TÁXI CHEGOU! PODES EMBARCAR", bg: "#FEF3C7", color: "#B45309" },
  passenger_onboard: { text: "👥 EMBARQUE CONFIRMADO", bg: "#DCFCE7", color: "#15803D" },
  started: { text: "🚕 VIAGEM EM TRÂNSITO PELA ROTA DE VIANA", bg: "#DCFCE7", color: "#15803D" },
  in_progress: { text: "🚕 VIAGEM EM TRÂNSITO PELA ROTA DE VIANA", bg: "#DCFCE7", color: "#15803D" },
  completed: { text: "🎉 VIAGEM CONCLUÍDA COM SUCESSO", bg: "#DBEAFE", color: "#1D4ED8" },
  cancelled: { text: "🔴 CHAMADA CANCELADA", bg: "#FEE2E2", color: "#B91C1C" },
};

export default function RideActive() {
  const router = useRouter();
  const { user } = useAuth();
  const { showSuccess, showError } = useToast();
  const params = useLocalSearchParams();
  const requestId = (params.requestId || params.rideId) as string;

  const [ride, setRide] = useState<any>(null);
  const [trip, setTrip] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [ratingModalVisible, setRatingModalVisible] = useState(false);
  const [ratingDone, setRatingDone] = useState(false);

  // Estado canónico da viagem (minúsculas), independentemente do alias gravado.
  const status = normalizeTripStatus(ride?.status);
  const tripId: string | undefined = ride?.tripId || trip?.id;

  useEffect(() => {
    if (!requestId) return;

    // A chamada começa em trip_requests; quando o motorista aceita, passa a existir
    // também um documento em trips (id guardado em trip_requests.tripId).
    const unsubscribeReq = onSnapshot(
      doc(db, "trip_requests", requestId),
      (snapshot) => {
        if (snapshot.exists()) {
          setRide({ id: snapshot.id, ...snapshot.data() });
        }
        setLoading(false);
      },
      (err) => {
        console.warn("Aviso ao escutar a chamada:", err);
        setLoading(false);
      }
    );

    return () => unsubscribeReq();
  }, [requestId]);

  // Escuta da viagem instanciada (para obter o id correto na avaliação e a lotação).
  useEffect(() => {
    const id = ride?.tripId;
    if (!id) return;

    const unsubscribeTrip = onSnapshot(
      doc(db, "trips", id),
      (snap) => {
        if (snap.exists()) setTrip({ id: snap.id, ...snap.data() });
      },
      (err) => console.warn("Aviso ao escutar a viagem:", err)
    );

    return () => unsubscribeTrip();
  }, [ride?.tripId]);

  useEffect(() => {
    if (status === "completed" && !ratingDone && !trip?.rating) {
      setRatingModalVisible(true);
    }
  }, [status, ratingDone, trip?.rating]);

  const handleCancelRide = async () => {
    Alert.alert("Cancelar Chamada", "Tens a certeza que desejas cancelar esta solicitação?", [
      { text: "Não", style: "cancel" },
      {
        text: "Sim, Cancelar",
        style: "destructive",
        onPress: async () => {
          if (!user) return;
          try {
            const { updateTripLifecycleStatus } = await import("../../services/firestore");
            await updateTripLifecycleStatus(requestId, tripId || "", "CANCELLED", user);
            showSuccess("Chamada cancelada com sucesso.");
            router.replace("/(passenger)/home" as any);
          } catch (err) {
            console.error("Erro ao cancelar chamada:", err);
            showError("Não foi possível cancelar a chamada. Tenta novamente.");
          }
        },
      },
    ]);
  };

  if (loading) {
    return (
      <View style={styles.centered}>
        <ActivityIndicator size="large" color={COLORS.primary} />
        <Text style={styles.loadingText}>A carregar detalhes do pedido...</Text>
      </View>
    );
  }

  const banner = STATUS_BANNER[status];
  const isCancelled = status === "cancelled";
  const currentStep = TIMELINE.findIndex((step) => step.status === status);
  // `in_progress` partilha a etapa de "Em viagem".
  const activeStep = status === "in_progress" ? TIMELINE.findIndex((s) => s.status === "started") : currentStep;

  return (
    <View style={styles.container}>
      <PassengerHeaderNav
        title="Acompanhar Viagem"
        subtitle={status === "driver_on_the_way" ? "Táxi a caminho!" : "Estado da solicitação"}
        showBack
      />

      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        {/* ESTADO ATUAL */}
        {banner ? (
          <View style={[styles.banner, { backgroundColor: banner.bg }]}>
            {status === "waiting" ? (
              <ActivityIndicator size="small" color={banner.color} style={{ marginRight: 8 }} />
            ) : null}
            <Text style={[styles.bannerText, { color: banner.color }]}>{banner.text}</Text>
          </View>
        ) : null}

        {/* LINHA TEMPORAL DA VIAGEM */}
        {!isCancelled ? (
          <View style={[styles.card, SHADOWS.medium]}>
            <Text style={styles.cardTitle}>Progresso da viagem</Text>

            {TIMELINE.map((step, index) => {
              const done = activeStep >= 0 && index < activeStep;
              const current = index === activeStep;
              const dotColor = done ? COLORS.success : current ? COLORS.primary : COLORS.border;

              return (
                <View key={step.status} style={styles.stepRow}>
                  <View style={styles.stepIndicator}>
                    <View style={[styles.stepDot, { backgroundColor: dotColor }]}>
                      {done ? <Text style={styles.stepCheck}>✓</Text> : null}
                    </View>
                    {index < TIMELINE.length - 1 ? (
                      <View
                        style={[
                          styles.stepLine,
                          { backgroundColor: done ? COLORS.success : COLORS.border },
                        ]}
                      />
                    ) : null}
                  </View>

                  <View style={styles.stepBody}>
                    <Text
                      style={[
                        styles.stepLabel,
                        current && styles.stepLabelCurrent,
                        done && styles.stepLabelDone,
                      ]}
                    >
                      {step.label}
                    </Text>
                    <Text style={styles.stepHint}>{step.hint}</Text>
                  </View>
                </View>
              );
            })}
          </View>
        ) : null}

        {/* ASSISTENTE KOTA */}
        <KotaAssistant
          explanation={
            status === "driver_on_the_way"
              ? "Kota: O motorista já tá a caminho da tua paragem. Fica atento!"
              : status === "arrived"
              ? "Kota: O táxi chegou à tua paragem! Podes embarcar com tranquilidade."
              : status === "waiting"
              ? "Kota: Já avisei os táxis desta rota. Assim que um aceitar, eu digo-te."
              : "Kota: Viagem em trânsito pela rota de Viana com segurança."
          }
        />

        {/* DETALHES DA CHAMADA */}
        <View style={[styles.card, SHADOWS.small]}>
          <View style={styles.cardHeaderRow}>
            <Text style={styles.cardTitle}>🚖 Detalhes da chamada</Text>
            <ToBemButton
              tripId={tripId}
              userId={user?.uid}
              userNome={ride?.passengerNome || user?.nome}
            />
          </View>

          <View style={styles.infoRow}>
            <Text style={styles.label}>🟢 Partida</Text>
            <Text style={styles.value}>
              {ride?.originStopName || ride?.pickupLocation?.address || "Paragem de origem"}
            </Text>
          </View>

          <View style={styles.infoRow}>
            <Text style={styles.label}>🔴 Destino</Text>
            <Text style={styles.value}>
              {ride?.destinationStopName || ride?.destinationLocation?.address || "Paragem de destino"}
            </Text>
          </View>

          <View style={styles.infoRow}>
            <Text style={styles.label}>💵 Valor regulado</Text>
            <Text style={styles.price}>{ride?.estimatedCost ?? trip?.tarifaKzs ?? 0} Kzs</Text>
          </View>

          <View style={styles.infoRow}>
            <Text style={styles.label}>💳 Pagamento</Text>
            <Text style={styles.value}>
              {ride?.metodoPagamento === "express" ? "Multicaixa Express" : "Dinheiro físico"}
            </Text>
          </View>

          <View style={styles.infoRow}>
            <Text style={styles.label}>📡 Localização GPS</Text>
            <Text style={styles.value}>
              {ride?.passengerGps ? "Partilhada com a central" : "Não disponível"}
            </Text>
          </View>
        </View>

        {/* MOTORISTA */}
        {ride?.driverNome ? (
          <View style={[styles.driverCard, SHADOWS.small]}>
            <View style={styles.driverAvatar}>
              <Text style={{ fontSize: 24 }}>🚖</Text>
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.driverTag}>MOTORISTA DA FROTA</Text>
              <Text style={styles.driverName}>👤 {ride.driverNome}</Text>
              <Text style={styles.driverSub}>
                {ride.vehicleMatricula ? `Matrícula ${ride.vehicleMatricula} • ` : ""}Viana
              </Text>
              {ride.driverTelefone ? (
                <Text style={styles.driverSub}>📞 {ride.driverTelefone}</Text>
              ) : null}
            </View>
          </View>
        ) : null}

        {/* AÇÕES */}
        {status === "waiting" || status === "driver_on_the_way" ? (
          <TouchableOpacity style={styles.cancelBtn} onPress={handleCancelRide} activeOpacity={0.85}>
            <Text style={styles.cancelBtnText}>Cancelar pedido</Text>
          </TouchableOpacity>
        ) : null}

        {status === "completed" || status === "cancelled" ? (
          <TouchableOpacity
            style={styles.homeBtn}
            onPress={() => router.replace("/(passenger)/home" as any)}
            activeOpacity={0.85}
          >
            <Text style={styles.homeBtnText}>Voltar ao início</Text>
          </TouchableOpacity>
        ) : null}

        {/* SEGURANÇA DURANTE A VIAGEM */}
        {status !== "completed" && status !== "cancelled" ? (
          <View style={[styles.sosCard, SHADOWS.small]}>
            <View style={{ flex: 1, paddingRight: 12 }}>
              <Text style={styles.sosTitle}>Emergência durante a viagem</Text>
              <Text style={styles.sosSub}>
                Envia a tua posição GPS imediatamente à central do Táxi Viana.
              </Text>
            </View>
            <SOSButton compact contexto={{ requestId, tripId: tripId || null }} />
          </View>
        ) : null}
      </ScrollView>

      <TripRatingModal
        visible={ratingModalVisible}
        tripId={tripId || ""}
        requestId={requestId}
        driverId={trip?.driverId || ride?.assignedDriverId || ""}
        driverNome={trip?.driverNome || ride?.driverNome || "Motorista"}
        passengerId={ride?.passengerId || user?.uid || ""}
        passengerNome={ride?.passengerNome || user?.nome || "Passageiro"}
        onClose={() => {
          setRatingDone(true);
          setRatingModalVisible(false);
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.background },
  centered: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    backgroundColor: COLORS.background,
  },
  loadingText: { marginTop: 10, color: COLORS.primary, fontWeight: "700" },
  content: { padding: 16, gap: 16, paddingBottom: 40 },
  banner: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 14,
    paddingHorizontal: 16,
    borderRadius: 14,
  },
  bannerText: { fontSize: 13, fontWeight: "800", textAlign: "center", flexShrink: 1 },
  card: {
    backgroundColor: COLORS.cardBg,
    borderRadius: 18,
    padding: 18,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  cardHeaderRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 10,
    marginBottom: 12,
  },
  cardTitle: { fontSize: 15, fontWeight: "800", color: COLORS.textPrimary, marginBottom: 12 },
  stepRow: { flexDirection: "row", gap: 12 },
  stepIndicator: { alignItems: "center", width: 22 },
  stepDot: {
    width: 18,
    height: 18,
    borderRadius: 9,
    alignItems: "center",
    justifyContent: "center",
  },
  stepCheck: { color: "#FFFFFF", fontSize: 11, fontWeight: "900" },
  stepLine: { width: 2, flex: 1, minHeight: 22, marginVertical: 2 },
  stepBody: { flex: 1, paddingBottom: 16 },
  stepLabel: { fontSize: 14, fontWeight: "700", color: COLORS.textMuted },
  stepLabelCurrent: { color: COLORS.primary, fontWeight: "900" },
  stepLabelDone: { color: COLORS.textPrimary },
  stepHint: { fontSize: 12, color: COLORS.textMuted, marginTop: 2 },
  infoRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-start",
    gap: 12,
    marginBottom: 10,
  },
  label: { fontSize: 13, color: COLORS.textSecondary, fontWeight: "700" },
  value: { flex: 1, fontSize: 13, fontWeight: "800", color: COLORS.textPrimary, textAlign: "right" },
  price: { fontSize: 18, fontWeight: "900", color: COLORS.primary },
  driverCard: {
    backgroundColor: COLORS.cardBg,
    padding: 14,
    borderRadius: 16,
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  driverAvatar: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: COLORS.accentLight,
    justifyContent: "center",
    alignItems: "center",
  },
  driverTag: { fontSize: 9, fontWeight: "800", color: COLORS.primary },
  driverName: { fontSize: 15, fontWeight: "800", color: COLORS.textPrimary, marginTop: 1 },
  driverSub: { fontSize: 12, color: COLORS.textSecondary, marginTop: 1 },
  cancelBtn: {
    backgroundColor: COLORS.dangerBg,
    paddingVertical: 15,
    borderRadius: 14,
    alignItems: "center",
  },
  cancelBtnText: { color: COLORS.danger, fontWeight: "800", fontSize: 14 },
  homeBtn: {
    backgroundColor: COLORS.primary,
    paddingVertical: 15,
    borderRadius: 14,
    alignItems: "center",
  },
  homeBtnText: { color: "#FFF", fontWeight: "800", fontSize: 14 },
  sosCard: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: COLORS.cardBg,
    borderRadius: 16,
    padding: 16,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  sosTitle: { fontSize: 14, fontWeight: "800", color: COLORS.textPrimary },
  sosSub: { fontSize: 12, color: COLORS.textSecondary, marginTop: 2, lineHeight: 17 },
});
