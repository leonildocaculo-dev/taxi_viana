import React, { useEffect, useState } from "react";
import {
  View,
  Text,
  StyleSheet,
  SafeAreaView,
  ScrollView,
  RefreshControl,
} from "react-native";
import { COLORS } from "../../utils/constants";
import { PassengerHeaderNav } from "../../components/ui/PassengerHeaderNav";
import { getOrCreateActiveServiceDay } from "../../services/firestore";
import { doc, onSnapshot } from "firebase/firestore";
import { db } from "../../services/firebase";

export default function ServiceDaysScreen() {
  const [serviceDay, setServiceDay] = useState<any>(null);
  const [refreshing, setRefreshing] = useState(false);

  const loadServiceDay = async () => {
    const sdId = await getOrCreateActiveServiceDay();
    const unsubscribe = onSnapshot(doc(db, "service_days", sdId), (snap) => {
      if (snap.exists()) {
        setServiceDay({ id: snap.id, ...snap.data() });
      }
    });
    return unsubscribe;
  };

  useEffect(() => {
    let unsubs: any = null;
    loadServiceDay().then((u) => {
      unsubs = u;
    });
    return () => {
      if (unsubs) unsubs();
    };
  }, []);

  const onRefresh = async () => {
    setRefreshing(true);
    await getOrCreateActiveServiceDay();
    setRefreshing(false);
  };

  return (
    <SafeAreaView style={styles.safe}>
      <View style={{ flex: 1 }}>
        <PassengerHeaderNav title="Dia Operacional 24/7" subtitle="Consolidação Global da Operação de Viana" showBack />

        <ScrollView
          contentContainerStyle={styles.container}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} colors={[COLORS.primary]} />}
        >
          {/* CARTÃO STATUS OPERACIONAL */}
          <View style={styles.statusCard}>
            <View style={styles.statusHeader}>
              <Text style={styles.dateText}>📅 Data Comercial: {serviceDay?.businessDate || "Hoje"}</Text>
              <View style={styles.runningBadge}>
                <Text style={styles.runningText}>OPERAÇÃO 24/7 {serviceDay?.status || "RUNNING"}</Text>
              </View>
            </View>
            <Text style={styles.companyText}>🏢 Organização: Táxi Viana Lda. (company_viana)</Text>
          </View>

          {/* METRICAS CONSOLIDADAS DO SERVICE DAY */}
          <Text style={styles.sectionTitle}>📊 Agregados Consolidados em Tempo Real</Text>
          <View style={styles.kpiGrid}>
            <View style={styles.kpiCard}>
              <Text style={styles.kpiIcon}>💰</Text>
              <Text style={styles.kpiVal}>{serviceDay?.totalRevenue || 0} Kz</Text>
              <Text style={styles.kpiLabel}>Receita Bruta Diária</Text>
            </View>

            <View style={styles.kpiCard}>
              <Text style={styles.kpiIcon}>👥</Text>
              <Text style={styles.kpiVal}>{serviceDay?.totalPassengers || 0}</Text>
              <Text style={styles.kpiLabel}>Passageiros Transportados</Text>
            </View>

            <View style={styles.kpiCard}>
              <Text style={styles.kpiIcon}>🚖</Text>
              <Text style={styles.kpiVal}>{serviceDay?.completedTrips || 0}</Text>
              <Text style={styles.kpiLabel}>Viagens Concluídas</Text>
            </View>

            <View style={styles.kpiCard}>
              <Text style={styles.kpiIcon}>⚡</Text>
              <Text style={styles.kpiVal}>{serviceDay?.activeShifts || 2}</Text>
              <Text style={styles.kpiLabel}>Turnos em Execução</Text>
            </View>
          </View>

          {/* HISTÓRICO DE AUDITORIA E EVENTOS */}
          <View style={styles.infoBox}>
            <Text style={styles.infoTitle}>💡 Garantia Arquitetural DDD 24/7:</Text>
            <Text style={styles.infoText}>• O Service Day mantém a consolidação diária ininterrupta durante 24 horas.</Text>
            <Text style={styles.infoText}>• Todas as viagens, cobranças e troços estão estritamente vinculados ao ID do Dia Operacional ({serviceDay?.id || "sd_active"}).</Text>
          </View>
        </ScrollView>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: "#F8FAFC" },
  container: { padding: 16 },
  statusCard: { backgroundColor: "#FFF", borderRadius: 16, padding: 18, marginBottom: 16, borderWidth: 1, borderColor: "#E2E8F0" },
  statusHeader: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: 8 },
  dateText: { fontSize: 15, fontWeight: "800", color: "#1E293B" },
  runningBadge: { backgroundColor: "#F0FDF4", paddingHorizontal: 10, paddingVertical: 4, borderRadius: 8, borderWidth: 1, borderColor: "#86EFAC" },
  runningText: { color: "#166534", fontSize: 11, fontWeight: "800" },
  companyText: { fontSize: 13, color: "#64748B", fontWeight: "600" },
  sectionTitle: { fontSize: 16, fontWeight: "800", color: "#0F172A", marginBottom: 12 },
  kpiGrid: { flexDirection: "row", flexWrap: "wrap", gap: 10, justifyContent: "space-between", marginBottom: 16 },
  kpiCard: { width: "48%", backgroundColor: "#FFF", padding: 16, borderRadius: 14, borderWidth: 1, borderColor: "#E2E8F0", alignItems: "center" },
  kpiIcon: { fontSize: 28, marginBottom: 6 },
  kpiVal: { fontSize: 18, fontWeight: "900", color: COLORS.primary },
  kpiLabel: { fontSize: 11, fontWeight: "700", color: "#64748B", marginTop: 2, textAlign: "center" },
  infoBox: { backgroundColor: "#EFF6FF", borderRadius: 14, padding: 16, borderWidth: 1, borderColor: "#BFDBFE" },
  infoTitle: { fontSize: 13, fontWeight: "800", color: COLORS.primary, marginBottom: 6 },
  infoText: { fontSize: 12, color: "#334155", marginBottom: 4, lineHeight: 16 },
});
