import { useState, useEffect } from "react";
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  SafeAreaView,
  Alert,
  ScrollView,
  Modal,
  TextInput,
  Dimensions,
} from "react-native";
import { useAuth } from "../../context/AuthContext";
import { COLORS, SHADOWS } from "../../utils/constants";
import { updateUserRoleOrStatus } from "../../services/firestore";
import { updatePassword, EmailAuthProvider, reauthenticateWithCredential } from "firebase/auth";
import { auth, db } from "../../services/firebase";
import { collection, onSnapshot } from "firebase/firestore";
import { Button } from "../../components/ui/Button";
import { SidebarNav } from "../../components/ui/SidebarNav";
import { PassengerHeaderNav } from "../../components/ui/PassengerHeaderNav";

const { width } = Dimensions.get("window");
const isLargeScreen = width >= 768;

interface RouteStat {
  routeLabel: string;
  revenue: number;
  percentage: number;
}

export default function DashboardGestor() {
  const { user, logout } = useAuth();

  // Estados dos Modais do Perfil do Gestor
  const [profileModalOpen, setProfileModalOpen] = useState(false);
  const [passwordModalOpen, setPasswordModalOpen] = useState(false);

  // Edição de Dados Pessoais
  const [nome, setNome] = useState(user?.nome || "");
  const [telefone, setTelefone] = useState(user?.telefone || "");
  const [savingProfile, setSavingProfile] = useState(false);

  // Alteração de Senha
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [savingPassword, setSavingPassword] = useState(false);

  // Métricas do Dashboard 100% Dinâmicas em Tempo Real
  const [totalUsers, setTotalUsers] = useState(0);
  const [passengerCount, setPassengerCount] = useState(0);
  const [driverCount, setDriverCount] = useState(0);
  const [cobradorCount, setCobradorCount] = useState(0);
  const [activeVehiclesCount, setActiveVehiclesCount] = useState(0);
  const [totalVehiclesCount, setTotalVehiclesCount] = useState(0);
  const [pendingReportsCount, setPendingReportsCount] = useState(0);
  const [totalRevenue, setTotalRevenue] = useState(0);
  const [topRoutes, setTopRoutes] = useState<RouteStat[]>([]);

  useEffect(() => {
    // 1. Listener em Tempo Real da Coleção 'users'
    const unsubUsers = onSnapshot(collection(db, "users"), (snapshot) => {
      const list = snapshot.docs.map((d) => d.data());
      setTotalUsers(list.length);
      setPassengerCount(list.filter((u: any) => u.tipo === "passageiro" || u.role === "passenger").length);
      setDriverCount(list.filter((u: any) => u.tipo === "motorista" || u.role === "driver").length);
      setCobradorCount(list.filter((u: any) => u.tipo === "cobrador" || u.role === "cobrador").length);
    });

    // 2. Listener em Tempo Real da Coleção 'vehicles'
    const unsubVehicles = onSnapshot(collection(db, "vehicles"), (snapshot) => {
      const list = snapshot.docs.map((d) => d.data());
      setTotalVehiclesCount(list.length);
      const active = list.filter((v: any) => v.status === "ativo" || v.disponivel === true).length;
      setActiveVehiclesCount(active);
    });

    // 3. Listener em Tempo Real da Coleção 'ocorrencias'
    const unsubReports = onSnapshot(collection(db, "ocorrencias"), (snapshot) => {
      const list = snapshot.docs.map((d) => d.data());
      setPendingReportsCount(list.filter((r: any) => r.status === "pendente").length);
    });

    // 4. Listener em Tempo Real da Coleção 'trips' para Receita e Estatísticas de Rotas Dinâmicas
    const unsubTrips = onSnapshot(collection(db, "trips"), (snapshot) => {
      let sumRevenue = 0;
      const routeMap: Record<string, { routeLabel: string; revenue: number }> = {};

      snapshot.docs.forEach((docSnap) => {
        const d = docSnap.data();
        // A receita só conta viagens efetivamente concluídas (antes somava
        // também as viagens em curso e as canceladas).
        if (String(d.status || "").toLowerCase() !== "completed") return;

        const fare = Number(d.tarifaKzs ?? d.estimatedCost ?? 0);
        sumRevenue += fare;

        const routeLabel = d.routeName || `${d.originStopName || "Origem"} ➔ ${d.destinationStopName || "Destino"}`;
        if (!routeMap[routeLabel]) {
          routeMap[routeLabel] = { routeLabel, revenue: 0 };
        }
        routeMap[routeLabel].revenue += fare;
      });

      setTotalRevenue(sumRevenue);

      const totalVal = sumRevenue > 0 ? sumRevenue : 1;
      setTopRoutes(
        Object.values(routeMap)
          .sort((a, b) => b.revenue - a.revenue)
          .map((r) => ({
            routeLabel: r.routeLabel,
            revenue: r.revenue,
            percentage: Math.round((r.revenue / totalVal) * 100),
          }))
      );
    });

    return () => {
      unsubUsers();
      unsubVehicles();
      unsubReports();
      unsubTrips();
    };
  }, []);

  const handleOpenProfileModal = () => {
    setNome(user?.nome || "");
    setTelefone(user?.telefone || "");
    setProfileModalOpen(true);
  };

  const handleSaveProfile = async () => {
    if (!user?.uid || !nome.trim()) {
      Alert.alert("Nome Obrigatório", "Por favor insere o teu nome completo.");
      return;
    }
    setSavingProfile(true);
    try {
      await updateUserRoleOrStatus(user.uid, {
        nome: nome.trim(),
        telefone: telefone.trim(),
      });
      Alert.alert("✅ Perfil Atualizado", "Os teus dados pessoais foram salvos com sucesso.");
      setProfileModalOpen(false);
    } catch (err: any) {
      console.error("Erro ao atualizar perfil:", err);
      Alert.alert("Erro", "Não foi possível guardar os dados pessoais.");
    } finally {
      setSavingProfile(false);
    }
  };

  const handleChangePassword = async () => {
    if (!currentPassword || !newPassword || !confirmPassword) {
      Alert.alert("Campos Obrigatórios", "Preenche a senha atual, a nova senha e a confirmação.");
      return;
    }

    if (newPassword.length < 6) {
      Alert.alert("Senha Curta", "A nova senha deve ter pelo menos 6 caracteres.");
      return;
    }

    if (newPassword !== confirmPassword) {
      Alert.alert("Senhas Não Coincidem", "A nova senha e a confirmação devem ser iguais.");
      return;
    }

    const firebaseUser = auth.currentUser;
    if (!firebaseUser || !firebaseUser.email) {
      Alert.alert("Sessão Inválida", "Não foi possível identificar o utilizador.");
      return;
    }

    setSavingPassword(true);
    try {
      const credential = EmailAuthProvider.credential(firebaseUser.email, currentPassword);
      await reauthenticateWithCredential(firebaseUser, credential);
      await updatePassword(firebaseUser, newPassword);

      Alert.alert("✅ Senha Alterada", "A tua senha de acesso foi atualizada com sucesso.");
      setPasswordModalOpen(false);
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
    } catch (err: any) {
      console.error("Erro ao alterar senha:", err);
      if (err.code === "auth/wrong-password" || err.code === "auth/invalid-credential") {
        Alert.alert("Senha Incorreta", "A tua senha atual não está correta.");
      } else {
        Alert.alert("Erro ao Alterar Senha", err.message || "Falha ao atualizar a senha de acesso.");
      }
    } finally {
      setSavingPassword(false);
    }
  };

  const handleLogout = () => {
    Alert.alert("Terminar sessão", "Tens a certeza que queres sair da plataforma?", [
      { text: "Cancelar", style: "cancel" },
      { text: "Sair", style: "destructive", onPress: logout },
    ]);
  };

  // Cálculo Dinâmico da Taxa de Ocupação da Frota (%)
  const fleetOccupancyRate = totalVehiclesCount > 0 ? Math.round((activeVehiclesCount / totalVehiclesCount) * 100) : 0;

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.layoutWrapper}>
        {/* SIDEBAR LATERAL UNIFICADO */}
        <SidebarNav onOpenProfile={handleOpenProfileModal} />

        {/* ÁREA PRINCIPAL DO DASHBOARD EXECUTIVO */}
        <View style={{ flex: 1 }}>
          {/* No telemovel o SidebarNav nao aparece: e este cabecalho que da
              acesso ao menu completo do Gestor. */}
          <PassengerHeaderNav title="Painel Executivo" subtitle="Visão geral da frota de Viana" />

        <ScrollView style={styles.mainContent} contentContainerStyle={{ padding: 20, gap: 20 }}>
          {/* PAINEL DE BOAS VINDAS */}
          <View style={styles.welcomeBanner}>
            <View style={{ flex: 1 }}>
              <Text style={styles.welcomeTitle}>Visão Geral da Frota de Viana</Text>
              <Text style={styles.welcomeSub}>Monitorização executiva de receitas, viaturas, rotas e utilizadores em tempo real.</Text>
            </View>
            <View style={styles.liveIndicator}>
              <View style={styles.liveDot} />
              <Text style={styles.liveText}>SISTEMA ATIVO</Text>
            </View>
          </View>

          {/* CARTÕES DE KPI EXECUTIVOS DINÂMICOS */}
          <View style={styles.kpiGrid}>
            {/* KPI RECEITAS */}
            <View style={[styles.kpiCard, SHADOWS.medium, { borderLeftColor: COLORS.success, borderLeftWidth: 4 }]}>
              <View style={styles.kpiHeader}>
                <Text style={styles.kpiIcon}>💰</Text>
                <Text style={styles.kpiBadgeSuccess}>Viagens concluídas</Text>
              </View>
              <Text style={styles.kpiValue}>{totalRevenue.toLocaleString("pt-PT")} Kz</Text>
              <Text style={styles.kpiLabel}>Receita Arrecadada (Kzs)</Text>
            </View>

            {/* KPI VIATURAS */}
            <View style={[styles.kpiCard, SHADOWS.medium, { borderLeftColor: COLORS.primary, borderLeftWidth: 4 }]}>
              <View style={styles.kpiHeader}>
                <Text style={styles.kpiIcon}>🚕</Text>
                <Text style={styles.kpiBadgePrimary}>{activeVehiclesCount}/{totalVehiclesCount} Ativas</Text>
              </View>
              <Text style={styles.kpiValue}>{activeVehiclesCount} Táxis</Text>
              <Text style={styles.kpiLabel}>Viaturas em Serviço</Text>
            </View>

            {/* KPI UTILIZADORES */}
            <View style={[styles.kpiCard, SHADOWS.medium, { borderLeftColor: COLORS.accent, borderLeftWidth: 4 }]}>
              <View style={styles.kpiHeader}>
                <Text style={styles.kpiIcon}>👥</Text>
                <Text style={styles.kpiBadgeAccent}>{totalUsers} Registo(s)</Text>
              </View>
              <Text style={styles.kpiValue}>{totalUsers} Utilizadores</Text>
              <Text style={styles.kpiLabel}>Base Cadastrada</Text>
            </View>

            {/* KPI SOS & ALERTAS */}
            <View style={[styles.kpiCard, SHADOWS.medium, { borderLeftColor: COLORS.warning, borderLeftWidth: 4 }]}>
              <View style={styles.kpiHeader}>
                <Text style={styles.kpiIcon}>🚨</Text>
                <Text style={styles.kpiBadgeWarning}>{pendingReportsCount} Pendente</Text>
              </View>
              <Text style={styles.kpiValue}>{pendingReportsCount} Ocorrência(s)</Text>
              <Text style={styles.kpiLabel}>Alertas & Incidentes</Text>
            </View>
          </View>

          {/* GRÁFICOS & DISTRIBUIÇÃO ESTATÍSTICA DINÂMICA */}
          <View style={styles.chartsGrid}>
            {/* GRÁFICO 1: RECEITA POR ROTA POPULAR DE VIANA (CALCULADO DINAMICAMENTE) */}
            <View style={[styles.chartCard, SHADOWS.medium]}>
              <Text style={styles.chartTitle}>📈 Receita por Rotas Populares (em Kz)</Text>
              <Text style={styles.chartSub}>Distribuição estatística do volume de viagens no município de Viana</Text>

              {topRoutes.length === 0 ? (
                <Text style={{ fontSize: 13, color: COLORS.textMuted, fontStyle: "italic" }}>
                  Ainda não há viagens concluídas para consolidar receita por rota.
                </Text>
              ) : null}

              {topRoutes.slice(0, 4).map((routeItem, index) => (
                <View key={index} style={styles.barGroup}>
                  <View style={styles.barHeader}>
                    <Text style={styles.barLabel}>{routeItem.routeLabel}</Text>
                    <Text style={styles.barVal}>
                      {routeItem.revenue.toLocaleString("pt-PT")} Kz ({routeItem.percentage}%)
                    </Text>
                  </View>
                  <View style={styles.barTrack}>
                    <View
                      style={[
                        styles.barFill,
                        {
                          width: `${Math.min(100, Math.max(5, routeItem.percentage))}%`,
                          backgroundColor:
                            index === 0
                              ? COLORS.primary
                              : index === 1
                              ? COLORS.accent
                              : index === 2
                              ? COLORS.success
                              : COLORS.warning,
                        },
                      ]}
                    />
                  </View>
                </View>
              ))}
            </View>

            {/* GRÁFICO 2: DISTRIBUIÇÃO DA COMUNIDADE & TAXA DE OCUPAÇÃO DA FROTA */}
            <View style={[styles.chartCard, SHADOWS.medium]}>
              <Text style={styles.chartTitle}>👥 Distribuição da Comunidade</Text>
              <Text style={styles.chartSub}>Detalhamento dos utilizadores cadastrados no sistema em tempo real</Text>

              <View style={styles.userTypeRow}>
                <View style={styles.userTypeItem}>
                  <Text style={styles.userTypeNum}>{passengerCount}</Text>
                  <Text style={styles.userTypeLabel}>Passageiros</Text>
                </View>
                <View style={styles.userTypeItem}>
                  <Text style={styles.userTypeNum}>{driverCount}</Text>
                  <Text style={styles.userTypeLabel}>Motoristas</Text>
                </View>
                <View style={styles.userTypeItem}>
                  <Text style={styles.userTypeNum}>{cobradorCount}</Text>
                  <Text style={styles.userTypeLabel}>Cobradores</Text>
                </View>
              </View>

              <View style={{ marginTop: 16 }}>
                <View style={{ flexDirection: "row", justifyContent: "space-between", marginBottom: 4 }}>
                  <Text style={styles.barLabel}>Taxa de Ocupação da Frota</Text>
                  <Text style={[styles.barLabel, { fontWeight: "900", color: COLORS.primary }]}>{fleetOccupancyRate}%</Text>
                </View>
                <View style={styles.barTrack}>
                  <View style={[styles.barFill, { width: `${fleetOccupancyRate}%`, backgroundColor: COLORS.success }]} />
                </View>
                <Text style={{ fontSize: 11, color: COLORS.textMuted, marginTop: 4 }}>
                  {fleetOccupancyRate}% da frota ({activeVehiclesCount} de {totalVehiclesCount} viaturas) operando com motoristas vinculados ativos.
                </Text>
              </View>
            </View>
          </View>
        </ScrollView>
        </View>
      </View>

      {/* MODAL DROPDOWN DO PERFIL DO GESTOR */}
      <Modal visible={profileModalOpen} animationType="slide" transparent>
        <View style={styles.modalBg}>
          <View style={[styles.modalCard, SHADOWS.large]}>
            <Text style={styles.modalTitle}>⚙️ Definições do Perfil (Gestor)</Text>
            <Text style={styles.inputLabel}>Nome Completo</Text>
            <TextInput style={styles.modalInput} value={nome} onChangeText={setNome} placeholder="Nome do Gestor" />

            <Text style={styles.inputLabel}>Telefone</Text>
            <TextInput style={styles.modalInput} value={telefone} onChangeText={setTelefone} placeholder="+244 9XX XXX XXX" keyboardType="phone-pad" />

            <TouchableOpacity style={styles.changePassLink} onPress={() => setPasswordModalOpen(true)}>
              <Text style={styles.changePassLinkText}>🔑 Alterar Senha de Acesso</Text>
            </TouchableOpacity>

            <View style={styles.modalFooter}>
              <Button title="Cancelar" variant="secondary" onPress={() => setProfileModalOpen(false)} style={{ flex: 1 }} />
              <Button title="Guardar Dados" onPress={handleSaveProfile} loading={savingProfile} style={{ flex: 1 }} />
            </View>

            <TouchableOpacity style={styles.modalLogoutBtn} onPress={handleLogout}>
              <Text style={styles.modalLogoutText}>🚪 Terminar Sessão</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      {/* MODAL DE ALTERAÇÃO DE SENHA */}
      <Modal visible={passwordModalOpen} animationType="slide" transparent>
        <View style={styles.modalBg}>
          <View style={[styles.modalCard, SHADOWS.large]}>
            <Text style={styles.modalTitle}>🔑 Alterar Senha de Acesso</Text>

            <Text style={styles.inputLabel}>Senha Atual</Text>
            <TextInput style={styles.modalInput} value={currentPassword} onChangeText={setCurrentPassword} secureTextEntry placeholder="••••••••" />

            <Text style={styles.inputLabel}>Nova Senha</Text>
            <TextInput style={styles.modalInput} value={newPassword} onChangeText={setNewPassword} secureTextEntry placeholder="Mínimo 6 caracteres" />

            <Text style={styles.inputLabel}>Confirmar Nova Senha</Text>
            <TextInput style={styles.modalInput} value={confirmPassword} onChangeText={setConfirmPassword} secureTextEntry placeholder="Repete a nova senha" />

            <View style={styles.modalFooter}>
              <Button title="Cancelar" variant="secondary" onPress={() => setPasswordModalOpen(false)} style={{ flex: 1 }} />
              <Button title="Atualizar Senha" onPress={handleChangePassword} loading={savingPassword} style={{ flex: 1 }} />
            </View>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.background },
  layoutWrapper: { flex: 1, flexDirection: isLargeScreen ? "row" : "column" },
  sidebar: {
    width: isLargeScreen ? 280 : "100%",
    backgroundColor: COLORS.primaryDark,
    padding: 20,
    justifyContent: "space-between",
  },
  sidebarHeader: { marginBottom: 20 },
  brandTitle: { color: "#FFFFFF", fontSize: 20, fontWeight: "800" },
  brandSubtitle: { color: "rgba(255,255,255,0.7)", fontSize: 12, marginTop: 2 },
  sidebarUserCard: {
    backgroundColor: "rgba(255,255,255,0.1)",
    borderRadius: 16,
    padding: 14,
    marginBottom: 20,
  },
  roleTag: { backgroundColor: COLORS.accent, paddingHorizontal: 8, paddingVertical: 3, borderRadius: 6, alignSelf: "flex-start", marginBottom: 6 },
  roleTagText: { color: COLORS.primaryDark, fontSize: 10, fontWeight: "800" },
  userName: { color: "#FFFFFF", fontSize: 15, fontWeight: "800" },
  userEmail: { color: "rgba(255,255,255,0.7)", fontSize: 11, marginTop: 2 },
  profileBtn: { marginTop: 10, backgroundColor: "rgba(255,255,255,0.2)", paddingVertical: 6, borderRadius: 8, alignItems: "center" },
  profileBtnText: { color: "#FFFFFF", fontSize: 12, fontWeight: "700" },
  sidebarNav: { gap: 8 },
  navSectionHeader: { color: "rgba(255,255,255,0.5)", fontSize: 10, fontWeight: "800", letterSpacing: 1, marginBottom: 4 },
  navLinkBtn: {
    backgroundColor: "rgba(255,255,255,0.08)",
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 12,
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  navLinkText: { color: "#FFFFFF", fontSize: 13, fontWeight: "700" },
  navLinkArrow: { color: COLORS.accent, fontSize: 13, fontWeight: "800" },
  logoutSidebarBtn: { marginTop: 20, backgroundColor: "rgba(239, 68, 68, 0.2)", paddingVertical: 10, borderRadius: 10, alignItems: "center" },
  logoutSidebarText: { color: "#FCA5A5", fontWeight: "800", fontSize: 12 },
  mainContent: { flex: 1, backgroundColor: COLORS.background },
  welcomeBanner: {
    backgroundColor: "#FFFFFF",
    borderRadius: 20,
    padding: 20,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  welcomeTitle: { fontSize: 18, fontWeight: "800", color: COLORS.textPrimary },
  welcomeSub: { fontSize: 12, color: COLORS.textSecondary, marginTop: 4 },
  liveIndicator: { flexDirection: "row", alignItems: "center", backgroundColor: COLORS.successBg, paddingHorizontal: 10, paddingVertical: 6, borderRadius: 12, gap: 6 },
  liveDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: COLORS.success },
  liveText: { fontSize: 10, fontWeight: "800", color: COLORS.success },
  kpiGrid: { flexDirection: "row", flexWrap: "wrap", gap: 14 },
  kpiCard: { flex: 1, minWidth: 220, backgroundColor: "#FFFFFF", borderRadius: 18, padding: 16, borderWidth: 1, borderColor: COLORS.border },
  kpiHeader: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: 12 },
  kpiIcon: { fontSize: 24 },
  kpiBadgeSuccess: { fontSize: 10, fontWeight: "800", color: COLORS.success, backgroundColor: COLORS.successBg, paddingHorizontal: 8, paddingVertical: 3, borderRadius: 6 },
  kpiBadgePrimary: { fontSize: 10, fontWeight: "800", color: COLORS.primary, backgroundColor: "#EEF2FF", paddingHorizontal: 8, paddingVertical: 3, borderRadius: 6 },
  kpiBadgeAccent: { fontSize: 10, fontWeight: "800", color: COLORS.primaryDark, backgroundColor: COLORS.accentLight, paddingHorizontal: 8, paddingVertical: 3, borderRadius: 6 },
  kpiBadgeWarning: { fontSize: 10, fontWeight: "800", color: COLORS.warning, backgroundColor: "#FEF3C7", paddingHorizontal: 8, paddingVertical: 3, borderRadius: 6 },
  kpiValue: { fontSize: 22, fontWeight: "800", color: COLORS.textPrimary, marginBottom: 2 },
  kpiLabel: { fontSize: 12, color: COLORS.textSecondary, fontWeight: "600" },
  chartsGrid: { flexDirection: "row", flexWrap: "wrap", gap: 14 },
  chartCard: { flex: 1, minWidth: 300, backgroundColor: "#FFFFFF", borderRadius: 20, padding: 20, borderWidth: 1, borderColor: COLORS.border },
  chartTitle: { fontSize: 16, fontWeight: "800", color: COLORS.textPrimary },
  chartSub: { fontSize: 12, color: COLORS.textSecondary, marginTop: 2, marginBottom: 16 },
  barGroup: { marginBottom: 12 },
  barHeader: { flexDirection: "row", justifyContent: "space-between", marginBottom: 4 },
  barLabel: { fontSize: 12, fontWeight: "700", color: COLORS.textPrimary },
  barVal: { fontSize: 11, fontWeight: "800", color: COLORS.primary },
  barTrack: { height: 10, backgroundColor: COLORS.surface, borderRadius: 5, overflow: "hidden" },
  barFill: { height: "100%", borderRadius: 5 },
  userTypeRow: { flexDirection: "row", justifyContent: "space-around", backgroundColor: COLORS.surface, padding: 14, borderRadius: 14 },
  userTypeItem: { alignItems: "center" },
  userTypeNum: { fontSize: 18, fontWeight: "800", color: COLORS.primary },
  userTypeLabel: { fontSize: 11, color: COLORS.textSecondary, marginTop: 2 },
  modalBg: { flex: 1, backgroundColor: "rgba(15, 23, 42, 0.6)", justifyContent: "center", padding: 20 },
  modalCard: { backgroundColor: "#fff", borderRadius: 24, padding: 24 },
  modalTitle: { fontSize: 18, fontWeight: "800", color: COLORS.textPrimary, marginBottom: 16 },
  inputLabel: { fontSize: 12, fontWeight: "700", color: COLORS.textSecondary, marginTop: 10, marginBottom: 4 },
  modalInput: { backgroundColor: COLORS.surface, borderRadius: 10, borderWidth: 1, borderColor: COLORS.border, paddingHorizontal: 12, paddingVertical: 10, fontSize: 14, color: COLORS.textPrimary },
  changePassLink: { marginVertical: 16, padding: 10, backgroundColor: COLORS.accentLight, borderRadius: 10, alignItems: "center" },
  changePassLinkText: { color: COLORS.primaryDark, fontWeight: "800", fontSize: 13 },
  modalFooter: { flexDirection: "row", gap: 12, marginTop: 12 },
  modalLogoutBtn: { marginTop: 20, paddingVertical: 12, backgroundColor: COLORS.dangerBg, borderRadius: 12, alignItems: "center" },
  modalLogoutText: { color: COLORS.danger, fontWeight: "800", fontSize: 14 },
});
