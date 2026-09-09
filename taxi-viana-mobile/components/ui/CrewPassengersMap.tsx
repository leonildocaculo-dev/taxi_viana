import React, { useMemo, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { COLORS, SHADOWS } from "../../utils/constants";
import { PassengerHeaderNav } from "./PassengerHeaderNav";
import { LiveMap, MapMarker } from "./LiveMap";
import { useWaitingPassengers, timeAgo } from "../../hooks/use-live-positions";
import { useAuth } from "../../context/AuthContext";
import { useLocation } from "../../context/LocationContext";
import { useToast } from "../../context/ToastContext";
import { acceptTripRequestAtomic } from "../../services/firestore";

/**
 * Mapa dos passageiros à espera, partilhado pelo Motorista e pelo Cobrador.
 * Mostra a posição GPS de quem chamou e permite aceitar a chamada dali mesmo.
 */
export function CrewPassengersMap() {
  const { user } = useAuth();
  const { location } = useLocation();
  const { showSuccess, showError } = useToast();
  const { passengers, withPosition, loading } = useWaitingPassengers();
  const [acceptingId, setAcceptingId] = useState<string | null>(null);

  const markers = useMemo<MapMarker[]>(() => {
    const list: MapMarker[] = withPosition.map((p) => ({
      id: p.id,
      latitude: p.passengerGps!.latitude,
      longitude: p.passengerGps!.longitude,
      kind: "passageiro",
      title: p.passengerNome || "Passageiro",
      subtitle: `${p.originStopName || "paragem"} → ${p.destinationStopName || "destino"} · ${
        p.estimatedCost || 0
      } Kz`,
    }));

    if (location?.coords) {
      list.push({
        id: "eu",
        latitude: location.coords.latitude,
        longitude: location.coords.longitude,
        kind: "eu",
        title: "A tua viatura",
      });
    }

    return list;
  }, [withPosition, location]);

  const handleAccept = (requestId: string, passengerNome?: string) => {
    if (!user) return;

    const vehicleId = user.veiculoId;
    if (!vehicleId) {
      showError("Só podes aceitar chamadas depois de o Gestor te atribuir uma viatura.");
      return;
    }

    Alert.alert(
      "Aceitar chamada",
      `Confirmas que vais recolher ${passengerNome || "este passageiro"}?`,
      [
        { text: "Cancelar", style: "cancel" },
        {
          text: "Aceitar",
          onPress: async () => {
            setAcceptingId(requestId);
            try {
              await acceptTripRequestAtomic(requestId, user, vehicleId);
              showSuccess("Chamada aceite! Desloca-te até à paragem.");
            } catch (err: any) {
              showError(err?.message || "Esta chamada já foi aceite por outra viatura.");
            } finally {
              setAcceptingId(null);
            }
          },
        },
      ]
    );
  };

  const semGps = passengers.length - withPosition.length;

  return (
    <View style={styles.root}>
      <PassengerHeaderNav
        title="🗺️ Passageiros à Espera"
        subtitle={
          loading
            ? "A carregar..."
            : `${passengers.length} chamada(s) · ${withPosition.length} com GPS`
        }
        showBack
      />

      <View style={styles.mapWrapper}>
        <LiveMap markers={markers} center={location?.coords} />

        {!loading && withPosition.length === 0 ? (
          <View style={[styles.overlay, SHADOWS.medium]}>
            <Text style={styles.overlayTitle}>Sem passageiros no mapa</Text>
            <Text style={styles.overlayText}>
              {passengers.length === 0
                ? "Não há chamadas em espera neste momento."
                : "Há chamadas em espera, mas sem posição GPS. Vê a lista abaixo — a paragem indicada é a referência."}
            </Text>
          </View>
        ) : null}
      </View>

      <ScrollView style={styles.listWrapper} contentContainerStyle={styles.list}>
        {passengers.length === 0 ? (
          <Text style={styles.empty}>Aguardando chamadas nas paragens de Viana...</Text>
        ) : (
          passengers.map((p) => {
            const temGps =
              typeof p.passengerGps?.latitude === "number" &&
              typeof p.passengerGps?.longitude === "number";

            return (
              <View key={p.id} style={[styles.card, SHADOWS.small]}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.cardName} numberOfLines={1}>
                    🧍 {p.passengerNome || "Passageiro"}
                  </Text>
                  <Text style={styles.cardSub} numberOfLines={2}>
                    📍 {p.originStopName || "paragem"} → 🏁 {p.destinationStopName || "destino"}
                  </Text>
                  <Text style={styles.cardMeta}>
                    💰 {p.estimatedCost || 0} Kz · {temGps ? "📡 GPS partilhado" : "📡 sem GPS"} ·{" "}
                    {timeAgo(p.createdAt)}
                  </Text>
                </View>

                <TouchableOpacity
                  style={[styles.acceptBtn, acceptingId !== null && { opacity: 0.6 }]}
                  onPress={() => handleAccept(p.id, p.passengerNome)}
                  disabled={acceptingId !== null}
                >
                  {acceptingId === p.id ? (
                    <ActivityIndicator size="small" color="#FFFFFF" />
                  ) : (
                    <Text style={styles.acceptText}>ACEITAR</Text>
                  )}
                </TouchableOpacity>
              </View>
            );
          })
        )}

        {semGps > 0 ? (
          <Text style={styles.note}>
            ⚠️ {semGps} chamada(s) sem GPS — o passageiro não autorizou a localização. A paragem
            indicada continua a ser a referência oficial.
          </Text>
        ) : null}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: COLORS.background },
  mapWrapper: { flex: 1, minHeight: 220 },
  overlay: {
    position: "absolute",
    left: 20,
    right: 20,
    top: 20,
    backgroundColor: COLORS.cardBg,
    borderRadius: 14,
    padding: 16,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  overlayTitle: { fontSize: 14, fontWeight: "800", color: COLORS.textPrimary },
  overlayText: { fontSize: 12, color: COLORS.textSecondary, marginTop: 4, lineHeight: 17 },
  listWrapper: { maxHeight: 260, backgroundColor: COLORS.background },
  list: { padding: 14, gap: 10 },
  empty: {
    fontSize: 13,
    color: COLORS.textMuted,
    fontStyle: "italic",
    textAlign: "center",
    paddingVertical: 20,
  },
  card: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    backgroundColor: COLORS.cardBg,
    borderRadius: 14,
    padding: 12,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  cardName: { fontSize: 14, fontWeight: "800", color: COLORS.textPrimary },
  cardSub: { fontSize: 12, color: COLORS.textSecondary, marginTop: 2 },
  cardMeta: { fontSize: 11, color: COLORS.textMuted, marginTop: 3 },
  acceptBtn: {
    backgroundColor: COLORS.success,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 10,
    minWidth: 82,
    alignItems: "center",
  },
  acceptText: { color: "#FFFFFF", fontSize: 12, fontWeight: "800" },
  note: {
    fontSize: 11,
    color: COLORS.warning,
    fontWeight: "600",
    lineHeight: 16,
    paddingHorizontal: 4,
  },
});
