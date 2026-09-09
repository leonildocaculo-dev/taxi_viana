/**
 * Tipos partilhados com a app móvel (`taxi-viana-mobile/types/*.ts`).
 *
 * São redeclarados aqui em vez de importados porque o painel é um projeto
 * independente (build web, sem React Native). Os nomes dos campos seguem
 * exatamente os do Firestore — mudar um nome aqui parte a leitura dos dados.
 */

/** Documento genérico do Firestore, tal como chega das listagens. */
export type DocRecord = { id: string } & Record<string, any>;

export type UserRole = "motorista" | "cobrador" | "passageiro" | "gestor";
export type UserStatus = "ativo" | "inativo" | "pendente_aprovacao";

export interface AdminUser extends DocRecord {
  /** UID do Firebase Auth. Igual ao id do documento nas contas bem formadas. */
  uid?: string;
  nome?: string;
  email?: string | null;
  telefone?: string;
  tipo?: UserRole;
  status?: UserStatus;
  veiculoId?: string;
  motoristaId?: string;
  motoristaNome?: string | null;
  fcmToken?: string;
  /** Viatura submetida por um motorista no auto-registo, à espera de aprovação. */
  veiculoPendente?: {
    modelo: string;
    matricula: string;
    capacidade: number;
  } | null;
  /**
   * Contacto do motorista que um cobrador indicou no auto-registo.
   *
   * No registo da app ainda não há sessão e as regras não deixam ler `users`,
   * por isso o cobrador escreve um contacto em vez de escolher de uma lista. É
   * na aprovação que esse contacto é convertido no perfil real.
   */
  motoristaPendente?: {
    contacto: string;
  } | null;
  aprovadoEm?: any;
  createdAt?: any;
  updatedAt?: any;
  [key: string]: any;
}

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

export interface FixedRoute {
  id: string;
  origem: string;
  destino: string;
  paragemOrigemId?: string;
  paragemDestinoId?: string;
  tarifaFixa: number;
  descricao?: string;
  nivelHierarquico?: "nivel_1" | "nivel_2" | "nivel_3";
  status: "ativa" | "inativa";
  duracaoEstimadaMinutos?: number;
}

export interface Stop {
  id: string;
  nome: string;
  nivel: "nivel_1" | "nivel_2" | "nivel_3";
  destinos: string[];
  bairro?: string;
  municipio: string;
  latitude?: number;
  longitude?: number;
  passageirosEmEspera?: number;
  status: "ativa" | "inativa";
}

