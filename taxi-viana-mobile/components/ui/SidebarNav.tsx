import React from "react";
import { View, Text, TouchableOpacity, StyleSheet, Dimensions } from "react-native";
import { useRouter, usePathname } from "expo-router";
import { useAuth } from "../../context/AuthContext";
import { COLORS } from "../../utils/constants";

const { width } = Dimensions.get("window");
const isLargeScreen = width >= 768;

interface SidebarNavProps {
  onOpenProfile?: () => void;
}

export function SidebarNav({ onOpenProfile }: SidebarNavProps) {
  const router = useRouter();
  const pathname = usePathname();
  const { user, logout } = useAuth();

  // Mesmo conjunto de opcoes do menu lateral do cabecalho, para o Gestor ter
  // exatamente a mesma navegacao no telemovel e no ecra grande.
  const navItems = [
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
  ];

  // Em ecras pequenos o menu vive no cabecalho (PassengerHeaderNav), que esta
  // presente em todos os ecras. Este componente e apenas o sidebar fixo de
  // ecra grande, evitando dois menus a competir no telemovel.
  if (!isLargeScreen) {
    return null;
  }

  // VISTA DESKTOP / TABLET: SIDEBAR LATERAL FIXO (280px)
  return (
    <View style={styles.sidebar}>
      <View style={styles.sidebarHeader}>
        <Text style={styles.brandTitle}>Taxi Viana</Text>
        <Text style={styles.brandSubtitle}>Painel Executivo da Frota</Text>
      </View>

      <View style={styles.sidebarUserCard}>
        <View style={styles.roleTag}>
          <Text style={styles.roleTagText}>GESTOR DA FROTA</Text>
        </View>
        <Text style={styles.userName} numberOfLines={1}>
          {user?.nome || user?.email || "Administrador Geral"}
        </Text>
        <Text style={styles.userEmail} numberOfLines={1}>
          {user?.email}
        </Text>
        {onOpenProfile && (
          <TouchableOpacity style={styles.profileBtn} onPress={onOpenProfile}>
            <Text style={styles.profileBtnText}>Meu Perfil</Text>
          </TouchableOpacity>
        )}
      </View>

      <View style={styles.sidebarNav}>
        <Text style={styles.navSectionHeader}>NAVEGAÇÃO PRINCIPAL</Text>
        {navItems.map((item, idx) => {
          const isActive = pathname.includes(item.route.replace("/(gestor)/", ""));
          return (
            <TouchableOpacity
              key={idx}
              style={[styles.navLinkBtn, isActive && styles.navLinkBtnActive]}
              onPress={() => router.push(item.route as any)}
              activeOpacity={0.8}
            >
              <Text style={[styles.navLinkText, isActive && styles.navLinkTextActive]}>
                {item.title}
              </Text>
              <Text style={[styles.navLinkArrow, isActive && styles.navLinkArrowActive]}>›</Text>
            </TouchableOpacity>
          );
        })}
      </View>

      <TouchableOpacity style={styles.logoutSidebarBtn} onPress={logout}>
        <Text style={styles.logoutSidebarText}>Terminar Sessão</Text>
      </TouchableOpacity>
    </View>
  );
}

const styles = StyleSheet.create({
  sidebar: {
    width: 280,
    backgroundColor: COLORS.primaryDark,
    padding: 20,
    justifyContent: "space-between",
  },
  sidebarHeader: { marginBottom: 16 },
  brandTitle: { color: "#FFFFFF", fontSize: 18, fontWeight: "800" },
  brandSubtitle: { color: "rgba(255,255,255,0.7)", fontSize: 11, marginTop: 2 },
  sidebarUserCard: {
    backgroundColor: "rgba(255,255,255,0.1)",
    borderRadius: 14,
    padding: 12,
    marginBottom: 16,
  },
  roleTag: {
    backgroundColor: COLORS.accent,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
    alignSelf: "flex-start",
    marginBottom: 6,
  },
  roleTagText: { color: COLORS.primaryDark, fontSize: 10, fontWeight: "800" },
  userName: { color: "#FFFFFF", fontSize: 14, fontWeight: "800" },
  userEmail: { color: "rgba(255,255,255,0.7)", fontSize: 11, marginTop: 2 },
  profileBtn: {
    marginTop: 8,
    backgroundColor: "rgba(255,255,255,0.2)",
    paddingVertical: 6,
    borderRadius: 8,
    alignItems: "center",
  },
  profileBtnText: { color: "#FFFFFF", fontSize: 11, fontWeight: "700" },
  sidebarNav: { gap: 6, flex: 1 },
  navSectionHeader: {
    color: "rgba(255,255,255,0.5)",
    fontSize: 10,
    fontWeight: "800",
    letterSpacing: 1,
    marginBottom: 4,
  },
  navLinkBtn: {
    backgroundColor: "rgba(255,255,255,0.06)",
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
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
  logoutSidebarBtn: {
    marginTop: 16,
    backgroundColor: "rgba(239, 68, 68, 0.2)",
    paddingVertical: 10,
    borderRadius: 10,
    alignItems: "center",
  },
  logoutSidebarText: { color: "#FCA5A5", fontWeight: "800", fontSize: 12 },
});
