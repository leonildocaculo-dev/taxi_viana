export interface Ocorrencia {
  id: string;
  motoristaId?: string;
  cobradorId?: string;
  veiculoId?: string;
  envolvidoNome?: string;
  envolvidoTelefone?: string;
  localizacao?: string;
  tipo: "normal" | "emergencia";
  descricao?: string;
  status: "pendente" | "resolvido";
  latitude?: number;
  longitude?: number;
  createdAt: any;
}