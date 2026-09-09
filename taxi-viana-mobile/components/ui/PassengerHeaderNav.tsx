import React, { useEffect, useState } from "react";
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  SafeAreaView,
  Modal,
  ScrollView,
  Alert,
  Dimensions,
} from "react-native";
import { useRouter, usePathname } from "expo-router";
import { collection, onSnapshot, query, where } from "firebase/firestore";
import { db } from "../../services/firebase";
import { useAuth } from "../../context/AuthContext";
import { markNotificationRead, toDateSafe } from "../../services/firestore";
import { COLORS, SHADOWS } from "../../utils/constants";

const { width } = Dimensions.get("window");

type RoleKey = "passageiro" | "motorista" | "cobrador" | "gestor";

interface RoleProfile {
  badge: string;
  panelName: string;
  navItems: { title: string; route: string }[];
  profileRoute?: string;
  historyRoute?: string;
  occurrencesRoute?: string;
}

const ROLE_PROFILES: Record<RoleKey, RoleProfile> = {
  passageiro: {
    badge: "PASSAGEIRO",
    panelName: "Painel do Passageiro",
    navItems: [
      { title: "Início", route: "/(passenger)/home" },
      { title: "Pedir Táxi / Selecionar Rota", route: "/(passenger)/request-ride" },
      { title: "Táxis no Mapa", route: "/(passenger)/taxis-map" },
      { title: "Táxis Ativos em Viana", route: "/(passenger)/active-taxis" },
      { title: "Histórico de Viagens", route: "/(passenger)/history" },
      { title: "Reportar Ocorrência / SOS", route: "/(passenger)/ocorrencias" },
      { title: "Meu Perfil / Definições", route: "/(passenger)/profile" },
    ],
    profileRoute: "/(passenger)/profile",
    historyRoute: "/(passenger)/history",
    occurrencesRoute: "/(passenger)/ocorrencias",
  },
  motorista: {
    badge: "MOTORISTA",
    panelName: "Painel do Motorista",
    navItems: [
      { title: "Painel do Turno", route: "/(motorista)/dashboard" },
      { title: "Chamadas nas Paragens", route: "/(motorista)/requests" },
      { title: "Passageiros no Mapa", route: "/(motorista)/passengers-map" },
      { title: "Estado da Viatura", route: "/(motorista)/vehicle-status" },
      { title: "Histórico de Viagens", route: "/(motorista)/history" },
      { title: "Minhas Ocorrências", route: "/(motorista)/ocorrencias" },
      { title: "Emergência / SOS", route: "/(motorista)/emergency" },
      { title: "Meu Perfil / Definições", route: "/(motorista)/profile" },
    ],
    profileRoute: "/(motorista)/profile",
    historyRoute: "/(motorista)/history",
    occurrencesRoute: "/(motorista)/ocorrencias",
  },
  cobrador: {
    badge: "COBRADOR",
    panelName: "Painel do Cobrador",
    navItems: [
      { title: "Painel do Turno", route: "/(cobrador)/dashboard" },
      { title: "Passageiros & Lotação", route: "/(cobrador)/passengers" },
      { title: "Passageiros no Mapa", route: "/(cobrador)/passengers-map" },
      { title: "Cobranças & Bilheteira", route: "/(cobrador)/collections" },
      { title: "Caixa Diária", route: "/(cobrador)/cashbox" },
      { title: "Histórico de Cobranças", route: "/(cobrador)/history" },
      { title: "Registar Ocorrência", route: "/(cobrador)/ocorrencias" },
      { title: "Meu Perfil / Definições", route: "/(cobrador)/profile" },
    ],
    profileRoute: "/(cobrador)/profile",
    historyRoute: "/(cobrador)/history",
    occurrencesRoute: "/(cobrador)/ocorrencias",
  },
  gestor: {
    badge: "GESTOR DA FROTA",
    panelName: "Painel Executivo",
    navItems: [
      { title: "Dashboard Geral", route: "/(gestor)/dashboard" },
      { title: "Mapa da Frota ao Vivo", route: "/(gestor)/live-map" },
      { title: "Frota ao Vivo (lista)", route: "/(gestor)/fleet-live" },
      { title: "Gestão de Utilizadores", route: "/(gestor)/users" },
      { title: "Validação de Contas", route: "/(gestor)/approvals" },
      { title: "Viaturas & Tripulação", route: "/(gestor)/vehicles" },
      { title: "Atribuições de Escala", route: "/(gestor)/assignments" },
      { title: "Rotas e Tarifas Fixas", route: "/(gestor)/routes" },
      { title: "Terminais & Paragens", route: "/(gestor)/stops" },
      { title: "Corridas da Frota", route: "/(gestor)/trips" },
      { title: "Dia Operacional 24/7", route: "/(gestor)/service-days" },
      { title: "Relatórios & SOS", route: "/(gestor)/reports" },
      { title: "Relatórios em Excel", route: "/(gestor)/exports" },
      { title: "Meu Perfil / Definições", route: "/(gestor)/profile" },
    ],
    profileRoute: "/(gestor)/profile",
    historyRoute: "/(gestor)/trips",
    occurrencesRoute: "/(gestor)/reports",
  },
};

