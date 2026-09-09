import React, { useState } from "react";
import {
  Modal,
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  Alert,
} from "react-native";
import { saveOccurrence } from "../../services/firestore";
import { useAuth } from "../../context/AuthContext";
import { COLORS, SHADOWS } from "../../utils/constants";
import { Button } from "./Button";

interface CreateOccurrenceModalProps {
  visible: boolean;
  onClose: () => void;
  onSuccess?: () => void;
}

export const CreateOccurrenceModal: React.FC<CreateOccurrenceModalProps> = ({
  visible,
  onClose,
  onSuccess,
}) => {
  const { user } = useAuth();
  const [tipo, setTipo] = useState<"normal" | "emergencia">("normal");
  const [descricao, setDescricao] = useState("");
  const [loading, setLoading] = useState(false);

  const handleSubmit = async () => {
    if (!descricao.trim()) {
      Alert.alert("Campo obrigatório", "Por favor descreva o que aconteceu.");
      return;
    }

    if (!user) return;

    setLoading(true);
    try {
      await saveOccurrence(user, { tipo, descricao });
      Alert.alert("✅ Registada", "Ocorrência enviada com sucesso!");
      setDescricao("");
      onClose();
      if (onSuccess) onSuccess();
    } catch (error) {
      console.error("Erro ao registar ocorrência:", error);
      Alert.alert("Erro", "Não foi possível registar a ocorrência.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <Modal visible={visible} animationType="fade" transparent>
      <View style={styles.modalBg}>
        <View style={[styles.modalCard, SHADOWS.large]}>
          <Text style={styles.title}>Registar Ocorrência Operacional</Text>
          <Text style={styles.subtitle}>Município de Viana</Text>

          <Text style={styles.label}>Tipo de Incidente</Text>
          <View style={styles.tipoRow}>
            <TouchableOpacity
              style={[styles.tipoChip, tipo === "normal" && styles.tipoChipActive]}
              onPress={() => setTipo("normal")}
            >
              <Text style={[styles.tipoText, tipo === "normal" && styles.tipoTextActive]}>
                📋 Operacional / Avaria
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[styles.tipoChip, tipo === "emergencia" && styles.tipoChipEmergency]}
              onPress={() => setTipo("emergencia")}
            >
              <Text style={[styles.tipoText, tipo === "emergencia" && styles.tipoTextActive]}>
                🚨 Emergência
              </Text>
            </TouchableOpacity>
          </View>

          <Text style={styles.label}>Descrição Detalhada</Text>
          <TextInput
            style={styles.textArea}
            placeholder="Descreva a avaria, paragem, atraso ou incidente ocorrido..."
            placeholderTextColor={COLORS.textMuted}
            multiline
            numberOfLines={4}
            value={descricao}
            onChangeText={setDescricao}
          />

          <View style={styles.buttonRow}>
            <Button
              title="Cancelar"
              variant="secondary"
              onPress={onClose}
              style={{ flex: 1 }}
            />
            <Button
              title="Submeter"
              variant={tipo === "emergencia" ? "danger" : "primary"}
              onPress={handleSubmit}
              loading={loading}
              style={{ flex: 1 }}
            />
          </View>
        </View>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  modalBg: {
    flex: 1,
    backgroundColor: "rgba(15, 23, 42, 0.6)",
    justifyContent: "center",
    padding: 20,
  },
  modalCard: {
    backgroundColor: "#FFFFFF",
    borderRadius: 24,
    padding: 24,
  },
  title: { fontSize: 18, fontWeight: "800", color: COLORS.textPrimary },
  subtitle: { fontSize: 13, color: COLORS.textSecondary, marginBottom: 16 },
  label: { fontSize: 13, fontWeight: "700", color: COLORS.textSecondary, marginBottom: 8, marginTop: 8 },
  tipoRow: { flexDirection: "row", gap: 10, marginBottom: 16 },
  tipoChip: {
    flex: 1,
    paddingVertical: 12,
    paddingHorizontal: 8,
    borderRadius: 12,
    backgroundColor: COLORS.surface,
    borderWidth: 1.5,
    borderColor: COLORS.border,
    alignItems: "center",
  },
  tipoChipActive: { backgroundColor: COLORS.primary, borderColor: COLORS.primary },
  tipoChipEmergency: { backgroundColor: COLORS.danger, borderColor: COLORS.danger },
  tipoText: { fontSize: 12, fontWeight: "700", color: COLORS.textSecondary },
  tipoTextActive: { color: "#FFFFFF" },
  textArea: {
    backgroundColor: COLORS.surface,
    borderRadius: 14,
    borderWidth: 1.5,
    borderColor: COLORS.border,
    padding: 14,
    fontSize: 14,
    color: COLORS.textPrimary,
    height: 110,
    textAlignVertical: "top",
  },
  buttonRow: { flexDirection: "row", gap: 12, marginTop: 24 },
});
