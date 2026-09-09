import React, { useState } from "react";
import { Modal, View, Text, StyleSheet, TouchableOpacity, ActivityIndicator } from "react-native";
import { COLORS } from "../../utils/constants";

interface ExpressQrModalProps {
  visible: boolean;
  amountKzs: number;
  passengerName?: string;
  onClose: () => void;
  onConfirmPayment: (referenceNumber: string) => Promise<void>;
}

export function ExpressQrModal({
  visible,
  amountKzs,
  passengerName = "Passageiro",
  onClose,
  onConfirmPayment,
}: ExpressQrModalProps) {
  const [loading, setLoading] = useState(false);

  const handleSimulateScan = async () => {
    setLoading(true);
    const mockRef = `MCX-${Math.floor(100000 + Math.random() * 900000)}`;
    try {
      await onConfirmPayment(mockRef);
      onClose();
    } catch (err) {
      console.error("Erro na simulação do pagamento Express:", err);
    } finally {
      setLoading(false);
    }
  };

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <View style={styles.overlay}>
        <View style={styles.modalContent}>
          <Text style={styles.title}>📱 Multicaixa Express (Simulação)</Text>
          <Text style={styles.subtitle}>
            Apresente o Código QR ao passageiro {passengerName} para pagar a tarifa de:
          </Text>

          <View style={styles.amountBox}>
            <Text style={styles.amountText}>{amountKzs} Kzs</Text>
          </View>

          {/* QR Code Simulado em Canvas ASCII / Box */}
          <View style={styles.qrContainer}>
            <View style={styles.qrBox}>
              <Text style={styles.qrIcon}>📱</Text>
              <Text style={styles.qrCodeText}>[ SIMULAÇÃO DE QR CODE MCX ]</Text>
              <Text style={styles.qrSubText}>Taxi Viana v3 • Linha Oficial</Text>
            </View>
          </View>

          <TouchableOpacity
            style={styles.confirmBtn}
            onPress={handleSimulateScan}
            disabled={loading}
            activeOpacity={0.8}
          >
            {loading ? (
              <ActivityIndicator color="#FFF" />
            ) : (
              <Text style={styles.confirmBtnText}>⚡ Confirmar Leitura do QR Code</Text>
            )}
          </TouchableOpacity>

          <TouchableOpacity style={styles.closeBtn} onPress={onClose} disabled={loading}>
            <Text style={styles.closeBtnText}>Cancelar</Text>
          </TouchableOpacity>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: { flex: 1, backgroundColor: "rgba(0,0,0,0.6)", justifyContent: "center", alignItems: "center", padding: 20 },
  modalContent: { backgroundColor: "#FFF", width: "100%", borderRadius: 16, padding: 20, alignItems: "center" },
  title: { fontSize: 18, fontWeight: "800", color: "#1E293B", marginBottom: 6 },
  subtitle: { fontSize: 13, color: "#64748B", textAlign: "center", marginBottom: 14 },
  amountBox: { backgroundColor: "#EFF6FF", paddingHorizontal: 20, paddingVertical: 10, borderRadius: 10, marginBottom: 16 },
  amountText: { fontSize: 24, fontWeight: "900", color: COLORS.primary },
  qrContainer: { width: "100%", aspectRatio: 1.2, backgroundColor: "#F8FAFC", borderRadius: 14, borderWidth: 2, borderColor: "#CBD5E1", borderStyle: "dashed", justifyContent: "center", alignItems: "center", marginBottom: 20 },
  qrBox: { alignItems: "center" },
  qrIcon: { fontSize: 40, marginBottom: 8 },
  qrCodeText: { fontSize: 12, fontWeight: "800", color: "#334155", letterSpacing: 1 },
  qrSubText: { fontSize: 11, color: "#94A3B8", marginTop: 4 },
  confirmBtn: { backgroundColor: "#16A34A", width: "100%", paddingVertical: 14, borderRadius: 10, alignItems: "center", marginBottom: 10 },
  confirmBtnText: { color: "#FFF", fontSize: 14, fontWeight: "800" },
  closeBtn: { paddingVertical: 10 },
  closeBtnText: { color: "#64748B", fontWeight: "600", fontSize: 14 },
});