interface PassengerHeaderNavProps {
  title?: string;
  subtitle?: string;
  showBack?: boolean;
}

export function PassengerHeaderNav({
  title = "Taxi Viana",
  subtitle = "Viana, Luanda",
  showBack = false,
}: PassengerHeaderNavProps) {
  const router = useRouter();
  const pathname = usePathname();
  const { user, logout, resetPassword } = useAuth();

  const [drawerOpen, setDrawerOpen] = useState(false);
  const [profileDropdownOpen, setProfileDropdownOpen] = useState(false);
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [notifications, setNotifications] = useState<any[]>([]);

  // Notificações da app (criadas quando o motorista aceita a chamada e a cada
  // mudança de estado da viagem). Ordenadas no cliente para não exigir um
  // índice composto no Firestore.
  useEffect(() => {
    if (!user?.uid) {
      setNotifications([]);
      return;
    }

    const q = query(collection(db, "notifications"), where("userId", "==", user.uid));
    const unsubscribe = onSnapshot(
      q,
      (snapshot) => {
        const list = snapshot.docs
          .map((d) => ({ id: d.id, ...(d.data() as any) }))
          .sort(
            (a, b) =>
              (toDateSafe(b.createdAt)?.getTime() || 0) - (toDateSafe(a.createdAt)?.getTime() || 0)
          );
        setNotifications(list.slice(0, 30));
      },
      (err) => console.warn("Aviso ao escutar notificações:", err)
    );

    return () => unsubscribe();
  }, [user?.uid]);

  const unreadCount = notifications.filter((n) => n.status !== "read").length;

  const handleOpenNotifications = () => {
    setNotificationsOpen(true);
    notifications
      .filter((n) => n.status !== "read")
      .forEach((n) => {
        markNotificationRead(n.id).catch(() => {});
      });
  };

  const handleResetPassword = async () => {
    if (!user?.email) return;
    try {
      await resetPassword(user.email);
      Alert.alert("E-mail Enviado", "Enviamos um link de redefinição de senha para o teu e-mail.");
      setProfileDropdownOpen(false);
    } catch (err: any) {
      Alert.alert("Erro", err.message || "Não foi possível enviar e-mail.");
    }
  };

  // O cabeçalho é partilhado por todos os perfis. Cada perfil tem de navegar
  // para o SEU grupo de rotas; caso contrário o RBAC do layout raiz bloqueia a
  // navegação e devolve o utilizador ao painel de origem.
  const profile = ROLE_PROFILES[(user?.tipo as RoleKey) || "passageiro"] || ROLE_PROFILES.passageiro;
  const navItems = profile.navItems;

  return (
    <>
      {/* CABEÇALHO DO PASSAGEIRO */}
      <SafeAreaView style={styles.headerContainer}>
        <View style={styles.headerInner}>
          {/* O menu do perfil tem de estar SEMPRE acessível: antes só aparecia
              quando nao havia botao "voltar", o que o tornava inalcancavel em
              quase todos os ecras da aplicacao. */}
          <TouchableOpacity
            onPress={() => setDrawerOpen(true)}
            style={styles.iconBtn}
            activeOpacity={0.8}
            accessibilityRole="button"
            accessibilityLabel="Abrir menu de navegacao"
          >
            <Text style={styles.menuIconText}>☰</Text>
          </TouchableOpacity>

          {showBack ? (
            <TouchableOpacity
              onPress={() => router.back()}
              style={styles.iconBtn}
              activeOpacity={0.8}
              accessibilityRole="button"
              accessibilityLabel="Voltar"
            >
              <Text style={styles.backIconText}>←</Text>
            </TouchableOpacity>
          ) : null}

          <View style={styles.titleContainer}>
            <Text style={styles.headerTitleText} numberOfLines={1}>{title}</Text>
            <Text style={styles.headerSubText} numberOfLines={1}>{subtitle}</Text>
          </View>

          <TouchableOpacity onPress={handleOpenNotifications} style={styles.iconBtn} activeOpacity={0.8}>
            <Text style={{ fontSize: 18 }}>🔔</Text>
            {unreadCount > 0 ? (
              <View style={styles.notifDot}>
                <Text style={styles.notifDotText}>{unreadCount > 9 ? "9+" : unreadCount}</Text>
              </View>
            ) : null}
          </TouchableOpacity>

          <TouchableOpacity onPress={() => setProfileDropdownOpen(true)} style={styles.iconBtn} activeOpacity={0.8}>
            <Text style={{ fontSize: 20 }}>👤</Text>
          </TouchableOpacity>
        </View>
      </SafeAreaView>

      {/* ========================================================================= */}
      {/* MENU LATERAL ESQUERDO (DRAWER) - ABRE DA ESQUERDA PARA A DIREITA         */}
      {/* ========================================================================= */}
      <Modal visible={drawerOpen} animationType="none" transparent>
        <View style={styles.drawerOverlay}>
          {/* Fundo Transparente para fechar */}
          <TouchableOpacity
            style={StyleSheet.absoluteFillObject}
            onPress={() => setDrawerOpen(false)}
            activeOpacity={1}
          />

          {/* PAINEL LATERAL ESQUERDO FIXO (0px a partir da esquerda) */}
          <View style={[styles.leftDrawerPanel, SHADOWS.large]}>
            <View style={styles.drawerHeader}>
              <View>
                <Text style={styles.drawerBrand}>Taxi Viana</Text>
                <Text style={styles.drawerSub}>{profile.panelName}</Text>
              </View>
              <TouchableOpacity onPress={() => setDrawerOpen(false)} style={styles.closeBtn}>
                <Text style={styles.closeBtnText}>✕ Fechar</Text>
              </TouchableOpacity>
            </View>

            {/* CARD DO PASSAGEIRO LOGADO */}
            <View style={styles.userCard}>
              <View style={styles.roleBadge}>
                <Text style={styles.roleBadgeText}>{profile.badge}</Text>
              </View>
              <Text style={styles.userName} numberOfLines={1}>
                {user?.nome || user?.email || "Utilizador Viana"}
              </Text>
              <Text style={styles.userEmail} numberOfLines={1}>
                {user?.email}
              </Text>
            </View>

            {/* LINKS DE NAVEGAÇÃO */}
            <ScrollView style={{ flex: 1 }} contentContainerStyle={{ gap: 8 }}>
              <Text style={styles.navGroupTitle}>NAVEGAÇÃO PRINCIPAL</Text>
              {navItems.map((item, idx) => {
                const isActive = pathname.endsWith(item.route.split("/").pop() || "");
                return (
                  <TouchableOpacity
                    key={idx}
                    style={[styles.navLinkBtn, isActive && styles.navLinkBtnActive]}
                    onPress={() => {
                      setDrawerOpen(false);
                      router.push(item.route as any);
                    }}
                    activeOpacity={0.8}
                  >
                    <Text style={[styles.navLinkText, isActive && styles.navLinkTextActive]}>
                      {item.title}
                    </Text>
                    <Text style={[styles.navLinkArrow, isActive && styles.navLinkArrowActive]}>›</Text>
                  </TouchableOpacity>
                );
              })}
            </ScrollView>

            <TouchableOpacity style={styles.logoutBtn} onPress={logout}>
              <Text style={styles.logoutBtnText}>Terminar Sessão</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      {/* ========================================================================= */}
      {/* DROPDOWN DO BONECO (UTILIZADOR LOGADO)                                    */}
      {/* ========================================================================= */}
      <Modal visible={profileDropdownOpen} animationType="fade" transparent>
        <View style={styles.dropdownOverlay}>
          <TouchableOpacity
            style={StyleSheet.absoluteFillObject}
            onPress={() => setProfileDropdownOpen(false)}
          />

          <View style={[styles.dropdownCard, SHADOWS.large]}>
            <View style={styles.dropdownHeader}>
              <View style={styles.avatarCircle}>
                <Text style={{ fontSize: 32 }}>👤</Text>
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.dropdownRoleTag}>{profile.badge}</Text>
                <Text style={styles.dropdownName} numberOfLines={1}>
                  {user?.nome || user?.email || "Utilizador Viana"}
                </Text>
                <Text style={styles.dropdownEmail} numberOfLines={1}>
                  {user?.email}
                </Text>
                {user?.telefone ? (
                  <Text style={styles.dropdownPhone}>📞 {user.telefone}</Text>
                ) : null}
              </View>
            </View>

            <View style={styles.dropdownDivider} />

            {profile.profileRoute ? (
              <TouchableOpacity
                style={styles.dropdownOptionBtn}
                onPress={() => {
                  setProfileDropdownOpen(false);
                  router.push(profile.profileRoute as any);
                }}
              >
                
                <View style={{ flex: 1 }}>
                  <Text style={styles.dropdownOptionTitle}>Editar Dados Pessoais</Text>
                  <Text style={styles.dropdownOptionSub}>Nome e telefone de contacto</Text>
                </View>
              </TouchableOpacity>
            ) : null}

            <TouchableOpacity style={styles.dropdownOptionBtn} onPress={handleResetPassword}>
              
              <View style={{ flex: 1 }}>
                <Text style={styles.dropdownOptionTitle}>Alterar Senha</Text>
                <Text style={styles.dropdownOptionSub}>Enviar e-mail de redefinição</Text>
              </View>
            </TouchableOpacity>

            {profile.historyRoute ? (
              <TouchableOpacity
                style={styles.dropdownOptionBtn}
                onPress={() => {
                  setProfileDropdownOpen(false);
                  router.push(profile.historyRoute as any);
                }}
              >
                
                <View style={{ flex: 1 }}>
                  <Text style={styles.dropdownOptionTitle}>Histórico</Text>
                  <Text style={styles.dropdownOptionSub}>Consultar registos anteriores</Text>
                </View>
              </TouchableOpacity>
            ) : null}

            {profile.occurrencesRoute ? (
              <TouchableOpacity
                style={styles.dropdownOptionBtn}
                onPress={() => {
                  setProfileDropdownOpen(false);
                  router.push(profile.occurrencesRoute as any);
                }}
              >
                
                <View style={{ flex: 1 }}>
                  <Text style={styles.dropdownOptionTitle}>Ocorrências / SOS</Text>
                  <Text style={styles.dropdownOptionSub}>Central de apoio de Viana</Text>
                </View>
              </TouchableOpacity>
            ) : null}

            <View style={styles.dropdownDivider} />

            <TouchableOpacity
              style={styles.dropdownLogoutBtn}
              onPress={() => {
                setProfileDropdownOpen(false);
                logout();
              }}
            >
              <Text style={styles.dropdownLogoutText}>Terminar Sessão</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      {/* ========================================================================= */}
      {/* CENTRO DE NOTIFICAÇÕES                                                    */}
      {/* ========================================================================= */}
      <Modal visible={notificationsOpen} animationType="fade" transparent>
        <View style={styles.dropdownOverlay}>
          <TouchableOpacity
            style={StyleSheet.absoluteFillObject}
            onPress={() => setNotificationsOpen(false)}
          />

          <View style={[styles.dropdownCard, SHADOWS.large]}>
            <View style={styles.dropdownHeader}>
              <View style={{ flex: 1 }}>
                <Text style={styles.dropdownName}>Notificações</Text>
                <Text style={styles.dropdownEmail}>
                  {notifications.length === 0
                    ? "Sem notificações"
                    : `${notifications.length} mensagem(ns) da central`}
                </Text>
              </View>
              <TouchableOpacity onPress={() => setNotificationsOpen(false)} style={styles.closeBtn}>
                <Text style={styles.closeBtnText}>✕</Text>
              </TouchableOpacity>
            </View>

            <View style={styles.dropdownDivider} />

            <ScrollView style={{ maxHeight: 340 }} contentContainerStyle={{ gap: 8 }}>
              {notifications.length === 0 ? (
                <Text style={styles.dropdownOptionSub}>
                  As atualizações das tuas viagens aparecem aqui.
                </Text>
              ) : (
                notifications.map((item) => (
                  <View key={item.id} style={styles.notifItem}>
                    <Text style={styles.notifTitle}>{item.titulo}</Text>
                    <Text style={styles.notifMessage}>{item.mensagem}</Text>
                    <Text style={styles.notifDate}>
                      {toDateSafe(item.createdAt)?.toLocaleString("pt-PT") || "Agora"}
                    </Text>
                  </View>
                ))
              )}
            </ScrollView>
          </View>
        </View>
      </Modal>
    </>
  );
}

