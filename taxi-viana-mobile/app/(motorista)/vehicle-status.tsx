import React, { useCallback, useEffect, useState } from "react";
import {
  View,
  Text,
  StyleSheet,
  SafeAreaView,
  ScrollView,
  TouchableOpacity,
  Alert,
  Switch,
  ActivityIndicator,
} from "react-native";
import { addDoc, collection, doc, getDoc, getDocs, query, serverTimestamp, where } from "firebase/firestore";
import { db } from "../../services/firebase";
import { useAuth } from "../../context/AuthContext";
import { COLORS } from "../../utils/constants";
import { PassengerHeaderNav } from "../../components/ui/PassengerHeaderNav";

const CHECKLIST = [
  { key: "travoes", label: "Freios e Sistema de Travagem" },
  { key: "pneus", label: "Pneus & Pressão de Ar" },
  { key: "luzes", label: "Faróis & Piscas" },
  { key: "combustivel", label: "Nível de Combustível OK" },
] as const;

type ChecklistKey = (typeof CHECKLIST)[number]["key"];

export default function DriverVehicleStatusScreen() {
  const { user } = useAuth();
  const [vehicle, setVehicle] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [checks, setChecks] = useState<Record<ChecklistKey, boolean>>({
    travoes: true,
    pneus: true,
    luzes: true,
    combustivel: true,
  });

  const loadVehicle = useCallback(async () => {
    try {
      if (user?.veiculoId) {
        const snap = await getDoc(doc(db, "vehicles", user.veiculoId));
        if (snap.exists()) {
          setVehicle({ id: snap.id, ...snap.data() });
          return;
        }
      }

      if (user?.uid) {
        const snap = await getDocs(
          query(collection(db, "vehicles"), where("motoristaId", "==", user.uid))
        );
        if (!snap.empty) {
          setVehicle({ id: snap.docs[0].id, ...snap.docs[0].data() });
        }
      }
    } catch (err) {
      console.warn("Aviso ao carregar a viatura:", err);
    } finally {
      setLoading(false);
    }
  }, [user?.uid, user?.veiculoId]);

  useEffect(() => {
    loadVehicle();
  }, [loadVehicle]);

  const toggle = (key: ChecklistKey) => setChecks((prev) => ({ ...prev, [key]: !prev[key] }));

  const handleSaveInspection = async () => {
    if (!user?.uid) return;

    if (!vehicle) {
      Alert.alert(
        "Sem viatura atribuída",
        "Só é possível registar a inspeção depois de o Gestor te atribuir uma viatura."
      );
      return;
    }

    const falhas = CHECKLIST.filter((item) => !checks[item.key]).map((item) => item.label);

    setSaving(true);
    try {
      // A inspeção passa a ficar registada no Firestore (antes o botão apenas
      // mostrava um alerta e nada era guardado).
      await addDoc(collection(db, "vehicle_inspections"), {
        vehicleId: vehicle.id,
        vehicleMatricula: vehicle.matricula || null,
        driverId: user.uid,
        driverNome: user.nome || user.email || "Motorista",
        checklist: checks,
        conforme: falhas.length === 0,
        falhas,
        createdAt: serverTimestamp(),
      });

      // Qualquer não conformidade gera automaticamente uma ocorrência para o Gestor.
      if (falhas.length > 0) {
        const { saveOccurrence } = await import("../../services/firestore");
        await saveOccurrence(
          { uid: user.uid, nome: user.nome, email: user.email, telefone: user.telefone, tipo: "motorista", veiculoId: vehicle.id },
          {
            tipo: "normal",
            descricao: `Inspeção diária com não conformidades na viatura ${vehicle.matricula || vehicle.id}: ${falhas.join(", ")}.`,
          }
        );
      }

      Alert.alert(
        falhas.length === 0 ? "✅ Inspeção Conforme" : "⚠️ Inspeção Registada",
        falhas.length === 0
          ? "Registo diário de conformidade submetido com sucesso."
          : `Registada com ${falhas.length} não conformidade(s). O Gestor foi notificado.`
      );
    } catch (err: any) {
      Alert.alert("Erro", err?.message || "Não foi possível guardar a inspeção.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <SafeAreaView style={styles.safe}>
      <View style={{ flex: 1 }}>
        <PassengerHeaderNav
          title="Estado & Inspeção da Viatura"
          subtitle={vehicle ? `${vehicle.modelo || "Viatura"} • ${vehicle.matricula || "—"}` : "Sem viatura atribuída"}
          showBack
        />

        {loading ? (
          <View style={styles.centered}>
            <ActivityIndicator size="large" color={COLORS.primary} />
          </View>
        ) : (
          <ScrollView contentContainerStyle={styles.container}>
            <View style={styles.card}>
              <Text style={styles.cardTitle}>🚖 Informação da Viatura</Text>

              {vehicle ? (
                <>
                  <View style={styles.infoRow}>
                    <Text style={styles.infoLabel}>Modelo:</Text>
                    <Text style={styles.infoVal}>{vehicle.modelo || "—"}</Text>
                  </View>
                  <View style={styles.infoRow}>
                    <Text style={styles.infoLabel}>Matrícula:</Text>
                    <Text style={styles.infoVal}>{vehicle.matricula || "—"}</Text>
                  </View>
                  <View style={styles.infoRow}>
                    <Text style={styles.infoLabel}>Capacidade Regulada:</Text>
                    <Text style={styles.infoVal}>{vehicle.capacidade || 15} Lugares</Text>
                  </View>
                  <View style={styles.infoRow}>
                    <Text style={styles.infoLabel}>Cobrador Atribuído:</Text>
                    <Text style={styles.infoVal}>{vehicle.cobradorNome || "Sem cobrador"}</Text>
                  </View>
                  <View style={styles.infoRow}>
                    <Text style={styles.infoLabel}>Estado:</Text>
                    <Text style={styles.infoVal}>{vehicle.status || "ativo"}</Text>
                  </View>
                </>
              ) : (
                <Text style={styles.emptyText}>
                  ⚠️ Ainda não tens viatura atribuída. Pede ao Gestor da frota para associar a tua viatura.
                </Text>
              )}
            </View>

            <View style={styles.card}>
              <Text style={styles.cardTitle}>📋 Checklist Diário de Segurança</Text>

              {CHECKLIST.map((item) => (
                <View key={item.key} style={styles.checkRow}>
                  <Text style={styles.checkText}>{item.label}</Text>
                  <Switch
                    value={checks[item.key]}
                    onValueChange={() => toggle(item.key)}
                    trackColor={{ false: "#CBD5E1", true: "#86EFAC" }}
                    thumbColor={checks[item.key] ? "#16A34A" : "#94A3B8"}
                  />
                </View>
              ))}

              <TouchableOpacity
                style={[styles.saveBtn, (saving || !vehicle) && { opacity: 0.6 }]}
                onPress={handleSaveInspection}
                disabled={saving || !vehicle}
              >
                {saving ? (
                  <ActivityIndicator color="#FFF" />
                ) : (
                  <Text style={styles.saveBtnText}>✅ Submeter Inspeção Diária</Text>
                )}
              </TouchableOpacity>
            </View>
          </ScrollView>
        )}
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: "#F8FAFC" },
  centered: { flex: 1, alignItems: "center", justifyContent: "center" },
  container: { padding: 16, gap: 16 },
  card: {
    backgroundColor: "#FFFFFF",
    borderRadius: 16,
    padding: 18,
    borderWidth: 1,
    borderColor: "#E2E8F0",
  },
  cardTitle: { fontSize: 15, fontWeight: "800", color: "#0F172A", marginBottom: 14 },
  infoRow: { flexDirection: "row", justifyContent: "space-between", marginBottom: 8 },
  infoLabel: { fontSize: 13, color: "#64748B", fontWeight: "600" },
  infoVal: { fontSize: 13, color: "#0F172A", fontWeight: "800" },
  emptyText: { fontSize: 13, color: "#B45309", lineHeight: 20 },
  checkRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: "#F1F5F9",
  },
  checkText: { fontSize: 13, color: "#334155", fontWeight: "600", flex: 1, paddingRight: 10 },
  saveBtn: {
    marginTop: 18,
    backgroundColor: COLORS.primary,
    paddingVertical: 14,
    borderRadius: 12,
    alignItems: "center",
  },
  saveBtnText: { color: "#FFFFFF", fontWeight: "800", fontSize: 14 },
});
