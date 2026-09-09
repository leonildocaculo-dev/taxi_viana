import { useState, useEffect, useCallback } from "react";
import {
  View,
  Text,
  StyleSheet,
  SafeAreaView,
  TouchableOpacity,
  TextInput,
  ScrollView,
  Alert,
  ActivityIndicator,
} from "react-native";
import { useAuth } from "../../context/AuthContext";
import { createOccurrence, fetchOccurrencesByAuthor } from "../../services/firestore";
import { Ocorrencia } from "../../types/ocorrencia.types";
import { COLORS, SHADOWS } from "../../utils/constants";
import { PassengerHeaderNav } from "../../components/ui/PassengerHeaderNav";

export default function PassengerOcorrencias() {
  const { user } = useAuth();
  const [tipo, setTipo] = useState<"normal" | "emergencia">("normal");
  const [descricao, setDescricao] = useState("");
  const [localizacao, setLocalizacao] = useState("Viana Sede");
  const [enviando, setEnviando] = useState(false);
  const [minhasOcorrencias, setMinhasOcorrencias] = useState<Ocorrencia[]>([]);
  const [carregando, setCarregando] = useState(true);

  const carregarOcorrencias = useCallback(async () => {
    if (!user?.uid) {
      setCarregando(false);
      return;
    }
    try {
      // Apenas as ocorrencias criadas por este passageiro. Antes eram listadas
      // as ocorrencias de todos os utilizadores da frota.
      const res = await fetchOccurrencesByAuthor(user.uid);
      setMinhasOcorrencias(res);
    } catch {
      setMinhasOcorrencias([]);
    } finally {
      setCarregando(false);
    }
  }, [user?.uid]);

  useEffect(() => {
    carregarOcorrencias();
  }, [carregarOcorrencias]);

  const handleSubmeter = async () => {
    if (!descricao.trim()) {
      Alert.alert("Erro", "Por favor descreve a situação da ocorrência.");
      return;
    }

    setEnviando(true);
    try {
      if (!user?.uid) {
        Alert.alert("Sessao expirada", "Inicia sessao novamente para registar a ocorrencia.");
        return;
      }

      await createOccurrence({
        tipo,
        descricao: descricao.trim(),
        localizacao: localizacao || "Viana Sede",
        autorId: user.uid,
        autorTipo: "passageiro",
        passageiroId: user.uid,
        envolvidoNome: user.nome || user.email || "Passageiro Viana",
        envolvidoTelefone: user.telefone || "",
        status: "pendente",
      });

      Alert.alert("Sucesso", "Ocorrência registada com sucesso! A central de Viana foi notificada.");
      setDescricao("");
      carregarOcorrencias();
    } catch (e: any) {
      Alert.alert("Erro ao enviar", e.message || "Tenta novamente.");
    } finally {
      setEnviando(false);
    }
  };

  return (
    <SafeAreaView style={styles.container}>
      <View style={{ flex: 1 }}>
        <PassengerHeaderNav
          title="🚨 Reportar Ocorrência / SOS"
          subtitle="Central de Apoio ao Passageiro de Viana"
          showBack={true}
        />

        <ScrollView style={{ flex: 1 }} contentContainerStyle={{ paddingBottom: 30 }}>

          <View style={styles.content}>
            {/* FORMULÁRIO */}
            <View style={[styles.card, SHADOWS.medium]}>
              <Text style={styles.cardTitle}>Nova Ocorrência</Text>

              <Text style={styles.label}>Tipo de Incidente:</Text>
              <View style={styles.chipRow}>
                {[
                  { id: "normal", label: "📋 Operacional / Incidente" },
                  { id: "emergencia", label: "🚨 Emergência / SOS" },
                ].map((item) => (
                  <TouchableOpacity
                    key={item.id}
                    style={[styles.chip, tipo === item.id && styles.chipActive]}
                    onPress={() => setTipo(item.id as any)}
                  >
                    <Text style={[styles.chipText, tipo === item.id && styles.chipTextActive]}>
                      {item.label}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>

              <Text style={styles.label}>Localização em Viana:</Text>
              <TextInput
                style={styles.input}
                value={localizacao}
                onChangeText={setLocalizacao}
                placeholder="Ex: Estalagem, Zango 0, Km 18..."
                placeholderTextColor={COLORS.textMuted}
              />

              <Text style={styles.label}>Descrição Detalhada:</Text>
              <TextInput
                style={[styles.input, { height: 80, textAlignVertical: "top" }]}
                value={descricao}
                onChangeText={setDescricao}
                placeholder="Descreve o ocorrido para notificar a central..."
                placeholderTextColor={COLORS.textMuted}
                multiline
              />

              <TouchableOpacity
                style={[styles.submitBtn, enviando && { opacity: 0.6 }]}
                onPress={handleSubmeter}
                disabled={enviando}
              >
                {enviando ? (
                  <ActivityIndicator color="#fff" />
                ) : (
                  <Text style={styles.submitBtnText}>🚨 REGISTAR & NOTIFICAR CENTRAL</Text>
                )}
              </TouchableOpacity>
            </View>

            {/* MINHAS OCORRÊNCIAS */}
            <View style={{ marginTop: 24 }}>
              <Text style={styles.sectionTitle}>Histórico de Alertas Recentes</Text>
              {carregando ? (
                <ActivityIndicator color={COLORS.primary} style={{ marginTop: 10 }} />
              ) : minhasOcorrencias.length === 0 ? (
                <Text style={styles.emptyText}>Nenhuma ocorrência registada recentemente.</Text>
              ) : (
                minhasOcorrencias.map((item) => (
                  <View key={item.id} style={[styles.historyCard, SHADOWS.small]}>
                    <View style={styles.historyHeader}>
                      <Text style={styles.historyType}>
                        {item.tipo === "emergencia" ? "🚨 SOS / Emergência" : "📋 Operacional"}
                      </Text>
                      <View style={[styles.statusTag, item.status === "resolvido" ? styles.statusGreen : styles.statusYellow]}>
                        <Text style={styles.statusTagText}>
                          {item.status === "resolvido" ? "🟢 Resolvido" : "🟡 Pendente"}
                        </Text>
                      </View>
                    </View>
                    <Text style={styles.historyDesc}>{item.descricao}</Text>
                    <Text style={styles.historyLoc}>📍 {item.localizacao || "Viana Sede"}</Text>
                  </View>
                ))
              )}
            </View>
          </View>
        </ScrollView>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.background },
  header: {
    backgroundColor: COLORS.primaryDark,
    paddingHorizontal: 20,
    paddingVertical: 18,
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
  },
  backBtn: { padding: 4 },
  backText: { color: "#fff", fontWeight: "700" },
  headerTitle: { color: "#fff", fontSize: 16, fontWeight: "800" },
  headerSub: { color: "rgba(255,255,255,0.7)", fontSize: 11 },
  content: { padding: 16 },
  card: { backgroundColor: "#fff", borderRadius: 16, padding: 16, borderWidth: 1, borderColor: COLORS.border },
  cardTitle: { fontSize: 16, fontWeight: "800", color: COLORS.textPrimary, marginBottom: 14 },
  label: { fontSize: 12, fontWeight: "700", color: COLORS.textSecondary, marginBottom: 6, marginTop: 10 },
  chipRow: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  chip: { backgroundColor: COLORS.surface, borderWidth: 1, borderColor: COLORS.border, paddingHorizontal: 10, paddingVertical: 6, borderRadius: 8 },
  chipActive: { backgroundColor: COLORS.primary, borderColor: COLORS.primary },
  chipText: { fontSize: 11, fontWeight: "700", color: COLORS.textSecondary },
  chipTextActive: { color: "#fff" },
  input: { backgroundColor: COLORS.surface, borderWidth: 1, borderColor: COLORS.border, borderRadius: 10, padding: 10, fontSize: 13, color: COLORS.textPrimary },
  submitBtn: { backgroundColor: COLORS.danger, marginTop: 16, paddingVertical: 12, borderRadius: 10, alignItems: "center" },
  submitBtnText: { color: "#fff", fontWeight: "800", fontSize: 13 },
  sectionTitle: { fontSize: 15, fontWeight: "800", color: COLORS.textPrimary, marginBottom: 10 },
  emptyText: { color: COLORS.textMuted, fontSize: 12 },
  historyCard: { backgroundColor: "#fff", borderRadius: 12, padding: 14, marginBottom: 10, borderWidth: 1, borderColor: COLORS.border },
  historyHeader: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: 6 },
  historyType: { fontSize: 13, fontWeight: "800", color: COLORS.textPrimary },
  statusTag: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 6 },
  statusGreen: { backgroundColor: COLORS.successBg },
  statusYellow: { backgroundColor: COLORS.warningBg },
  statusTagText: { fontSize: 10, fontWeight: "800" },
  historyDesc: { fontSize: 12, color: COLORS.textSecondary, marginBottom: 4 },
  historyLoc: { fontSize: 11, fontWeight: "700", color: COLORS.textMuted },
});
