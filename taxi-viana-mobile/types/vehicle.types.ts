export interface Vehicle {
  id: string;
  matricula: string;
  modelo: string;
  capacidade: number;
  motoristaId?: string;
  motoristaNome?: string;
  cobradorId?: string;
  status: "ativo" | "inativo";
  createdAt?: any;
}