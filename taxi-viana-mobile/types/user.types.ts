export type UserRole = "motorista" | "cobrador" | "passageiro" | "gestor";

export interface UserProfile {
  uid: string;
  nome: string;
  email: string | null;
  telefone?: string;
  tipo: UserRole;
  status: "ativo" | "inativo" | "pendente_aprovacao";
  veiculoId?: string;
  motoristaId?: string;
  motoristaNome?: string | null;
  /** Viatura submetida por um motorista no registo, à espera de aprovação. */
  veiculoPendente?: {
    modelo: string;
    matricula: string;
    capacidade: number;
  } | null;
  /** Contacto do motorista que um cobrador indicou no registo. */
  motoristaPendente?: {
    contacto: string;
  } | null;
  fcmToken?: string;
  aprovadoEm?: any;
  createdAt?: any;
}