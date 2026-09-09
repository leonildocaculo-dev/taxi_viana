import React from "react";
import { SafeAreaView, ScrollView, StyleSheet, Text, View } from "react-native";
import { COLORS } from "../../utils/constants";

interface ConfigErrorScreenProps {
  missingVars: string[];
}

/**
 * Mostrado quando a configuração do Firebase não chegou ao build.
 * Evita o pior cenário: a app arrancar e gravar dados numa base errada
 * (ou falhar silenciosamente) sem ninguém perceber porquê.
 */
export function ConfigErrorScreen({ missingVars }: ConfigErrorScreenProps) {
  return (
    <SafeAreaView style={styles.safe}>
      <ScrollView contentContainerStyle={styles.content}>
        <Text style={styles.icon}>🔌</Text>
        <Text style={styles.title}>Configuração em falta</Text>
        <Text style={styles.message}>
          A aplicação não conseguiu ligar-se à base de dados porque as variáveis de ambiente do
          Firebase não foram incluídas nesta compilação.
        </Text>

        <View style={styles.card}>
          <Text style={styles.cardTitle}>Variáveis em falta</Text>
          {missingVars.map((name) => (
            <Text key={name} style={styles.varName}>
              • {name}
            </Text>
          ))}
        </View>

        <View style={styles.card}>
          <Text style={styles.cardTitle}>Como resolver</Text>
          <Text style={styles.step}>
            1. Em desenvolvimento: preenche o ficheiro <Text style={styles.code}>.env</Text> na raiz
            do projeto (vê <Text style={styles.code}>.env.example</Text>).
          </Text>
          <Text style={styles.step}>
            2. No EAS Build: regista as mesmas variáveis com{" "}
            <Text style={styles.code}>eas env:create</Text> — o ficheiro{" "}
            <Text style={styles.code}>.env</Text> não é enviado para a nuvem.
          </Text>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: COLORS.background },
  content: { padding: 24, paddingTop: 48, gap: 14 },
  icon: { fontSize: 48, textAlign: "center" },
  title: {
    fontSize: 22,
    fontWeight: "800",
    color: COLORS.textPrimary,
    textAlign: "center",
  },
  message: {
    fontSize: 14,
    color: COLORS.textSecondary,
    textAlign: "center",
    lineHeight: 20,
    marginBottom: 8,
  },
  card: {
    backgroundColor: COLORS.cardBg,
    borderRadius: 16,
    padding: 18,
    borderWidth: 1,
    borderColor: COLORS.border,
    gap: 8,
  },
  cardTitle: { fontSize: 14, fontWeight: "800", color: COLORS.textPrimary },
  varName: { fontSize: 13, color: COLORS.danger, fontWeight: "700" },
  step: { fontSize: 13, color: COLORS.textSecondary, lineHeight: 20 },
  code: { fontWeight: "800", color: COLORS.textPrimary },
});
