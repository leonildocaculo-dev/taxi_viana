import { useCallback, useEffect, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Dimensions,
  FlatList,
  RefreshControl,
  SafeAreaView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { collection, onSnapshot } from "firebase/firestore";
import { db } from "../../services/firebase";
import {
  fetchUsers,
  approveUser,
  rejectUser,
  toDateSafe,
  AppUserProfile,
} from "../../services/firestore";
import { useToast } from "../../context/ToastContext";
import { COLORS, SHADOWS } from "../../utils/constants";
import { SidebarNav } from "../../components/ui/SidebarNav";
import { PassengerHeaderNav } from "../../components/ui/PassengerHeaderNav";

const ROLE_LABEL: Record<string, string> = {
  motorista: "Motorista",
  cobrador: "Cobrador",
  passageiro: "Passageiro",
  gestor: "Gestor",
};

/**
 * Validação de contas novas.
 *
 * Motoristas e cobradores que se registam sozinhos entram como
 * "pendente_aprovacao" e não conseguem usar a aplicação até serem validados
 * aqui. Ao aprovar um motorista que submeteu dados de viatura, a viatura é
 * criada e a tripulação fica ligada — só o Gestor tem essa permissão.
 */
export default function GestorApprovals() {
  const { showSuccess, showError } = useToast();
  const [todos, setTodos] = useState<AppUserProfile[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [aProcessar, setAProcessar] = useState<string | null>(null);

  const { width } = Dimensions.get("window");
  const isLargeScreen = width >= 768;

  const carregar = useCallback(async () => {
    try {
      setTodos(await fetchUsers());
    } catch (err) {
      console.warn("Aviso ao carregar utilizadores:", err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    // Em tempo real: uma conta acabada de criar aparece aqui sem recarregar.
    const unsub = onSnapshot(
      collection(db, "users"),
      () => carregar(),
      (err) => {
        console.warn("Aviso ao escutar utilizadores:", err);
        carregar();
      }
    );
    return () => unsub();
  }, [carregar]);

  const pendentes = todos.filter((u) => u.status === "pendente_aprovacao");

  const handleAprovar = (user: AppUserProfile) => {
    Alert.alert(
      "Aprovar conta",
      `Confirmas a aprovação de ${user.nome || user.email} como ${
        ROLE_LABEL[user.tipo || ""] || user.tipo
      }?` +
        (user.veiculoPendente
          ? `\n\nA viatura ${user.veiculoPendente.matricula} vai ser registada na frota e associada a este motorista.`
          : ""),
      [
        { text: "Cancelar", style: "cancel" },
        {
          text: "Aprovar",
          onPress: async () => {
            setAProcessar(user.uid);
            try {
              const { veiculoId, avisos } = await approveUser(user, todos);

              showSuccess(
                veiculoId
                  ? `${user.nome || user.email} aprovado e ligado à viatura.`
                  : `${user.nome || user.email} aprovado. Já pode entrar na aplicação.`
              );

              // Os avisos descrevem o que ficou por fazer (viatura em falta,
              // motorista não encontrado). A conta foi mesmo aprovada — isto é
              // trabalho de seguimento, não um erro.
              if (avisos.length) {
                Alert.alert("Conta aprovada, com pendências", avisos.join("\n\n"));
              }
            } catch (err: any) {
              console.error("Erro ao aprovar:", err);
              showError(err?.message || "Não foi possível aprovar a conta.");
            } finally {
              setAProcessar(null);
            }
          },
        },
      ]
    );
  };

  const handleRejeitar = (user: AppUserProfile) => {
    Alert.alert(
      "Recusar registo",
      `Recusar o registo de ${user.nome || user.email}? A conta fica bloqueada, mas o registo ` +
        "mantém-se para consulta.",
      [
        { text: "Cancelar", style: "cancel" },
        {
          text: "Recusar",
          style: "destructive",
          onPress: async () => {
            setAProcessar(user.uid);
            try {
              await rejectUser(user);
              showSuccess("Registo recusado. A conta ficou bloqueada.");
            } catch (err: any) {
              console.error("Erro ao recusar:", err);
              showError(err?.message || "Não foi possível recusar o registo.");
            } finally {
              setAProcessar(null);
            }
          },
        },
      ]
    );
  };

  return (
    <SafeAreaView style={styles.container}>
      <View style={{ flex: 1, flexDirection: isLargeScreen ? "row" : "column" }}>
        <SidebarNav />

        <View style={{ flex: 1 }}>
          <PassengerHeaderNav
            title="Validação de Contas"
            subtitle={
              loading
                ? "A carregar..."
                : `${pendentes.length} conta(s) à espera de aprovação`
            }
          />

          {loading ? (
            <View style={styles.centered}>
              <ActivityIndicator size="large" color={COLORS.primary} />
            </View>
          ) : (
            <FlatList
              data={pendentes}
              keyExtractor={(item) => item.uid}
              contentContainerStyle={
                pendentes.length === 0 ? styles.emptyContainer : styles.list
              }
              refreshControl={
                <RefreshControl
                  refreshing={refreshing}
                  onRefresh={async () => {
                    setRefreshing(true);
                    await carregar();
                    setRefreshing(false);
                  }}
                  colors={[COLORS.primary]}
                />
              }
              ListEmptyComponent={
                <View style={styles.empty}>
                  <Text style={styles.emptyTitle}>Nada por validar</Text>
                  <Text style={styles.emptySub}>
                    Quando um motorista ou cobrador se registar na aplicação, a conta aparece
                    aqui à espera da tua aprovação.
                  </Text>
                </View>
              }
              renderItem={({ item }) => {
                const ocupado = aProcessar === item.uid;
                const registo = toDateSafe(item.createdAt);

                return (
                  <View style={[styles.card, SHADOWS.small]}>
                    <View style={styles.cardHeader}>
                      <View style={{ flex: 1 }}>
                        <Text style={styles.nome}>{item.nome || "Sem nome"}</Text>
                        <Text style={styles.email}>{item.email}</Text>
                      </View>
                      <View style={styles.roleBadge}>
                        <Text style={styles.roleBadgeText}>
                          {ROLE_LABEL[item.tipo || ""] || item.tipo}
                        </Text>
                      </View>
                    </View>

                    {item.telefone ? (
                      <Text style={styles.linha}>Telefone: {item.telefone}</Text>
                    ) : null}
                    {registo ? (
                      <Text style={styles.linha}>
                        Registado em: {registo.toLocaleString("pt-PT")}
                      </Text>
                    ) : null}

                    {item.veiculoPendente ? (
                      <View style={styles.pedidoBox}>
                        <Text style={styles.pedidoTitulo}>Viatura submetida no registo</Text>
                        <Text style={styles.pedidoTexto}>
                          {item.veiculoPendente.modelo} · {item.veiculoPendente.matricula} ·{" "}
                          {item.veiculoPendente.capacidade} lugares
                        </Text>
                        <Text style={styles.pedidoNota}>
                          Ao aprovar, a viatura é registada na frota e ligada a este motorista.
                        </Text>
                      </View>
                    ) : null}

                    {item.tipo === "cobrador" && (item.motoristaNome || item.motoristaPendente) ? (
                      <View style={styles.pedidoBox}>
                        <Text style={styles.pedidoTitulo}>Motorista indicado</Text>
                        <Text style={styles.pedidoTexto}>
                          {item.motoristaNome || item.motoristaPendente?.contacto}
                        </Text>
                        <Text style={styles.pedidoNota}>
                          {item.motoristaNome
                            ? "Ao aprovar, fica associado à viatura deste motorista."
                            : "Ao aprovar, o contacto é procurado entre os motoristas registados e a ligação é feita automaticamente."}
                        </Text>
                      </View>
                    ) : null}

                    <View style={styles.acoes}>
                      <TouchableOpacity
                        style={[styles.btnRecusar, ocupado && styles.btnOcupado]}
                        onPress={() => handleRejeitar(item)}
                        disabled={ocupado}
                      >
                        <Text style={styles.btnRecusarTexto}>Recusar</Text>
                      </TouchableOpacity>

                      <TouchableOpacity
                        style={[styles.btnAprovar, ocupado && styles.btnOcupado]}
                        onPress={() => handleAprovar(item)}
                        disabled={ocupado}
                      >
                        {ocupado ? (
                          <ActivityIndicator size="small" color="#FFFFFF" />
                        ) : (
                          <Text style={styles.btnAprovarTexto}>Aprovar</Text>
                        )}
                      </TouchableOpacity>
                    </View>
                  </View>
                );
              }}
            />
          )}
        </View>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.background },
  centered: { flex: 1, alignItems: "center", justifyContent: "center" },
  list: { padding: 16, gap: 12 },
  emptyContainer: { flexGrow: 1, justifyContent: "center", padding: 24 },
  empty: { alignItems: "center" },
  emptyTitle: { fontSize: 17, fontWeight: "800", color: COLORS.textPrimary },
  emptySub: {
    fontSize: 13,
    color: COLORS.textSecondary,
    marginTop: 8,
    textAlign: "center",
    lineHeight: 19,
  },
  card: {
    backgroundColor: COLORS.cardBg,
    borderRadius: 16,
    padding: 16,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderLeftWidth: 4,
    borderLeftColor: COLORS.warning,
  },
  cardHeader: { flexDirection: "row", alignItems: "flex-start", gap: 10, marginBottom: 8 },
  nome: { fontSize: 16, fontWeight: "800", color: COLORS.textPrimary },
  email: { fontSize: 13, color: COLORS.textSecondary, marginTop: 2 },
  roleBadge: {
    backgroundColor: COLORS.accentLight,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 8,
  },
  roleBadgeText: { fontSize: 11, fontWeight: "800", color: COLORS.primaryDark },
  linha: { fontSize: 12, color: COLORS.textSecondary, marginTop: 2 },
  pedidoBox: {
    marginTop: 12,
    backgroundColor: COLORS.surface,
    borderRadius: 12,
    padding: 12,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  pedidoTitulo: { fontSize: 11, fontWeight: "800", color: COLORS.primary },
  pedidoTexto: { fontSize: 13, fontWeight: "700", color: COLORS.textPrimary, marginTop: 3 },
  pedidoNota: { fontSize: 11, color: COLORS.textMuted, marginTop: 4, lineHeight: 15 },
  acoes: { flexDirection: "row", gap: 10, marginTop: 16 },
  btnRecusar: {
    flex: 1,
    paddingVertical: 13,
    borderRadius: 12,
    alignItems: "center",
    backgroundColor: COLORS.dangerBg,
  },
  btnRecusarTexto: { color: COLORS.danger, fontWeight: "800", fontSize: 13 },
  btnAprovar: {
    flex: 2,
    paddingVertical: 13,
    borderRadius: 12,
    alignItems: "center",
    backgroundColor: COLORS.success,
  },
  btnAprovarTexto: { color: "#FFFFFF", fontWeight: "800", fontSize: 13 },
  btnOcupado: { opacity: 0.6 },
});
