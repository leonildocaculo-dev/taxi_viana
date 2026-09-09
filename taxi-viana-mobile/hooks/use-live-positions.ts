import { useEffect, useState } from "react";
import { collection, onSnapshot, query, where } from "firebase/firestore";
import { db } from "../services/firebase";
import { toDateSafe } from "../services/firestore";

export interface LiveDriver {
  id: string;
  nome?: string;
  routeName?: string;
  latitude?: number;
  longitude?: number;
  status?: string;
  last_seen?: any;
}

export interface WaitingPassenger {
  id: string;
  passengerNome?: string;
  originStopName?: string;
  destinationStopName?: string;
  estimatedCost?: number;
  passengerGps?: { latitude: number; longitude: number } | null;
  createdAt?: any;
}

/** Considera-se sinal fresco enquanto a última posição tiver menos de 2 minutos. */
export function isFreshSignal(value: any): boolean {
  const date = toDateSafe(value);
  return !!date && Date.now() - date.getTime() < 2 * 60 * 1000;
}

/** "há 12 s", "há 4 min", "há 2 h" — legível de relance. */
export function timeAgo(value: any): string {
  const date = toDateSafe(value);
  if (!date) return "sem sinal";
  const seconds = Math.max(0, Math.floor((Date.now() - date.getTime()) / 1000));
  if (seconds < 60) return `há ${seconds} s`;
  if (seconds < 3600) return `há ${Math.floor(seconds / 60)} min`;
  if (seconds < 86400) return `há ${Math.floor(seconds / 3600)} h`;
  return `há ${Math.floor(seconds / 86400)} d`;
}

/** Motoristas em serviço, em tempo real (coleção `active_taxis`). */
export function useOnlineDrivers() {
  const [drivers, setDrivers] = useState<LiveDriver[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const q = query(collection(db, "active_taxis"), where("status", "in", ["ativo", "online"]));
    const unsubscribe = onSnapshot(
      q,
      (snapshot) => {
        setDrivers(snapshot.docs.map((d) => ({ id: d.id, ...(d.data() as any) })));
        setLoading(false);
      },
      (err) => {
        console.warn("Aviso ao escutar motoristas online:", err);
        setDrivers([]);
        setLoading(false);
      }
    );
    return () => unsubscribe();
  }, []);

  const withPosition = drivers.filter(
    (d) => typeof d.latitude === "number" && typeof d.longitude === "number"
  );

  return { drivers, withPosition, loading };
}

/** Passageiros à espera de táxi, em tempo real (chamadas em `waiting`). */
export function useWaitingPassengers() {
  const [passengers, setPassengers] = useState<WaitingPassenger[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const q = query(collection(db, "trip_requests"), where("status", "==", "waiting"));
    const unsubscribe = onSnapshot(
      q,
      (snapshot) => {
        setPassengers(snapshot.docs.map((d) => ({ id: d.id, ...(d.data() as any) })));
        setLoading(false);
      },
      (err) => {
        console.warn("Aviso ao escutar passageiros à espera:", err);
        setPassengers([]);
        setLoading(false);
      }
    );
    return () => unsubscribe();
  }, []);

  const withPosition = passengers.filter(
    (p) =>
      typeof p.passengerGps?.latitude === "number" &&
      typeof p.passengerGps?.longitude === "number"
  );

  return { passengers, withPosition, loading };
}
