import { Platform } from "react-native";
import * as Location from "expo-location";

export interface GpsCapture {
  latitude: number;
  longitude: number;
  accuracy: number | null;
  capturedAt: string;
}

export type GpsFailureReason = "unsupported" | "permission_denied" | "timeout" | "error";

export interface GpsResult {
  position: GpsCapture | null;
  reason?: GpsFailureReason;
}

const DEFAULT_TIMEOUT_MS = 8000;

/**
 * Captura a posição GPS atual sem bloquear o fluxo de negócio.
 *
 * A aplicação é de táxi de lotação: a paragem escolhida pelo passageiro é a
 * referência oficial e o GPS é apenas um dado de apoio para a central. Por isso
 * esta função **nunca lança** — devolve `position: null` com o motivo, e quem
 * chama decide se avisa o utilizador ou se continua na mesma.
 */
export async function captureCurrentPosition(
  options: { timeoutMs?: number } = {}
): Promise<GpsResult> {
  const timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;

  if (Platform.OS === "web" && !navigator?.geolocation) {
    return { position: null, reason: "unsupported" };
  }

  try {
    const { status } = await Location.requestForegroundPermissionsAsync();
    if (status !== "granted") {
      return { position: null, reason: "permission_denied" };
    }

    // O expo-location pode ficar indefinidamente à espera de sinal em zonas
    // com má receção; a corrida contra o temporizador garante que o pedido de
    // viagem nunca fica preso.
    let timer: ReturnType<typeof setTimeout> | undefined;
    const timeout = new Promise<null>((resolve) => {
      timer = setTimeout(() => resolve(null), timeoutMs);
    });

    const reading = await Promise.race([
      Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced }),
      timeout,
    ]).finally(() => {
      if (timer) clearTimeout(timer);
    });

    if (!reading) {
      return { position: null, reason: "timeout" };
    }

    return {
      position: {
        latitude: reading.coords.latitude,
        longitude: reading.coords.longitude,
        accuracy: reading.coords.accuracy ?? null,
        capturedAt: new Date(reading.timestamp || Date.now()).toISOString(),
      },
    };
  } catch (error) {
    console.warn("Aviso ao capturar a posição GPS:", error);
    return { position: null, reason: "error" };
  }
}

/** Mensagem legível para explicar ao utilizador porque não houve GPS. */
export function describeGpsFailure(reason?: GpsFailureReason): string {
  switch (reason) {
    case "permission_denied":
      return "Sem permissão de localização — a paragem escolhida foi usada como referência.";
    case "timeout":
      return "Não foi possível obter o GPS a tempo — a paragem escolhida foi usada como referência.";
    case "unsupported":
      return "Este dispositivo não disponibiliza GPS — a paragem escolhida foi usada como referência.";
    default:
      return "Não foi possível obter a localização GPS — a paragem escolhida foi usada como referência.";
  }
}

/** Link para abrir uma coordenada na aplicação de mapas do dispositivo. */
export function buildMapsUrl(latitude: number, longitude: number, label?: string): string {
  const query = `${latitude},${longitude}`;
  if (Platform.OS === "ios") {
    return `https://maps.apple.com/?q=${encodeURIComponent(label || query)}&ll=${query}`;
  }
  return `https://www.google.com/maps/search/?api=1&query=${query}`;
}
