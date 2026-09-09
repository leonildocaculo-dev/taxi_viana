import {
  addDoc,
  collection,
  doc,
  getDoc,
  getDocs,
  query,
  setDoc,
  serverTimestamp,
  where,
  deleteDoc,
  runTransaction,
  Timestamp,
} from "firebase/firestore";
import { db } from "./firebase";
import { captureCurrentPosition, GpsCapture } from "./location.service";
import { Vehicle } from "../types/vehicle.types";
import { Ocorrencia } from "../types/ocorrencia.types";
import { FixedRoute } from "../types/route.types";
import { RideLocation, RideRequest } from "../types/ride.types";
import { Stop } from "../types/stop.types";
import { AppNotification } from "../types/notification.types";

export interface AppUserProfile {
  uid: string;
  nome?: string;
  email?: string | null;
  telefone?: string;
  tipo?: "motorista" | "cobrador" | "passageiro" | "gestor";
  status?: "ativo" | "inativo" | "pendente_aprovacao";
  veiculoId?: string;
  motoristaId?: string;
  motoristaNome?: string | null;
  /**
   * Dados da viatura submetidos por um motorista no auto-registo. Fica como
   * PEDIDO até o Gestor aprovar a conta — só o Gestor pode criar viaturas.
   */
  veiculoPendente?: {
    modelo: string;
    matricula: string;
    capacidade: number;
  } | null;
  /**
   * Motorista que um cobrador indicou no auto-registo, por contacto.
   *
   * No ecrã de registo ainda não há sessão, e as regras do Firestore só deixam
   * ler `users` a quem já entrou — por isso o cobrador não consegue escolher de
   * uma lista. Escreve o e-mail ou o telefone do motorista, e é na aprovação
   * que esse contacto é convertido no perfil real.
   */
  motoristaPendente?: {
    contacto: string;
  } | null;
  aprovadoEm?: any;
  createdAt?: any;
  updatedAt?: any;
}

const TARIFA_BASE_VIANA = 300;
const PRECO_POR_KM = 300;

/**
 * O Firestore rejeita qualquer documento que contenha campos com valor `undefined`
 * (lança "Unsupported field value: undefined"). Esta função remove-os antes da escrita.
 */
export function stripUndefined<T extends Record<string, any>>(data: T): T {
  const clean: Record<string, any> = {};
  Object.keys(data).forEach((key) => {
    if (data[key] !== undefined) clean[key] = data[key];
  });
  return clean as T;
}

/** Converte Timestamp do Firestore / string / número numa Date válida (ou null). */
export function toDateSafe(value: any): Date | null {
  if (!value) return null;
  if (typeof value?.toDate === "function") return value.toDate();
  if (value instanceof Date) return isNaN(value.getTime()) ? null : value;
  if (typeof value?.seconds === "number") return new Date(value.seconds * 1000);
  const parsed = new Date(value);
  return isNaN(parsed.getTime()) ? null : parsed;
}

/** Ordena decrescentemente por um campo de data (usado em vez de orderBy para evitar índices compostos). */
export function sortByDateDesc<T extends Record<string, any>>(list: T[], field = "createdAt"): T[] {
  return [...list].sort((a, b) => {
    const timeA = toDateSafe(a?.[field])?.getTime() || 0;
    const timeB = toDateSafe(b?.[field])?.getTime() || 0;
    return timeB - timeA;
  });
}

export const DEFAULT_VIANA_ROUTES: Omit<FixedRoute, "id">[] = [
  // ESTALAGEM
  { origem: "Estalagem", destino: "Mutamba", tarifaFixa: 700, status: "ativa", duracaoEstimadaMinutos: 45 },
  { origem: "Estalagem", destino: "São Paulo", tarifaFixa: 600, status: "ativa", duracaoEstimadaMinutos: 40 },
  { origem: "Estalagem", destino: "Rocha Pinto", tarifaFixa: 450, status: "ativa", duracaoEstimadaMinutos: 30 },
  { origem: "Estalagem", destino: "Benfica", tarifaFixa: 450, status: "ativa", duracaoEstimadaMinutos: 35 },
  { origem: "Estalagem", destino: "Cazenga", tarifaFixa: 400, status: "ativa", duracaoEstimadaMinutos: 25 },
  { origem: "Estalagem", destino: "Golf", tarifaFixa: 350, status: "ativa", duracaoEstimadaMinutos: 20 },
  { origem: "Estalagem", destino: "Camama", tarifaFixa: 400, status: "ativa", duracaoEstimadaMinutos: 25 },
  { origem: "Estalagem", destino: "Kilamba", tarifaFixa: 450, status: "ativa", duracaoEstimadaMinutos: 30 },
  { origem: "Estalagem", destino: "Sequele", tarifaFixa: 600, status: "ativa", duracaoEstimadaMinutos: 40 },
  { origem: "Estalagem", destino: "Zango", tarifaFixa: 300, status: "ativa", duracaoEstimadaMinutos: 25 },
  { origem: "Estalagem", destino: "Calumbo", tarifaFixa: 400, status: "ativa", duracaoEstimadaMinutos: 30 },
  { origem: "Estalagem", destino: "Catete", tarifaFixa: 700, status: "ativa", duracaoEstimadaMinutos: 50 },
  { origem: "Estalagem", destino: "Km 30", tarifaFixa: 350, status: "ativa", duracaoEstimadaMinutos: 20 },
  { origem: "Estalagem", destino: "Cacuaco", tarifaFixa: 550, status: "ativa", duracaoEstimadaMinutos: 45 },

  // MERCADO DE VIANA (VIANA SEDE)
  { origem: "Mercado de Viana", destino: "Estalagem", tarifaFixa: 300, status: "ativa", duracaoEstimadaMinutos: 15 },
  { origem: "Mercado de Viana", destino: "Baía", tarifaFixa: 300, status: "ativa", duracaoEstimadaMinutos: 15 },
  { origem: "Mercado de Viana", destino: "Calumbo", tarifaFixa: 350, status: "ativa", duracaoEstimadaMinutos: 20 },
  { origem: "Mercado de Viana", destino: "Zango 0", tarifaFixa: 300, status: "ativa", duracaoEstimadaMinutos: 20 },
  { origem: "Mercado de Viana", destino: "Catinton", tarifaFixa: 300, status: "ativa", duracaoEstimadaMinutos: 20 },
  { origem: "Mercado de Viana", destino: "Km 25", tarifaFixa: 350, status: "ativa", duracaoEstimadaMinutos: 25 },

  // BAÍA
  { origem: "Baía", destino: "Estalagem", tarifaFixa: 300, status: "ativa", duracaoEstimadaMinutos: 15 },
  { origem: "Baía", destino: "Mercado de Viana", tarifaFixa: 300, status: "ativa", duracaoEstimadaMinutos: 15 },
  { origem: "Baía", destino: "Calumbo", tarifaFixa: 300, status: "ativa", duracaoEstimadaMinutos: 15 },
  { origem: "Baía", destino: "Zango 0", tarifaFixa: 300, status: "ativa", duracaoEstimadaMinutos: 20 },
  { origem: "Baía", destino: "Catinton", tarifaFixa: 300, status: "ativa", duracaoEstimadaMinutos: 20 },

  // CATINTON
  { origem: "Catinton", destino: "Estalagem", tarifaFixa: 300, status: "ativa", duracaoEstimadaMinutos: 20 },
  { origem: "Catinton", destino: "Mercado de Viana", tarifaFixa: 300, status: "ativa", duracaoEstimadaMinutos: 20 },
  { origem: "Catinton", destino: "Baía", tarifaFixa: 300, status: "ativa", duracaoEstimadaMinutos: 20 },
  { origem: "Catinton", destino: "Zango", tarifaFixa: 350, status: "ativa", duracaoEstimadaMinutos: 25 },
  { origem: "Catinton", destino: "Zona Industrial", tarifaFixa: 300, status: "ativa", duracaoEstimadaMinutos: 15 },

  // CALEMBA 2
  { origem: "Calemba 2", destino: "Estalagem", tarifaFixa: 300, status: "ativa", duracaoEstimadaMinutos: 15 },
  { origem: "Calemba 2", destino: "Cazenga", tarifaFixa: 350, status: "ativa", duracaoEstimadaMinutos: 25 },
  { origem: "Calemba 2", destino: "Kilamba", tarifaFixa: 400, status: "ativa", duracaoEstimadaMinutos: 30 },
  { origem: "Calemba 2", destino: "Golf", tarifaFixa: 300, status: "ativa", duracaoEstimadaMinutos: 20 },
  { origem: "Calemba 2", destino: "Camama", tarifaFixa: 350, status: "ativa", duracaoEstimadaMinutos: 25 },

  // ZANGO 0 A 5 & VIDA PACÍFICA
  { origem: "Zango 0", destino: "Estalagem", tarifaFixa: 300, status: "ativa", duracaoEstimadaMinutos: 25 },
  { origem: "Zango 0", destino: "Zango 1", tarifaFixa: 300, status: "ativa", duracaoEstimadaMinutos: 10 },
  { origem: "Zango 0", destino: "Zango 2", tarifaFixa: 300, status: "ativa", duracaoEstimadaMinutos: 15 },
  { origem: "Zango 0", destino: "Zango 3", tarifaFixa: 300, status: "ativa", duracaoEstimadaMinutos: 20 },
  { origem: "Zango 0", destino: "Zango 4", tarifaFixa: 300, status: "ativa", duracaoEstimadaMinutos: 25 },
  { origem: "Zango 0", destino: "Zango 5", tarifaFixa: 300, status: "ativa", duracaoEstimadaMinutos: 30 },
  { origem: "Zango 0", destino: "Vida Pacífica", tarifaFixa: 300, status: "ativa", duracaoEstimadaMinutos: 15 },
  { origem: "Zango 0", destino: "Benfica", tarifaFixa: 450, status: "ativa", duracaoEstimadaMinutos: 35 },
  { origem: "Zango 1", destino: "Zango 0", tarifaFixa: 300, status: "ativa", duracaoEstimadaMinutos: 10 },
  { origem: "Zango 1", destino: "Estalagem", tarifaFixa: 300, status: "ativa", duracaoEstimadaMinutos: 25 },
  { origem: "Zango 1", destino: "Vida Pacífica", tarifaFixa: 300, status: "ativa", duracaoEstimadaMinutos: 15 },
  { origem: "Zango 2", destino: "Zango 0", tarifaFixa: 300, status: "ativa", duracaoEstimadaMinutos: 15 },
  { origem: "Zango 2", destino: "Estalagem", tarifaFixa: 300, status: "ativa", duracaoEstimadaMinutos: 30 },
  { origem: "Zango 2", destino: "Vida Pacífica", tarifaFixa: 300, status: "ativa", duracaoEstimadaMinutos: 20 },
  { origem: "Zango 3", destino: "Zango 0", tarifaFixa: 300, status: "ativa", duracaoEstimadaMinutos: 20 },
  { origem: "Zango 3", destino: "Estalagem", tarifaFixa: 300, status: "ativa", duracaoEstimadaMinutos: 35 },
  { origem: "Zango 4", destino: "Zango 0", tarifaFixa: 300, status: "ativa", duracaoEstimadaMinutos: 25 },
  { origem: "Zango 4", destino: "Estalagem", tarifaFixa: 350, status: "ativa", duracaoEstimadaMinutos: 40 },
  { origem: "Zango 5", destino: "Zango 0", tarifaFixa: 300, status: "ativa", duracaoEstimadaMinutos: 30 },
  { origem: "Zango 5", destino: "Estalagem", tarifaFixa: 350, status: "ativa", duracaoEstimadaMinutos: 45 },
  { origem: "Vida Pacífica", destino: "Zango 0", tarifaFixa: 300, status: "ativa", duracaoEstimadaMinutos: 15 },
  { origem: "Vida Pacífica", destino: "Estalagem", tarifaFixa: 300, status: "ativa", duracaoEstimadaMinutos: 25 },
  { origem: "Vida Pacífica", destino: "Kilamba", tarifaFixa: 450, status: "ativa", duracaoEstimadaMinutos: 35 },

  // CALUMBO
  { origem: "Calumbo", destino: "Estalagem", tarifaFixa: 400, status: "ativa", duracaoEstimadaMinutos: 30 },
  { origem: "Calumbo", destino: "Baía", tarifaFixa: 300, status: "ativa", duracaoEstimadaMinutos: 15 },
  { origem: "Calumbo", destino: "Mercado de Viana", tarifaFixa: 300, status: "ativa", duracaoEstimadaMinutos: 20 },
  { origem: "Calumbo", destino: "Zango", tarifaFixa: 300, status: "ativa", duracaoEstimadaMinutos: 20 },

  // KM 25
  { origem: "Km 25", destino: "Catete", tarifaFixa: 450, status: "ativa", duracaoEstimadaMinutos: 30 },
  { origem: "Km 25", destino: "Bom Jesus", tarifaFixa: 400, status: "ativa", duracaoEstimadaMinutos: 25 },
  { origem: "Km 25", destino: "Estalagem", tarifaFixa: 350, status: "ativa", duracaoEstimadaMinutos: 25 },

  // KM 30
  { origem: "Km 30", destino: "Estalagem", tarifaFixa: 350, status: "ativa", duracaoEstimadaMinutos: 20 },
  { origem: "Km 30", destino: "Catete", tarifaFixa: 400, status: "ativa", duracaoEstimadaMinutos: 25 },

  // SEQUELE
  { origem: "Sequele", destino: "Estalagem", tarifaFixa: 600, status: "ativa", duracaoEstimadaMinutos: 40 },
  { origem: "Sequele", destino: "Cacuaco", tarifaFixa: 400, status: "ativa", duracaoEstimadaMinutos: 30 },
  { origem: "Sequele", destino: "Kilamba", tarifaFixa: 550, status: "ativa", duracaoEstimadaMinutos: 45 },

  // ZONA VERDE
  { origem: "Zona Verde", destino: "Estalagem", tarifaFixa: 300, status: "ativa", duracaoEstimadaMinutos: 20 },
  { origem: "Zona Verde", destino: "Zango", tarifaFixa: 300, status: "ativa", duracaoEstimadaMinutos: 20 },
  { origem: "Zona Verde", destino: "Vida Pacífica", tarifaFixa: 300, status: "ativa", duracaoEstimadaMinutos: 15 },

  // CAPALANCA
  { origem: "Capalanca", destino: "Estalagem", tarifaFixa: 300, status: "ativa", duracaoEstimadaMinutos: 15 },
  { origem: "Capalanca", destino: "Cazenga", tarifaFixa: 400, status: "ativa", duracaoEstimadaMinutos: 30 },
  { origem: "Capalanca", destino: "Benfica", tarifaFixa: 450, status: "ativa", duracaoEstimadaMinutos: 35 },

  // VILA DE VIANA
  { origem: "Vila de Viana", destino: "Estalagem", tarifaFixa: 300, status: "ativa", duracaoEstimadaMinutos: 15 },
  { origem: "Vila de Viana", destino: "Mercado de Viana", tarifaFixa: 300, status: "ativa", duracaoEstimadaMinutos: 10 },
  { origem: "Vila de Viana", destino: "Baía", tarifaFixa: 300, status: "ativa", duracaoEstimadaMinutos: 15 },

  // BAIRRO POPULAR
  { origem: "Bairro Popular", destino: "Mercado de Viana", tarifaFixa: 300, status: "ativa", duracaoEstimadaMinutos: 15 },
  { origem: "Bairro Popular", destino: "Estalagem", tarifaFixa: 300, status: "ativa", duracaoEstimadaMinutos: 20 },

  // REGEDORIA
  { origem: "Regedoria", destino: "Mercado de Viana", tarifaFixa: 300, status: "ativa", duracaoEstimadaMinutos: 15 },
  { origem: "Regedoria", destino: "Estalagem", tarifaFixa: 300, status: "ativa", duracaoEstimadaMinutos: 15 },

  // LUANDA SUL (VIANA)
  { origem: "Luanda Sul (Viana)", destino: "Estalagem", tarifaFixa: 300, status: "ativa", duracaoEstimadaMinutos: 20 },
  { origem: "Luanda Sul (Viana)", destino: "Kilamba", tarifaFixa: 400, status: "ativa", duracaoEstimadaMinutos: 30 },
];

