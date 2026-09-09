import React, { useCallback, useEffect, useState } from "react";
import {
  View,
  Text,
  StyleSheet,
  SafeAreaView,
  ScrollView,
  TouchableOpacity,
  Alert,
  Modal,
  ActivityIndicator,
} from "react-native";
import { COLORS } from "../../utils/constants";
import { PassengerHeaderNav } from "../../components/ui/PassengerHeaderNav";
import {
  createAssignment,
  fetchAssignments,
  fetchUsers,
  fetchVehicles,
  fetchFixedRoutes,
  assignDriverToVehicle,
  assignConductorToVehicle,
  AppUserProfile,
} from "../../services/firestore";
import { Vehicle } from "../../types/vehicle.types";
import { FixedRoute } from "../../types/route.types";

export default function AssignmentsScreen() {
  const [assignments, setAssignments] = useState<any[]>([]);
  const [drivers, setDrivers] = useState<AppUserProfile[]>([]);
  const [conductors, setConductors] = useState<AppUserProfile[]>([]);
  const [vehicles, setVehicles] = useState<Vehicle[]>([]);
  const [routes, setRoutes] = useState<FixedRoute[]>([]);

  const [modalVisible, setModalVisible] = useState(false);
  const [selectedDriver, setSelectedDriver] = useState<AppUserProfile | null>(null);
  const [selectedConductor, setSelectedConductor] = useState<AppUserProfile | null>(null);
  const [selectedVehicle, setSelectedVehicle] = useState<Vehicle | null>(null);
  const [selectedRoute, setSelectedRoute] = useState<FixedRoute | null>(null);

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const loadData = useCallback(async () => {
    try {
      // As escalas passam a ser criadas a partir dos utilizadores, viaturas e
      // rotas REAIS do sistema (antes eram gerados ids fictícios drv_/cob_).
      const [assignmentsData, users, vehiclesData, routesData] = await Promise.all([
        fetchAssignments(),
        fetchUsers(),
        fetchVehicles(),
        fetchFixedRoutes(),
      ]);

      setAssignments(assignmentsData);
      setDrivers(users.filter((u) => u.tipo === "motorista" && u.status !== "inativo"));
      setConductors(users.filter((u) => u.tipo === "cobrador" && u.status !== "inativo"));
      setVehicles(vehiclesData);
      setRoutes(routesData);
    } catch (err) {
      console.warn("Aviso ao carregar dados das atribuições:", err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleOpenModal = () => {
    setSelectedDriver(null);
    setSelectedConductor(null);
    setSelectedVehicle(null);
    setSelectedRoute(null);
    setModalVisible(true);
  };

  const handleCreateAssignment = async () => {
    if (!selectedDriver || !selectedVehicle) {
      Alert.alert("Campos obrigatórios", "Seleciona pelo menos o motorista e a viatura da escala.");
      return;
    }

    setSaving(true);
    try {
      await createAssignment({
        driverId: selectedDriver.uid,
        driverNome: selectedDriver.nome || selectedDriver.email || "Motorista",
        conductorId: selectedConductor?.uid || null,
        conductorNome: selectedConductor?.nome || selectedConductor?.email || null,
        vehicleId: selectedVehicle.id,
        vehicleMatricula: selectedVehicle.matricula,
        routeId: selectedRoute?.id || null,
        routeName: selectedRoute ? `${selectedRoute.origem} ⇄ ${selectedRoute.destino}` : null,
        tipoServico: "linha_regular",
        prioridade: "normal",
      });

      // A escala fica refletida na própria viatura, para que os painéis do
      // motorista e do cobrador encontrem a tripulação em tempo real.
      await assignDriverToVehicle(selectedVehicle.id, selectedDriver.uid, selectedVehicle.motoristaId);
      if (selectedConductor) {
        await assignConductorToVehicle(
          selectedVehicle.id,
          selectedConductor.uid,
          selectedConductor.nome || selectedConductor.email
        );
      }

      Alert.alert("✅ Atribuição Criada!", "Escala operacional agendada e viatura atualizada.");
      setModalVisible(false);
      loadData();
    } catch (err: any) {
      Alert.alert("Erro", err?.message || "Falha ao criar atribuição.");
    } finally {
      setSaving(false);
    }
  };

  const renderPicker = <T,>(
    label: string,
    items: T[],
    getKey: (item: T) => string,
    getLabel: (item: T) => string,
    selected: T | null,
    onSelect: (item: T) => void,
    emptyText: string
  ) => (
    <View style={{ marginBottom: 14 }}>
      <Text style={styles.label}>{label}</Text>
      {items.length === 0 ? (
        <Text style={styles.emptyPicker}>{emptyText}</Text>
      ) : (
        <View style={styles.chipWrap}>
          {items.map((item) => {
            const active = selected !== null && getKey(selected) === getKey(item);
            return (
              <TouchableOpacity
                key={getKey(item)}
                style={[styles.chip, active && styles.chipActive]}
                onPress={() => onSelect(item)}
              >
                <Text style={[styles.chipText, active && styles.chipTextActive]}>{getLabel(item)}</Text>
              </TouchableOpacity>
            );
          })}
        </View>
      )}
    </View>
  );

  return (
    <SafeAreaView style={styles.safe}>
      <View style={{ flex: 1 }}>
        <PassengerHeaderNav
          title="Atribuições Operacionais"
          subtitle="Planeamento de Escalas de Motoristas e Cobradores"
          showBack
        />

        {loading ? (
          <View style={styles.centered}>
            <ActivityIndicator size="large" color={COLORS.primary} />
          </View>
        ) : (
          <ScrollView contentContainerStyle={styles.container}>
            <TouchableOpacity style={styles.newBtn} onPress={handleOpenModal}>
              <Text style={styles.newBtnText}>+ Nova Atribuição Operacional</Text>
            </TouchableOpacity>

            <Text style={styles.sectionTitle}>
              Escalas Planeadas no Dia Operacional ({assignments.length})
            </Text>

            {assignments.length === 0 ? (
              <View style={styles.card}>
                <Text style={styles.emptyText}>
                  Ainda não existem escalas para o dia operacional de hoje. Cria a primeira atribuição
                  para associar um motorista, um cobrador e uma viatura a uma rota.
                </Text>
              </View>
            ) : (
              assignments.map((item) => (
                <View key={item.id} style={styles.card}>
                  <Text style={styles.cardRoute}>📍 Rota: {item.routeName || "Sem rota definida"}</Text>
                  <Text style={styles.cardMember}>👨‍✈️ Motorista: {item.driverNome || "—"}</Text>
                  <Text style={styles.cardMember}>🎟️ Cobrador: {item.conductorNome || "Sem cobrador"}</Text>
                  <Text style={styles.cardVehicle}>🚖 Viatura: {item.vehicleMatricula || "—"}</Text>
                  <View style={styles.activeBadge}>
                    <Text style={styles.activeText}>STATUS: {item.status}</Text>
                  </View>
                </View>
              ))
            )}
          </ScrollView>
        )}
      </View>

      {/* MODAL CRIAR ATRIBUIÇÃO */}
      <Modal visible={modalVisible} transparent animationType="slide">
        <View style={styles.modalOverlay}>
          <View style={styles.modalBox}>
            <Text style={styles.modalTitle}>📋 Criar Nova Atribuição Operacional</Text>

            <ScrollView style={{ maxHeight: 420 }}>
              {renderPicker(
                "Motorista",
                drivers,
                (d) => d.uid,
                (d) => `🚘 ${d.nome || d.email}`,
                selectedDriver,
                setSelectedDriver,
                "Nenhum motorista ativo registado."
              )}

              {renderPicker(
                "Cobrador (opcional)",
                conductors,
                (c) => c.uid,
                (c) => `🎟️ ${c.nome || c.email}`,
                selectedConductor,
                setSelectedConductor,
                "Nenhum cobrador ativo registado."
              )}

              {renderPicker(
                "Viatura",
                vehicles,
                (v) => v.id,
                (v) => `${v.matricula} • ${v.modelo}`,
                selectedVehicle,
                setSelectedVehicle,
                "Nenhuma viatura registada na frota."
              )}

              {renderPicker(
                "Rota de Serviço (opcional)",
                routes,
                (r) => r.id,
                (r) => `${r.origem} ⇄ ${r.destino}`,
                selectedRoute,
                setSelectedRoute,
                "Nenhuma rota fixa registada."
              )}
            </ScrollView>

            <TouchableOpacity
              style={[styles.saveBtn, saving && { opacity: 0.6 }]}
              onPress={handleCreateAssignment}
              disabled={saving}
            >
              {saving ? (
                <ActivityIndicator color="#FFF" />
              ) : (
                <Text style={styles.saveBtnText}>✅ Confirmar & Agendar Escala</Text>
              )}
            </TouchableOpacity>

            <TouchableOpacity style={styles.cancelBtn} onPress={() => setModalVisible(false)}>
              <Text style={styles.cancelBtnText}>Cancelar</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: "#F8FAFC" },
  centered: { flex: 1, alignItems: "center", justifyContent: "center" },
  container: { padding: 16, gap: 12 },
  newBtn: {
    backgroundColor: COLORS.primary,
    paddingVertical: 14,
    borderRadius: 12,
    alignItems: "center",
  },
  newBtnText: { color: "#FFFFFF", fontWeight: "800", fontSize: 14 },
  sectionTitle: { fontSize: 14, fontWeight: "800", color: "#0F172A", marginTop: 8 },
  card: {
    backgroundColor: "#FFFFFF",
    borderRadius: 14,
    padding: 16,
    borderWidth: 1,
    borderColor: "#E2E8F0",
    gap: 4,
  },
  cardRoute: { fontSize: 14, fontWeight: "800", color: "#0F172A" },
  cardMember: { fontSize: 13, color: "#334155" },
  cardVehicle: { fontSize: 13, color: "#334155" },
  activeBadge: {
    alignSelf: "flex-start",
    marginTop: 8,
    backgroundColor: COLORS.successBg,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 8,
  },
  activeText: { fontSize: 10, fontWeight: "800", color: COLORS.success },
  emptyText: { fontSize: 13, color: "#64748B", lineHeight: 20 },
  modalOverlay: { flex: 1, backgroundColor: "rgba(15,23,42,0.6)", justifyContent: "center", padding: 18 },
  modalBox: { backgroundColor: "#FFFFFF", borderRadius: 20, padding: 20 },
  modalTitle: { fontSize: 16, fontWeight: "800", color: "#0F172A", marginBottom: 14 },
  label: { fontSize: 12, fontWeight: "800", color: "#475569", marginBottom: 6 },
  chipWrap: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  chip: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 10,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  chipActive: { backgroundColor: COLORS.primary, borderColor: COLORS.primary },
  chipText: { fontSize: 12, fontWeight: "700", color: COLORS.textPrimary },
  chipTextActive: { color: "#FFFFFF" },
  emptyPicker: { fontSize: 12, color: "#94A3B8", fontStyle: "italic" },
  saveBtn: {
    marginTop: 16,
    backgroundColor: COLORS.success,
    paddingVertical: 14,
    borderRadius: 12,
    alignItems: "center",
  },
  saveBtnText: { color: "#FFFFFF", fontWeight: "800", fontSize: 14 },
  cancelBtn: { marginTop: 10, paddingVertical: 12, alignItems: "center" },
  cancelBtnText: { color: "#64748B", fontWeight: "700", fontSize: 13 },
});
