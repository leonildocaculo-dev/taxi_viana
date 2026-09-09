import React, { useEffect, useState, useMemo } from "react";
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  SafeAreaView,
  TextInput,
  ActivityIndicator,
  Alert,
  ScrollView,
  Modal,
} from "react-native";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useAuth } from "../../context/AuthContext";
import { useToast } from "../../context/ToastContext";
import { fetchFixedRoutes, DEFAULT_VIANA_ROUTES } from "../../services/firestore";
import { captureCurrentPosition, describeGpsFailure } from "../../services/location.service";
import { FixedRoute } from "../../types/route.types";
import { COLORS, SHADOWS } from "../../utils/constants";
import { PassengerHeaderNav } from "../../components/ui/PassengerHeaderNav";

import { KotaAssistant } from "../../components/ui/KotaAssistant";

export default function RequestRide() {
  const router = useRouter();
  const { user } = useAuth();
  const { showSuccess, showError, showInfo } = useToast();

  // Paragens pré-selecionadas no ecrã inicial chegam por parâmetro de rota.
  const params = useLocalSearchParams<{ origem?: string; destino?: string }>();

  const [pickup, setPickup] = useState(params.origem || "");
  const [dest, setDest] = useState(params.destino || "");
  const [fixedRoutes, setFixedRoutes] = useState<FixedRoute[]>([]);
  const [selectedRoute, setSelectedRoute] = useState<FixedRoute | null>(null);
  const [loading, setLoading] = useState(false);
  const [fetchingRoutes, setFetchingRoutes] = useState(true);
  const [step, setStep] = useState<1 | 2>(1);

  // Modais de Seleção de Paragens
  const [originModalOpen, setOriginModalOpen] = useState(false);
  const [destModalOpen, setDestModalOpen] = useState(false);
  const [searchOriginFilter, setSearchOriginFilter] = useState("");
  const [searchDestFilter, setSearchDestFilter] = useState("");

  useEffect(() => {
    loadRoutes();
  }, []);

  const loadRoutes = async () => {
    try {
      const data = await fetchFixedRoutes();
      if (data && data.length > 0) {
        setFixedRoutes(data);
      } else {
        setFixedRoutes(DEFAULT_VIANA_ROUTES.map((r, i) => ({ id: `default-${i}`, ...r })));
      }
    } catch (e) {
      console.warn("Erro ao carregar rotas fixas do Firestore:", e);
      setFixedRoutes(DEFAULT_VIANA_ROUTES.map((r, i) => ({ id: `default-${i}`, ...r })));
    } finally {
      setFetchingRoutes(false);
    }
  };

  // 1. LISTA ÚNICA DE TODAS AS PARAGENS DE ORIGEM REGISTADAS EM VIANA
  const allOrigins = useMemo(() => {
    const setOrig = new Set<string>();
    fixedRoutes.forEach((r) => {
      if (r.origem) setOrig.add(r.origem);
    });
    return Array.from(setOrig).sort();
  }, [fixedRoutes]);

  // 2. LISTA DE DESTINOS DISPONÍVEIS PARA A ORIGEM SELECCIONADA
  const availableDestinations = useMemo(() => {
    if (!pickup) {
      const setDest = new Set<string>();
      fixedRoutes.forEach((r) => {
        if (r.destino) setDest.add(r.destino);
      });
      return Array.from(setDest).sort();
    }
    const matching = fixedRoutes.filter(
      (r) => r.origem.toLowerCase().trim() === pickup.toLowerCase().trim()
    );
    const dests = matching.map((r) => r.destino);
    return Array.from(new Set(dests)).sort();
  }, [fixedRoutes, pickup]);

  // AUTO-CORRESPONDÊNCIA DE ROTA QUANDO ORIGEM E DESTINO SÃO ESCOLHIDOS
  useEffect(() => {
    if (!pickup || !dest) {
      setSelectedRoute(null);
      return;
    }
    const matched = fixedRoutes.find(
      (r) =>
        r.origem.toLowerCase().trim() === pickup.toLowerCase().trim() &&
        r.destino.toLowerCase().trim() === dest.toLowerCase().trim()
    );
    if (matched) {
      setSelectedRoute(matched);
    } else {
      setSelectedRoute(null);
    }
  }, [pickup, dest, fixedRoutes]);

  const handleSelectRouteCard = (route: FixedRoute) => {
    setSelectedRoute(route);
    setPickup(route.origem);
    setDest(route.destino);
  };

  const handleSelectOriginStop = (stopName: string) => {
    setPickup(stopName);
    setOriginModalOpen(false);
    setSearchOriginFilter("");
    // Se o destino atual já não for válido para esta origem, reseta-o
    if (dest) {
      const isValidDest = fixedRoutes.some(
        (r) =>
          r.origem.toLowerCase().trim() === stopName.toLowerCase().trim() &&
          r.destino.toLowerCase().trim() === dest.toLowerCase().trim()
      );
      if (!isValidDest) {
        setDest("");
      }
    }
  };

  const handleSelectDestStop = (stopName: string) => {
    setDest(stopName);
    setDestModalOpen(false);
    setSearchDestFilter("");
  };

  const handleEstimate = () => {
    if (!pickup.trim() || !dest.trim()) {
      Alert.alert("Campos Obrigatórios", "Por favor seleciona ou indica a paragem de Origem e Destino em Viana.");
      return;
    }
    setStep(2);
  };

  const [metodoPagamento, setMetodoPagamento] = useState<"dinheiro" | "express" | "carteira">("dinheiro");

  const handleConfirmRide = async () => {
    if (!user) {
      showError("Inicia sessão para solicitares uma viagem.");
      return;
    }

    if (!pickup.trim() || !dest.trim()) {
      showError("Seleciona a paragem de partida e a de destino.");
      return;
    }

    setLoading(true);
    try {
      // A paragem escolhida é a referência oficial do pedido; o GPS é capturado
      // em silêncio como apoio para o motorista e para a central. Se falhar, a
      // chamada é criada na mesma — o passageiro não fica bloqueado.
      const { position, reason } = await captureCurrentPosition({ timeoutMs: 8000 });

      const finalPrice = selectedRoute ? selectedRoute.tarifaFixa : 300;

      const { createTripRequest } = await import("../../services/firestore");
      const { requestId } = await createTripRequest(
        user,
        { address: pickup },
        { address: dest },
        finalPrice,
        pickup,
        dest,
        metodoPagamento,
        position
      );

      showSuccess(`Chamada enviada aos táxis da rota. Tarifa: ${finalPrice} Kzs.`);
      if (!position) {
        showInfo(describeGpsFailure(reason));
      }

      router.replace({ pathname: "/(passenger)/ride-active" as any, params: { requestId } });
    } catch (error: any) {
      console.error("Erro ao criar pedido de viagem:", error);
      showError(
        error?.code === "permission-denied"
          ? "Sem permissão para criar a chamada. Contacta a gestão do Táxi Viana."
          : "Não foi possível criar a chamada de táxi. Verifica a ligação e tenta novamente."
      );
    } finally {
      setLoading(false);
    }
  };

  const currentPrice = selectedRoute ? selectedRoute.tarifaFixa : 300;

  const filteredOrigins = allOrigins.filter((o) =>
    o.toLowerCase().includes(searchOriginFilter.toLowerCase())
  );

  const filteredDestinations = availableDestinations.filter((d) =>
    d.toLowerCase().includes(searchDestFilter.toLowerCase())
  );

  return (
    <SafeAreaView style={styles.container}>
      <View style={{ flex: 1 }}>
        <PassengerHeaderNav
          title={step === 1 ? "Solicitar Táxi Viana" : "Confirmar Pedido"}
          subtitle="Rotas Oficiais & Tarifas em Kz"
          showBack={true}
        />

        <View style={{ flex: 1 }}>
          {step === 1 ? (
            <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
              {/* ASSISTENTE KOTA IA EM DESTAQUE */}
              <KotaAssistant
                explanation="Kota: Escolhi as melhores rotas reguladas de Viana. Fala comigo por voz ou seleciona a paragem de partida!"
                style={{ marginBottom: 16 }}
              />

              {/* SELEÇÃO RÁPIDA DE ROTAS POPULARES */}
              <Text style={styles.sectionTitle}>📍 Rotas Registadas em Viana (Tarifa Fixa)</Text>

              {fetchingRoutes ? (
                <ActivityIndicator color={COLORS.primary} style={{ marginVertical: 15 }} />
              ) : (
                <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.routesScroll}>
                  {fixedRoutes.slice(0, 15).map((r) => (
                    <TouchableOpacity
                      key={r.id}
                      style={[
                        styles.routeCard,
                        selectedRoute?.id === r.id && styles.routeCardSelected,
                      ]}
                      onPress={() => handleSelectRouteCard(r)}
                      activeOpacity={0.8}
                    >
                      <View style={styles.routeHeaderRow}>
                        <Text style={styles.routeBadgeText}>TARIFA REGULADA</Text>
                      </View>
                      <Text style={styles.routeCardTitle} numberOfLines={1}>
                        📍 {r.origem} ➔ {r.destino}
                      </Text>
                      <View style={styles.routeFooterRow}>
                        <Text style={styles.routeCardPrice}>{r.tarifaFixa} Kzs</Text>
                        <Text style={styles.routeTimeText}>⏱️ {r.duracaoEstimadaMinutos || 20} min</Text>
                      </View>
                    </TouchableOpacity>
                  ))}
                </ScrollView>
              )}

              {/* CAMPO 1: ORIGEM (LOCAL DE PARTIDA) COM DROPDOWN DE PARAGENS */}
              <View style={styles.inputGroup}>
                <Text style={styles.label}>1. Selecionar Paragem de Origem (Local de Partida)</Text>
                <TouchableOpacity
                  style={styles.pickerSelectorBtn}
                  onPress={() => setOriginModalOpen(true)}
                  activeOpacity={0.8}
                >
                  <Text style={styles.pickerIcon}>🟢</Text>
                  <Text style={[styles.pickerValueText, !pickup && styles.placeholderText]}>
                    {pickup || "Seleciona a paragem de partida em Viana..."}
                  </Text>
                  <Text style={styles.pickerArrow}>▼</Text>
                </TouchableOpacity>
              </View>

              {/* CAMPO 2: DESTINO COM DROPDOWN DE PARAGENS */}
              <View style={styles.inputGroup}>
                <Text style={styles.label}>2. Selecionar Paragem de Destino</Text>
                <TouchableOpacity
                  style={styles.pickerSelectorBtn}
                  onPress={() => setDestModalOpen(true)}
                  activeOpacity={0.8}
                >
                  <Text style={styles.pickerIcon}>🔴</Text>
                  <Text style={[styles.pickerValueText, !dest && styles.placeholderText]}>
                    {dest || "Seleciona a paragem de destino..."}
                  </Text>
                  <Text style={styles.pickerArrow}>▼</Text>
                </TouchableOpacity>
              </View>

              {/* CARD DE DETALHE DA ROTA CORRESPONDENTE */}
              {pickup && dest ? (
                <View style={[styles.routeMatchCard, SHADOWS.small]}>
                  <View style={styles.matchBadge}>
                    <Text style={styles.matchBadgeText}>ROTA SELECCIONADA</Text>
                  </View>
                  <Text style={styles.matchTitle}>
                    {pickup} ➔ {dest}
                  </Text>
                  <View style={styles.matchDetailsRow}>
                    <Text style={styles.matchPrice}>Tarifa: {currentPrice} Kzs</Text>
                    <Text style={styles.matchTime}>
                      Estimativa: {selectedRoute?.duracaoEstimadaMinutos || 25} minutos
                    </Text>
                  </View>
                </View>
              ) : null}

              <TouchableOpacity style={styles.btn} onPress={handleEstimate} activeOpacity={0.85}>
                <Text style={styles.btnText}>Ver Resumo da Viagem ➔</Text>
              </TouchableOpacity>
            </ScrollView>
          ) : (
            <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
              <View style={styles.priceCard}>
                <Text style={styles.priceLabel}>
                  {selectedRoute ? "Tarifa Fixa Regulada (Viana)" : "Tarifa Estimada Regulada"}
                </Text>
                <Text style={styles.priceValue}>{currentPrice} Kzs</Text>
                <Text style={styles.distanceText}>
                  {selectedRoute
                    ? `Percurso: ${selectedRoute.origem} ➔ ${selectedRoute.destino}`
                    : `Percurso: ${pickup} ➔ ${dest}`}
                </Text>
              </View>

              <View style={styles.infoGroup}>
                <Text style={styles.infoLabel}>🟢 Paragem de Partida:</Text>
                <Text style={styles.infoText}>{pickup}</Text>

                <Text style={[styles.infoLabel, { marginTop: 16 }]}>🔴 Paragem de Destino:</Text>
                <Text style={styles.infoText}>{dest}</Text>

                <Text style={[styles.infoLabel, { marginTop: 16 }]}>⏱️ Duração Estimada:</Text>
                <Text style={styles.infoText}>{selectedRoute?.duracaoEstimadaMinutos || 20} minutos</Text>
              </View>

              <Text style={styles.sectionTitle}>Forma de Pagamento</Text>
              <View style={styles.paymentRow}>
                <TouchableOpacity
                  style={[styles.paymentChip, metodoPagamento === "dinheiro" && styles.paymentChipActive]}
                  onPress={() => setMetodoPagamento("dinheiro")}
                >
                  <Text style={[styles.paymentChipText, metodoPagamento === "dinheiro" && styles.paymentChipTextActive]}>
                    💵 Dinheiro Físico
                  </Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[styles.paymentChip, metodoPagamento === "express" && styles.paymentChipActive]}
                  onPress={() => setMetodoPagamento("express")}
                >
                  <Text style={[styles.paymentChipText, metodoPagamento === "express" && styles.paymentChipTextActive]}>
                    💳 Multicaixa Express
                  </Text>
                </TouchableOpacity>
              </View>

              <TouchableOpacity
                style={[styles.confirmBtn, loading && { opacity: 0.6 }]}
                onPress={handleConfirmRide}
                disabled={loading}
                activeOpacity={0.85}
              >
                {loading ? (
                  <ActivityIndicator color="#fff" />
                ) : (
                  <Text style={styles.confirmBtnText}>CHAMAR TÁXI AGORA ({currentPrice} Kzs)</Text>
                )}
              </TouchableOpacity>

              <TouchableOpacity style={styles.backStepBtn} onPress={() => setStep(1)}>
                <Text style={styles.backStepText}>← Alterar Paragens ou Rota</Text>
              </TouchableOpacity>
            </ScrollView>
          )}
        </View>
      </View>

      {/* ========================================================================= */}
      {/* MODAL DE SELEÇÃO DA PARAGEM DE ORIGEM                                     */}
      {/* ========================================================================= */}
      <Modal visible={originModalOpen} animationType="slide" transparent>
        <View style={styles.modalOverlay}>
          <View style={[styles.modalCard, SHADOWS.large]}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>🟢 Selecionar Paragem de Origem</Text>
              <TouchableOpacity onPress={() => setOriginModalOpen(false)} style={styles.modalCloseBtn}>
                <Text style={styles.modalCloseText}>✕ Fechar</Text>
              </TouchableOpacity>
            </View>

            <TextInput
              style={styles.modalSearchInput}
              placeholder="Pesquisar paragem (ex: Estalagem, Mercado, Zango)..."
              value={searchOriginFilter}
              onChangeText={setSearchOriginFilter}
            />

            <ScrollView style={{ flex: 1 }} contentContainerStyle={{ gap: 8 }}>
              {filteredOrigins.map((orig, idx) => (
                <TouchableOpacity
                  key={idx}
                  style={[styles.stopOptionItem, pickup === orig && styles.stopOptionItemSelected]}
                  onPress={() => handleSelectOriginStop(orig)}
                >
                  <Text style={styles.stopOptionIcon}>📍</Text>
                  <Text style={[styles.stopOptionText, pickup === orig && styles.stopOptionTextSelected]}>
                    {orig}
                  </Text>
                </TouchableOpacity>
              ))}
            </ScrollView>
          </View>
        </View>
      </Modal>

      {/* ========================================================================= */}
      {/* MODAL DE SELEÇÃO DA PARAGEM DE DESTINO                                    */}
      {/* ========================================================================= */}
      <Modal visible={destModalOpen} animationType="slide" transparent>
        <View style={styles.modalOverlay}>
          <View style={[styles.modalCard, SHADOWS.large]}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>🔴 Selecionar Paragem de Destino</Text>
              <TouchableOpacity onPress={() => setDestModalOpen(false)} style={styles.modalCloseBtn}>
                <Text style={styles.modalCloseText}>✕ Fechar</Text>
              </TouchableOpacity>
            </View>

            <TextInput
              style={styles.modalSearchInput}
              placeholder="Pesquisar destino em Viana..."
              value={searchDestFilter}
              onChangeText={setSearchDestFilter}
            />

            <ScrollView style={{ flex: 1 }} contentContainerStyle={{ gap: 8 }}>
              {filteredDestinations.map((dst, idx) => (
                <TouchableOpacity
                  key={idx}
                  style={[styles.stopOptionItem, dest === dst && styles.stopOptionItemSelected]}
                  onPress={() => handleSelectDestStop(dst)}
                >
                  <Text style={styles.stopOptionIcon}>🎯</Text>
                  <Text style={[styles.stopOptionText, dest === dst && styles.stopOptionTextSelected]}>
                    {dst}
                  </Text>
                </TouchableOpacity>
              ))}
            </ScrollView>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#F8FAFC" },
  content: { padding: 20 },
  sectionTitle: { fontSize: 15, fontWeight: "800", color: COLORS.textPrimary, marginBottom: 12 },
  routesScroll: { marginBottom: 20 },
  routeCard: {
    backgroundColor: "#FFFFFF",
    borderWidth: 1.5,
    borderColor: "#E2E8F0",
    borderRadius: 14,
    padding: 12,
    marginRight: 10,
    width: 220,
    justifyContent: "space-between",
  },
  routeCardSelected: { borderColor: COLORS.primary, backgroundColor: "#EFF6FF" },
  routeHeaderRow: { marginBottom: 4 },
  routeBadgeText: { fontSize: 9, fontWeight: "800", color: COLORS.primary },
  routeCardTitle: { fontSize: 13, fontWeight: "800", color: COLORS.textPrimary },
  routeFooterRow: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginTop: 8 },
  routeCardPrice: { fontSize: 15, fontWeight: "800", color: COLORS.primary },
  routeTimeText: { fontSize: 11, color: COLORS.textMuted, fontWeight: "600" },
  inputGroup: { marginBottom: 16 },
  label: { fontSize: 13, fontWeight: "700", color: "#475569", marginBottom: 8 },
  pickerSelectorBtn: {
    backgroundColor: "#FFFFFF",
    borderWidth: 1.5,
    borderColor: "#CBD5E1",
    borderRadius: 14,
    paddingHorizontal: 16,
    paddingVertical: 14,
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  pickerIcon: { fontSize: 14 },
  pickerValueText: { flex: 1, fontSize: 14, fontWeight: "700", color: COLORS.textPrimary },
  placeholderText: { color: "#94A3B8", fontWeight: "500" },
  pickerArrow: { fontSize: 12, color: "#94A3B8", fontWeight: "800" },
  routeMatchCard: {
    backgroundColor: COLORS.primaryDark,
    borderRadius: 16,
    padding: 16,
    marginBottom: 20,
  },
  matchBadge: {
    backgroundColor: COLORS.accent,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
    alignSelf: "flex-start",
    marginBottom: 6,
  },
  matchBadgeText: { color: COLORS.primaryDark, fontSize: 10, fontWeight: "800" },
  matchTitle: { color: "#FFFFFF", fontSize: 16, fontWeight: "800" },
  matchDetailsRow: { flexDirection: "row", justifyContent: "space-between", marginTop: 8 },
  matchPrice: { color: COLORS.accent, fontSize: 14, fontWeight: "800" },
  matchTime: { color: "rgba(255,255,255,0.8)", fontSize: 12 },
  btn: {
    backgroundColor: COLORS.primary,
    borderRadius: 14,
    paddingVertical: 16,
    alignItems: "center",
    marginTop: 10,
  },
  btnText: { color: "#fff", fontSize: 16, fontWeight: "bold" },
  priceCard: {
    backgroundColor: "#FFFFFF",
    borderRadius: 20,
    padding: 20,
    alignItems: "center",
    marginBottom: 20,
    borderWidth: 1.5,
    borderColor: COLORS.border,
  },
  priceLabel: { fontSize: 13, color: "#64748B", fontWeight: "700" },
  priceValue: { fontSize: 36, fontWeight: "800", color: COLORS.primary, marginVertical: 4 },
  distanceText: { fontSize: 14, color: "#475569", fontWeight: "700" },
  infoGroup: { backgroundColor: "#FFFFFF", padding: 16, borderRadius: 16, marginBottom: 20, borderWidth: 1, borderColor: COLORS.border },
  infoLabel: { fontSize: 12, color: "#94A3B8", fontWeight: "bold" },
  infoText: { fontSize: 15, fontWeight: "700", color: "#1E293B", marginTop: 2 },
  paymentRow: { flexDirection: "row", gap: 10, marginBottom: 20 },
  paymentChip: {
    flex: 1,
    backgroundColor: "#FFFFFF",
    borderWidth: 1.5,
    borderColor: "#E2E8F0",
    borderRadius: 14,
    paddingVertical: 14,
    alignItems: "center",
  },
  paymentChipActive: { backgroundColor: COLORS.primary, borderColor: COLORS.primary },
  paymentChipText: { fontSize: 13, fontWeight: "bold", color: "#475569" },
  paymentChipTextActive: { color: "#fff" },
  confirmBtn: {
    backgroundColor: COLORS.primary,
    borderRadius: 14,
    paddingVertical: 16,
    alignItems: "center",
  },
  confirmBtnText: { color: "#fff", fontSize: 15, fontWeight: "800" },
  backStepBtn: { alignItems: "center", marginTop: 14, paddingVertical: 10 },
  backStepText: { color: COLORS.primary, fontWeight: "700", fontSize: 13 },

  // STYLES DOS MODAIS DE SELEÇÃO DE PARAGENS
  modalOverlay: {
    flex: 1,
    backgroundColor: "rgba(15, 23, 42, 0.6)",
    justifyContent: "flex-end",
  },
  modalCard: {
    backgroundColor: "#FFFFFF",
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    height: "75%",
    padding: 20,
  },
  modalHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 14,
  },
  modalTitle: { fontSize: 16, fontWeight: "800", color: COLORS.textPrimary },
  modalCloseBtn: {
    backgroundColor: "#F1F5F9",
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 8,
  },
  modalCloseText: { color: "#475569", fontWeight: "800", fontSize: 12 },
  modalSearchInput: {
    backgroundColor: "#F8FAFC",
    borderWidth: 1,
    borderColor: "#CBD5E1",
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 10,
    fontSize: 14,
    marginBottom: 14,
  },
  stopOptionItem: {
    backgroundColor: "#F8FAFC",
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 12,
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    borderWidth: 1,
    borderColor: "#E2E8F0",
  },
  stopOptionItemSelected: {
    backgroundColor: "#EFF6FF",
    borderColor: COLORS.primary,
  },
  stopOptionIcon: { fontSize: 16 },
  stopOptionText: { fontSize: 14, fontWeight: "700", color: COLORS.textPrimary },
  stopOptionTextSelected: { color: COLORS.primary, fontWeight: "800" },
});
