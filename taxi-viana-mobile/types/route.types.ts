export type RouteLevel = "nivel_1" | "nivel_2" | "nivel_3";

export interface FixedRoute {
  id: string;
  origem: string;
  destino: string;
  paragemOrigemId?: string;
  paragemDestinoId?: string;
  tarifaFixa: number; // Valor em Kwanzas (Kzs)
  descricao?: string;
  nivelHierarquico?: RouteLevel;
  status: "ativa" | "inativa";
  duracaoEstimadaMinutos?: number;
  createdAt?: any;
  updatedAt?: any;
}
