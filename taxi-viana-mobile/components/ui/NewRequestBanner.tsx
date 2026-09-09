import React from "react";
import { ActivityIndicator, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { COLORS, SHADOWS } from "../../utils/constants";

interface NewRequestBannerProps {
  request: any;
  accepting?: boolean;
  onAccept: () => void;
  onDismiss: () => void;
}

/**
 * Alerta destacado que aparece no painel do motorista/cobrador quando entra uma
 * nova chamada. No modelo de táxi de lotação o dado que importa é a PARAGEM
 * onde o passageiro está — não a sua posição num mapa.
 */
export function NewRequestBanner({
  request,
  accepting = false,
  onAccept,
  onDismiss,
}: NewRequestBannerProps) {
  if (!request) return null;

  return (
    <View style={[styles.banner, SHADOWS.large]}>
      <View style={styles.header}>
        <Text style={styles.title}>🔔 NOVA CHAMADA</Text>
        <TouchableOpacity
          onPress={onDismiss}
          hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
          accessibilityRole="button"
          accessibilityLabel="Dispensar alerta de nova chamada"
        >
          <Text style={styles.dismiss}>✕</Text>
        </TouchableOpacity>
      </View>

      <Text style={styles.passenger} numberOfLines={1}>
        👤 {request.passengerNome || "Passageiro"}
      </Text>

      <Text style={styles.stop} numberOfLines={2}>
        📍 Está na paragem: <Text style={styles.stopStrong}>{request.originStopName || "Paragem"}</Text>
      </Text>

      <Text style={styles.destination} numberOfLines={2}>
        🏁 Destino: {request.destinationStopName || "Destino"} · 💰 {request.estimatedCost || 300} Kzs
      </Text>

      {request.passengerTelefone ? (
        <Text style={styles.phone}>📞 {request.passengerTelefone}</Text>
      ) : null}

      {request.passengerGps ? (
        <Text style={styles.gps}>🛰️ Localização GPS partilhada pelo passageiro</Text>
      ) : null}

      <TouchableOpacity
        style={[styles.acceptBtn, accepting && { opacity: 0.7 }]}
        onPress={onAccept}
        disabled={accepting}
        activeOpacity={0.85}
      >
        {accepting ? (
          <ActivityIndicator color="#FFFFFF" size="small" />
        ) : (
          <Text style={styles.acceptText}>ACEITAR CHAMADA</Text>
        )}
      </TouchableOpacity>
    </View>
  );
}

const styles = StyleSheet.create({
  banner: {
    backgroundColor: COLORS.primaryDark,
    borderRadius: 18,
    padding: 18,
    borderWidth: 2,
    borderColor: COLORS.accent,
    gap: 6,
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 4,
  },
  title: { fontSize: 13, fontWeight: "900", color: COLORS.accent, letterSpacing: 1 },
  dismiss: { fontSize: 16, fontWeight: "800", color: "rgba(255,255,255,0.6)" },
  passenger: { fontSize: 17, fontWeight: "800", color: "#FFFFFF" },
  stop: { fontSize: 14, color: "rgba(255,255,255,0.9)" },
  stopStrong: { fontWeight: "900", color: COLORS.accent },
  destination: { fontSize: 13, color: "rgba(255,255,255,0.8)" },
  phone: { fontSize: 12, color: "rgba(255,255,255,0.7)" },
  gps: { fontSize: 11, color: "rgba(255,255,255,0.6)", fontStyle: "italic" },
  acceptBtn: {
    marginTop: 12,
    backgroundColor: COLORS.success,
    paddingVertical: 14,
    borderRadius: 12,
    alignItems: "center",
  },
  acceptText: { color: "#FFFFFF", fontWeight: "900", fontSize: 14, letterSpacing: 0.5 },
});
