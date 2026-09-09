import React, { useState } from "react";
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
} from "react-native";
import { COLORS, SHADOWS } from "../../utils/constants";

interface KotaAssistantProps {
  explanation?: string;
  onVoiceCommand?: (command: string) => void;
  style?: any;
}

const MOCK_VOICE_COMMANDS = [
  "Kota, me leva na Estalagem",
  "Kota, quanto tá a corrida pró Zango 0?",
  "Kota, evita o trânsito no Km 12",
  "Kota, busca um táxi seguro no Mercado de Viana",
];

export function KotaAssistant({
  explanation = "Kota: Escolhi a rota pela Av. Deolinda Rodrigues porque o trânsito no Km 12 tá muito lento agora.",
  onVoiceCommand,
  style,
}: KotaAssistantProps) {
  const [listening, setListening] = useState(false);
  const [currentText, setCurrentText] = useState(explanation);

  const handleMicPress = () => {
    setListening(true);
    const randomCommand = MOCK_VOICE_COMMANDS[Math.floor(Math.random() * MOCK_VOICE_COMMANDS.length)];

    setTimeout(() => {
      setListening(false);
      setCurrentText(`🎙️ Ouvido: "${randomCommand}"\n💡 Kota: Fechou! A preparar o percurso...`);
      if (onVoiceCommand) onVoiceCommand(randomCommand);
    }, 2000);
  };

  return (
    <View style={[styles.container, SHADOWS.medium, style]}>
      {/* CABEÇALHO DA KOTA */}
      <View style={styles.headerRow}>
        <View style={styles.avatarCircle}>
          <Text style={styles.avatarIcon}>👵🏾</Text>
        </View>
        <View style={{ flex: 1 }}>
          <View style={styles.titleBadgeRow}>
            <Text style={styles.kotaTitle}>Kota Conselheira IA</Text>
            <View style={styles.onlineBadge}>
              <Text style={styles.onlineText}>PT-AO ATIVO</Text>
            </View>
          </View>
          <Text style={styles.kotaSub}>Sua guia nos caminhos e paragens de Luanda</Text>
        </View>

        {/* BOTÃO DE VOZ (MICROFONE) */}
        <TouchableOpacity
          style={[styles.micBtn, listening && styles.micBtnListening]}
          onPress={handleMicPress}
          activeOpacity={0.8}
        >
          <Text style={styles.micIcon}>{listening ? "🔊" : "🎙️"}</Text>
        </TouchableOpacity>
      </View>

      {/* BALÃO DE EXPLICABILIDADE DA IA */}
      <View style={styles.speechBubble}>
        <Text style={styles.speechText}>
          {listening ? "👵🏾 Kota a ouvir... Fala com a Kota em Português de Angola!" : currentText}
        </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    backgroundColor: "#FFF",
    borderRadius: 20,
    padding: 16,
    borderWidth: 1.5,
    borderColor: COLORS.accent,
  },
  headerRow: { flexDirection: "row", alignItems: "center", gap: 12 },
  avatarCircle: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: COLORS.accentLight,
    justifyContent: "center",
    alignItems: "center",
    borderWidth: 2,
    borderColor: COLORS.primary,
  },
  avatarIcon: { fontSize: 26 },
  titleBadgeRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  kotaTitle: { fontSize: 15, fontWeight: "900", color: COLORS.textPrimary },
  onlineBadge: { backgroundColor: COLORS.successBg, paddingHorizontal: 6, paddingVertical: 2, borderRadius: 6 },
  onlineText: { color: COLORS.success, fontSize: 9, fontWeight: "800" },
  kotaSub: { fontSize: 11, color: COLORS.textSecondary, marginTop: 1 },
  micBtn: {
    backgroundColor: COLORS.primary,
    width: 42,
    height: 42,
    borderRadius: 21,
    justifyContent: "center",
    alignItems: "center",
  },
  micBtnListening: { backgroundColor: COLORS.danger },
  micIcon: { fontSize: 18, color: "#FFF" },
  speechBubble: {
    backgroundColor: COLORS.accentLight,
    borderRadius: 14,
    padding: 12,
    marginTop: 12,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  speechText: { fontSize: 12, fontWeight: "700", color: COLORS.textPrimary, lineHeight: 18 },
});
