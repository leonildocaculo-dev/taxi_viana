import { Redirect } from "expo-router";
import { useAuth } from "../context/AuthContext";
import { View, ActivityIndicator, Text } from "react-native";
import { COLORS, getHomeRoute } from "../utils/constants";

export default function Index() {
  const { user, loading } = useAuth();

  if (loading) {
    return (
      <View style={{ flex: 1, justifyContent: "center", alignItems: "center", backgroundColor: "#EEF2FF" }}>
        <ActivityIndicator size="large" color={COLORS.primary} />
        <Text style={{ marginTop: 10, color: COLORS.primary, fontWeight: "600" }}>Carregando TAXI-VIANA...</Text>
      </View>
    );
  }

  if (!user) {
    console.log("Nenhum utilizador logado. Redirecionando para /login");
    return <Redirect href={"/login" as any} />;
  }

  console.log("Utilizador logado:", user.email, "| Tipo:", user.tipo);

  // Redirecionamento baseado no tipo de utilizador
  return <Redirect href={getHomeRoute(user.tipo) as any} />;
}
