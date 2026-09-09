import React, { useState } from "react";
import { ActivityIndicator, Alert, StyleSheet, Text, TouchableOpacity } from "react-native";
import * as Haptics from "expo-haptics";
import { sendEmergencyAlert } from "../../services/firestore";
import { describeGpsFailure, GpsFailureReason } from "../../services/location.service";
import { useAuth } from "../../context/AuthContext";
import { useToast } from "../../context/ToastContext";

interface SOSButtonProps {
  /** Versão reduzida, para caber em cartões e cabeçalhos. */
  compact?: boolean;
  /** Contexto extra gravado no alerta (ex.: viagem em curso). */
  contexto?: Record<string, any>;
}

export function SOSButton({ compact = false, contexto }: SOSButtonProps) {
  const { user } = useAuth();
  const { showSuccess, showError, showInfo } = useToast();
  const [loading, setLoading] = useState(false);

  const handleConfirm = async () => {
    if (!user) return;

    setLoading(true);
    try {
      // O SOS é o único sítio onde a vibração é obrigatória: confirma ao
      // utilizador que o toque foi registado mesmo sem olhar para o ecrã.
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning).catch(() => {});

      const { gps, gpsFailureReason } = await sendEmergencyAlert(user, {
        detalhes: "Alerta SOS acionado a partir da aplicação móvel",
        origem: `app_${user.tipo || "utilizador"}`,
        contexto,
      });

      if (gps) {
        showSuccess("🚨 SOS enviado com a tua localização GPS. A central foi notificada.");
      } else {
        showSuccess("🚨 SOS enviado. A central foi notificada.");
        showInfo(describeGpsFailure(gpsFailureReason as GpsFailureReason));
      }
    } catch (err: any) {
      console.error("Erro ao acionar SOS:", err);
      showError(
        err?.message
          ? `Falha ao enviar o SOS: ${err.message}`
          : "Falha ao enviar o SOS. Verifica a ligação e tenta novamente."
      );
    } finally {
      setLoading(false);
    }
  };

  const handlePress = () => {
    if (!user) return;

    // Confirmação destrutiva mantém-se em Alert nativo: é uma ação crítica
    // que não deve ser acionada por engano.
    Alert.alert(
      "🚨 ALERTA DE EMERGÊNCIA (SOS)",
      "Tens a certeza de que queres acionar o SOS? A central do Táxi Viana será notificada com a tua posição GPS.",
      [
        { text: "Cancelar", style: "cancel" },
        { text: "ACIONAR SOS", style: "destructive", onPress: handleConfirm },
      ]
    );
  };

  return (
    <TouchableOpacity
      style={[styles.button, compact && styles.buttonCompact]}
      onPress={handlePress}
      activeOpacity={0.8}
      disabled={loading || !user}
      accessibilityRole="button"
      accessibilityLabel="Acionar alerta de emergência SOS"
    >
      {loading ? (
        <ActivityIndicator color="#FFF" size="small" />
      ) : (
        <Text style={[styles.text, compact && styles.textCompact]}>
          {compact ? "🚨 SOS" : "🚨 SOS EMERGÊNCIA"}
        </Text>
      )}
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  button: {
    backgroundColor: "#DC2626",
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 8,
    alignItems: "center",
    justifyContent: "center",
    elevation: 3,
    minWidth: 96,
  },
  buttonCompact: { paddingHorizontal: 14, paddingVertical: 12, borderRadius: 12, minWidth: 84 },
  text: { color: "#FFF", fontWeight: "900", fontSize: 13, letterSpacing: 0.5 },
  textCompact: { fontSize: 14 },
});
