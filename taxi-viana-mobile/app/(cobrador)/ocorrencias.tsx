import React, { useState } from "react";
import {
  View,
  Text,
  StyleSheet,
  SafeAreaView,
  TextInput,
  ScrollView,
  Alert,
  TouchableOpacity,
} from "react-native";
import { useRouter } from "expo-router";
import { COLORS } from "../../utils/constants";
import { Button } from "@/components/ui/Button";
import { useAuth } from "../../context/AuthContext";
import { saveOccurrence } from "../../services/firestore";

const TIPOS_OCORRENCIA = [
  "Avaria Mecânica",
  "Conflito com Passageiro",
  "Excesso de Lotação",
  "Problema de Trânsito",
  "Outro",
];

export default function RegisterOccurrence() {
  const router = useRouter();
  const { user } = useAuth();
  const [tipo, setTipo] = useState(TIPOS_OCORRENCIA[0]);
  const [descricao, setDescricao] = useState("");
  const [loading, setLoading] = useState(false);
  
  const handleSave = async () => {
    if (!descricao) {
      Alert.alert("Erro", "Por favor, descreve o que aconteceu.");
      return;
    }

    setLoading(true);
    try {
      await saveOccurrence(user!, { tipo: "normal", descricao: `[${tipo}] ${descricao}` });
      Alert.alert("Sucesso", "Ocorrência registrada com sucesso.");
      router.back();
    } catch (error) {
      console.error("Erro ao registrar ocorrência:", error);
      Alert.alert("Erro", "Não foi possível registrar a ocorrência.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <SafeAreaView style={styles.safe}>
      <View style={styles.header}>
        <Button 
          title="←" 
          onPress={() => router.back()} 
          variant="outline" 
          style={styles.backBtn}
          textStyle={{ fontSize: 20 }}
        />
        <Text style={styles.title}>Nova Ocorrência</Text>
      </View>

      <ScrollView contentContainerStyle={styles.content}>
        <Text style={styles.label}>Tipo de Ocorrência</Text>
        <View style={styles.typesContainer}>
          {TIPOS_OCORRENCIA.map((item) => (
            <TouchableOpacity 
              key={item} 
              style={[
                styles.typeTag, 
                tipo === item && styles.typeTagActive
              ]}
              onPress={() => setTipo(item)}
            >
              <Text style={[
                styles.typeText,
                tipo === item && styles.typeTextActive
              ]}>{item}</Text>
            </TouchableOpacity>
          ))}
        </View>

        <Text style={styles.label}>Descrição Detalhada</Text>
        <TextInput
          style={styles.input}
          placeholder="Explica o que aconteceu..."
          multiline
          numberOfLines={6}
          textAlignVertical="top"
          value={descricao}
          onChangeText={setDescricao}
        />

        <Button 
          title="REGISTRAR AGORA" 
          onPress={handleSave} 
          loading={loading}
          style={styles.saveBtn}
        />
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: {
    flex: 1,
    backgroundColor: "#FFFFFF",
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    padding: 20,
    borderBottomWidth:1,
    borderBottomColor: "#EEF2FF",
  },
  backBtn: {
    width: 45,
    height: 45,
    marginRight: 15,
  },
  title: {
    fontSize: 20,
    fontWeight: "800",
    color: "#1A1D2E",
  },
  content: {
    padding: 20,
  },
  label: {
    fontSize: 14,
    fontWeight: "700",
    color: "#8A94A6",
    marginBottom: 12,
    marginTop: 10,
  },
  typesContainer: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 10,
    marginBottom: 24,
  },
  typeTag: {
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 12,
    backgroundColor: "#F7F9FC",
    borderWidth: 1,
    borderColor: "#DDE3F0",
  },
  typeTagActive: {
    backgroundColor: COLORS.primary,
    borderColor: COLORS.primary,
  },
  typeText: {
    fontSize: 14,
    color: "#3D4A5C",
    fontWeight: "600",
  },
  typeTextActive: {
    color: "#FFFFFF",
  },
  input: {
    backgroundColor: "#F7F9FC",
    borderRadius: 16,
    padding: 16,
    fontSize: 16,
    color: "#1A1D2E",
    borderWidth: 1,
    borderColor: "#DDE3F0",
    minHeight: 150,
    marginBottom: 30,
  },
  saveBtn: {
    width: "100%",
  }
});
