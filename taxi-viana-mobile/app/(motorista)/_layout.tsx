import { Stack, useRouter } from "expo-router";
import { useAuth } from "../../context/AuthContext";
import { useEffect } from "react";
import { View, ActivityIndicator } from "react-native";
import { COLORS, getHomeRoute } from "../../utils/constants";

export default function MotoristaLayout() {
  const { user, loading } = useAuth();
  const router = useRouter();

  useEffect(() => {
    if (loading) return;

    if (!user) {
      router.replace("/login");
      return;
    }

    // Cada perfil é devolvido ao SEU painel (antes, qualquer perfil sem
    // autorização era enviado para o painel do motorista).
    if (user.tipo !== "motorista") {
      router.replace(getHomeRoute(user.tipo) as any);
    }
  }, [user, loading, router]);

  if (loading || !user || user.tipo !== "motorista") {
    return (
      <View style={{ flex: 1, justifyContent: "center", alignItems: "center", backgroundColor: COLORS.background }}>
        <ActivityIndicator size="large" color={COLORS.primary} />
      </View>
    );
  }

  return <Stack screenOptions={{ headerShown: false }} />;
}
