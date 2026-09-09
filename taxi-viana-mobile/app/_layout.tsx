import { Stack, useSegments, useRouter } from "expo-router";
import { useEffect } from "react";
import { View, ActivityIndicator, StatusBar } from "react-native";
import { AuthProvider, useAuth } from "../context/AuthContext";
import { LocationProvider } from "../context/LocationContext";
import { ToastProvider } from "../context/ToastContext";
import { COLORS, getHomeRoute } from "../utils/constants";
import { ErrorBoundary } from "../components/ui/ErrorBoundary";
import { ConfigErrorScreen } from "../components/ui/ConfigErrorScreen";
import { isFirebaseConfigured, missingFirebaseEnvVars } from "../services/firebase.config";

const GROUP_BY_ROLE: Record<string, string> = {
  gestor: "(gestor)",
  motorista: "(motorista)",
  cobrador: "(cobrador)",
  passageiro: "(passenger)",
};

function RootLayoutContent() {
  const { user, loading } = useAuth();
  const segments = useSegments();
  const router = useRouter();

  useEffect(() => {
    if (loading) return;

    const currentGroup = segments[0];

    if (!user) {
      if (currentGroup !== "(auth)" && currentGroup !== "login" && currentGroup !== "register") {
        router.replace("/login" as any);
      }
      return;
    }

    const homeRoute = getHomeRoute(user.tipo);
    const expectedGroup = GROUP_BY_ROLE[user.tipo];

    // Se estiver em telas de login/registo, redirecionar para a home do seu perfil
    if (currentGroup === "(auth)" || currentGroup === "login" || currentGroup === "register") {
      router.replace(homeRoute as any);
      return;
    }

    // PROTEÇÃO ESTRITA DE ROTAS POR PERFIL (RBAC)
    if (expectedGroup && currentGroup && currentGroup !== expectedGroup) {
      console.warn(
        `[RBAC] Acesso bloqueado: ${user.tipo} tentou aceder a ${currentGroup}. Redirecionando para ${homeRoute}`
      );
      router.replace(homeRoute as any);
    }
  }, [user, loading, segments, router]);

  return (
    <View style={{ flex: 1 }}>
      <StatusBar barStyle="dark-content" backgroundColor="#EEF2FF" />
      <Stack screenOptions={{ headerShown: false }} />
      {loading ? (
        <View
          style={{
            position: "absolute",
            top: 0,
            left: 0,
            right: 0,
            bottom: 0,
            justifyContent: "center",
            alignItems: "center",
            backgroundColor: "rgba(255,255,255,0.95)",
            zIndex: 9999,
          }}
        >
          <ActivityIndicator size="large" color={COLORS.primary} />
        </View>
      ) : null}
    </View>
  );
}

export default function RootLayout() {
  return (
    <ErrorBoundary>
      {/* Sem configuração do Firebase não vale a pena arrancar: mostramos
          exatamente o que falta em vez de deixar a app falhar em silêncio. */}
      {!isFirebaseConfigured ? (
        <ConfigErrorScreen missingVars={missingFirebaseEnvVars} />
      ) : (
      <ToastProvider>
        <AuthProvider>
          <LocationProvider>
            <RootLayoutContent />
          </LocationProvider>
        </AuthProvider>
      </ToastProvider>
      )}
    </ErrorBoundary>
  );
}
