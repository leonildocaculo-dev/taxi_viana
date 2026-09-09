import React, { useState } from "react";
import {
  View,
  Text,
  StyleSheet,
  SafeAreaView,
  ScrollView,
  TouchableOpacity,
  Alert,
  TextInput,
} from "react-native";
import { useAuth } from "../../context/AuthContext";
import { COLORS } from "../../utils/constants";
import { PassengerHeaderNav } from "../../components/ui/PassengerHeaderNav";
import { ExpressQrModal } from "../../components/ui/ExpressQrModal";
import { processRidePayment } from "../../services/firestore";

export default function ConductorCollectionsScreen() {
  const { user } = useAuth();
  const [passengerName, setPassengerName] = useState("");
  const [amountKzs, setAmountKzs] = useState("300");
  const [method, setMethod] = useState<"dinheiro" | "express">("dinheiro");
  const [loading, setLoading] = useState(false);
  const [qrModalVisible, setQrModalVisible] = useState(false);

  const handleProcessPayment = async (reference?: string) => {
    if (!user?.uid) return;
    const fareVal = parseInt(amountKzs, 10) || 300;

    if (fareVal <= 0) {
      Alert.alert("Valor inválido", "Introduz uma tarifa maior que zero.");
      return;
    }

    setLoading(true);
    try {
      // Cobrança direta na paragem (passageiro sem app). Fica registada como
      // pagamento avulso associado ao cobrador e ao dia operacional.
      const walkInId = `avulso_${user.uid}_${Date.now()}`;
      await processRidePayment(
        walkInId,
        passengerName.trim() || "Passageiro na paragem",
        fareVal,
        method,
        user.uid
      );

      Alert.alert(
        "✅ Recibo de Cobrança Emitido!",
        `Pagamento de ${fareVal} Kzs (${method === "express" ? "Multicaixa Express" : "Dinheiro Físico"}) registado na Caixa do Turno.\n${
          reference ? `Ref. MCX: ${reference}` : ""
        }`
      );

      setPassengerName("");
      setAmountKzs("300");
    } catch (err: any) {
      Alert.alert("Erro", err?.message || "Falha ao registar cobrança.");
    } finally {
      setLoading(false);
    }
  };

  const handleOpenExpressQr = () => {
    setQrModalVisible(true);
  };

  return (
    <SafeAreaView style={styles.safe}>
      <View style={{ flex: 1 }}>
        <PassengerHeaderNav title="Cobranças e Bilheteira" subtitle="Registo de Tarifas e Recibos Digitais" showBack />

        <ScrollView contentContainerStyle={styles.container}>
          <View style={styles.card}>
            <Text style={styles.cardTitle}>💵 Nova Cobrança na Paragem de Viana</Text>

            <Text style={styles.label}>Passageiro (Opcional):</Text>
            <TextInput
              style={styles.input}
              placeholder="Nome ou Número do Passageiro"
              value={passengerName}
              onChangeText={setPassengerName}
            />

            <Text style={styles.label}>Tarifa a Cobrar (Kzs):</Text>
            <View style={styles.priceRow}>
              <TouchableOpacity style={[styles.priceChip, amountKzs === "300" && styles.activeChip]} onPress={() => setAmountKzs("300")}>
                <Text style={[styles.chipText, amountKzs === "300" && styles.activeChipText]}>300 Kz (Base)</Text>
              </TouchableOpacity>
              <TouchableOpacity style={[styles.priceChip, amountKzs === "500" && styles.activeChip]} onPress={() => setAmountKzs("500")}>
                <Text style={[styles.chipText, amountKzs === "500" && styles.activeChipText]}>500 Kz</Text>
              </TouchableOpacity>
              <TouchableOpacity style={[styles.priceChip, amountKzs === "700" && styles.activeChip]} onPress={() => setAmountKzs("700")}>
                <Text style={[styles.chipText, amountKzs === "700" && styles.activeChipText]}>700 Kz (Longa)</Text>
              </TouchableOpacity>
            </View>

            <TextInput
              style={[styles.input, { marginTop: 10 }]}
              keyboardType="number-pad"
              value={amountKzs}
              onChangeText={setAmountKzs}
            />

            <Text style={styles.label}>Método de Pagamento:</Text>
            <View style={styles.methodRow}>
              <TouchableOpacity
                style={[styles.methodBtn, method === "dinheiro" && styles.activeMethodBtn]}
                onPress={() => setMethod("dinheiro")}
              >
                <Text style={styles.methodIcon}>💵</Text>
                <Text style={[styles.methodText, method === "dinheiro" && styles.activeMethodText]}>Dinheiro Físico</Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={[styles.methodBtn, method === "express" && styles.activeMethodBtn]}
                onPress={() => setMethod("express")}
              >
                <Text style={styles.methodIcon}>📱</Text>
                <Text style={[styles.methodText, method === "express" && styles.activeMethodText]}>Multicaixa Express</Text>
              </TouchableOpacity>
            </View>

            {method === "express" ? (
              <TouchableOpacity style={styles.expressBtn} onPress={handleOpenExpressQr}>
                <Text style={styles.expressBtnText}>📲 Gerar QR Code Express (Simulação)</Text>
              </TouchableOpacity>
            ) : (
              <TouchableOpacity style={styles.submitBtn} onPress={() => handleProcessPayment()} disabled={loading}>
                <Text style={styles.submitBtnText}>✅ Confirmar Pagamento em Dinheiro</Text>
              </TouchableOpacity>
            )}
          </View>
        </ScrollView>
      </View>

      {/* MODAL SIMULAÇÃO MULTICAIXA EXPRESS */}
      <ExpressQrModal
        visible={qrModalVisible}
        amountKzs={parseInt(amountKzs, 10) || 300}
        passengerName={passengerName || "Passageiro"}
        onClose={() => setQrModalVisible(false)}
        onConfirmPayment={(ref) => handleProcessPayment(ref)}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: "#F8FAFC" },
  container: { padding: 16 },
  card: { backgroundColor: "#FFF", borderRadius: 16, padding: 18, borderWidth: 1, borderColor: "#E2E8F0" },
  cardTitle: { fontSize: 16, fontWeight: "800", color: "#1E293B", marginBottom: 14 },
  label: { fontSize: 12, fontWeight: "700", color: "#334155", marginTop: 10, marginBottom: 4 },
  input: { backgroundColor: "#F8FAFC", borderWidth: 1, borderColor: "#CBD5E1", borderRadius: 10, paddingHorizontal: 12, paddingVertical: 10, fontSize: 14 },
  priceRow: { flexDirection: "row", gap: 8, marginTop: 4 },
  priceChip: { flex: 1, paddingVertical: 8, backgroundColor: "#F1F5F9", borderRadius: 8, alignItems: "center", borderWidth: 1, borderColor: "#CBD5E1" },
  activeChip: { backgroundColor: "#EFF6FF", borderColor: COLORS.primary },
  chipText: { fontSize: 11, fontWeight: "700", color: "#475569" },
  activeChipText: { color: COLORS.primary },
  methodRow: { flexDirection: "row", gap: 10, marginTop: 6, marginBottom: 16 },
  methodBtn: { flex: 1, backgroundColor: "#F8FAFC", borderWidth: 1.5, borderColor: "#E2E8F0", padding: 12, borderRadius: 10, alignItems: "center" },
  activeMethodBtn: { backgroundColor: "#F0FDF4", borderColor: "#16A34A" },
  methodIcon: { fontSize: 24, marginBottom: 4 },
  methodText: { fontSize: 12, fontWeight: "700", color: "#64748B" },
  activeMethodText: { color: "#15803D" },
  submitBtn: { backgroundColor: "#16A34A", paddingVertical: 14, borderRadius: 10, alignItems: "center", marginTop: 10 },
  submitBtnText: { color: "#FFF", fontSize: 14, fontWeight: "800" },
  expressBtn: { backgroundColor: COLORS.primary, paddingVertical: 14, borderRadius: 10, alignItems: "center", marginTop: 10 },
  expressBtnText: { color: "#FFF", fontSize: 14, fontWeight: "800" },
});
