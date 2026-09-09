import React, { useState } from "react";
import {
  TouchableOpacity,
  Text,
  StyleSheet,
  Alert,
  Modal,
  View,
} from "react-native";
import { COLORS } from "../../utils/constants";
import { addDoc, collection, serverTimestamp } from "firebase/firestore";
import { db } from "../../services/firebase";

interface ToBemButtonProps {
  tripId?: string;
  userId?: string;
  userNome?: string;
}

export function ToBemButton({ tripId, userId, userNome }: ToBemButtonProps) {
  const [modalVisible, setModalVisible] = useState(false);

  const handleConfirmToBem = async () => {
    try {
      if (tripId) {
        await addDoc(collection(db, "trip_events"), {
          tripId,
          userId: userId || "user",
          userNome: userNome || "Passageiro",
          tipo: "incident",
          descricao: "🟢 Checagem de Segurança: Passageiro confirmou 'Tô Bem' durante a viagem.",
          timestamp: serverTimestamp(),
        });
      }

      Alert.alert("🟢 Registado!", "A tua confirmação de segurança foi enviada à Central de Viana.");
      setModalVisible(false);
    } catch (err) {
      console.warn("Aviso ao registar 'Tô Bem':", err);
    }
  };

  return (
    <>
      <TouchableOpacity style={styles.button} onPress={() => setModalVisible(true)} activeOpacity={0.85}>
        <Text style={styles.btnIcon}>🛡️</Text>
        <Text style={styles.btnText}>Tô Bem</Text>
      </TouchableOpacity>

      <Modal visible={modalVisible} transparent animationType="slide">
        <View style={styles.overlay}>
          <View style={styles.card}>
            <Text style={styles.title}>{"🛡️ Verificação de Segurança \"Tô Bem\""}</Text>
            <Text style={styles.subtitle}>
              Estás a viajar tranquilamente? Clica abaixo para informar a tua família e a Central de Viana que está tudo bem.
            </Text>

            <TouchableOpacity style={styles.confirmBtn} onPress={handleConfirmToBem}>
              <Text style={styles.confirmBtnText}>🟢 Sim, a corrida tá a correr bem!</Text>
            </TouchableOpacity>

            <TouchableOpacity style={styles.cancelBtn} onPress={() => setModalVisible(false)}>
              <Text style={styles.cancelBtnText}>Voltar</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    </>
  );
}

const styles = StyleSheet.create({
  button: {
    backgroundColor: COLORS.success,
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 12,
    gap: 6,
  },
  btnIcon: { fontSize: 16 },
  btnText: { color: "#FFF", fontSize: 12, fontWeight: "800" },
  overlay: { flex: 1, backgroundColor: "rgba(30, 36, 43, 0.75)", justifyContent: "center", alignItems: "center", padding: 20 },
  card: { backgroundColor: "#FFF", width: "100%", borderRadius: 20, padding: 20, alignItems: "center" },
  title: { fontSize: 17, fontWeight: "900", color: COLORS.textPrimary, marginBottom: 8, textAlign: "center" },
  subtitle: { fontSize: 13, color: COLORS.textSecondary, textAlign: "center", marginBottom: 20, lineHeight: 18 },
  confirmBtn: { backgroundColor: COLORS.success, width: "100%", paddingVertical: 14, borderRadius: 12, alignItems: "center", marginBottom: 10 },
  confirmBtnText: { color: "#FFF", fontSize: 14, fontWeight: "800" },
  cancelBtn: { paddingVertical: 8 },
  cancelBtnText: { color: COLORS.textMuted, fontSize: 13, fontWeight: "600" },
});
