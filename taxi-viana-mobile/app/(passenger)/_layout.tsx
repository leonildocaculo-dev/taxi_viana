import { Stack } from "expo-router";
import { COLORS } from "../../utils/constants";

export default function PassengerLayout() {
  return (
    <Stack
      screenOptions={{
        headerStyle: {
          backgroundColor: COLORS.primary,
        },
        headerTintColor: "#fff",
        headerTitleStyle: {
          fontWeight: "bold",
        },
        headerShown: false,
      }}
    >
      <Stack.Screen name="home" options={{ title: "Início" }} />
      <Stack.Screen
        name="request-ride"
        options={{
          title: "Solicitar Viagem",
          headerShown: false,
        }}
      />
      <Stack.Screen
        name="ride-active"
        options={{
          title: "Acompanhar Viagem",
          headerShown: false,
        }}
      />
      <Stack.Screen
        name="profile"
        options={{
          title: "Meu Perfil",
          headerShown: false,
        }}
      />
      <Stack.Screen
        name="history"
        options={{
          title: "Histórico de Viagens",
          headerShown: false,
        }}
      />
      <Stack.Screen
        name="active-taxis"
        options={{
          title: "Táxis Ativos",
          headerShown: false,
        }}
      />
      <Stack.Screen
        name="ocorrencias"
        options={{
          title: "Ocorrências",
          headerShown: false,
        }}
      />
    </Stack>
  );
}
