export type ServiceDayStatus = "PLANNED" | "OPEN" | "RUNNING" | "CLOSING" | "CLOSED" | "ARCHIVED";
export type AssignmentStatus = "PLANNED" | "ACTIVE" | "COMPLETED" | "CANCELLED";
export type ShiftStatus = "ACTIVE" | "PAUSED" | "COMPLETED";

export type TripRequestStatus = "waiting" | "accepted" | "expired" | "cancelled" | "WAITING" | "ACCEPTED" | "CANCELLED";

export type TripStatus =
  | "driver_on_the_way"
  | "arrived"
  | "passenger_onboard"
  | "started"
  | "in_progress"
  | "completed"
  | "cancelled"
  | "ACCEPTED"
  | "DRIVER_ON_THE_WAY"
  | "ARRIVED"
  | "PASSENGER_ONBOARD"
  | "TRIP_STARTED"
  | "TRIP_IN_PROGRESS"
  | "TRIP_COMPLETED";

export type TripEventType =
  | "request_created"
  | "driver_notified"
  | "driver_accepted"
  | "driver_rejected"
  | "driver_arrived"
  | "passenger_onboard"
  | "passenger_offboard"
  | "trip_started"
  | "trip_completed"
  | "payment_processed"
  | "shift_started"
  | "shift_completed"
  | "cancelled"
  | "emergency"
  | "incident";

export interface CompanyDoc {
  id: string; // Ex: "company_viana"
  nome: string;
  nif?: string;
  municipio: string;
  tarifaBaseKzs: number;
  politicas: Record<string, any>;
  createdAt?: any;
  updatedAt?: any;
}

export interface ServiceDayDoc {
  id: string; // Ex: "sd_2026-07-27"
  companyId: string;
  businessDate: string; // YYYY-MM-DD
  status: ServiceDayStatus;
  startTime?: any;
  endTime?: any;
  plannedAssignments: number;
  activeAssignments: number;
  plannedShifts: number;
  activeShifts: number;
  plannedTrips: number;
  completedTrips: number;
  cancelledTrips: number;
  totalPassengers: number;
  totalRevenue: number;
  totalExpenses: number;
  totalIncidents: number;
  totalEmergencies: number;
  totalKilometers: number;
  averageWaitingTime: number;
  averageTripDuration: number;
  createdBy?: string;
  closedBy?: string;
  createdAt?: any;
  updatedAt?: any;
}

export interface AssignmentDoc {
  id: string;
  companyId: string;
  serviceDayId: string;
  driverId: string;
  driverNome: string;
  conductorId: string;
  conductorNome: string;
  vehicleId: string;
  vehicleMatricula: string;
  routeId: string;
  routeName: string;
  initialStopId?: string;
  finalStopId?: string;
  tipoServico: "linha_regular" | "expresso" | "especial";
  prioridade: "normal" | "alta";
  status: AssignmentStatus;
  createdAt?: any;
  updatedAt?: any;
}

export interface ShiftDoc {
  id: string;
  companyId: string;
  serviceDayId: string;
  assignmentId: string;
  assignmentSnapshot: {
    driverId: string;
    driverNome: string;
    conductorId: string;
    conductorNome: string;
    vehicleId: string;
    vehicleMatricula: string;
    routeId: string;
    routeName: string;
    assignmentVersion: number;
  };
  startTime: any;
  endTime?: any;
  status: ShiftStatus;
  createdAt?: any;
  updatedAt?: any;
}

export interface TripRequestDoc {
  id: string;
  companyId: string;
  serviceDayId: string;
  assignmentId?: string;
  shiftId?: string;
  passengerId: string;
  passengerNome: string;
  passengerTelefone?: string;
  originStopId?: string;
  originStopName: string;
  destinationStopId?: string;
  destinationStopName: string;
  routeId?: string;
  pickupLocation: { latitude: number; longitude: number };
  destinationLocation: { latitude: number; longitude: number };
  assignedDriverId?: string | null;
  assignedConductorId?: string | null;
  prioridade?: "normal" | "alta" | "urgente";
  status: TripRequestStatus;
  estimatedCost: number;
  metodoPagamento?: "dinheiro" | "express" | "carteira";
  createdAt?: any;
  updatedAt?: any;
}

export interface TripDoc {
  id: string;
  companyId: string;
  serviceDayId: string;
  assignmentId?: string;
  shiftId?: string;
  tripRequestId: string;
  driverId: string;
  driverNome: string;
  conductorId?: string;
  conductorNome?: string;
  vehicleId: string;
  vehicleMatricula?: string;
  passengerId: string;
  passengerNome: string;
  lotacaoAtual?: number;
  seatsList?: any[];
  startTime?: any;
  arrivalTime?: any;
  completedTime?: any;
  distanceKm?: number;
  tarifaKzs: number;
  metodoPagamento: "dinheiro" | "express" | "carteira";
  statusPagamento: "pendente" | "pago" | "reembolsado";
  status: TripStatus;
  pickupLocation?: { latitude: number; longitude: number };
  destinationLocation?: { latitude: number; longitude: number };
  originStopName?: string;
  destinationStopName?: string;
  createdAt?: any;
  updatedAt?: any;
}

export interface TripEventDoc {
  id: string;
  companyId: string;
  serviceDayId: string;
  assignmentId?: string;
  shiftId?: string;
  tripId?: string;
  requestId?: string;
  userId: string;
  userNome: string;
  userTipo?: string;
  tipo: TripEventType;
  descricao: string;
  location?: { latitude: number; longitude: number } | null;
  metadata?: Record<string, any>;
  timestamp?: any;
}

export interface RouteStopDoc {
  id: string;
  companyId?: string;
  routeId: string;
  routeName: string;
  stopId: string;
  stopName: string;
  ordemParagem: number;
  distanciaProximaKm: number;
  tempoMedioMin: number;
  tarifaParcialKzs: number;
  ativa: boolean;
  createdAt?: any;
  updatedAt?: any;
}