const styles = StyleSheet.create({
  headerContainer: {
    backgroundColor: COLORS.primaryDark,
  },
  headerInner: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 12,
    paddingVertical: 12,
    gap: 6,
  },
  notifDot: {
    position: "absolute",
    top: 4,
    right: 4,
    minWidth: 18,
    height: 18,
    paddingHorizontal: 4,
    borderRadius: 9,
    backgroundColor: COLORS.danger,
    alignItems: "center",
    justifyContent: "center",
  },
  notifDotText: { color: "#FFFFFF", fontSize: 10, fontWeight: "800" },
  notifItem: {
    backgroundColor: COLORS.surface,
    borderRadius: 12,
    padding: 12,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  notifTitle: { fontSize: 13, fontWeight: "800", color: COLORS.textPrimary },
  notifMessage: { fontSize: 12, color: COLORS.textSecondary, marginTop: 2 },
  notifDate: { fontSize: 10, color: COLORS.textMuted, marginTop: 6 },
  iconBtn: {
    backgroundColor: "rgba(255,255,255,0.15)",
    width: 40,
    height: 40,
    borderRadius: 12,
    justifyContent: "center",
    alignItems: "center",
  },
  menuIconText: {
    fontSize: 22,
    color: "#FFFFFF",
    fontWeight: "800",
  },
  backIconText: {
    fontSize: 22,
    color: "#FFFFFF",
    fontWeight: "800",
  },
  titleContainer: {
    flex: 1,
    backgroundColor: "rgba(255,255,255,0.1)",
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 6,
  },
  headerTitleText: {
    fontSize: 14,
    fontWeight: "800",
    color: "#FFFFFF",
  },
  headerSubText: {
    fontSize: 11,
    color: "rgba(255,255,255,0.7)",
  },

  // MENU LATERAL ESQUERDO (ABRE DA ESQUERDA)
  drawerOverlay: {
    flex: 1,
    backgroundColor: "rgba(15, 23, 42, 0.75)",
  },
  leftDrawerPanel: {
    position: "absolute",
    top: 0,
    bottom: 0,
    left: 0,
    width: width >= 768 ? 320 : "80%",
    backgroundColor: COLORS.primaryDark,
    padding: 20,
    justifyContent: "space-between",
  },
  drawerHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 20,
  },
  drawerBrand: { color: "#FFFFFF", fontSize: 18, fontWeight: "800" },
  drawerSub: { color: "rgba(255,255,255,0.7)", fontSize: 11, marginTop: 2 },
  closeBtn: {
    backgroundColor: "rgba(255,255,255,0.15)",
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 8,
  },
  closeBtnText: { color: "#FFFFFF", fontWeight: "800", fontSize: 12 },
  userCard: {
    backgroundColor: "rgba(255,255,255,0.1)",
    borderRadius: 14,
    padding: 12,
    marginBottom: 16,
  },
  roleBadge: {
    backgroundColor: COLORS.accent,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
    alignSelf: "flex-start",
    marginBottom: 6,
  },
  roleBadgeText: { color: COLORS.primaryDark, fontSize: 10, fontWeight: "800" },
  userName: { color: "#FFFFFF", fontSize: 14, fontWeight: "800" },
  userEmail: { color: "rgba(255,255,255,0.7)", fontSize: 11, marginTop: 2 },
  navGroupTitle: {
    color: "rgba(255,255,255,0.5)",
    fontSize: 10,
    fontWeight: "800",
    letterSpacing: 1,
    marginBottom: 6,
  },
  navLinkBtn: {
    backgroundColor: "rgba(255,255,255,0.06)",
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 11,
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  navLinkBtnActive: {
    backgroundColor: COLORS.accent,
  },
  navLinkText: { color: "#FFFFFF", fontSize: 12, fontWeight: "700" },
  navLinkTextActive: { color: COLORS.primaryDark, fontWeight: "800" },
  navLinkArrow: { color: "rgba(255,255,255,0.5)", fontSize: 12, fontWeight: "800" },
  navLinkArrowActive: { color: COLORS.primaryDark },
  logoutBtn: {
    marginTop: 16,
    backgroundColor: "rgba(239, 68, 68, 0.2)",
    paddingVertical: 12,
    borderRadius: 10,
    alignItems: "center",
  },
  logoutBtnText: { color: "#FCA5A5", fontWeight: "800", fontSize: 12 },

  // DROPDOWN DO BONECO (👤)
  dropdownOverlay: {
    flex: 1,
    backgroundColor: "rgba(15, 23, 42, 0.5)",
    justifyContent: "flex-start",
    alignItems: "flex-end",
    paddingTop: 65,
    paddingRight: 16,
  },
  dropdownCard: {
    backgroundColor: "#FFFFFF",
    borderRadius: 20,
    width: 310,
    padding: 16,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  dropdownHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  avatarCircle: {
    width: 46,
    height: 46,
    borderRadius: 23,
    backgroundColor: COLORS.surface,
    justifyContent: "center",
    alignItems: "center",
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  dropdownRoleTag: {
    color: COLORS.primary,
    fontSize: 10,
    fontWeight: "800",
    marginBottom: 2,
  },
  dropdownName: {
    fontSize: 14,
    fontWeight: "800",
    color: COLORS.textPrimary,
  },
  dropdownEmail: {
    fontSize: 11,
    color: COLORS.textSecondary,
    marginTop: 1,
  },
  dropdownPhone: {
    fontSize: 11,
    color: COLORS.textMuted,
    marginTop: 1,
  },
  dropdownDivider: {
    height: 1,
    backgroundColor: COLORS.border,
    marginVertical: 10,
  },
  dropdownOptionBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingVertical: 8,
    paddingHorizontal: 6,
    borderRadius: 10,
  },
  dropdownOptionIcon: {
    fontSize: 16,
  },
  dropdownOptionTitle: {
    fontSize: 12,
    fontWeight: "800",
    color: COLORS.textPrimary,
  },
  dropdownOptionSub: {
    fontSize: 10,
    color: COLORS.textMuted,
    marginTop: 1,
  },
  dropdownLogoutBtn: {
    backgroundColor: "#FEE2E2",
    paddingVertical: 10,
    borderRadius: 10,
    alignItems: "center",
  },
  dropdownLogoutText: {
    color: "#DC2626",
    fontWeight: "800",
    fontSize: 12,
  },
});
