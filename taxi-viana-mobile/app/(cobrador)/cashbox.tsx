import React, { useEffect, useState } from "react";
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
import { fetchConductorCashbox, toDateSafe } from "../../services/firestore";
import { collection, addDoc, doc, setDoc, serverTimestamp, onSnapshot, query, where } from "firebase/firestore";
import { db } from "../../services/firebase";

export default function ConductorCashboxScreen() {
  const { user } = useAuth();
  const [cashboxData, setCashboxData] = useState<any>({ totalKzs: 0, totalViagens: 0 });
  const [expenseDesc, setExpenseDesc] = useState("");
  const [expenseAmount, setExpenseAmount] = useState("");
  const [expenses, setExpenses] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (user?.uid) {
      fetchConductorCashbox(user.uid).then(setCashboxData);
    }
  }, [user?.uid]);

  // As despesas passam a ser lidas de volta e abatidas ao saldo do turno
  // (antes eram gravadas mas nunca apareciam no balanço).
  useEffect(() => {
    if (!user?.uid) return;

    const q = query(collection(db, "cashbox_expenses"), where("conductorId", "==", user.uid));
    const unsubscribe = onSnapshot(
      q,
      (snapshot) => {
        const todayStr = new Date().toISOString().split("T")[0];
        const list = snapshot.docs
          .map((d) => ({ id: d.id, ...(d.data() as any) }))
          .filter((e) => {
            const date = toDateSafe(e.timestamp);
            return !date || date.toISOString().split("T")[0] === todayStr;
          })
          .sort(
            (a, b) =>
              (toDateSafe(b.timestamp)?.getTime() || 0) - (toDateSafe(a.timestamp)?.getTime() || 0)
          );
        setExpenses(list);
      },
      (err) => console.warn("Aviso ao escutar despesas de caixa:", err)
    );

    return () => unsubscribe();
  }, [user?.uid]);

  const totalExpenses = expenses.reduce((sum, e) => sum + Number(e.valorKzs || 0), 0);
  const netBalance = Number(cashboxData.totalKzs || 0) - totalExpenses;

  const handleAddExpense = async () => {
    if (!user?.uid) return;

    const val = parseInt(expenseAmount, 10) || 0;
    if (val <= 0) {
      Alert.alert("Valor inválido", "Introduz um valor de despesa maior que zero.");
      return;
    }

    setLoading(true);
    try {
      await addDoc(collection(db, "cashbox_expenses"), {
        conductorId: user.uid,
        conductorNome: user.nome || "Cobrador",
        descricao: expenseDesc || "Despesa de Combustível/Operação",
        valorKzs: val,
        timestamp: serverTimestamp(),
      });

      Alert.alert("✅ Despesa Registada", `Registo de ${val} Kzs adicionado ao relatório.`);
      setExpenseDesc("");
      setExpenseAmount("");
    } catch (err: any) {
      Alert.alert("Erro", err?.message || "Falha ao registar despesa.");
    } finally {
      setLoading(false);
    }
  };

  const handleCloseShift = async () => {
    Alert.alert(
      "🔒 Fechar Turno de Caixa",
      `Deseja encerrar o caixa do dia?

Arrecadado: ${cashboxData.totalKzs} Kzs
Despesas: ${totalExpenses} Kzs
Saldo líquido: ${netBalance} Kzs (${cashboxData.totalViagens} viagens)`,
      [
        { text: "Cancelar", style: "cancel" },
        {
          text: "Confirmar Fecho do Turno",
          style: "destructive",
          onPress: async () => {
            if (!user?.uid) return;
            try {
              const todayStr = new Date().toISOString().split("T")[0];
              await setDoc(doc(db, "cashbox", `${user.uid}_${todayStr}`), {
                conductorId: user.uid,
                conductorNome: user.nome || "Cobrador",
                totalKzs: cashboxData.totalKzs,
                totalViagens: cashboxData.totalViagens,
                totalDespesas: totalExpenses,
                saldoLiquido: netBalance,
                status: "fechado",
                closedAt: serverTimestamp(),
              }, { merge: true });

              Alert.alert("✅ Turno Encerrado", "O balanço de caixa foi enviado para a Gestão de Viana.");
            } catch (err: any) {
              Alert.alert("Erro ao fechar turno", err?.message || "Tente novamente.");
            }
          },
        },
      ]
    );
  };

  return (
    <SafeAreaView style={styles.safe}>
      <View style={{ flex: 1 }}>
        <PassengerHeaderNav title="Caixa Diária do Turno" subtitle="Balanço Contábil & Fecho de Caixa" showBack />

        <ScrollView contentContainerStyle={styles.container}>
          {/* CARTÃO RESUMO */}
          <View style={styles.card}>
            <Text style={styles.cardTitle}>💼 Balanço de Caixa do Turno</Text>

            <View style={styles.balanceGrid}>
              <View style={styles.balanceBox}>
                <Text style={styles.balanceLabel}>Total Arrecadado:</Text>
                <Text style={styles.balanceValue}>{cashboxData.totalKzs} Kzs</Text>
              </View>
              <View style={styles.balanceBox}>
                <Text style={styles.balanceLabel}>Viagens Cobradas:</Text>
                <Text style={[styles.balanceValue, { color: COLORS.primary }]}>{cashboxData.totalViagens}</Text>
              </View>
            </View>

            <View style={styles.balanceGrid}>
              <View style={styles.balanceBox}>
                <Text style={styles.balanceLabel}>Despesas do Turno:</Text>
                <Text style={[styles.balanceValue, { color: COLORS.danger }]}>- {totalExpenses} Kzs</Text>
              </View>
              <View style={styles.balanceBox}>
                <Text style={styles.balanceLabel}>Saldo Líquido:</Text>
                <Text style={[styles.balanceValue, { color: netBalance >= 0 ? COLORS.success : COLORS.danger }]}>
                  {netBalance} Kzs
                </Text>
              </View>
            </View>
          </View>

          {/* SAÍDAS / DESPESAS */}
          <View style={styles.card}>
            <Text style={styles.cardTitle}>⛽ Registo de Saídas & Despesas (Combustível / Portagem)</Text>

            <Text style={styles.label}>Descrição da Despesa:</Text>
            <TextInput
              style={styles.input}
              placeholder="Ex: Abastecimento de Combustível no Km 25"
              value={expenseDesc}
              onChangeText={setExpenseDesc}
            />

            <Text style={styles.label}>Valor (Kzs):</Text>
            <TextInput
              style={styles.input}
              placeholder="Ex: 2000"
              keyboardType="number-pad"
              value={expenseAmount}
              onChangeText={setExpenseAmount}
            />

            <TouchableOpacity style={[styles.addBtn, loading && { opacity: 0.6 }]} onPress={handleAddExpense} disabled={loading}>
              <Text style={styles.addBtnText}>+ Registar Saída de Caixa</Text>
            </TouchableOpacity>

            {expenses.length > 0 ? (
              <View style={{ marginTop: 16, gap: 8 }}>
                {expenses.map((item) => (
                  <View key={item.id} style={styles.expenseRow}>
                    <Text style={styles.expenseDesc} numberOfLines={1}>
                      {item.descricao || "Despesa"}
                    </Text>
                    <Text style={styles.expenseVal}>- {item.valorKzs} Kzs</Text>
                  </View>
                ))}
              </View>
            ) : null}
          </View>

          {/* FECHO DO TURNO */}
          <TouchableOpacity style={styles.closeShiftBtn} onPress={handleCloseShift}>
            <Text style={styles.closeShiftBtnText}>🔒 Encerrar & Enviar Fecho de Caixa do Turno</Text>
          </TouchableOpacity>
        </ScrollView>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: "#F8FAFC" },
  container: { padding: 16 },
  card: { backgroundColor: "#FFF", borderRadius: 16, padding: 18, marginBottom: 14, borderWidth: 1, borderColor: "#E2E8F0" },
  cardTitle: { fontSize: 15, fontWeight: "800", color: "#1E293B", marginBottom: 12 },
  balanceGrid: { flexDirection: "row", justifyContent: "space-between", backgroundColor: "#F1F5F9", padding: 14, borderRadius: 12 },
  balanceBox: { flex: 1, alignItems: "center" },
  balanceLabel: { fontSize: 12, color: "#64748B", fontWeight: "700" },
  balanceValue: { fontSize: 22, fontWeight: "900", color: "#16A34A", marginTop: 2 },
  label: { fontSize: 12, fontWeight: "700", color: "#334155", marginTop: 8, marginBottom: 4 },
  input: { backgroundColor: "#F8FAFC", borderWidth: 1, borderColor: "#CBD5E1", borderRadius: 10, paddingHorizontal: 12, paddingVertical: 10, fontSize: 14, marginBottom: 6 },
  addBtn: { backgroundColor: COLORS.primary, paddingVertical: 12, borderRadius: 10, alignItems: "center", marginTop: 10 },
  addBtnText: { color: "#FFF", fontSize: 13, fontWeight: "800" },
  closeShiftBtn: { backgroundColor: "#DC2626", paddingVertical: 16, borderRadius: 12, alignItems: "center", marginTop: 10 },
  closeShiftBtnText: { color: "#FFF", fontSize: 14, fontWeight: "900" },
  expenseRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    backgroundColor: "#F8FAFC",
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderWidth: 1,
    borderColor: "#E2E8F0",
  },
  expenseDesc: { flex: 1, fontSize: 12, color: "#334155", fontWeight: "600", paddingRight: 10 },
  expenseVal: { fontSize: 12, fontWeight: "800", color: COLORS.danger },
});
