import React, { useMemo } from "react";
import { ScrollView, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { useRouter } from "expo-router";
import { COLORS, SHADOWS } from "../../utils/constants";
import { PassengerHeaderNav } from "../../components/ui/PassengerHeaderNav";
import { LiveMap, MapMarker } from "../../components/ui/LiveMap";
import { useOnlineDrivers, timeAgo } from "../../hooks/use-live-positions";
import { useLocation } from "../../context/LocationContext";

/** O passageiro vê no mapa onde estão os táxis em serviço. */
export default function PassengerTaxisMap() {
  const router = useRouter();
  const { drivers, withPosition, loading } = useOnlineDrivers();
  const { location } = useLocation();

  const markers = useMemo<MapMarker[]>(() => {
    const list: MapMarker[] = withPosition.map((d) => ({
      id: d.id,
      latitude: d.latitude as number,
      longitude: d.longitude as number,
      kind: "motorista",
      title: d.nome || "Táxi Viana",
      subtitle: `${d.routeName || "Sem rota atribuída"} · ${timeAgo(d.last_seen)}`,
    }));

    if (location?.coords) {
      list.push({
        id: "eu",
        latitude: location.coords.latitude,
        longitude: location.coords.longitude,
        kind: "eu",
        title: "Estás aqui",
      });
    }

    return list;
  }, [withPosition, location]);

  return (
    <View style={styles.root}>
      <PassengerHeaderNav
        title="🗺️ Táxis no Mapa"
        subtitle={
          loading
            ? "A carregar..."
            : `${withPosition.length} de ${drivers.length} táxi(s) com posição`
        }
        showBack
      />

      <View style={styles.mapWrapper}>
        <LiveMap markers={markers} center={location?.coords} />

        {!loading && withPosition.length === 0 ? (
          <View style={[styles.overlay, SHADOWS.medium]}>
            <Text style={styles.overlayTitle}>Sem táxis no mapa</Text>
            <Text style={styles.overlayText}>
              {drivers.length === 0
                ? "Nenhum táxi está em serviço neste momento."
                : "Os táxis em serviço ainda não enviaram a posição GPS."}
            </Text>
          </View>
        ) : null}
      </View>

      <ScrollView style={styles.listWrapper} contentContainerStyle={styles.list}>
        {drivers.map((d) => {
          const temGps = typeof d.latitude === "number" && typeof d.longitude === "number";
          return (
            <View key={d.id} style={[styles.card, SHADOWS.small]}>
              <Text style={styles.cardIcon}>🚖</Text>
              <View style={{ flex: 1 }}>
                <Text style={styles.cardName} numberOfLines={1}>
                  {d.nome || "Táxi Viana"}
                </Text>
                <Text style={styles.cardSub} numberOfLines={1}>
                  {d.routeName || "Sem rota atribuída"}
                </Text>
                <Text style={temGps ? styles.cardMeta : styles.cardMetaWarn}>
                  {temGps ? `📡 ${timeAgo(d.last_seen)}` : "📡 sem posição GPS"}
                </Text>
              </View>
            </View>
          );
        })}
      </ScrollView>

      <View style={styles.footer}>
        <TouchableOpacity
          style={styles.cta}
          onPress={() => router.push("/(passenger)/request-ride" as any)}
          activeOpacity={0.85}
        >
          <Text style={styles.ctaText}>SOLICITAR TÁXI</Text>
        </TouchableOpacity>
      </View>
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
  listWrapper: { maxHeight: 210, backgroundColor: COLORS.background },
  list: { padding: 14, gap: 10 },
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
  cardIcon: { fontSize: 22 },
  cardName: { fontSize: 14, fontWeight: "800", color: COLORS.textPrimary },
  cardSub: { fontSize: 12, color: COLORS.textSecondary, marginTop: 1 },
  cardMeta: { fontSize: 11, color: COLORS.success, fontWeight: "700", marginTop: 3 },
  cardMetaWarn: { fontSize: 11, color: COLORS.textMuted, fontWeight: "700", marginTop: 3 },
  footer: {
    padding: 14,
    backgroundColor: COLORS.cardBg,
    borderTopWidth: 1,
    borderTopColor: COLORS.border,
  },
  cta: {
    backgroundColor: COLORS.primary,
    paddingVertical: 15,
    borderRadius: 14,
    alignItems: "center",
  },
  ctaText: { color: "#FFFFFF", fontWeight: "800", fontSize: 14, letterSpacing: 0.5 },
});
