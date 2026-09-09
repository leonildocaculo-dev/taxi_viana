import { useCallback, useEffect, useState } from "react";
import {
  ActivityIndicator,
  Dimensions,
  SafeAreaView,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { fetchUsers, fetchTripsByPeriod, AppUserProfile } from "../../services/firestore";
import {
  construirPeriodo,
  exportarCorridas,
  exportarUtilizadores,
  PeriodoTipo,
} from "../../services/export.service";
import { useToast } from "../../context/ToastContext";
import { COLORS, SHADOWS } from "../../utils/constants";
import { SidebarNav } from "../../components/ui/SidebarNav";
import { PassengerHeaderNav } from "../../components/ui/PassengerHeaderNav";

const PERIODOS: { tipo: PeriodoTipo; titulo: string; descricao: string }[] = [
  { tipo: "semanal", titulo: "Semanal", descricao: "Últimos 7 dias" },
  { tipo: "mensal", titulo: "Mensal", descricao: "Último mês" },
  { tipo: "anual", titulo: "Anual", descricao: "Último ano" },
  { tipo: "total", titulo: "Tudo", descricao: "Todo o histórico" },
];

/** Exportação de relatórios em Excel (.xlsx) para a gestão da frota. */
export default function GestorExports() {
  const { showSuccess, showError, showInfo } = useToast();

  const [periodo, setPeriodo] = useState<PeriodoTipo>("mensal");
  const [users, setUsers] = useState<AppUserProfile[]>([]);
  const [trips, setTrips] = useState<any[]>([]);
  const [carregando, setCarregando] = useState(true);
  const [aExportar, setAExportar] = useState<"users" | "trips" | null>(null);

  const { width } = Dimensions.get("window");
  const isLargeScreen = width >= 768;

  const carregarUsers = useCallback(async () => {
    try {
      setUsers(await fetchUsers());
    } catch (err) {
      console.warn("Aviso ao carregar utilizadores:", err);
    }
  }, []);

  // As corridas são recarregadas sempre que o período muda, para o número
  // apresentado no cartão corresponder exatamente ao que vai ser exportado.
  const carregarTrips = useCallback(async (tipo: PeriodoTipo) => {
    setCarregando(true);
    try {
      const { inicio } = construirPeriodo(tipo);
      setTrips(await fetchTripsByPeriod(inicio));
    } catch (err) {
      console.warn("Aviso ao carregar corridas:", err);
      setTrips([]);
    } finally {
      setCarregando(false);
    }
  }, []);

  useEffect(() => {
    carregarUsers();
  }, [carregarUsers]);

  useEffect(() => {
    carregarTrips(periodo);
  }, [periodo, carregarTrips]);

  const handleExportarUsers = async () => {
    if (users.length === 0) {
      showError("Não há utilizadores para exportar.");
      return;
    }

    setAExportar("users");
    try {
      await exportarUtilizadores(users);
      showSuccess(`Ficheiro Excel gerado com ${users.length} utilizador(es).`);
    } catch (err: any) {
      console.error("Erro ao exportar utilizadores:", err);
      showError(err?.message || "Não foi possível gerar o ficheiro Excel.");
    } finally {
      setAExportar(null);
    }
  };

  const handleExportarTrips = async () => {
    if (trips.length === 0) {
      showInfo("Não há corridas registadas neste período. Escolhe outro intervalo.");
      return;
    }

    setAExportar("trips");
    try {
      await exportarCorridas(trips, construirPeriodo(periodo));
      showSuccess(`Relatório gerado com ${trips.length} corrida(s).`);
    } catch (err: any) {
      console.error("Erro ao exportar corridas:", err);
      showError(err?.message || "Não foi possível gerar o relatório.");
    } finally {
      setAExportar(null);
    }
  };

  const concluidas = trips.filter((t) => String(t.status).toLowerCase() === "completed");
  const receita = concluidas.reduce(
    (total, t) => total + Number(t.tarifaKzs ?? t.estimatedCost ?? 0),
    0
  );

  return (
    <SafeAreaView style={styles.container}>
      <View style={{ flex: 1, flexDirection: isLargeScreen ? "row" : "column" }}>
        <SidebarNav />

        <View style={{ flex: 1 }}>
          <PassengerHeaderNav
            title="Relatórios em Excel"
            subtitle="Exportar utilizadores e corridas da frota"
          />

          <ScrollView contentContainerStyle={styles.content}>
            {/* CORRIDAS */}
            <View style={[styles.card, SHADOWS.small]}>
              <Text style={styles.cardTitulo}>Relatório de corridas</Text>
              <Text style={styles.cardSub}>
                Escolhe o período. O ficheiro inclui um resumo, a receita por rota, a receita
                por motorista e o detalhe de cada corrida.
              </Text>

              <View style={styles.periodoGrid}>
                {PERIODOS.map((p) => {
                  const ativo = periodo === p.tipo;
                  return (
                    <TouchableOpacity
                      key={p.tipo}
                      style={[styles.periodoChip, ativo && styles.periodoChipAtivo]}
                      onPress={() => setPeriodo(p.tipo)}
                      activeOpacity={0.85}
                    >
                      <Text style={[styles.periodoTitulo, ativo && styles.periodoTituloAtivo]}>
                        {p.titulo}
                      </Text>
                      <Text style={[styles.periodoDesc, ativo && styles.periodoDescAtiva]}>
                        {p.descricao}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>

              <View style={styles.resumoRow}>
                {carregando ? (
                  <ActivityIndicator color={COLORS.primary} />
                ) : (
                  <>
                    <View style={styles.resumoItem}>
                      <Text style={styles.resumoValor}>{trips.length}</Text>
                      <Text style={styles.resumoRotulo}>Corridas</Text>
                    </View>
                    <View style={styles.resumoItem}>
                      <Text style={styles.resumoValor}>{concluidas.length}</Text>
                      <Text style={styles.resumoRotulo}>Concluídas</Text>
                    </View>
                    <View style={styles.resumoItem}>
                      <Text style={[styles.resumoValor, { color: COLORS.success }]}>
                        {receita.toLocaleString("pt-PT")}
                      </Text>
                      <Text style={styles.resumoRotulo}>Receita (Kz)</Text>
                    </View>
                  </>
                )}
              </View>

              <TouchableOpacity
                style={[styles.btnPrincipal, aExportar === "trips" && styles.btnOcupado]}
                onPress={handleExportarTrips}
                disabled={aExportar !== null || carregando}
                activeOpacity={0.85}
              >
                {aExportar === "trips" ? (
                  <ActivityIndicator color="#FFFFFF" />
                ) : (
                  <Text style={styles.btnPrincipalTexto}>Exportar corridas em Excel</Text>
                )}
              </TouchableOpacity>
            </View>

            {/* UTILIZADORES */}
            <View style={[styles.card, SHADOWS.small]}>
              <Text style={styles.cardTitulo}>Lista de utilizadores</Text>
              <Text style={styles.cardSub}>
                Todos os perfis registados, com estado da conta, viatura associada e data de
                registo.
              </Text>

              <View style={styles.resumoRow}>
                <View style={styles.resumoItem}>
                  <Text style={styles.resumoValor}>{users.length}</Text>
                  <Text style={styles.resumoRotulo}>Total</Text>
                </View>
                <View style={styles.resumoItem}>
                  <Text style={styles.resumoValor}>
                    {users.filter((u) => u.tipo === "motorista").length}
                  </Text>
                  <Text style={styles.resumoRotulo}>Motoristas</Text>
                </View>
                <View style={styles.resumoItem}>
                  <Text style={[styles.resumoValor, { color: COLORS.warning }]}>
                    {users.filter((u) => u.status === "pendente_aprovacao").length}
                  </Text>
                  <Text style={styles.resumoRotulo}>Pendentes</Text>
                </View>
              </View>

              <TouchableOpacity
                style={[styles.btnPrincipal, aExportar === "users" && styles.btnOcupado]}
                onPress={handleExportarUsers}
                disabled={aExportar !== null}
                activeOpacity={0.85}
              >
                {aExportar === "users" ? (
                  <ActivityIndicator color="#FFFFFF" />
                ) : (
                  <Text style={styles.btnPrincipalTexto}>Exportar utilizadores em Excel</Text>
                )}
              </TouchableOpacity>
            </View>

            <Text style={styles.nota}>
              Depois de gerado, o telemóvel abre a folha de partilha: podes guardar o ficheiro,
              enviá-lo por e-mail ou WhatsApp. Os ficheiros abrem no Excel, no Google Sheets e no
              LibreOffice.
            </Text>
          </ScrollView>
        </View>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.background },
  content: { padding: 16, gap: 16, paddingBottom: 40 },
  card: {
    backgroundColor: COLORS.cardBg,
    borderRadius: 18,
    padding: 18,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  cardTitulo: { fontSize: 16, fontWeight: "800", color: COLORS.textPrimary },
  cardSub: { fontSize: 12, color: COLORS.textSecondary, marginTop: 4, lineHeight: 17 },
  periodoGrid: { flexDirection: "row", flexWrap: "wrap", gap: 8, marginTop: 16 },
  periodoChip: {
    flexGrow: 1,
    flexBasis: "45%",
    minWidth: 130,
    backgroundColor: COLORS.surface,
    borderRadius: 12,
    padding: 12,
    borderWidth: 1.5,
    borderColor: COLORS.border,
  },
  periodoChipAtivo: { backgroundColor: COLORS.primary, borderColor: COLORS.primary },
  periodoTitulo: { fontSize: 14, fontWeight: "800", color: COLORS.textPrimary },
  periodoTituloAtivo: { color: "#FFFFFF" },
  periodoDesc: { fontSize: 11, color: COLORS.textMuted, marginTop: 2 },
  periodoDescAtiva: { color: "rgba(255,255,255,0.85)" },
  resumoRow: {
    flexDirection: "row",
    justifyContent: "space-around",
    alignItems: "center",
    backgroundColor: COLORS.surface,
    borderRadius: 12,
    paddingVertical: 14,
    marginTop: 16,
    minHeight: 68,
  },
  resumoItem: { alignItems: "center" },
  resumoValor: { fontSize: 19, fontWeight: "800", color: COLORS.primary },
  resumoRotulo: { fontSize: 11, color: COLORS.textSecondary, marginTop: 2 },
  btnPrincipal: {
    marginTop: 16,
    backgroundColor: COLORS.primary,
    paddingVertical: 15,
    borderRadius: 14,
    alignItems: "center",
  },
  btnPrincipalTexto: { color: "#FFFFFF", fontWeight: "800", fontSize: 14 },
  btnOcupado: { opacity: 0.6 },
  nota: {
    fontSize: 12,
    color: COLORS.textMuted,
    lineHeight: 18,
    paddingHorizontal: 4,
  },
});