export const calculateHaversine = (
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number
) => {
  const R = 6371; // Km
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLon = ((lon2 - lon1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLon / 2) *
      Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c;
};

// ROTAS FIXAS & TARIFAS DE VIANA
export async function fetchFixedRoutes(): Promise<FixedRoute[]> {
  try {
    const snapshot = await getDocs(collection(db, "fixed_routes"));

    if (!snapshot.empty) {
      return snapshot.docs.map((docSnap) => ({
        id: docSnap.id,
        ...(docSnap.data() as Omit<FixedRoute, "id">),
      }));
    }

    // Coleção vazia: tentamos semear as rotas oficiais de Viana. Só o Gestor
    // tem permissão de escrita no catálogo, por isso a sementeira falha para os
    // restantes perfis — nesse caso devolvemos as rotas padrão em memória para
    // o passageiro poder pedir viagem à mesma.
    try {
      const routes: FixedRoute[] = [];
      for (const routeData of DEFAULT_VIANA_ROUTES) {
        const docRef = await addDoc(collection(db, "fixed_routes"), {
          ...routeData,
          createdAt: serverTimestamp(),
        });
        routes.push({ id: docRef.id, ...routeData });
      }
      return routes;
    } catch (seedError) {
      console.warn("Aviso: rotas fixas não semeadas (sem permissão de escrita).", seedError);
      return DEFAULT_VIANA_ROUTES.map((r, i) => ({ id: `default-${i}`, ...r }));
    }
  } catch (error) {
    console.error("Erro ao buscar rotas fixas:", error);
    return DEFAULT_VIANA_ROUTES.map((r, i) => ({ id: `default-${i}`, ...r }));
  }
}

export async function saveFixedRoute(routeData: Omit<FixedRoute, "id">, routeId?: string): Promise<string> {
  if (routeId) {
    await setDoc(
      doc(db, "fixed_routes", routeId),
      {
        ...routeData,
        updatedAt: serverTimestamp(),
      },
      { merge: true }
    );
    return routeId;
  } else {
    const docRef = await addDoc(collection(db, "fixed_routes"), {
      ...routeData,
      createdAt: serverTimestamp(),
    });
    return docRef.id;
  }
}

export async function deleteFixedRoute(routeId: string): Promise<void> {
  await deleteDoc(doc(db, "fixed_routes", routeId));
}

// CORRIDAS / VIAGENS
export function estimateRideCost(
  pickup: RideLocation,
  destination: RideLocation,
  matchedRoute?: FixedRoute
) {
  if (matchedRoute && matchedRoute.tarifaFixa) {
    return {
      estimatedCost: matchedRoute.tarifaFixa,
      distanceKm: 5,
      calcMethod: "fixed_route" as const,
    };
  }

  const distanceKm = distanceBetween(pickup, destination);

  // Sem coordenadas (o passageiro escolheu apenas a paragem) aplica-se a
  // tarifa base regulada — nunca se inventa uma distância.
  if (distanceKm === null) {
    return {
      estimatedCost: TARIFA_BASE_VIANA,
      distanceKm: 0,
      calcMethod: "fixed_route" as const,
    };
  }

  const estimatedCost = Math.round(TARIFA_BASE_VIANA + distanceKm * PRECO_POR_KM);
  return {
    estimatedCost: Math.max(300, estimatedCost),
    distanceKm: parseFloat(distanceKm.toFixed(2)),
    calcMethod: "haversine" as const,
  };
}

/** Distância entre dois locais, ou `null` se algum deles não tiver coordenadas. */
function distanceBetween(a: RideLocation, b: RideLocation): number | null {
  if (
    typeof a.latitude !== "number" ||
    typeof a.longitude !== "number" ||
    typeof b.latitude !== "number" ||
    typeof b.longitude !== "number"
  ) {
    return null;
  }
  return calculateHaversine(a.latitude, a.longitude, b.latitude, b.longitude);
}

export async function createRideRequest(
  user: AppUserProfile,
  pickup: RideLocation,
  destination: RideLocation,
  fixedRoutePrice?: number,
  metodoPagamento: "dinheiro" | "express" | "carteira" = "dinheiro"
): Promise<RideRequest> {
  const distanceKm = distanceBetween(pickup, destination) ?? 0;

  const estimatedCost =
    fixedRoutePrice ||
    (distanceKm > 0
      ? Math.max(300, Math.round(TARIFA_BASE_VIANA + distanceKm * PRECO_POR_KM))
      : TARIFA_BASE_VIANA);

  const rideData = {
    passengerId: user.uid,
    passengerNome: user.nome || user.email || "Passageiro",
    pickup,
    destination,
    distanceKm: parseFloat(distanceKm.toFixed(2)),
    estimatedCost,
    metodoPagamento,
    statusPagamento: "pendente" as const,
    status: "pendente" as const,
    calcMethod: (fixedRoutePrice ? "fixed_route" : "haversine") as "fixed_route" | "haversine",
    createdAt: serverTimestamp(),
  };

  const docRef = await addDoc(collection(db, "rides"), rideData);
  return { id: docRef.id, ...rideData };
}

export async function confirmRidePayment(
  rideId: string,
  statusPagamento: "pendente" | "pago" | "reembolsado" = "pago"
): Promise<void> {
  await setDoc(
    doc(db, "rides", rideId),
    {
      statusPagamento,
      updatedAt: serverTimestamp(),
    },
    { merge: true }
  );
}

export async function updateRideStatus(rideId: string, status: "concluida" | "cancelada"): Promise<void> {
  await setDoc(
    doc(db, "rides", rideId),
    {
      status,
      updatedAt: serverTimestamp(),
    },
    { merge: true }
  );
}

// ----------------------------------------------------
// HIERARQUIA OPERACIONAL DDD (COMPANY -> SERVICE_DAY -> ASSIGNMENTS -> SHIFTS)
// ----------------------------------------------------
export const DEFAULT_COMPANY_ID = "company_viana";

export async function getOrCreateActiveServiceDay(companyId: string = DEFAULT_COMPANY_ID): Promise<string> {
  const todayStr = new Date().toISOString().split("T")[0];
  const serviceDayId = `sd_${todayStr}`;
  const sdRef = doc(db, "service_days", serviceDayId);

  try {
    const snap = await getDoc(sdRef);
    if (snap.exists()) {
      return serviceDayId;
    }

    // Auto-criar Dia Operacional com operação 24/7 ativa (Fase 21 & DDD)
    await setDoc(sdRef, {
      id: serviceDayId,
      companyId,
      businessDate: todayStr,
      status: "RUNNING",
      startTime: serverTimestamp(),
      plannedAssignments: 2,
      activeAssignments: 2,
      plannedShifts: 2,
      activeShifts: 2,
      plannedTrips: 0,
      completedTrips: 0,
      cancelledTrips: 0,
      totalPassengers: 0,
      totalRevenue: 0,
      totalExpenses: 0,
      totalIncidents: 0,
      totalEmergencies: 0,
      totalKilometers: 0,
      averageWaitingTime: 5,
      averageTripDuration: 20,
      createdBy: "sistema_viana_24h",
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    }, { merge: true });

    return serviceDayId;
  } catch (err) {
    console.warn("Aviso ao verificar ServiceDay 24/7:", err);
    return serviceDayId;
  }
}

export async function createAssignment(assignmentData: any): Promise<string> {
  const companyId = assignmentData.companyId || DEFAULT_COMPANY_ID;
  const serviceDayId = await getOrCreateActiveServiceDay(companyId);

  const docRef = await addDoc(collection(db, "assignments"), {
    ...assignmentData,
    companyId,
    serviceDayId,
    status: "ACTIVE",
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
  return docRef.id;
}

export async function fetchAssignments(serviceDayId?: string): Promise<any[]> {
  try {
    const activeSdId = serviceDayId || (await getOrCreateActiveServiceDay());
    const q = query(collection(db, "assignments"), where("serviceDayId", "==", activeSdId));
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...d.data() }));
  } catch (err) {
    console.warn("Aviso ao buscar assignments:", err);
    return [];
  }
}

