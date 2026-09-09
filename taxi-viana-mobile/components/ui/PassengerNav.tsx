import React from "react";
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  Dimensions,
} from "react-native";
import { useRouter, usePathname } from "expo-router";
import { useAuth } from "../../context/AuthContext";
import { COLORS, SHADOWS } from "../../utils/constants";

const { width } = Dimensions.get("window");
const isLargeScreen = width >= 768;

export function PassengerNav() {
  const router = useRouter();
  const pathname = usePathname();
  const { user, logout } = useAuth();

  const navItems = [
    { title: "Início", icon: "🏠", route: "/(passenger)/home" },
    { title: "Pedir Táxi", icon: "📍", route: "/(passenger)/request-ride" },
    { title: "Táxis Ativos", icon: "🚖", route: "/(passenger)/active-taxis" },
    { title: "Ocorrências", icon: "📋", route: "/(passenger)/ocorrencias" },
    { title: "Histórico", icon: "📜", route: "/(passenger)/history" },
    { title: "Perfil", icon: "👤", route: "/(passenger)/profile" },
  ];

  // NAVEGAÇÃO LATERAL DESKTOP / TABLET (width >= 768px)
  if (isLargeScreen) {
    return (
      <View style={styles.desktopSidebar}>
        <View style={styles.sidebarHeader}>
          <Text style={styles.brandTitle}>🚕 Taxi Viana v3</Text>
          <Text style={styles.brandSub}>Área do Passageiro</Text>
        </View>

        <View style={styles.userCard}>
          <View style={styles.roleTag}>
            <Text style={styles.roleTagText}>👤 PASSAGEIRO</Text>
          </View>
          <Text style={styles.userName} numberOfLines={1}>
            {user?.nome || user?.email || "Passageiro Viana"}
          </Text>
          <Text style={styles.userEmail} numberOfLines={1}>{user?.email}</Text>
        </View>

        <View style={styles.navGroup}>
          <Text style={styles.navGroupHeader}>MENU DO PASSAGEIRO</Text>
          {navItems.map((item, idx) => {
            const isActive = pathname.includes(item.route.replace("/(passenger)/", ""));
            return (
              <TouchableOpacity
                key={idx}
                style={[styles.desktopNavBtn, isActive && styles.desktopNavBtnActive]}
                onPress={() => router.push(item.route as any)}
                activeOpacity={0.8}
              >
                <Text style={styles.desktopNavIcon}>{item.icon}</Text>
                <Text style={[styles.desktopNavText, isActive && styles.desktopNavTextActive]}>
                  {item.title}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>

        <TouchableOpacity style={styles.logoutBtn} onPress={logout}>
          <Text style={styles.logoutBtnText}>🚪 Terminar Sessão</Text>
        </TouchableOpacity>
      </View>
    );
  }

  // BARRA DE NAVEGAÇÃO INFERIOR MÓVEL (BOTTOM TABS) (width < 768px)
  return (
    <View style={[styles.bottomBarContainer, SHADOWS.large]}>
      {navItems.slice(0, 5).map((item, idx) => {
        const isActive = pathname.includes(item.route.replace("/(passenger)/", ""));
        return (
          <TouchableOpacity
            key={idx}
            style={styles.tabBtn}
            onPress={() => router.push(item.route as any)}
            activeOpacity={0.7}
          >
            <View style={[styles.tabIconWrapper, isActive && styles.tabIconWrapperActive]}>
              <Text style={styles.tabIcon}>{item.icon}</Text>
            </View>
            <Text style={[styles.tabLabel, isActive && styles.tabLabelActive]}>
              {item.title}
            </Text>
          </TouchableOpacity>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  desktopSidebar: {
    width: 260,
    backgroundColor: COLORS.primaryDark,
    padding: 20,
    justifyContent: "space-between",
  },
  sidebarHeader: { marginBottom: 16 },
  brandTitle: { color: "#FFFFFF", fontSize: 20, fontWeight: "800" },
  brandSub: { color: "rgba(255,255,255,0.7)", fontSize: 11, marginTop: 2 },
  userCard: {
    backgroundColor: "rgba(255,255,255,0.1)",
    borderRadius: 14,
    padding: 12,
    marginBottom: 16,
  },
  roleTag: { backgroundColor: COLORS.accent, paddingHorizontal: 8, paddingVertical: 3, borderRadius: 6, alignSelf: "flex-start", marginBottom: 6 },
  roleTagText: { color: COLORS.primaryDark, fontSize: 10, fontWeight: "800" },
  userName: { color: "#FFFFFF", fontSize: 14, fontWeight: "800" },
  userEmail: { color: "rgba(255,255,255,0.7)", fontSize: 11, marginTop: 2 },
  navGroup: { gap: 8, flex: 1 },
  navGroupHeader: { color: "rgba(255,255,255,0.5)", fontSize: 10, fontWeight: "800", letterSpacing: 1, marginBottom: 4 },
  desktopNavBtn: {
    backgroundColor: "rgba(255,255,255,0.06)",
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  desktopNavBtnActive: { backgroundColor: COLORS.accent },
  desktopNavIcon: { fontSize: 16 },
  desktopNavText: { color: "#FFFFFF", fontSize: 13, fontWeight: "700" },
  desktopNavTextActive: { color: COLORS.primaryDark, fontWeight: "800" },
  logoutBtn: { backgroundColor: "rgba(239, 68, 68, 0.2)", paddingVertical: 10, borderRadius: 10, alignItems: "center" },
  logoutBtnText: { color: "#FCA5A5", fontWeight: "800", fontSize: 12 },
  bottomBarContainer: {
    position: "absolute",
    bottom: 0,
    left: 0,
    right: 0,
    backgroundColor: "#FFFFFF",
    flexDirection: "row",
    justifyContent: "space-around",
    alignItems: "center",
    paddingVertical: 8,
    borderTopWidth: 1,
    borderTopColor: COLORS.border,
    zIndex: 100,
  },
  tabBtn: { alignItems: "center", justifyContent: "center", flex: 1 },
  tabIconWrapper: { width: 36, height: 36, borderRadius: 18, alignItems: "center", justifyContent: "center" },
  tabIconWrapperActive: { backgroundColor: COLORS.surface },
  tabIcon: { fontSize: 18 },
  tabLabel: { fontSize: 10, fontWeight: "700", color: COLORS.textSecondary, marginTop: 2 },
  tabLabelActive: { color: COLORS.primary, fontWeight: "800" },
});
