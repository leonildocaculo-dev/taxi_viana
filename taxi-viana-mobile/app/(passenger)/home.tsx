import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  ActivityIndicator,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { useRouter } from "expo-router";
import { collection, onSnapshot, query, where } from "firebase/firestore";
import { db } from "../../services/firebase";
import {
  fetchFixedRoutes,
  DEFAULT_VIANA_ROUTES,
  ACTIVE_TRIP_STATUSES,
  normalizeTripStatus,
} from "../../services/firestore";
import { FixedRoute } from "../../types/route.types";
import { useAuth } from "../../context/AuthContext";
import { COLORS, SHADOWS } from "../../utils/constants";
import { Button } from "../../components/ui/Button";
import { PassengerHeaderNav } from "../../components/ui/PassengerHeaderNav";
import { StopPickerModal } from "../../components/ui/StopPickerModal";
import { SOSButton } from "../../components/ui/SOSButton";

const ACTIVE_TRIP_LABELS: Record<string, string> = {
  waiting: "À espera de um táxi",
  driver_on_the_way: "Táxi a caminho da tua paragem",
  arrived: "O táxi chegou à paragem",
  passenger_onboard: "Embarque confirmado",
  started: "Em viagem",
  in_progress: "Em viagem",
};

export default function PassengerHome() {
  const router = useRouter();
  const { user } = useAuth();

  const [activeTaxis, setActiveTaxis] = useState<any[]>([]);
  const [activeRequest, setActiveRequest] = useState<any>(null);
  const [routes, setRoutes] = useState<FixedRoute[]>([]);
  const [loadingRoutes, setLoadingRoutes] = useState(true);

  const [origem, setOrigem] = useState("");
  const [destino, setDestino] = useState("");
  const [originPickerOpen, setOriginPickerOpen] = useState(false);
  const [destPickerOpen, setDestPickerOpen] = useState(false);

  // Chamada em curso do proprio passageiro: sem isto, quem fechasse a app a
  // meio de uma viagem nao tinha forma de voltar ao ecra de acompanhamento.
  useEffect(() => {
    if (!user?.uid) {
      setActiveRequest(null);
      return;
    }

    const q = query(
      collection(db, "trip_requests"),
      where("passengerId", "==", user.uid),
      where("status", "in", ["waiting", ...ACTIVE_TRIP_STATUSES])
    );
    const unsubscribe = onSnapshot(
      q,
      (snapshot) => {
        const list = snapshot.docs.map((d) => ({ id: d.id, ...(d.data() as any) }));
        setActiveRequest(list[0] || null);
      },
      (err) => console.warn("Aviso ao escutar a chamada em curso:", err)
    );

    return () => unsubscribe();
  }, [user?.uid]);

  useEffect(() => {
    const q = query(collection(db, "active_taxis"), where("status", "in", ["ativo", "online"]));
    const unsubscribe = onSnapshot(
      q,
      (snapshot) => {
        setActiveTaxis(snapshot.docs.map((docSnap) => ({ id: docSnap.id, ...docSnap.data() })));
      },
      (err) => console.warn("Aviso ao escutar táxis ativos:", err)
    );

    return () => unsubscribe();
  }, []);

  const loadRoutes = useCallback(async () => {
    try {
      const data = await fetchFixedRoutes();
      setRoutes(
        data && data.length > 0
          ? data
          : DEFAULT_VIANA_ROUTES.map((r, i) => ({ id: `default-${i}`, ...r }))
      );
    } catch (err) {
      console.warn("Aviso ao carregar rotas:", err);
      setRoutes(DEFAULT_VIANA_ROUTES.map((r, i) => ({ id: `default-${i}`, ...r })));
    } finally {
      setLoadingRoutes(false);
    }
  }, []);

  useEffect(() => {
    loadRoutes();
  }, [loadRoutes]);

  // Paragens de partida registadas nas rotas oficiais de Viana.
  const origins = useMemo(
    () => Array.from(new Set(routes.map((r) => r.origem).filter(Boolean))).sort(),
    [routes]
  );

  // Destinos servidos a partir da paragem escolhida (ou todos, se ainda não escolheu).
  const destinations = useMemo(() => {
    const source = origem
      ? routes.filter((r) => r.origem.toLowerCase().trim() === origem.toLowerCase().trim())
      : routes;
    return Array.from(new Set(source.map((r) => r.destino).filter(Boolean))).sort();
  }, [routes, origem]);

  const matchedRoute = useMemo(() => {
    if (!origem || !destino) return null;
    return (
      routes.find(
        (r) =>
          r.origem.toLowerCase().trim() === origem.toLowerCase().trim() &&
          r.destino.toLowerCase().trim() === destino.toLowerCase().trim()
      ) || null
    );
  }, [routes, origem, destino]);

  const frequentRoutes = useMemo(() => routes.slice(0, 6), [routes]);

  const handleSelectOrigin = (stopName: string) => {
    setOrigem(stopName);
    setOriginPickerOpen(false);

    // Se o destino já não for servido por esta paragem, é limpo.
    if (destino) {
      const stillValid = routes.some(
        (r) =>
          r.origem.toLowerCase().trim() === stopName.toLowerCase().trim() &&
          r.destino.toLowerCase().trim() === destino.toLowerCase().trim()
      );
      if (!stillValid) setDestino("");
    }
  };

  const goToRequest = (params?: { origem?: string; destino?: string }) => {
    router.push({
      pathname: "/(passenger)/request-ride" as any,
      params: {
        origem: params?.origem ?? origem,
        destino: params?.destino ?? destino,
      },
    });
  };

  return (
    <View style={styles.container}>
      <PassengerHeaderNav
        title="Taxi Viana"
        subtitle={
          activeTaxis.length === 1
            ? "1 táxi em serviço em Viana"
            : `${activeTaxis.length} táxis em serviço em Viana`
        }
      />

      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        {/* VIAGEM EM CURSO */}
        {activeRequest ? (
          <TouchableOpacity
            style={[styles.activeTripCard, SHADOWS.medium]}
            onPress={() =>
              router.push({
                pathname: "/(passenger)/ride-active" as any,
                params: { requestId: activeRequest.id },
              })
            }
            activeOpacity={0.85}
          >
            <Text style={styles.activeTripTag}>VIAGEM EM CURSO</Text>
            <Text style={styles.activeTripRoute} numberOfLines={1}>
              {activeRequest.originStopName || "Origem"} ➔ {activeRequest.destinationStopName || "Destino"}
            </Text>
            <Text style={styles.activeTripStatus}>
              {ACTIVE_TRIP_LABELS[normalizeTripStatus(activeRequest.status)] || "Em curso"} · toca para acompanhar
            </Text>
          </TouchableOpacity>
        ) : null}

        {/* SAUDAÇÃO */}
        <View>
          <Text style={styles.greeting}>Olá, {user?.nome || user?.email || "Passageiro"}</Text>
          <Text style={styles.headline}>Para onde desejas ir hoje?</Text>
        </View>

        {/* SELEÇÃO DE PARAGENS */}
        <View style={[styles.card, SHADOWS.medium]}>
          <Text style={styles.fieldLabel}>🟢 Onde estou</Text>
          <TouchableOpacity
            style={styles.selector}
            onPress={() => setOriginPickerOpen(true)}
            activeOpacity={0.8}
          >
            <Text style={[styles.selectorText, !origem && styles.selectorPlaceholder]}>
              {origem || "Selecionar paragem de partida"}
            </Text>
            <Text style={styles.selectorArrow}>▼</Text>
          </TouchableOpacity>

          <Text style={[styles.fieldLabel, { marginTop: 16 }]}>🔴 Para onde vou</Text>
          <TouchableOpacity
            style={styles.selector}
            onPress={() => setDestPickerOpen(true)}
            activeOpacity={0.8}
          >
            <Text style={[styles.selectorText, !destino && styles.selectorPlaceholder]}>
              {destino || "Selecionar paragem de destino"}
            </Text>
            <Text style={styles.selectorArrow}>▼</Text>
          </TouchableOpacity>

          {matchedRoute ? (
            <View style={styles.fareBox}>
              <Text style={styles.fareLabel}>Tarifa regulada</Text>
              <Text style={styles.fareValue}>{matchedRoute.tarifaFixa} Kzs</Text>
            </View>
          ) : null}

          <Button
            title="SOLICITAR TÁXI AGORA"
            onPress={() => goToRequest()}
            disabled={!origem || !destino}
            style={{ marginTop: 18 }}
          />

          {!origem || !destino ? (
            <Text style={styles.hint}>
              Escolhe a paragem de partida e o destino para continuar.
            </Text>
          ) : null}
        </View>

        {/* ROTAS FREQUENTES */}
        <View>
          <Text style={styles.sectionTitle}>📍 Rotas frequentes em Viana</Text>
          {loadingRoutes ? (
            <ActivityIndicator color={COLORS.primary} style={{ marginTop: 16 }} />
          ) : (
            <View style={styles.routeGrid}>
              {frequentRoutes.map((route) => (
                <TouchableOpacity
                  key={route.id}
                  style={[styles.routeCard, SHADOWS.small]}
                  onPress={() => {
                    setOrigem(route.origem);
                    setDestino(route.destino);
                    goToRequest({ origem: route.origem, destino: route.destino });
                  }}
                  activeOpacity={0.85}
                >
                  <Text style={styles.routeBadge}>TARIFA FIXA</Text>
                  <Text style={styles.routeName} numberOfLines={2}>
                    {route.origem} ➔ {route.destino}
                  </Text>
                  <View style={styles.routeFooter}>
                    <Text style={styles.routePrice}>{route.tarifaFixa} Kzs</Text>
                    <Text style={styles.routeTime}>⏱️ {route.duracaoEstimadaMinutos || 20} min</Text>
                  </View>
                </TouchableOpacity>
              ))}
            </View>
          )}
        </View>

        {/* ATALHOS */}
        <View style={styles.shortcutRow}>
          <TouchableOpacity
            style={[styles.shortcut, SHADOWS.small]}
            onPress={() => router.push("/(passenger)/active-taxis" as any)}
          >
            <Text style={styles.shortcutIcon}>🚖</Text>
            <Text style={styles.shortcutText}>Táxis ativos</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.shortcut, SHADOWS.small]}
            onPress={() => router.push("/(passenger)/history" as any)}
          >
            <Text style={styles.shortcutIcon}>📜</Text>
            <Text style={styles.shortcutText}>Histórico</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.shortcut, SHADOWS.small]}
            onPress={() => router.push("/(passenger)/ocorrencias" as any)}
          >
            <Text style={styles.shortcutIcon}>📋</Text>
            <Text style={styles.shortcutText}>Ocorrências</Text>
          </TouchableOpacity>
        </View>

        {/* SEGURANÇA */}
        <View style={[styles.sosCard, SHADOWS.small]}>
          <View style={{ flex: 1, paddingRight: 12 }}>
            <Text style={styles.sosTitle}>Precisas de ajuda urgente?</Text>
            <Text style={styles.sosSub}>
              O SOS envia a tua localização GPS à central do Táxi Viana.
            </Text>
          </View>
          <SOSButton compact />
        </View>
      </ScrollView>

      <StopPickerModal
        visible={originPickerOpen}
        title="Selecionar paragem de partida"
        icon="🟢"
        placeholder="Pesquisar paragem (ex: Estalagem, Zango)..."
        emptyText="Nenhuma paragem de partida registada."
        options={origins}
        selected={origem}
        onSelect={handleSelectOrigin}
        onClose={() => setOriginPickerOpen(false)}
      />

      <StopPickerModal
        visible={destPickerOpen}
        title="Selecionar paragem de destino"
        icon="🔴"
        placeholder="Pesquisar destino..."
        emptyText="Nenhum destino disponível a partir desta paragem."
        options={destinations}
        selected={destino}
        onSelect={(stopName) => {
          setDestino(stopName);
          setDestPickerOpen(false);
        }}
        onClose={() => setDestPickerOpen(false)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.background },
  content: { padding: 20, gap: 22, paddingBottom: 40 },
  activeTripCard: {
    backgroundColor: COLORS.primaryDark,
    borderRadius: 18,
    padding: 18,
    borderWidth: 2,
    borderColor: COLORS.accent,
  },
  activeTripTag: { fontSize: 10, fontWeight: "900", color: COLORS.accent, letterSpacing: 1 },
  activeTripRoute: { fontSize: 16, fontWeight: "800", color: "#FFFFFF", marginTop: 6 },
  activeTripStatus: { fontSize: 12, color: "rgba(255,255,255,0.85)", marginTop: 4 },
  greeting: { fontSize: 15, color: COLORS.textSecondary, fontWeight: "600" },
  headline: { fontSize: 24, fontWeight: "800", color: COLORS.textPrimary, marginTop: 4 },
  card: {
    backgroundColor: COLORS.cardBg,
    borderRadius: 20,
    padding: 20,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  fieldLabel: { fontSize: 13, fontWeight: "800", color: COLORS.textSecondary, marginBottom: 8 },
  selector: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    backgroundColor: COLORS.surface,
    borderRadius: 14,
    borderWidth: 1.5,
    borderColor: COLORS.border,
    paddingHorizontal: 16,
    paddingVertical: 16,
  },
  selectorText: { flex: 1, fontSize: 15, fontWeight: "700", color: COLORS.textPrimary },
  selectorPlaceholder: { color: COLORS.textMuted, fontWeight: "600" },
  selectorArrow: { fontSize: 12, color: COLORS.primary, fontWeight: "800" },
  fareBox: {
    marginTop: 16,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    backgroundColor: COLORS.accentLight,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  fareLabel: { fontSize: 12, fontWeight: "700", color: COLORS.primaryDark },
  fareValue: { fontSize: 18, fontWeight: "900", color: COLORS.primaryDark },
  hint: { fontSize: 12, color: COLORS.textMuted, textAlign: "center", marginTop: 10 },
  sectionTitle: { fontSize: 16, fontWeight: "800", color: COLORS.textPrimary, marginBottom: 12 },
  routeGrid: { flexDirection: "row", flexWrap: "wrap", gap: 12 },
  routeCard: {
    flexGrow: 1,
    flexBasis: "45%",
    minWidth: 150,
    backgroundColor: COLORS.cardBg,
    borderRadius: 16,
    padding: 14,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  routeBadge: { fontSize: 9, fontWeight: "800", color: COLORS.primary, marginBottom: 6 },
  routeName: { fontSize: 13, fontWeight: "800", color: COLORS.textPrimary, minHeight: 34 },
  routeFooter: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginTop: 10,
  },
  routePrice: { fontSize: 15, fontWeight: "900", color: COLORS.success },
  routeTime: { fontSize: 11, color: COLORS.textMuted, fontWeight: "600" },
  shortcutRow: { flexDirection: "row", gap: 12 },
  shortcut: {
    flex: 1,
    backgroundColor: COLORS.cardBg,
    borderRadius: 16,
    paddingVertical: 16,
    alignItems: "center",
    borderWidth: 1,
    borderColor: COLORS.border,
    gap: 6,
  },
  shortcutIcon: { fontSize: 22 },
  shortcutText: { fontSize: 12, fontWeight: "700", color: COLORS.textSecondary },
  sosCard: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: COLORS.cardBg,
    borderRadius: 16,
    padding: 16,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  sosTitle: { fontSize: 14, fontWeight: "800", color: COLORS.textPrimary },
  sosSub: { fontSize: 12, color: COLORS.textSecondary, marginTop: 2, lineHeight: 17 },
});
