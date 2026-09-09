import React, { useMemo, useState } from "react";
import { Dimensions, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { COLORS, SHADOWS } from "../../utils/constants";
import { SidebarNav } from "../../components/ui/SidebarNav";
import { PassengerHeaderNav } from "../../components/ui/PassengerHeaderNav";
import { LiveMap, MapMarker } from "../../components/ui/LiveMap";
import { useOnlineDrivers, useWaitingPassengers, timeAgo } from "../../hooks/use-live-positions";

type Filtro = "todos" | "motoristas" | "passageiros";

/**
 * Centro de comando do Gestor: motoristas em serviço e passageiros à espera,
 * no mesmo mapa, em tempo real. Usa OpenStreetMap (gratuito, sem chave de API).
 */
export default function GestorLiveMap() {
  const { withPosition: drivers, drivers: allDrivers, loading: loadingDrivers } = useOnlineDrivers();
  const { withPosition: passengers, passengers: allPassengers } = useWaitingPassengers();
  const [filtro, setFiltro] = useState<Filtro>("todos");

  const { width } = Dimensions.get("window");
  const isLargeScreen = width >= 768;

  const markers = useMemo<MapMarker[]>(() => {
    const list: MapMarker[] = [];

    if (filtro !== "passageiros") {
      drivers.forEach((d) => {
        list.push({
          id: `drv_${d.id}`,
          latitude: d.latitude as number,
          longitude: d.longitude as number,
          kind: "motorista",
          title: d.nome || "Motorista",
          subtitle: `${d.routeName || "Sem rota atribuída"} · ${timeAgo(d.last_seen)}`,
        });
      });
    }

    if (filtro !== "motoristas") {
      passengers.forEach((p) => {
        list.push({
          id: `psg_${p.id}`,
          latitude: p.passengerGps!.latitude,
          longitude: p.passengerGps!.longitude,
          kind: "passageiro",
          title: p.passengerNome || "Passageiro",
          subtitle: `À espera em ${p.originStopName || "paragem"} → ${p.destinationStopName || "destino"}`,
        });
      });
    }

    return list;
  }, [drivers, passengers, filtro]);

  const semSinal = allDrivers.length - drivers.length;

  return (
    <View style={[styles.root, { flexDirection: isLargeScreen ? "row" : "column" }]}>
      <SidebarNav />

      <View style={{ flex: 1 }}>
        <PassengerHeaderNav
          title="🗺️ Mapa da Frota ao Vivo"
          subtitle={`${drivers.length} táxi(s) · ${passengers.length} passageiro(s) à espera`}
        />

        <View style={styles.filterRow}>
          {(
            [
              { key: "todos", label: "Todos" },
              { key: "motoristas", label: "🚖 Motoristas" },
              { key: "passageiros", label: "🧍 Passageiros" },
            ] as { key: Filtro; label: string }[]
          ).map((f) => (
            <TouchableOpacity
              key={f.key}
              style={[styles.chip, filtro === f.key && styles.chipActive]}
              onPress={() => setFiltro(f.key)}
            >
              <Text style={[styles.chipText, filtro === f.key && styles.chipTextActive]}>
                {f.label}
              </Text>
            </TouchableOpacity>
          ))}
        </View>

        <View style={styles.mapWrapper}>
          <LiveMap markers={markers} />

          {!loadingDrivers && markers.length === 0 ? (
            <View style={[styles.overlayCard, SHADOWS.medium]}>
              <Text style={styles.overlayTitle}>Nada para mostrar no mapa</Text>
              <Text style={styles.overlayText}>
                {allDrivers.length === 0 && allPassengers.length === 0
                  ? "Não há táxis em serviço nem chamadas em espera neste momento."
                  : "Há atividade, mas ainda sem posição GPS recebida."}
              </Text>
            </View>
          ) : null}
        </View>

        <View style={styles.legend}>
          <Text style={styles.legendItem}>🚖 Táxi em serviço</Text>
          <Text style={styles.legendItem}>🧍 Passageiro à espera</Text>
          {semSinal > 0 ? (
            <Text style={styles.legendWarn}>⚠️ {semSinal} táxi(s) sem GPS</Text>
          ) : null}
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: COLORS.background },
  filterRow: {
    flexDirection: "row",
    gap: 8,
    paddingHorizontal: 14,
    paddingVertical: 10,
    backgroundColor: COLORS.cardBg,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
  },
  chip: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 20,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  chipActive: { backgroundColor: COLORS.primary, borderColor: COLORS.primary },
  chipText: { fontSize: 12, fontWeight: "700", color: COLORS.textSecondary },
  chipTextActive: { color: "#FFFFFF" },
  mapWrapper: { flex: 1 },
  overlayCard: {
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
  legend: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 14,
    paddingHorizontal: 16,
    paddingVertical: 12,
    backgroundColor: COLORS.cardBg,
    borderTopWidth: 1,
    borderTopColor: COLORS.border,
  },
  legendItem: { fontSize: 12, color: COLORS.textSecondary, fontWeight: "600" },
  legendWarn: { fontSize: 12, color: COLORS.warning, fontWeight: "700" },
});
