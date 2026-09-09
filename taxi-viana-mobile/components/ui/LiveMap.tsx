import React, { useMemo, useRef } from "react";
import { ActivityIndicator, Platform, StyleSheet, Text, View } from "react-native";
import { WebView } from "react-native-webview";
import { COLORS } from "../../utils/constants";

export type MapMarkerKind = "motorista" | "passageiro" | "eu" | "paragem";

export interface MapMarker {
  id: string;
  latitude: number;
  longitude: number;
  kind: MapMarkerKind;
  title?: string;
  subtitle?: string;
}

interface LiveMapProps {
  markers: MapMarker[];
  /** Centro inicial. Por omissão, o município de Viana. */
  center?: { latitude: number; longitude: number };
  zoom?: number;
  style?: any;
  onSelectMarker?: (id: string) => void;
}

/** Centro de Viana (Angola) — usado quando ainda não há posição conhecida. */
export const VIANA_CENTER = { latitude: -8.9036, longitude: 13.3741 };

const ICONS: Record<MapMarkerKind, { emoji: string; color: string }> = {
  motorista: { emoji: "🚖", color: "#1D4ED8" },
  passageiro: { emoji: "🧍", color: "#B45309" },
  eu: { emoji: "📍", color: "#15803D" },
  paragem: { emoji: "🚏", color: "#6B7280" },
};

const isValid = (lat: any, lng: any) =>
  typeof lat === "number" && typeof lng === "number" &&
  Number.isFinite(lat) && Number.isFinite(lng) &&
  Math.abs(lat) <= 90 && Math.abs(lng) <= 180;

/**
 * Mapa ao vivo assente em OpenStreetMap + Leaflet dentro de uma WebView.
 *
 * Escolha deliberada: não usa o SDK do Google Maps, por isso não precisa de
 * chave de API nem gera custos — o serviço de mapas é totalmente gratuito.
 * A app continua sem depender dos Google Play Services.
 */
export function LiveMap({ markers, center, zoom = 12, style, onSelectMarker }: LiveMapProps) {
  const webRef = useRef<WebView>(null);

  const valid = useMemo(
    () => (markers || []).filter((m) => isValid(m.latitude, m.longitude)),
    [markers]
  );

  const html = useMemo(() => {
    const focus = center && isValid(center.latitude, center.longitude) ? center : VIANA_CENTER;

    const markerScript = valid
      .map((m) => {
        const icon = ICONS[m.kind] || ICONS.paragem;
        // JSON.stringify trata todo o escape dos textos injetados no script.
        return [
          "addMarker(",
          [
            JSON.stringify(m.id),
            m.latitude,
            m.longitude,
            JSON.stringify(icon.emoji),
            JSON.stringify(icon.color),
            JSON.stringify(m.title || ""),
            JSON.stringify(m.subtitle || ""),
          ].join(", "),
          ");",
        ].join("");
      })
      .join("\n");

    return `<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no" />
  <link rel="stylesheet" href="https://unpkg.com/leaflet@1.9.4/dist/leaflet.css" />
  <script src="https://unpkg.com/leaflet@1.9.4/dist/leaflet.js"></script>
  <style>
    html, body, #map { width: 100%; height: 100%; margin: 0; padding: 0; background: #e5e7eb; }
    .pin { display:flex; align-items:center; justify-content:center;
           width:34px; height:34px; border-radius:50%; background:#fff;
           border:2.5px solid #999; font-size:18px; line-height:1;
           box-shadow:0 2px 6px rgba(0,0,0,.35); }
    .leaflet-popup-content { font-family: system-ui, -apple-system, sans-serif; font-size: 13px; margin: 10px 12px; }
    .leaflet-popup-content b { display:block; margin-bottom:2px; }
    .offline { position:absolute; inset:0; display:flex; align-items:center; justify-content:center;
               text-align:center; padding:24px; font-family:system-ui,sans-serif; color:#5C6470; font-size:14px; }
  </style>
</head>
<body>
  <div id="map"></div>
  <script>
    var map = L.map('map', { zoomControl: true, attributionControl: true })
                .setView([${focus.latitude}, ${focus.longitude}], ${zoom});

    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19,
      attribution: '&copy; OpenStreetMap'
    }).addTo(map);

    var bounds = [];

    function addMarker(id, lat, lng, emoji, color, title, subtitle) {
      var icon = L.divIcon({
        className: '',
        html: '<div class="pin" style="border-color:' + color + '">' + emoji + '</div>',
        iconSize: [34, 34],
        iconAnchor: [17, 17],
        popupAnchor: [0, -18]
      });
      var marker = L.marker([lat, lng], { icon: icon }).addTo(map);
      if (title) { marker.bindPopup('<b>' + title + '</b>' + (subtitle ? subtitle : '')); }
      marker.on('click', function () {
        if (window.ReactNativeWebView) {
          window.ReactNativeWebView.postMessage(JSON.stringify({ type: 'marker', id: id }));
        }
      });
      bounds.push([lat, lng]);
    }

    ${markerScript}

    // Enquadra todos os marcadores; com um só, mantém um zoom confortável.
    if (bounds.length > 1) { map.fitBounds(bounds, { padding: [50, 50], maxZoom: 15 }); }
    else if (bounds.length === 1) { map.setView(bounds[0], 14); }
  </script>
</body>
</html>`;
  }, [valid, center, zoom]);

  if (Platform.OS === "web") {
    // Na web usamos um iframe: a WebView do React Native não existe no browser.
    return (
      <View style={[styles.container, style]}>
        {/* @ts-ignore elemento HTML suportado pelo react-native-web */}
        <iframe title="Mapa ao vivo" srcDoc={html} style={{ width: "100%", height: "100%", border: "none" }} />
      </View>
    );
  }

  return (
    <View style={[styles.container, style]}>
      <WebView
        ref={webRef}
        originWhitelist={["*"]}
        source={{ html }}
        style={styles.webview}
        javaScriptEnabled
        domStorageEnabled
        startInLoadingState
        renderLoading={() => (
          <View style={styles.loading}>
            <ActivityIndicator size="large" color={COLORS.primary} />
            <Text style={styles.loadingText}>A carregar o mapa...</Text>
          </View>
        )}
        renderError={() => (
          <View style={styles.loading}>
            <Text style={styles.errorIcon}>🗺️</Text>
            <Text style={styles.loadingText}>
              Não foi possível carregar o mapa.{"\n"}Verifica a ligação à internet.
            </Text>
          </View>
        )}
        onMessage={(event) => {
          try {
            const data = JSON.parse(event.nativeEvent.data);
            if (data?.type === "marker" && onSelectMarker) onSelectMarker(data.id);
          } catch {
            // Mensagem não reconhecida — ignorada de propósito.
          }
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, overflow: "hidden", backgroundColor: "#E5E7EB" },
  webview: { flex: 1, backgroundColor: "transparent" },
  loading: {
    ...StyleSheet.absoluteFillObject,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#E5E7EB",
    padding: 24,
  },
  loadingText: { marginTop: 10, color: COLORS.textSecondary, fontWeight: "600", textAlign: "center" },
  errorIcon: { fontSize: 40, marginBottom: 8 },
});
