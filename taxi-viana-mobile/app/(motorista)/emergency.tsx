import {
  ActivityIndicator,
  Alert,
  SafeAreaView,
  StyleSheet,
  Text,
  TouchableOpacity,
} from "react-native";
import { useState } from "react";
import * as Haptics from "expo-haptics";
import { useAuth } from "../../context/AuthContext";
import { useToast } from "../../context/ToastContext";
import { useLocation } from "../../context/LocationContext";
import { sendEmergencyAlert } from "../../services/firestore";
import { describeGpsFailure, GpsFailureReason } from "../../services/location.service";

export default function Emergency() {
  const { user } = useAuth();
  const { location } = useLocation();
  const { showSuccess, showError, showInfo } = useToast();
  const [sending, setSending] = useState(false);

  const dispatchEmergency = async () => {
    if (!user) return;

    setSending(true);
    try {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning).catch(() => {});

      // Se o turno já está a transmitir telemetria, usamos essa posição (é
      // instantânea); caso contrário o serviço captura o GPS na hora.
      const { gps, gpsFailureReason } = await sendEmergencyAlert(user, {
        detalhes: "Alerta de emergência acionado pelo motorista",
        origem: "app_motorista_ecra_emergencia",
        location: location
          ? { latitude: location.coords.latitude, longitude: location.coords.longitude }
          : null,
      });

      if (gps) {
        showSuccess("🚨 Emergência enviada com a tua localização. A central foi notificada.");
      } else {
        showSuccess("🚨 Emergência enviada. A central foi notificada.");
        showInfo(describeGpsFailure(gpsFailureReason as GpsFailureReason));
      }
    } catch (error: any) {
      console.error("Erro ao enviar emergência:", error);
      showError(error?.message || "Não foi possível enviar a emergência. Tenta novamente.");
    } finally {
      setSending(false);
    }
  };

  const confirmEmergency = () => {
    Alert.alert(
      "Confirmar Emergência",
      "Tens a certeza que queres enviar um alerta de emergência à central do Táxi Viana?",
      [
        { text: "Cancelar", style: "cancel" },
        { text: "Enviar", style: "destructive", onPress: dispatchEmergency },
      ]
    );
  };

  return (
    <SafeAreaView style={styles.container}>
      <Text style={styles.title}>Emergência</Text>
      <Text style={styles.subtitle}>
        Pressiona o botão em caso de perigo imediato.{"\n"}A central recebe a tua localização
        instantaneamente.
      </Text>

      <TouchableOpacity
        style={[styles.button, sending && styles.buttonDisabled]}
        onPress={confirmEmergency}
        disabled={sending || !user}
        activeOpacity={0.8}
      >
        {sending ? (
          <>
            <ActivityIndicator color="#fff" size="large" />
            <Text style={styles.buttonLabel}>A enviar...</Text>
          </>
        ) : (
          <>
            <Text style={styles.buttonIcon}>🚨</Text>
            <Text style={styles.buttonLabel}>EMERGÊNCIA</Text>
            <Text style={styles.buttonSub}>Tocar para alertar</Text>
          </>
        )}
      </TouchableOpacity>

      <Text style={styles.note}>Utiliza este botão apenas em situações de emergência real.</Text>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#FFF5F5",
    alignItems: "center",
    justifyContent: "center",
    padding: 24,
  },
  title: { fontSize: 26, fontWeight: "800", color: "#B91C1C", marginBottom: 10 },
  subtitle: {
    fontSize: 14,
    color: "#7F1D1D",
    textAlign: "center",
    lineHeight: 21,
    marginBottom: 40,
  },
  button: {
    width: 220,
    height: 220,
    borderRadius: 110,
    backgroundColor: "#DC2626",
    alignItems: "center",
    justifyContent: "center",
    elevation: 8,
    shadowColor: "#DC2626",
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.4,
    shadowRadius: 16,
  },
  buttonDisabled: { opacity: 0.7 },
  buttonIcon: { fontSize: 56 },
  buttonLabel: {
    color: "#FFFFFF",
    fontSize: 20,
    fontWeight: "900",
    letterSpacing: 1,
    marginTop: 8,
  },
  buttonSub: { color: "rgba(255,255,255,0.85)", fontSize: 12, marginTop: 4 },
  note: {
    marginTop: 40,
    fontSize: 12,
    color: "#991B1B",
    textAlign: "center",
  },
});
