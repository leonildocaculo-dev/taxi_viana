export type StopLevel = "nivel_1" | "nivel_2" | "nivel_3";

export interface Stop {
  id: string;
  nome: string;
  nivel: StopLevel;
  destinos: string[];
  bairro?: string;
  municipio: string;
  latitude?: number;
  longitude?: number;
  passageirosEmEspera?: number;
  status: "ativa" | "inativa";
  createdAt?: any;
  updatedAt?: any;
}
