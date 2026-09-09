import React, { createContext, useContext, useEffect, useRef, useState } from "react";
import { Platform } from "react-native";
import * as Location from "expo-location";
import { useAuth } from "./AuthContext";
import { logDriverLocation, saveEmergency } from "../services/firestore";
import { GPS_INTERVAL } from "../utils/constants";

interface LocationContextData {
  location: Location.LocationObject | null;
  errorMsg: string | null;
  sendEmergency: (details?: string) => Promise<void>;
  isTracking: boolean;
}

const LocationContext = createContext<LocationContextData>({} as LocationContextData);

export function LocationProvider({ children }: { children: React.ReactNode }) {
  const { user } = useAuth();
  const [location, setLocation] = useState<Location.LocationObject | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [isTracking, setIsTracking] = useState(false);
  const subscription = useRef<Location.LocationSubscription | null>(null);

  // Referências para o intervalo de telemetria: mantêm sempre os valores mais
  // recentes sem obrigar a recriar o `setInterval` a cada nova posição GPS.
  const locationRef = useRef<Location.LocationObject | null>(null);
  const userRef = useRef(user);
  locationRef.current = location;
  userRef.current = user;

  const shouldTrack = user?.tipo === "motorista" || user?.tipo === "cobrador";

  useEffect(() => {
    let cancelled = false;

    const stopTracking = () => {
      if (subscription.current) {
        subscription.current.remove?.();
        subscription.current = null;
      }
      setIsTracking(false);
    };

    const startTracking = async () => {
      if (Platform.OS === "web") return;

      try {
        const { status } = await Location.requestForegroundPermissionsAsync();
        if (status !== "granted") {
          setErrorMsg("Permissão para aceder à localização foi negada.");
          return;
        }

        setErrorMsg(null);
        const sub = await Location.watchPositionAsync(
          {
            accuracy: Location.Accuracy.High,
            timeInterval: 5000,
            distanceInterval: 10,
          },
          (newLocation) => setLocation(newLocation)
        );

        // O ecrã pode ter sido desmontado enquanto se pedia a permissão.
        if (cancelled) {
          sub.remove();
          return;
        }

        subscription.current = sub;
        setIsTracking(true);
      } catch (e) {
        console.warn("Erro ao iniciar rastreamento de localização:", e);
        setIsTracking(false);
      }
    };

    if (shouldTrack) {
      startTracking();
    } else {
      stopTracking();
    }

    return () => {
      cancelled = true;
      stopTracking();
    };
  }, [shouldTrack]);

  // Histórico de posições da viatura (a posição "ao vivo" é escrita pelo painel,
  // que é quem sabe se o motorista está ou não em serviço).
  useEffect(() => {
    if (user?.tipo !== "motorista") return;

    const interval = setInterval(() => {
      const currentUser = userRef.current;
      const currentLocation = locationRef.current;
      if (!currentUser || !currentLocation) return;

      logDriverLocation(currentUser, {
        latitude: currentLocation.coords.latitude,
        longitude: currentLocation.coords.longitude,
      }).catch((error) => console.warn("Aviso ao registar localização:", error));
    }, GPS_INTERVAL);

    return () => clearInterval(interval);
  }, [user?.tipo]);

  const sendEmergency = async (details = "Emergência acionada pelo utilizador") => {
    if (!user) return;

    await saveEmergency(
      user,
      location
        ? {
            latitude: location.coords.latitude,
            longitude: location.coords.longitude,
          }
        : null,
      details
    );
  };

  return (
    <LocationContext.Provider value={{ location, errorMsg, sendEmergency, isTracking }}>
      {children}
    </LocationContext.Provider>
  );
}

export function useLocation() {
  return useContext(LocationContext);
}
