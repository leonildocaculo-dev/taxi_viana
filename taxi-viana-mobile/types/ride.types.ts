/**
 * Referência de local numa chamada. No modelo de táxi de lotação a paragem
 * (`address`) é o dado oficial; as coordenadas são opcionais porque nem sempre
 * há sinal GPS no momento do pedido.
 */
export interface RideLocation {
  latitude?: number;
  longitude?: number;
  address?: string;
}

/** Posição GPS capturada no momento do pedido ou de um alerta SOS. */
export interface GpsPoint {
  latitude: number;
  longitude: number;
  accuracy: number | null;
  capturedAt: string;
}

export type RideStatus = "pendente" | "aceite" | "em_curso" | "concluida" | "cancelada";

export type PaymentMethod = "dinheiro" | "express" | "carteira";

export type PaymentStatus = "pendente" | "pago" | "reembolsado";

export interface RideRequest {
  id: string;
  passengerId: string;
  passengerNome: string;
  driverId?: string;
  driverNome?: string;
  routeId?: string;
  pickup: RideLocation;
  destination: RideLocation;
  distanceKm: number;
  estimatedCost: number;
  metodoPagamento?: PaymentMethod;
  statusPagamento?: PaymentStatus;
  status: RideStatus;
  calcMethod: "fixed_route" | "haversine";
  createdAt: any;
  acceptedAt?: any;
  completedAt?: any;
  cancelledAt?: any;
}
