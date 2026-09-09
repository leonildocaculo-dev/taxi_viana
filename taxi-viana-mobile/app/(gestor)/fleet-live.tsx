import { useEffect, useMemo, useState } from "react";
import {
  ActivityIndicator,
  Dimensions,
  FlatList,
  Linking,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { useRouter } from "expo-router";
import { collection, onSnapshot, query, where } from "firebase/firestore";
import { db } from "../../services/firebase";
import { toDateSafe } from "../../services/firestore";
import { buildMapsUrl } from "../../services/location.service";
import { useToast } from "../../context/ToastContext";
import { COLORS, SHADOWS } from "../../utils/constants";
import { SidebarNav } from "../../components/ui/SidebarNav";

/** "há 12 s", "há 4 min", "há 2 h" — legível de relance no centro de comando. */
function timeAgo(value: any): string {
  const date = toDateSafe(value);
  if (!date) return "sem sinal";

  const seconds = Math.max(0, Math.floor((Date.now() - date.getTime()) / 1000));
  if (seconds < 60) return `há ${seconds} s`;
  if (seconds < 3600) return `há ${Math.floor(seconds / 60)} min`;
  if (seconds < 86400) return `há ${Math.floor(seconds / 3600)} h`;
  return `há ${Math.floor(seconds / 86400)} d`;
}

/** Considera-se sinal recente até 2 minutos sem atualização. */
function isFresh(value: any): boolean {
  const date = toDateSafe(value);
  if (!date) return false;
  return Date.now() - date.getTime() < 2 * 60 * 1000;
}

export default function GestorFleetLive() {
  const router = useRouter();
  const { showError } = useToast();
  const [taxis, setTaxis] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [tick, setTick] = useState(0);

  const { width } = Dimensions.get("window");
  const isLargeScreen = width >= 768;

  useEffect(() => {
    const q = query(collection(db, "active_taxis"), where("status", "in", ["ativo", "online"]));
    const unsubscribe = onSnapshot(
      q,
      (snapshot) => {
        setTaxis(snapshot.docs.map((docSnap) => ({ id: docSnap.id, ...docSnap.data() })));
        setLoading(false);
      },
      (error) => {
        console.warn("Aviso ao escutar a frota ao vivo:", error);
        setTaxis([]);
        setLoading(false);
      }
    );

    return () => unsubscribe();
  }, []);

  // Re-renderiza periodicamente para os rótulos "há X min" continuarem corretos.
  useEffect(() => {
    const interval = setInterval(() => setTick((t) => t + 1), 30000);
    return () => clearInterval(interval);
  }, []);

  const withSignal = useMemo(
    () => taxis.filter((t) => typeof t.latitude === "number" && typeof t.longitude === "number"),
    [taxis]
  );

  const handleOpenMaps = async (taxi: any) => {
    const url = buildMapsUrl(taxi.latitude, taxi.longitude, taxi.nome || "Táxi Viana");
    try {
      const supported = await Linking.canOpenURL(url);
      if (!supported) {
        showError("Nenhuma aplicação de mapas disponível neste dispositivo.");
        return;
      }
      await Linking.openURL(url);
    } catch (err) {
      console.warn("Aviso ao abrir a aplicação de mapas:", err);
      showError("Não foi possível abrir a aplicação de mapas.");
    }
  };

  return (
    <View
      style={{
        flex: 1,
        flexDirection: isLargeScreen ? "row" : "column",
        backgroundColor: COLORS.background,
      }}
    >
      <SidebarNav />

      <View style={{ flex: 1 }}>
        <View style={styles.header}>
          <TouchableOpacity onPress={() => router.back()} style={styles.backBtn}>
            <Text style={styles.backText}>← Voltar</Text>
          </TouchableOpacity>
          <View style={{ flex: 1 }}>
            <Text style={styles.title}>🚖 Frota ao Vivo</Text>
            <Text style={styles.subtitle}>
              {taxis.length} viatura(s) em serviço · {withSignal.length} com posição GPS
            </Text>
          </View>
        </View>

        {loading ? (
          <View style={styles.centered}>
            <ActivityIndicator size="large" color={COLORS.primary} />
          </View>
        ) : (
          <FlatList
            data={taxis}
            keyExtractor={(item) => item.id}
            extraData={tick}
            contentContainerStyle={styles.list}
            ListEmptyComponent={
              <View style={styles.empty}>
                <Text style={styles.emptyIcon}>🚖</Text>
                <Text style={styles.emptyTitle}>Nenhuma viatura em serviço</Text>
                <Text style={styles.emptySub}>
                  Assim que um motorista ativar o turno, a viatura aparece aqui em tempo real.
                </Text>
              </View>
            }
            renderItem={({ item }) => {
              const hasGps =
                typeof item.latitude === "number" && typeof item.longitude === "number";
              const fresh = isFresh(item.last_seen);

              return (
                <View style={[styles.card, SHADOWS.small]}>
                  <View style={styles.cardHeader}>
                    <View style={{ flexDirection: "row", alignItems: "center", gap: 8, flex: 1 }}>
                      <View
                        style={[
                          styles.statusDot,
                          { backgroundColor: fresh ? COLORS.success : COLORS.textMuted },
                        ]}
                      />
                      <Text style={styles.driverName} numberOfLines={1}>
                        {item.nome || "Motorista"}
                      </Text>
                    </View>
                    <Text style={[styles.lastSeen, fresh && { color: COLORS.success }]}>
                      {timeAgo(item.last_seen)}
                    </Text>
                  </View>

                  <Text style={styles.detail}>
                    📍 Rota: {item.routeName || "Sem rota atribuída"}
                  </Text>

                  {hasGps ? (
                    <Text style={styles.coords}>
                      🛰️ {item.latitude.toFixed(5)}, {item.longitude.toFixed(5)}
                    </Text>
                  ) : (
                    <Text style={styles.noCoords}>🛰️ Sem posição GPS recebida</Text>
                  )}

                  {hasGps ? (
                    <TouchableOpacity
                      style={styles.mapBtn}
                      onPress={() => handleOpenMaps(item)}
                      activeOpacity={0.85}
                    >
                      <Text style={styles.mapBtnText}>📍 Abrir no mapa do telemóvel</Text>
                    </TouchableOpacity>
                  ) : null}
                </View>
              );
            }}
          />
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  header: {
    backgroundColor: COLORS.primaryDark,
    paddingHorizontal: 20,
    paddingVertical: 20,
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  backBtn: { padding: 4 },
  backText: { color: "#FFFFFF", fontWeight: "600" },
  title: { color: "#FFFFFF", fontSize: 18, fontWeight: "800" },
  subtitle: { color: "rgba(255,255,255,0.75)", fontSize: 12, marginTop: 2 },
  centered: { flex: 1, alignItems: "center", justifyContent: "center" },
  list: { padding: 16, gap: 12 },
  card: {
    backgroundColor: COLORS.cardBg,
    borderRadius: 16,
    padding: 16,
    borderWidth: 1,
    borderColor: COLORS.border,
    gap: 6,
  },
  cardHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 10,
    marginBottom: 4,
  },
  statusDot: { width: 10, height: 10, borderRadius: 5 },
  driverName: { flex: 1, fontSize: 15, fontWeight: "800", color: COLORS.textPrimary },
  lastSeen: { fontSize: 11, fontWeight: "700", color: COLORS.textMuted },
  detail: { fontSize: 13, color: COLORS.textSecondary },
  coords: { fontSize: 12, color: COLORS.textSecondary, fontWeight: "700" },
  noCoords: { fontSize: 12, color: COLORS.textMuted, fontStyle: "italic" },
  mapBtn: {
    marginTop: 10,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.primary,
    borderRadius: 12,
    paddingVertical: 11,
    alignItems: "center",
  },
  mapBtnText: { fontSize: 13, fontWeight: "800", color: COLORS.primary },
  empty: { alignItems: "center", paddingTop: 80, paddingHorizontal: 24 },
  emptyIcon: { fontSize: 48, marginBottom: 12 },
  emptyTitle: { fontSize: 17, fontWeight: "800", color: COLORS.textPrimary },
  emptySub: {
    fontSize: 13,
    color: COLORS.textSecondary,
    marginTop: 6,
    textAlign: "center",
    lineHeight: 19,
  },
});