export async function startShift(
  driver: AppUserProfile,
  assignmentData?: any
): Promise<{ shiftId: string; serviceDayId: string }> {
  const companyId = DEFAULT_COMPANY_ID;
  const serviceDayId = await getOrCreateActiveServiceDay(companyId);
  const shiftRef = doc(collection(db, "shifts"));

  const snapshotData = {
    driverId: driver.uid,
    driverNome: driver.nome || driver.email || "Motorista",
    conductorId: assignmentData?.conductorId || "cobrador_01",
    conductorNome: assignmentData?.conductorNome || "João Pedro",
    vehicleId: driver.veiculoId || assignmentData?.vehicleId || "veh_01",
    vehicleMatricula: assignmentData?.vehicleMatricula || "LD-45-89-AA",
    routeId: assignmentData?.routeId || "rot-01",
    routeName: assignmentData?.routeName || "Estalagem ⇄ Mutamba",
    assignmentVersion: 1,
  };

  await setDoc(shiftRef, {
    id: shiftRef.id,
    companyId,
    serviceDayId,
    assignmentId: assignmentData?.id || `assign_default_${driver.uid}`,
    assignmentSnapshot: snapshotData,
    startTime: serverTimestamp(),
    status: "ACTIVE",
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  // Registar evento no trip_events (Fase 21 & DDD)
  await addDoc(collection(db, "trip_events"), {
    companyId,
    serviceDayId,
    shiftId: shiftRef.id,
    userId: driver.uid,
    userNome: driver.nome || driver.email || "Motorista",
    userTipo: "motorista",
    tipo: "shift_started",
    descricao: `Turno de serviço iniciado 24/7 na rota ${snapshotData.routeName}`,
    timestamp: serverTimestamp(),
  });

  return { shiftId: shiftRef.id, serviceDayId };
}

export async function processRidePayment(
  tripId: string,
  passengerId: string,
  amountKzs: number,
  metodoPagamento: "dinheiro" | "express" | "carteira" = "dinheiro",
  conductorId?: string
): Promise<string> {
  const companyId = DEFAULT_COMPANY_ID;
  const serviceDayId = await getOrCreateActiveServiceDay(companyId);

  const paymentRef = await addDoc(collection(db, "payments"), {
    companyId,
    serviceDayId,
    tripId,
    passengerId,
    conductorId: conductorId || "cobrador_01",
    valorKzs: amountKzs,
    metodoPagamento,
    status: "pago",
    createdAt: serverTimestamp(),
  });

  if (conductorId) {
    const todayStr = new Date().toISOString().split("T")[0];
    const cashRef = doc(db, "cashbox", `${conductorId}_${todayStr}`);
    const snap = await getDoc(cashRef);
    const prev = snap.exists() ? snap.data() : { totalKzs: 0, totalViagens: 0 };
    await setDoc(cashRef, {
      companyId,
      serviceDayId,
      conductorId,
      totalKzs: (prev.totalKzs || 0) + amountKzs,
      totalViagens: (prev.totalViagens || 0) + 1,
      status: "aberto",
      updatedAt: serverTimestamp(),
    }, { merge: true });
  }

  // Atualizar totalizadores no ServiceDay (24/7)
  const sdRef = doc(db, "service_days", serviceDayId);
  const sdSnap = await getDoc(sdRef);
  if (sdSnap.exists()) {
    const sdData = sdSnap.data();
    await setDoc(sdRef, {
      totalRevenue: (sdData.totalRevenue || 0) + amountKzs,
      totalPassengers: (sdData.totalPassengers || 0) + 1,
      completedTrips: (sdData.completedTrips || 0) + 1,
      updatedAt: serverTimestamp(),
    }, { merge: true });
  }

  return paymentRef.id;
}

export async function fetchConductorCashbox(conductorId: string): Promise<{ totalKzs: number; totalViagens: number }> {
  try {
    const todayStr = new Date().toISOString().split("T")[0];
    const snap = await getDoc(doc(db, "cashbox", `${conductorId}_${todayStr}`));
    if (snap.exists()) {
      const d = snap.data();
      return { totalKzs: d.totalKzs || 0, totalViagens: d.totalViagens || 0 };
    }
    return { totalKzs: 0, totalViagens: 0 };
  } catch (err) {
    console.warn("Aviso ao buscar caixa do cobrador:", err);
    return { totalKzs: 0, totalViagens: 0 };
  }
}

export async function createTripRequest(
  passenger: AppUserProfile,
  pickup: RideLocation,
  destination: RideLocation,
  estimatedCost: number,
  originStopName?: string,
  destinationStopName?: string,
  metodoPagamento: "dinheiro" | "express" | "carteira" = "dinheiro",
  /**
   * Posição GPS real do passageiro no momento do pedido. É um dado de apoio
   * para o motorista chegar à paragem certa; a paragem escolhida continua a ser
   * a referência oficial da chamada, por isso pode ser `null`.
   */
  passengerGps?: GpsCapture | null
): Promise<{ requestId: string }> {
  const companyId = DEFAULT_COMPANY_ID;
  const serviceDayId = await getOrCreateActiveServiceDay(companyId);

  const requestData = stripUndefined({
    companyId,
    serviceDayId,
    passengerId: passenger.uid,
    passengerNome: passenger.nome || passenger.email || "Passageiro",
    passengerTelefone: passenger.telefone || "",
    pickupLocation: stripUndefined(pickup as any),
    destinationLocation: stripUndefined(destination as any),
    originStopName: originStopName || pickup.address || "Paragem de Origem",
    destinationStopName: destinationStopName || destination.address || "Paragem de Destino",
    estimatedCost,
    metodoPagamento,
    passengerGps: passengerGps || null,
    status: "waiting" as const,
    prioridade: "normal" as const,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  const docRef = await addDoc(collection(db, "trip_requests"), requestData);

  // Auditar evento inicial na coleção imutável trip_events
  await addDoc(collection(db, "trip_events"), {
    companyId,
    serviceDayId,
    requestId: docRef.id,
    userId: passenger.uid,
    userNome: passenger.nome || passenger.email || "Passageiro",
    userTipo: "passageiro",
    tipo: "request_created",
    descricao: `Chamada criada de ${requestData.originStopName} para ${requestData.destinationStopName}`,
    location: passengerGps || null,
    timestamp: serverTimestamp(),
  });

  return { requestId: docRef.id };
}

// ----------------------------------------------------
// ACEITAÇÃO ATÓMICA DE CHAMADA (ENTIDADE TRIPS & RACE CONDITION FREE)
// ----------------------------------------------------
export async function acceptTripRequestAtomic(
  requestId: string,
  driver: AppUserProfile,
  vehicleId?: string
): Promise<{ tripId: string }> {
  const companyId = DEFAULT_COMPANY_ID;
  const serviceDayId = await getOrCreateActiveServiceDay(companyId);
  const requestRef = doc(db, "trip_requests", requestId);

  // Resolver a tripulação da viatura ANTES da transação (motorista + cobrador parceiro),
  // para que o cobrador certo veja a viagem no seu painel.
  const resolvedVehicleId = vehicleId || driver.veiculoId || null;
  let crew: {
    vehicleMatricula: string | null;
    conductorId: string | null;
    conductorNome: string | null;
    driverIdOfVehicle: string | null;
  } = { vehicleMatricula: null, conductorId: null, conductorNome: null, driverIdOfVehicle: null };

  if (resolvedVehicleId) {
    try {
      const vSnap = await getDoc(doc(db, "vehicles", resolvedVehicleId));
      if (vSnap.exists()) {
        const v = vSnap.data();
        crew = {
          vehicleMatricula: v.matricula || null,
          conductorId: v.cobradorId || null,
          conductorNome: v.cobradorNome || null,
          driverIdOfVehicle: v.motoristaId || null,
        };
      }
    } catch (e) {
      console.warn("Aviso ao resolver a tripulação da viatura:", e);
    }
  }

  // Se quem aceitou foi o próprio cobrador, ele é o cobrador da viagem.
  if (driver.tipo === "cobrador") {
    crew.conductorId = driver.uid;
    crew.conductorNome = driver.nome || driver.email || "Cobrador";
  }

  return await runTransaction(db, async (transaction) => {
    const reqSnap = await transaction.get(requestRef);

    if (!reqSnap.exists()) {
      throw new Error("Esta chamada de táxi já não se encontra disponível.");
    }

    const reqData = reqSnap.data();
    if (reqData.status !== "waiting" && reqData.status !== "WAITING") {
      throw new Error("Esta chamada já foi aceite por outro motorista ou cancelada.");
    }

    // 1. Bloquear chamada atomicamente na coleção trip_requests
    const tripRef = doc(collection(db, "trips"));
    transaction.update(requestRef, {
      status: "driver_on_the_way",
      tripId: tripRef.id,
      assignedDriverId: driver.uid,
      assignedConductorId: crew.conductorId,
      driverNome: driver.nome || driver.email || "Motorista",
      driverTelefone: driver.telefone || "",
      vehicleId: resolvedVehicleId,
      vehicleMatricula: crew.vehicleMatricula,
      acceptedAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    // 2. Instanciar a viagem ativa na coleção especializada 'trips'
    const tarifaKzs = Number(reqData.estimatedCost ?? reqData.tarifaKzs ?? 300);
    const tripData = {
      companyId,
      serviceDayId,
      tripRequestId: requestId,
      passengerId: reqData.passengerId,
      passengerNome: reqData.passengerNome,
      passengerTelefone: reqData.passengerTelefone || "",
      driverId: driver.tipo === "motorista" ? driver.uid : crew.driverIdOfVehicle || driver.uid,
      driverNome: driver.nome || driver.email || "Motorista",
      conductorId: crew.conductorId,
      conductorNome: crew.conductorNome,
      vehicleId: resolvedVehicleId,
      vehicleMatricula: crew.vehicleMatricula,
      pickupLocation: reqData.pickupLocation || reqData.pickup || null,
      destinationLocation: reqData.destinationLocation || reqData.destination || null,
      // GPS capturado pelo passageiro, propagado para a viagem para que o
      // motorista e a central o tenham sempre à mão.
      passengerGps: reqData.passengerGps || null,
      originStopName: reqData.originStopName || "Origem Viana",
      destinationStopName: reqData.destinationStopName || "Destino Viana",
      // Guardamos a tarifa nos dois nomes de campo usados pelos painéis (motorista/cobrador/gestor).
      tarifaKzs,
      estimatedCost: tarifaKzs,
      metodoPagamento: reqData.metodoPagamento || "dinheiro",
      statusPagamento: "pendente",
      status: "driver_on_the_way" as const,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    transaction.set(tripRef, stripUndefined(tripData));

    const rideRef = doc(db, "rides", tripRef.id);
    transaction.set(rideRef, stripUndefined({ ...tripData, requestId }));

    // 3. Notificar passageiro
    const notifRef = doc(collection(db, "notifications"));
    transaction.set(notifRef, {
      companyId,
      serviceDayId,
      userId: reqData.passengerId,
      titulo: "🚕 Chamada Aceite!",
      mensagem: `O motorista ${driver.nome || "do Táxi Viana"} aceitou a tua chamada e está a caminho!`,
      tipo: "trip",
      status: "unread",
      data: { requestId, tripId: tripRef.id },
      createdAt: serverTimestamp(),
    });

    // 4. Gravar evento de auditoria imutável em trip_events
    const eventRef = doc(collection(db, "trip_events"));
    transaction.set(eventRef, {
      companyId,
      serviceDayId,
      requestId,
      tripId: tripRef.id,
      userId: driver.uid,
      userNome: driver.nome || driver.email || "Motorista",
      userTipo: "motorista",
      tipo: "driver_accepted",
      descricao: "Motorista aceitou a chamada e iniciou deslocamento para a paragem",
      timestamp: serverTimestamp(),
    });

    return { tripId: tripRef.id };
  });
}

// ----------------------------------------------------
// MÁQUINA DE ESTADOS DA VIAGEM (ENTIDADE TRIPS & TRIP_EVENTS)
// ----------------------------------------------------
export type TripLifecycleStatus =
  | "WAITING"
  | "ACCEPTED"
  | "DRIVER_ON_THE_WAY"
  | "ARRIVED"
  | "PASSENGER_ONBOARD"
  | "TRIP_STARTED"
  | "TRIP_IN_PROGRESS"
  | "TRIP_COMPLETED"
  | "CANCELLED"
  | "driver_on_the_way"
  | "arrived"
  | "passenger_onboard"
  | "started"
  | "in_progress"
  | "completed"
  | "cancelled";

/** Normaliza qualquer alias de estado (maiúsculas, TRIP_*, pt) para o estado canónico em minúsculas. */
export function normalizeTripStatus(status?: string | null): string {
  const raw = String(status || "").toLowerCase().trim();
  const aliases: Record<string, string> = {
    waiting: "waiting",
    pendente: "waiting",
    accepted: "driver_on_the_way",
    aceite: "driver_on_the_way",
    driver_on_the_way: "driver_on_the_way",
    arrived: "arrived",
    passenger_onboard: "passenger_onboard",
    trip_started: "started",
    started: "started",
    em_curso: "in_progress",
    trip_in_progress: "in_progress",
    in_progress: "in_progress",
    trip_completed: "completed",
    completed: "completed",
    concluida: "completed",
    cancelled: "cancelled",
    cancelada: "cancelled",
  };
  return aliases[raw] || raw;
}

/** Estados em que uma viagem ainda está a decorrer (usado nos listeners em tempo real). */
export const ACTIVE_TRIP_STATUSES = [
  "driver_on_the_way",
  "arrived",
  "passenger_onboard",
  "started",
  "in_progress",
];

export async function updateTripLifecycleStatus(
  requestId: string,
  tripId: string,
  newStatus: TripLifecycleStatus,
  actor: AppUserProfile,
  location?: { latitude: number; longitude: number }
): Promise<void> {
  const normalizedStatus = normalizeTripStatus(newStatus);

  const updates: any = {
    status: normalizedStatus,
    updatedAt: serverTimestamp(),
  };

  if (normalizedStatus === "completed") {
    updates.completedTime = serverTimestamp();
    updates.completedAt = serverTimestamp();
    updates.statusPagamento = "pago";
  } else if (normalizedStatus === "cancelled") {
    updates.cancelledAt = serverTimestamp();
  }

  if (requestId) {
    await setDoc(doc(db, "trip_requests", requestId), updates, { merge: true });
  }

  // Só escrevemos nas entidades 'trips'/'rides' quando existe mesmo uma viagem
  // instanciada; caso contrário criaríamos documentos fantasma com o id da chamada.
  if (tripId && tripId !== requestId) {
    await setDoc(doc(db, "trips", tripId), updates, { merge: true });
    await setDoc(doc(db, "rides", tripId), updates, { merge: true });
  }

  // Evento imutável em trip_events (Fase 21)
  const eventMap: Record<string, string> = {
    driver_on_the_way: "driver_notified",
    arrived: "driver_arrived",
    passenger_onboard: "passenger_onboard",
    started: "trip_started",
    completed: "trip_completed",
    cancelled: "cancelled",
  };

  await addDoc(collection(db, "trip_events"), stripUndefined({
    requestId: requestId || null,
    tripId: tripId || null,
    userId: actor.uid,
    userNome: actor.nome || actor.email || "Utilizador",
    userTipo: actor.tipo || "motorista",
    tipo: eventMap[normalizedStatus] || "trip_started",
    descricao: `Estado da viagem alterado para ${normalizedStatus}`,
    location: location || null,
    timestamp: serverTimestamp(),
  }));

  // Notificação para o passageiro
  const statusMessages: Record<string, string> = {
    driver_on_the_way: "O táxi iniciou o deslocamento para a tua paragem.",
    arrived: "O táxi chegou à tua paragem! Podes embarcar.",
    passenger_onboard: "Embarque confirmado na viatura.",
    started: "A viagem pela rota de Viana foi iniciada!",
    in_progress: "A viagem está em trânsito pela rota de Viana.",
    completed: "Viagem concluída com sucesso. Obrigado por viajar com o Táxi Viana!",
    cancelled: "A viagem foi cancelada.",
  };

  const message = statusMessages[normalizedStatus];
  if (message && requestId) {
    try {
      const reqSnap = await getDoc(doc(db, "trip_requests", requestId));
      const passengerId = reqSnap.exists() ? reqSnap.data()?.passengerId : null;
      // Não notificamos o próprio passageiro quando é ele que cancela.
      if (passengerId && passengerId !== actor.uid) {
        await sendAppNotification(
          passengerId,
          "📍 Estado da Viagem Atualizado",
          message,
          "trip",
          { requestId, tripId: tripId || null, status: normalizedStatus }
        );
      }
    } catch (e) {
      console.warn("Aviso ao notificar o passageiro:", e);
    }
  }
}

// ----------------------------------------------------
// ENTIDADE ROUTE_STOPS (RELAÇÃO ROTA ⇄ PARAGEM - FASE 21)
// ----------------------------------------------------
export const DEFAULT_VIANA_ROUTE_STOPS = [
  { id: "rs-01", routeId: "rot-01", routeName: "Estalagem ⇄ Mutamba", stopId: "stop_estalagem", stopName: "Estalagem", ordemParagem: 1, distanciaProximaKm: 5.2, tempoMedioMin: 10, tarifaParcialKzs: 300, ativa: true },
  { id: "rs-02", routeId: "rot-01", routeName: "Estalagem ⇄ Mutamba", stopId: "stop_viana_sede", stopName: "Mercado de Viana", ordemParagem: 2, distanciaProximaKm: 8.5, tempoMedioMin: 15, tarifaParcialKzs: 450, ativa: true },
  { id: "rs-03", routeId: "rot-03", routeName: "Estalagem ⇄ Zango 0 a 5", stopId: "stop_estalagem", stopName: "Estalagem", ordemParagem: 1, distanciaProximaKm: 4.0, tempoMedioMin: 8, tarifaParcialKzs: 300, ativa: true },
  { id: "rs-04", routeId: "rot-03", routeName: "Estalagem ⇄ Zango 0 a 5", stopId: "stop_zango_0", stopName: "Zango 0", ordemParagem: 2, distanciaProximaKm: 3.5, tempoMedioMin: 7, tarifaParcialKzs: 300, ativa: true },
];

export async function fetchRouteStops(routeId?: string): Promise<any[]> {
  try {
    // Sem orderBy no servidor: a combinação where + orderBy exigiria um índice
    // composto que, se não existir, faz a query falhar por completo.
    const q = routeId
      ? query(collection(db, "route_stops"), where("routeId", "==", routeId))
      : query(collection(db, "route_stops"));
    const snapshot = await getDocs(q);
    if (!snapshot.empty) {
      return snapshot.docs
        .map((d) => ({ id: d.id, ...(d.data() as any) }))
        .sort((a: any, b: any) => (a.ordemParagem || 0) - (b.ordemParagem || 0));
    }

    // Auto-sead de route_stops se estiver vazio
    console.log("🌱 Auto-seeding coleção 'route_stops' na primeira inicialização...");
    for (const rs of DEFAULT_VIANA_ROUTE_STOPS) {
      await setDoc(doc(db, "route_stops", rs.id), { ...rs, createdAt: serverTimestamp() }, { merge: true });
    }
    return DEFAULT_VIANA_ROUTE_STOPS;
  } catch (err) {
    console.warn("Aviso ao buscar route_stops (usando padrão):", err);
    return DEFAULT_VIANA_ROUTE_STOPS;
  }
}

export async function saveRouteStop(routeStopData: any): Promise<string> {
  if (routeStopData.id) {
    const { id, ...data } = routeStopData;
    await setDoc(doc(db, "route_stops", id), { ...data, updatedAt: serverTimestamp() }, { merge: true });
    return id;
  } else {
    const docRef = await addDoc(collection(db, "route_stops"), {
      ...routeStopData,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return docRef.id;
  }
}

// ----------------------------------------------------
// GESTÃO DE ESTADO ONLINE & TELEMETRIA (FASE 9)
// ----------------------------------------------------
export async function setUserOnlinePresence(
  user: AppUserProfile,
  isOnline: boolean,
  loc?: { latitude: number; longitude: number },
  routeName?: string
): Promise<void> {
  if (!user?.uid) return;

  const onlineRef = doc(db, "online_users", user.uid);
  const activeTaxiRef = doc(db, "active_taxis", user.uid);

  if (isOnline) {
    const hasCoords =
      typeof loc?.latitude === "number" &&
      typeof loc?.longitude === "number" &&
      Number.isFinite(loc.latitude) &&
      Number.isFinite(loc.longitude);

    const payload: Record<string, any> = {
      uid: user.uid,
      nome: user.nome || user.email || "Utilizador",
      tipo: user.tipo,
      status: "online",
      last_seen: serverTimestamp(),
    };

    // Só escrevemos coordenadas válidas; caso contrário apagaríamos a última
    // posição conhecida e o mapa deixaria de conseguir desenhar o marcador.
    if (hasCoords) {
      payload.latitude = loc!.latitude;
      payload.longitude = loc!.longitude;
    }
    if (routeName) payload.routeName = routeName;

    await setDoc(onlineRef, payload, { merge: true });

    // Apenas as viaturas conduzidas por motoristas aparecem no mapa de táxis
    // ativos (antes o cobrador criava um segundo marcador para a mesma viatura).
    if (user.tipo === "motorista") {
      await setDoc(activeTaxiRef, payload, { merge: true });
    }
  } else {
    await setDoc(onlineRef, { status: "offline", last_seen: serverTimestamp() }, { merge: true });
    await setDoc(activeTaxiRef, { status: "offline", last_seen: serverTimestamp() }, { merge: true });
  }
}

// VIATURAS
export async function fetchVehicles(): Promise<Vehicle[]> {
  try {
    const snapshot = await getDocs(collection(db, "vehicles"));
    // Sem sementeira automática: a frota real é registada pelo Gestor em
    // "Viaturas & Trocas" (antes eram criadas viaturas fictícias na 1ª leitura).
    return snapshot.docs.map((docSnap) => ({
      id: docSnap.id,
      ...(docSnap.data() as Omit<Vehicle, "id">),
    }));
  } catch (err) {
    console.warn("Aviso ao buscar viaturas no Firestore:", err);
    return [];
  }
}

export async function saveVehicle(vehicleData: Omit<Vehicle, "id">, vehicleId?: string): Promise<string> {
  if (vehicleId) {
    await setDoc(doc(db, "vehicles", vehicleId), vehicleData, { merge: true });
    return vehicleId;
  } else {
    const docRef = await addDoc(collection(db, "vehicles"), {
      ...vehicleData,
      createdAt: serverTimestamp(),
    });
    return docRef.id;
  }
}

export async function assignDriverToVehicle(
  vehicleId: string,
  newDriverUid: string | null,
  oldDriverUid?: string | null
): Promise<void> {
  if (oldDriverUid && oldDriverUid !== newDriverUid) {
    try {
      await setDoc(doc(db, "users", oldDriverUid), { veiculoId: null }, { merge: true });
    } catch (e) {
      console.warn("Aviso ao desatribuir motorista anterior:", e);
    }
  }

  if (newDriverUid) {
    let driverName = "Motorista";
    try {
      const driverSnap = await getDoc(doc(db, "users", newDriverUid));
      if (driverSnap.exists()) {
        const driverData = driverSnap.data();
        driverName = driverData?.nome || driverData?.email || "Motorista";
      }
    } catch (e) {
      console.warn("Aviso ao ler dados do motorista:", e);
    }

    await setDoc(doc(db, "vehicles", vehicleId), {
      motoristaId: newDriverUid,
      motoristaNome: driverName,
      status: "ativo",
    }, { merge: true });

    await setDoc(doc(db, "users", newDriverUid), {
      veiculoId: vehicleId,
    }, { merge: true });
  } else {
    await setDoc(doc(db, "vehicles", vehicleId), {
      motoristaId: null,
      motoristaNome: null,
    }, { merge: true });
  }
}

/**
 * Liga um cobrador a uma viatura (e a viatura ao cobrador), para que o painel do
 * cobrador consiga encontrar a viatura e as viagens da sua tripulação.
 */
export async function assignConductorToVehicle(
  vehicleId: string,
  conductorUid: string | null,
  conductorNome?: string | null
): Promise<void> {
  if (!vehicleId) return;

  await setDoc(
    doc(db, "vehicles", vehicleId),
    { cobradorId: conductorUid, cobradorNome: conductorUid ? conductorNome || "Cobrador" : null },
    { merge: true }
  );

  if (conductorUid) {
    await setDoc(doc(db, "users", conductorUid), { veiculoId: vehicleId }, { merge: true });
  }
}

export async function deleteVehicle(vehicleId: string): Promise<void> {
  await deleteDoc(doc(db, "vehicles", vehicleId));
}

// OCORRÊNCIAS & RELATÓRIOS
export async function fetchDriverOccurrences(userId: string): Promise<Ocorrencia[]> {
  const results: Ocorrencia[] = [];

  // `autorId` é o campo canónico; `motoristaId`/`cobradorId` só existem em
  // registos antigos. Cada consulta é tentada de forma independente para que
  // uma negada pelas regras (registos legados) não impeça as restantes.
  const snapshots = await Promise.all(
    ["autorId", "motoristaId", "cobradorId"].map((field) =>
      getDocs(query(collection(db, "ocorrencias"), where(field, "==", userId))).catch((err) => {
        console.warn(`Aviso ao buscar ocorrências por ${field}:`, err?.code || err);
        return null;
      })
    )
  );

  snapshots.forEach((snapshot) => {
    snapshot?.forEach((docSnap) => {
      if (!results.some((r) => r.id === docSnap.id)) {
        results.push({ id: docSnap.id, ...(docSnap.data() as Omit<Ocorrencia, "id">) });
      }
    });
  });

  return sortByDateDesc(results);
}

export async function fetchReports(startDate?: string, endDate?: string): Promise<Ocorrencia[]> {
  try {
    const snapshot = await getDocs(collection(db, "ocorrencias"));
    const list = snapshot.docs.map((docSnap) => ({
      id: docSnap.id,
      ...(docSnap.data() as Omit<Ocorrencia, "id">),
    }));
    return sortByDateDesc(list);
  } catch (err) {
    console.warn("Aviso ao buscar relatórios:", err);
    return [];
  }
}

/** Ocorrências criadas por um utilizador específico (usado no painel do passageiro). */
export async function fetchOccurrencesByAuthor(userId: string): Promise<Ocorrencia[]> {
  if (!userId) return [];
  // Ver nota em `fetchDriverOccurrences`: `passageiroId` é um campo legado e a
  // consulta é tolerada individualmente.
  const snapshots = await Promise.all(
    ["autorId", "passageiroId"].map((field) =>
      getDocs(query(collection(db, "ocorrencias"), where(field, "==", userId))).catch((err) => {
        console.warn(`Aviso ao buscar ocorrências por ${field}:`, err?.code || err);
        return null;
      })
    )
  );

  const byId = new Map<string, Ocorrencia>();
  snapshots.forEach((snapshot) => {
    snapshot?.docs.forEach((d) => {
      byId.set(d.id, { id: d.id, ...(d.data() as Omit<Ocorrencia, "id">) });
    });
  });

  return sortByDateDesc(Array.from(byId.values()));
}

export async function resolveOccurrence(occurrenceId: string): Promise<void> {
  await setDoc(doc(db, "ocorrencias", occurrenceId), {
    status: "resolvido",
    resolvedAt: serverTimestamp(),
  }, { merge: true });
}

export interface EmergencyAlertResult {
  emergencyId: string;
  gps: GpsCapture | null;
  gpsFailureReason?: string;
}

/**
 * Via ÚNICA de alerta de emergência (SOS) para todos os perfis.
 *
 * Antes existiam dois caminhos incompatíveis: `saveEmergency` escrevia em
 * `emergencies` + `ocorrencias`, e `triggerEmergency` escrevia em `emergencies`
 * + `audit_logs` com coordenadas fixas no código. Como nenhum ecrã lê
 * `emergencies`, o SOS acionado a partir dos painéis nunca chegava aos
 * "Relatórios & SOS" do Gestor. Esta função capta o GPS real e escreve nas três
 * coleções, garantindo que o alerta é sempre visível para a central.
 */
export async function sendEmergencyAlert(
  user: AppUserProfile,
  options: {
    detalhes?: string;
    origem?: string;
    /** Posição já conhecida (ex.: telemetria do turno). Se ausente, é capturada agora. */
    location?: { latitude: number; longitude: number } | null;
    contexto?: Record<string, any>;
  } = {}
): Promise<EmergencyAlertResult> {
  const detalhes = options.detalhes || "Botão de emergência (SOS) acionado";
  const origem = options.origem || "app_movel";

  let gps: GpsCapture | null = null;
  let gpsFailureReason: string | undefined;

  if (options.location) {
    gps = {
      latitude: options.location.latitude,
      longitude: options.location.longitude,
      accuracy: null,
      capturedAt: new Date().toISOString(),
    };
  } else {
    const result = await captureCurrentPosition({ timeoutMs: 10000 });
    gps = result.position;
    gpsFailureReason = result.reason;
  }

  const localizacaoTexto = gps
    ? `${gps.latitude.toFixed(5)}, ${gps.longitude.toFixed(5)}`
    : "Localização GPS indisponível";

  const emergencyRef = await addDoc(collection(db, "emergencies"), stripUndefined({
    userId: user.uid,
    userNome: user.nome || user.email || "Utilizador",
    userTipo: user.tipo || "utilizador",
    userTelefone: user.telefone || "",
    tipo: "emergencia",
    descricao: detalhes,
    origem,
    location: gps,
    latitude: gps?.latitude ?? null,
    longitude: gps?.longitude ?? null,
    contexto: options.contexto || {},
    status: "pendente",
    createdAt: serverTimestamp(),
  }));

  // Espelho em `ocorrencias`: é esta a coleção que alimenta o ecrã
  // "Relatórios & SOS" do Gestor.
  const occurrencePayload: Record<string, any> = {
    tipo: "emergencia",
    descricao: detalhes,
    envolvidoNome: user.nome || user.email || "Utilizador",
    envolvidoTelefone: user.telefone || "",
    emergencyId: emergencyRef.id,
    autorId: user.uid,
    autorTipo: user.tipo || "utilizador",
    location: gps,
    latitude: gps?.latitude ?? null,
    longitude: gps?.longitude ?? null,
    localizacao: localizacaoTexto,
    status: "pendente",
    createdAt: serverTimestamp(),
  };
  if (user.tipo === "motorista") occurrencePayload.motoristaId = user.uid;
  if (user.tipo === "cobrador") occurrencePayload.cobradorId = user.uid;
  if (user.tipo === "passageiro") occurrencePayload.passageiroId = user.uid;
  if (user.veiculoId) occurrencePayload.veiculoId = user.veiculoId;

  await addDoc(collection(db, "ocorrencias"), occurrencePayload);

  await addDoc(collection(db, "audit_logs"), {
    userId: user.uid,
    userNome: user.nome || user.email || "Utilizador",
    userTipo: user.tipo || "utilizador",
    acao: "EMERGENCY_TRIGGERED",
    entidadeAlvo: `emergencies/${emergencyRef.id}`,
    detalhes: { descricao: detalhes, origem, localizacao: localizacaoTexto },
    timestamp: serverTimestamp(),
  });

  return { emergencyId: emergencyRef.id, gps, gpsFailureReason };
}

/** @deprecated Usa `sendEmergencyAlert`. Mantida para compatibilidade. */
export async function saveEmergency(
  user: AppUserProfile,
  location: { latitude: number; longitude: number } | null,
  details = "Botão de emergência pressionado"
): Promise<string> {
  const { emergencyId } = await sendEmergencyAlert(user, { detalhes: details, location });
  return emergencyId;
}

export async function saveOccurrence(
  user: AppUserProfile,
  payload: {
    tipo: "normal" | "emergencia";
    descricao: string;
  }
): Promise<Ocorrencia> {
  const occurrenceData: any = {
    tipo: payload.tipo,
    descricao: payload.descricao,
    envolvidoNome: user.nome || user.email || "Utilizador",
    envolvidoTelefone: user.telefone || "",
    status: "pendente",
    createdAt: serverTimestamp(),
  };

  occurrenceData.autorId = user.uid;
  occurrenceData.autorTipo = user.tipo || "utilizador";

  if (user.tipo === "motorista") {
    occurrenceData.motoristaId = user.uid;
  } else if (user.tipo === "cobrador") {
    occurrenceData.cobradorId = user.uid;
  } else if (user.tipo === "passageiro") {
    occurrenceData.passageiroId = user.uid;
  }
  if (user.veiculoId) occurrenceData.veiculoId = user.veiculoId;

  const docRef = await addDoc(collection(db, "ocorrencias"), occurrenceData);
  return { id: docRef.id, ...occurrenceData };
}

export async function logDriverLocation(
  user: AppUserProfile,
  loc: { latitude: number; longitude: number }
): Promise<void> {
  if (!user) return;

  await addDoc(collection(db, "locations"), {
    motoristaId: user.uid,
    latitude: loc.latitude,
    longitude: loc.longitude,
    timestamp: serverTimestamp(),
  });
}

export async function updatePushToken(uid: string, token: string): Promise<void> {
  await setDoc(
    doc(db, "users", uid),
    { fcmToken: token },
    { merge: true }
  );
}

export const LEGACY_FIRESTORE_USERS: AppUserProfile[] = [
  {
    uid: "2U94omCt4OSEUDdbW6aQxxH7gyS2",
    nome: "Naulilia Neto",
    email: "fofa.nareth@gmail.com",
    telefone: "+244 923 111 222",
    tipo: "passageiro",
    status: "ativo",
  },
  {
    uid: "aFw5LecwzZOPkaU7nf4IGYl9RAZ2",
    nome: "Leonildo Caculo",
    email: "leonildo.caculo@gmail.com",
    telefone: "+244 931 999 888",
    tipo: "passageiro",
    status: "ativo",
  },
  {
    uid: "zHAV9Bg9NjOIb2xlfb7jEDqd2xV2",
    nome: "Sasuke Uchiha",
    email: "sasuke@gmail.com",
    telefone: "+244 912 345 678",
    tipo: "motorista",
    status: "ativo",
  },
  {
    uid: "wL2Gs9Fd9zgf48pzY1EaEauojMF2",
    nome: "Walter Caculo",
    email: "waltercaculo8@gmail.com",
    telefone: "+244 924 555 444",
    tipo: "passageiro",
    status: "ativo",
  },
  {
    uid: "T0rVv033Jqaah9zwltGFXJ2GJjA2",
    nome: "Leonardo Rafa",
    email: "leonardorafa83@gmail.com",
    telefone: "+244 923 777 666",
    tipo: "motorista",
    status: "ativo",
  },
  {
    uid: "KVKcSplarSgYyLOPVlPwnTulL4P2",
    nome: "EPAL Project",
    email: "epalproject24@gmail.com",
    telefone: "+244 912 000 999",
    tipo: "cobrador",
    status: "ativo",
  },
  {
    uid: "ngmWfWdIfkZYKXUSBsKMcKiVpy73",
    nome: "Leonardo Hotmail",
    email: "leonardorafa83@hotmail.com",
    telefone: "+244 922 444 333",
    tipo: "passageiro",
    status: "ativo",
  },
  {
    uid: "q7i2PHhpA4SRqqJOVSQW9hfOjNB3",
    nome: "Administrador Geral",
    email: "admin@taxiviana.com",
    telefone: "+244 923 000 111",
    tipo: "gestor",
    status: "ativo",
  },
];

// GESTÃO DE UTILIZADORES (GESTOR)

/**
 * Papéis que o sistema reconhece. Qualquer outro valor é mantido tal como está
 * gravado, para o Gestor o ver e corrigir — em vez de ser silenciosamente
 * convertido em "passageiro", que escondia o erro.
 */
const PAPEIS_VALIDOS = ["motorista", "cobrador", "passageiro", "gestor"];

/**
 * Normaliza sinónimos antigos de papel.
 *
 * Só converte os que a aplicação sempre entendeu como equivalentes. NÃO
 * converte "admin" nem "manager" em "gestor": as `firestore.rules` comparam o
 * texto literal `"gestor"`, por isso mostrar um "admin" como gestor faria a
 * lista prometer poderes que o servidor recusa.
 */
function normalizarPapel(bruto: any): string {
  const tipo = String(bruto ?? "").toLowerCase().trim();
  if (tipo === "taxista" || tipo === "driver") return "motorista";
  if (tipo === "collector") return "cobrador";
  return tipo;
}

/**
 * Todos os utilizadores registados.
 *
 * Duas correções que valem a pena explicar, porque a versão anterior parecia
 * certa e não era:
 *
 *   1. A ORDEM DO SPREAD. Os campos gravados (`...d`) vinham DEPOIS da
 *      normalização e desfaziam-na: um documento com `nome: ""` ou `tipo: null`
 *      voltava a ficar vazio, e — pior — o campo `uid` do documento sobrepunha
 *      o id real. Como todas as ações de gestão (aprovar, bloquear, eliminar)
 *      escrevem em `users/{user.uid}`, um `uid` gravado errado fazia a operação
 *      cair no documento errado, em silêncio. Agora `...d` vem primeiro e a
 *      normalização tem a última palavra.
 *
 *   2. A DEDUPLICAÇÃO POR E-MAIL. A lista era construída num `Map` com o
 *      e-mail como chave, por isso duas contas com o mesmo e-mail colapsavam
 *      numa só — a outra desaparecia da gestão: não se conseguia ver, bloquear
 *      nem eliminar, apesar de continuar a poder entrar na aplicação. E qual
 *      das duas sobrevivia dependia da ordem em que o Firestore as devolvia.
 *      Agora devolvem-se TODAS; quem quiser assinalar as repetidas usa
 *      `encontrarEmailsDuplicados`.
 *
 * O id do documento é a identidade: é ele que as regras do Firestore comparam
 * com `request.auth.uid`, e é ele que tem de comandar toda a escrita.
 */
export async function fetchUsers(): Promise<AppUserProfile[]> {
  try {
    const snapshot = await getDocs(collection(db, "users"));

    return snapshot.docs.map((docSnap) => {
      const d = docSnap.data() as Record<string, any>;

      const nomeComposto = d.firstName
        ? `${d.firstName} ${d.lastName || ""}`.trim()
        : "";
      const papel = normalizarPapel(d.tipo ?? d.role ?? d.userType ?? d.perfil);

      return {
        ...d,

        // A partir daqui manda a normalização, não o que está gravado.
        uid: docSnap.id,
        nome: d.nome || nomeComposto || d.email || "Utilizador",
        email: d.email || null,
        telefone: d.telefone || d.phoneNumber || "",
        tipo: (papel || "passageiro") as AppUserProfile["tipo"],
        status: d.status || (d.isActive === false ? "inativo" : "ativo"),
      } as AppUserProfile;
    });
  } catch (err) {
    console.warn("Aviso ao buscar utilizadores no Firestore:", err);
    return [];
  }
}

/**
 * E-mails que aparecem em mais do que um documento de `users`.
 *
 * Acontece quando a mesma pessoa fica com dois perfis — por exemplo, uma conta
 * antiga órfã e outra recriada pela auto-reparação do login. Antes ficavam
 * escondidas; agora a gestão consegue vê-las e decidir qual manter.
 */
export function encontrarEmailsDuplicados(utilizadores: AppUserProfile[]): Map<string, AppUserProfile[]> {
  const porEmail = new Map<string, AppUserProfile[]>();

  utilizadores.forEach((u) => {
    const email = (u.email || "").toLowerCase().trim();
    if (!email) return;
    porEmail.set(email, [...(porEmail.get(email) ?? []), u]);
  });

  return new Map(Array.from(porEmail.entries()).filter(([, lista]) => lista.length > 1));
}

/** Perfis cujo `tipo` gravado não é um dos quatro papéis do sistema. */
export function encontrarPapeisInvalidos(utilizadores: AppUserProfile[]): AppUserProfile[] {
  return utilizadores.filter((u) => !PAPEIS_VALIDOS.includes(String(u.tipo)));
}

export async function fetchDrivers(): Promise<AppUserProfile[]> {
  const allUsers = await fetchUsers();
  return allUsers.filter((u) => u.tipo === "motorista");
}

// Os erros abaixo são propagados de propósito: antes eram silenciados e a
// interface mostrava "sucesso" mesmo quando a escrita no Firestore falhava.
export async function updateUserRoleOrStatus(
  uid: string,
  payload: Partial<AppUserProfile>
): Promise<void> {
  await setDoc(doc(db, "users", uid), stripUndefined(payload as any), { merge: true });
}

/** Corridas de um intervalo de datas, para os relatórios do Gestor. */
export async function fetchTripsByPeriod(inicio: Date | null): Promise<any[]> {
  try {
    // Filtro de intervalo sobre um único campo: usa o índice automático do
    // Firestore, sem precisar de índice composto.
    const q = inicio
      ? query(collection(db, "trips"), where("createdAt", ">=", Timestamp.fromDate(inicio)))
      : query(collection(db, "trips"));

    const snapshot = await getDocs(q);
    const list = snapshot.docs.map((d) => ({ id: d.id, ...(d.data() as any) }));
    return sortByDateDesc(list);
  } catch (err) {
    console.warn("Aviso ao buscar corridas do período:", err);
    return [];
  }
}

/** Utilizadores à espera de validação pelo Gestor. */
export async function fetchPendingUsers(): Promise<AppUserProfile[]> {
  const all = await fetchUsers();
  return all.filter((u) => u.status === "pendente_aprovacao");
}

/** Normaliza um contacto (e-mail ou telefone) para comparação. */
function normalizarContacto(valor?: string | null): string {
  return String(valor ?? "")
    .toLowerCase()
    .replace(/[\s()-]/g, "")
    .trim();
}

/**
 * Procura o motorista que um cobrador indicou no registo.
 *
 * No ecrã de registo ainda não há sessão iniciada, e as regras do Firestore só
 * deixam ler `users` a quem já entrou. Por isso o cobrador não escolhe de uma
 * lista: escreve o e-mail ou o telefone do motorista com quem trabalha, e é
 * aqui — já com a sessão do Gestor — que esse contacto é convertido no perfil
 * real. Se o cobrador tiver sido criado pelo painel (onde a lista existe), o
 * `motoristaId` já vem preenchido e este passo é dispensado.
 */
export function resolverMotoristaDeCobrador(
  user: AppUserProfile,
  todosUtilizadores: AppUserProfile[]
): AppUserProfile | null {
  if (user.motoristaId) {
    const porId = todosUtilizadores.find((u) => u.uid === user.motoristaId);
    if (porId) return porId;
  }

  const contacto = normalizarContacto((user as any).motoristaPendente?.contacto);
  if (!contacto) return null;

  return (
    todosUtilizadores.find(
      (u) =>
        u.tipo === "motorista" &&
        (normalizarContacto(u.email) === contacto || normalizarContacto(u.telefone) === contacto)
    ) || null
  );
}

/** Viatura já registada com esta matrícula, se existir. */
export async function encontrarViaturaPorMatricula(matricula: string): Promise<Vehicle | null> {
  const alvo = String(matricula ?? "").toUpperCase().replace(/[\s-]/g, "");
  if (!alvo) return null;

  const frota = await fetchVehicles();
  return (
    frota.find((v) => String(v.matricula ?? "").toUpperCase().replace(/[\s-]/g, "") === alvo) || null
  );
}

export interface ApprovalResult {
  veiculoId?: string;
  motoristaId?: string;
  /** Coisas que o Gestor tem de saber, mas que não impedem a aprovação. */
  avisos: string[];
}

/**
 * Aprova uma conta pendente e deixa-a mesmo utilizável.
 *
 * Aprovar não é só mudar um campo. Um motorista sem viatura ligada não consegue
 * abrir turno; um cobrador sem tripulação não vê viagem nenhuma. Por isso esta
 * função faz o trabalho todo e só considera a aprovação feita quando confirma,
 * lendo de volta, que o servidor gravou `status: "ativo"`.
 *
 * Ordem das operações, e porquê:
 *
 *   1. A viatura primeiro. Se a matrícula já existe na frota, é reutilizada em
 *      vez de criar um duplicado — dois documentos com a mesma matrícula partem
 *      os relatórios e a atribuição de turnos.
 *   2. A ligação da tripulação a seguir, nos dois sentidos (`vehicles` e
 *      `users`), porque é isso que a app de cada perfil procura.
 *   3. O estado por último. Se algo acima falhar, a conta continua pendente e o
 *      Gestor vê o erro — em vez de ficar "aprovada" mas inutilizável.
 *
 * Os avisos devolvidos descrevem o que ficou por fazer (por exemplo, um cobrador
 * cujo motorista ainda não tem viatura), para o ecrã os poder mostrar.
 */
export async function approveUser(
  user: AppUserProfile,
  todosUtilizadores: AppUserProfile[] = []
): Promise<ApprovalResult> {
  const uid = user.uid;
  if (!uid) throw new Error("Conta sem identificador. Recarrega a lista e tenta novamente.");

  const avisos: string[] = [];
  let veiculoId: string | undefined;
  let motoristaId: string | undefined;

  // ---- 1. Motorista: garantir a viatura ----
  if (user.tipo === "motorista" && user.veiculoPendente) {
    const matricula = String(user.veiculoPendente.matricula ?? "").trim().toUpperCase();
    const existente = await encontrarViaturaPorMatricula(matricula);

    if (existente) {
      veiculoId = existente.id;
      avisos.push(
        `A matrícula ${matricula} já estava registada na frota. A conta foi ligada a essa viatura, sem criar um duplicado.`
      );
    } else {
      veiculoId = await saveVehicle({
        modelo: String(user.veiculoPendente.modelo ?? "").trim() || "Sem modelo",
        matricula,
        capacidade: Number(user.veiculoPendente.capacidade) || 15,
        status: "ativo",
      });
    }

    await assignDriverToVehicle(veiculoId, uid);
  } else if (user.tipo === "motorista") {
    avisos.push(
      "Este motorista não submeteu viatura no registo. Associa-lhe uma em Viaturas & Tripulação antes de ele iniciar turno."
    );
  }

  // ---- 2. Cobrador: ligar à tripulação ----
  if (user.tipo === "cobrador") {
    const motorista = resolverMotoristaDeCobrador(user, todosUtilizadores);

    if (!motorista) {
      avisos.push(
        "Não foi possível identificar o motorista indicado no registo. Associa a tripulação em Viaturas & Tripulação."
      );
    } else if (!motorista.veiculoId) {
      motoristaId = motorista.uid;
      avisos.push(
        `${motorista.nome || "O motorista indicado"} ainda não tem viatura atribuída. Assim que tiver, liga também este cobrador.`
      );
    } else {
      motoristaId = motorista.uid;
      veiculoId = motorista.veiculoId;
      await assignConductorToVehicle(veiculoId, uid, user.nome || user.email);
    }
  }

  // ---- 3. Estado, e limpeza dos pedidos já tratados ----
  await updateUserRoleOrStatus(uid, {
    status: "ativo",
    aprovadoEm: serverTimestamp(),
    ...(user.veiculoPendente ? { veiculoPendente: null } : {}),
    ...(motoristaId ? { motoristaId, motoristaNome: null } : {}),
    ...((user as any).motoristaPendente ? { motoristaPendente: null } : {}),
  } as any);

  // ---- 4. Confirmar que o servidor aceitou ----
  //
  // Sem esta leitura, uma escrita recusada pelas regras (ou perdida por falha de
  // rede) passava por aprovação bem-sucedida: o ecrã dizia "aprovado" e a conta
  // continuava a não conseguir entrar.
  const confirmacao = await getDoc(doc(db, "users", uid));
  const estadoFinal = confirmacao.exists() ? (confirmacao.data() as any)?.status : null;

  if (estadoFinal !== "ativo") {
    throw new Error(
      "A aprovação não ficou registada no servidor. Confirma que tens sessão de Gestor e tenta novamente."
    );
  }

  if (motoristaId) {
    // O nome do motorista é reposto depois da confirmação, para a lista do
    // Gestor o mostrar sem ter de ir buscar o perfil a cada linha.
    const motorista = todosUtilizadores.find((u) => u.uid === motoristaId);
    if (motorista?.nome) {
      await updateUserRoleOrStatus(uid, { motoristaNome: motorista.nome });
    }
  }

  return { veiculoId, motoristaId, avisos };
}

/** Rejeita uma conta pendente, mantendo o registo para auditoria. */
export async function rejectUser(user: AppUserProfile, motivo?: string): Promise<void> {
  await setDoc(
    doc(db, "users", user.uid),
    stripUndefined({
      status: "inativo",
      rejeitadoEm: serverTimestamp(),
      motivoRejeicao: motivo || "Registo recusado pela gestão",
    }),
    { merge: true }
  );
}

/**
 * Desativa uma conta em vez de apagar o documento.
 *
 * O SDK cliente do Firebase NÃO consegue eliminar contas do Authentication —
 * só o Admin SDK. Antes, apagar o documento deixava a conta a conseguir entrar
 * na aplicação (sem perfil, o utilizador entrava como passageiro). Marcar como
 * inativo é o que efetivamente bloqueia o acesso: o AuthContext termina a
 * sessão de contas inativas.
 */
export async function deactivateUser(uid: string, motivo?: string): Promise<void> {
  await setDoc(
    doc(db, "users", uid),
    stripUndefined({
      status: "inativo",
      desativadoEm: serverTimestamp(),
      motivoDesativacao: motivo || "Conta desativada pela gestão",
    }),
    { merge: true }
  );
}

/**
 * @deprecated Usa `deactivateUser`.
 *
 * Apagar o documento NÃO remove a conta do Firebase Authentication (só o Admin
 * SDK o consegue fazer) — o utilizador continua a conseguir autenticar-se e,
 * sem perfil, a aplicação trata-o como passageiro. Mantida apenas para
 * limpezas administrativas pontuais.
 */
export async function deleteUserFirestore(uid: string): Promise<void> {
  await deleteDoc(doc(db, "users", uid));
}

export async function createOccurrence(data: any): Promise<void> {
  await addDoc(collection(db, "ocorrencias"), stripUndefined({
    ...data,
    status: data?.status || "pendente",
    createdAt: serverTimestamp(),
  }));
}

/** @deprecated Usa `sendEmergencyAlert`. Mantida para compatibilidade. */
export async function triggerEmergency(user: AppUserProfile, details?: any): Promise<string> {
  const { emergencyId } = await sendEmergencyAlert(user, {
    detalhes: details?.descricao || "Alerta SOS de emergência",
    origem: details?.origem,
    location: details?.localizacao || null,
    contexto: details,
  });
  return emergencyId;
}

// ----------------------------------------------------
// ENTIDADE PARAGENS & TERMINAIS DE VIANA (22 PARAGENS OFICIAIS)
// ----------------------------------------------------
export const VIANA_TERMINAL_STOPS: Omit<Stop, "id">[] = [
  { nome: "Estalagem", nivel: "nivel_1", municipio: "Viana", bairro: "Estalagem", destinos: ["Mutamba", "São Paulo", "Rocha Pinto", "Benfica", "Cazenga", "Golf", "Camama", "Kilamba", "Sequele", "Zango", "Calumbo", "Catete", "Km 30", "Cacuaco"], status: "ativa" },
  { nome: "Mercado de Viana (Viana Sede)", nivel: "nivel_1", municipio: "Viana", bairro: "Viana Sede", destinos: ["Estalagem", "Baía", "Calumbo", "Zango 0", "Catinton", "Km 25"], status: "ativa" },
  { nome: "Zango 0", nivel: "nivel_1", municipio: "Viana", bairro: "Zango", destinos: ["Estalagem", "Zango 1", "Zango 2", "Zango 3", "Zango 4", "Zango 5", "Vida Pacífica", "Benfica"], status: "ativa" },
  { nome: "Baía", nivel: "nivel_2", municipio: "Viana", bairro: "Baía", destinos: ["Estalagem", "Mercado de Viana", "Calumbo", "Zango 0", "Catinton"], status: "ativa" },
  { nome: "Catinton", nivel: "nivel_2", municipio: "Viana", bairro: "Catinton", destinos: ["Estalagem", "Mercado de Viana", "Baía", "Zango", "Zona Industrial"], status: "ativa" },
  { nome: "Calumbo", nivel: "nivel_2", municipio: "Viana", bairro: "Calumbo", destinos: ["Estalagem", "Baía", "Mercado de Viana", "Zango"], status: "ativa" },
  { nome: "Calemba 2", nivel: "nivel_2", municipio: "Viana", bairro: "Calemba 2", destinos: ["Estalagem", "Cazenga", "Kilamba", "Golf", "Camama"], status: "ativa" },
  { nome: "Km 25", nivel: "nivel_2", municipio: "Viana", bairro: "Km 25", destinos: ["Catete", "Bom Jesus", "Estalagem"], status: "ativa" },
  { nome: "Km 30", nivel: "nivel_2", municipio: "Viana", bairro: "Km 30", destinos: ["Estalagem", "Catete"], status: "ativa" },
  { nome: "Zango 1", nivel: "nivel_3", municipio: "Viana", bairro: "Zango 1", destinos: ["Zango 0", "Estalagem", "Vida Pacífica"], status: "ativa" },
  { nome: "Zango 2", nivel: "nivel_3", municipio: "Viana", bairro: "Zango 2", destinos: ["Zango 0", "Estalagem", "Vida Pacífica"], status: "ativa" },
  { nome: "Zango 3", nivel: "nivel_3", municipio: "Viana", bairro: "Zango 3", destinos: ["Zango 0", "Estalagem"], status: "ativa" },
  { nome: "Zango 4", nivel: "nivel_3", municipio: "Viana", bairro: "Zango 4", destinos: ["Zango 0", "Estalagem"], status: "ativa" },
  { nome: "Zango 5", nivel: "nivel_3", municipio: "Viana", bairro: "Zango 5", destinos: ["Zango 0", "Estalagem"], status: "ativa" },
  { nome: "Vida Pacífica", nivel: "nivel_3", municipio: "Viana", bairro: "Zango", destinos: ["Zango 0", "Estalagem", "Kilamba"], status: "ativa" },
  { nome: "Sequele", nivel: "nivel_3", municipio: "Viana", bairro: "Sequele", destinos: ["Estalagem", "Cacuaco", "Kilamba"], status: "ativa" },
  { nome: "Zona Verde", nivel: "nivel_3", municipio: "Viana", bairro: "Zona Verde", destinos: ["Estalagem", "Zango", "Vida Pacífica"], status: "ativa" },
  { nome: "Capalanca", nivel: "nivel_3", municipio: "Viana", bairro: "Capalanca", destinos: ["Estalagem", "Cazenga", "Benfica"], status: "ativa" },
  { nome: "Vila de Viana", nivel: "nivel_3", municipio: "Viana", bairro: "Vila", destinos: ["Estalagem", "Mercado de Viana", "Baía"], status: "ativa" },
  { nome: "Bairro Popular", nivel: "nivel_3", municipio: "Viana", bairro: "Bairro Popular", destinos: ["Mercado de Viana", "Estalagem"], status: "ativa" },
  { nome: "Regedoria", nivel: "nivel_3", municipio: "Viana", bairro: "Regedoria", destinos: ["Mercado de Viana", "Estalagem"], status: "ativa" },
  { nome: "Luanda Sul (Viana)", nivel: "nivel_3", municipio: "Viana", bairro: "Luanda Sul", destinos: ["Estalagem", "Kilamba"], status: "ativa" },
];

export async function fetchStops(): Promise<Stop[]> {
  try {
    const snapshot = await getDocs(collection(db, "stops"));

    if (!snapshot.empty) {
      return snapshot.docs.map((docSnap) => ({
        id: docSnap.id,
        ...(docSnap.data() as Omit<Stop, "id">),
      }));
    }

    // Tal como nas rotas fixas, a sementeira só é possível para o Gestor.
    try {
      for (const stopData of VIANA_TERMINAL_STOPS) {
        await addDoc(collection(db, "stops"), {
          ...stopData,
          createdAt: serverTimestamp(),
        });
      }
      const newSnapshot = await getDocs(collection(db, "stops"));
      return newSnapshot.docs.map((docSnap) => ({
        id: docSnap.id,
        ...(docSnap.data() as Omit<Stop, "id">),
      }));
    } catch (seedError) {
      console.warn("Aviso: paragens não semeadas (sem permissão de escrita).", seedError);
      return VIANA_TERMINAL_STOPS.map((s, i) => ({ id: `default-stop-${i}`, ...s }));
    }
  } catch (err) {
    console.warn("Aviso ao buscar paragens no Firestore:", err);
    return VIANA_TERMINAL_STOPS.map((s, i) => ({ id: `default-stop-${i}`, ...s }));
  }
}

export async function saveStop(stopData: Omit<Stop, "id">, stopId?: string): Promise<string> {
  if (stopId) {
    await setDoc(doc(db, "stops", stopId), { ...stopData, updatedAt: serverTimestamp() }, { merge: true });
    return stopId;
  } else {
    const docRef = await addDoc(collection(db, "stops"), {
      ...stopData,
      createdAt: serverTimestamp(),
    });
    return docRef.id;
  }
}

export async function deleteStop(stopId: string): Promise<void> {
  await deleteDoc(doc(db, "stops", stopId));
}

// ----------------------------------------------------
// NOTIFICAÇÕES REAIS DE PRODUÇÃO (FIRESTORE)
// ----------------------------------------------------
export async function fetchNotifications(userId: string): Promise<AppNotification[]> {
  try {
    // Ordenação feita no cliente para não depender de um índice composto
    // (userId + createdAt), que faria a query falhar se não estivesse criado.
    const q = query(collection(db, "notifications"), where("userId", "==", userId));
    const snapshot = await getDocs(q);
    const list = snapshot.docs.map((docSnap) => ({
      id: docSnap.id,
      ...(docSnap.data() as Omit<AppNotification, "id">),
    }));
    return sortByDateDesc(list);
  } catch (err) {
    console.warn("Aviso ao buscar notificações:", err);
    return [];
  }
}

export async function sendAppNotification(
  userId: string,
  titulo: string,
  mensagem: string,
  tipo: "trip" | "sos" | "system" | "payment" = "system",
  dataPayload?: Record<string, any>
): Promise<string> {
  const notifRef = await addDoc(collection(db, "notifications"), {
    userId,
    titulo,
    mensagem,
    tipo,
    status: "unread",
    data: dataPayload || {},
    createdAt: serverTimestamp(),
  });
  return notifRef.id;
}

export async function markNotificationRead(notificationId: string): Promise<void> {
  await setDoc(doc(db, "notifications", notificationId), { status: "read" }, { merge: true });
}

// ----------------------------------------------------
// PROCESSAMENTO DE PAGAMENTOS & CAIXA DO COBRADOR (FASE 14)
// ----------------------------------------------------
export interface PaymentRecord {
  id?: string;
  rideId: string;
  passengerId: string;
  conductorId?: string;
  valorKzs: number;
  metodoPagamento: "dinheiro" | "express" | "carteira";
  status: "pago" | "pendente" | "reembolsado";
  createdAt?: any;
}



// ----------------------------------------------------
// AUDIT LOGS DE SEGURANÇA E ADMINISTRAÇÃO (FASE 15)
// ----------------------------------------------------
export async function recordAuditLog(
  user: AppUserProfile,
  acao: string,
  entidadeAlvo: string,
  detalhes?: Record<string, any>
): Promise<string> {
  const logRef = await addDoc(collection(db, "audit_logs"), {
    userId: user.uid,
    userNome: user.nome || user.email || "Utilizador",
    userTipo: user.tipo || "desconhecido",
    acao,
    entidadeAlvo,
    detalhes: detalhes || {},
    timestamp: serverTimestamp(),
  });
  return logRef.id;
}
