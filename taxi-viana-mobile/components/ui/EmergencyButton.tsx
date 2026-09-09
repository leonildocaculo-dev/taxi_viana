import React from "react";
import { TouchableOpacity, Text, StyleSheet, Platform, View, Alert } from "react-native";
import { useLocation } from "../../context/LocationContext";

export const EmergencyButton: React.FC = () => {
  const { sendEmergency } = useLocation();

  const handlePress = () => {
    Alert.alert(
      "BOTÃO DE EMERGÊNCIA",
      "Desejas enviar um alerta de socorro agora?",
      [
        { text: "Cancelar", style: "cancel" },
        { 
          text: "SIM, ENVIAR", 
          style: "destructive",
          onPress: async () => {
            try {
              await sendEmergency();
              Alert.alert("Sucesso", "Alerta enviado com sucesso. Os gestores foram notificados.");
            } catch (error) {
              console.error("Erro ao enviar emergência:", error);
              Alert.alert("Erro", "Falha ao enviar o alerta. Tenta novamente.");
            }
          }
        }
      ]
    );
  };

  return (
    <TouchableOpacity 
      style={styles.container} 
      onPress={handlePress}
      activeOpacity={0.9}
    >
      <View style={styles.outerCircle}>
        <View style={styles.innerCircle}>
          <Text style={styles.text}>SOS</Text>
        </View>
      </View>
      <Text style={styles.caption}>Botão de Emergência</Text>
    </TouchableOpacity>
  );
};

const styles = StyleSheet.create({
  container: {
    alignItems: "center",
    justifyContent: "center",
    marginVertical: 20,
  },
  outerCircle: {
    width: 140,
    height: 140,
    borderRadius: 70,
    backgroundColor: "rgba(255, 59, 48, 0.2)",
    alignItems: "center",
    justifyContent: "center",
  },
  innerCircle: {
    width: 110,
    height: 110,
    borderRadius: 55,
    backgroundColor: "#FF3B30",
    alignItems: "center",
    justifyContent: "center",
    ...Platform.select({
      ios: {
        shadowColor: "#000",
        shadowOffset: { width: 0, height: 8 },
        shadowOpacity: 0.3,
        shadowRadius: 10,
      },
      android: {
        elevation: 12,
      },
    }),
  },
  text: {
    color: "#FFFFFF",
    fontSize: 32,
    fontWeight: "900",
  },
  caption: {
    marginTop: 12,
    fontSize: 14,
    color: "#FF3B30",
    fontWeight: "700",
    textTransform: "uppercase",
  },
});
