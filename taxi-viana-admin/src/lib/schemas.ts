import type { IconName } from "../components/Icon";
import type { DocRecord } from "./types";

/**
 * REGISTO DECLARATIVO DAS COLEÇÕES
 * =================================
 *
 * Em vez de um ecrã escrito à mão por coleção, cada coleção do Firestore é
 * descrita aqui (campos, tipos, colunas da tabela, permissões) e o mesmo motor
 * de CRUD (`pages/CollectionPage.tsx`) desenha o ecrã. Acrescentar uma coleção
 * ao painel passa a ser acrescentar uma entrada a este ficheiro.
 *
 * As flags `canCreate` / `canEdit` / `canDelete` refletem o que as
 * `firestore.rules` do projeto realmente permitem ao perfil `gestor`. Coleções
 * de auditoria (`trip_events`, `audit_logs`) são imutáveis por desenho: criam-se
 * a partir da operação, não se editam a partir daqui.
 *
 * As colunas com `format: "ref"` mostram o NOME do documento referido em vez do
 * identificador — resolvido em tempo real a partir do store, com recurso à cópia
 * gravada (`fallbackKey`) quando o documento de origem já não existe.
 */

export type FieldType =
  | "text"
  | "textarea"
  | "number"
  | "currency"
  | "select"
  | "boolean"
  | "date"
  | "datetime"
  | "tags"
  | "ref"
  | "json"
  | "readonly";

export interface FieldRef {
  /** Coleção de onde vêm as opções. */
  collection: string;
  /** Campo a mostrar na lista de opções (ou `__route` / `__assignment`). */
  labelField: string;
  /** Filtro aplicado do lado do cliente às opções. */
  filter?: (row: DocRecord) => boolean;
}

export interface FieldDef {
  key: string;
  label: string;
  type: FieldType;
  required?: boolean;
  /** Opções para `type: "select"`. */
  options?: { value: string; label: string }[];
  ref?: FieldRef;
  placeholder?: string;
  help?: string;
  /** Ocupa a largura toda do formulário. */
  full?: boolean;
  defaultValue?: any;
}

export interface ColumnRef {
  collection: string;
  labelField?: string;
  /**
   * Campo do próprio documento com a cópia do nome, usado quando o documento
   * referido já não existe. Sem isto, um motorista eliminado deixaria a coluna
   * a mostrar um identificador em bruto.
   */
  fallbackKey?: string;
}

export interface ColumnDef {
  key: string;
  label: string;
  /** Formatação especial na tabela. */
  format?: "currency" | "date" | "datetime" | "relative" | "badge" | "tags" | "geo" | "ref";
  ref?: ColumnRef;
  width?: string;
}

export type CollectionGroup = "Operação" | "Frota & Rede" | "Financeiro" | "Segurança" | "Sistema";

export interface CollectionSchema {
  /** Nome da coleção no Firestore. */
  name: string;
  /** Segmento da rota no painel. */
  slug: string;
  title: string;
  singular: string;
  description: string;
  icon: IconName;
  group: CollectionGroup;
  fields: FieldDef[];
  columns: ColumnDef[];
  /** Campos varridos pela caixa de pesquisa. */
  searchFields: string[];
  /** Campo usado para ordenar na listagem. */
  sortField?: string;
  canCreate: boolean;
  canEdit: boolean;
  canDelete: boolean;
  /**
   * Quando definido, o id do documento é escrito pelo gestor em vez de gerado
   * automaticamente (ex.: `service_days` usa `sd_2026-07-27`).
   */
  customIdField?: { label: string; help: string };
  /** Nota mostrada no topo do ecrã. */
  notice?: string;
}

const STATUS_ATIVO = [
  { value: "ativo", label: "Ativo" },
  { value: "inativo", label: "Inativo" },
];

const STATUS_ATIVA = [
  { value: "ativa", label: "Ativa" },
  { value: "inativa", label: "Inativa" },
];

const NIVEIS = [
  { value: "nivel_1", label: "Nível 1 — Terminal principal" },
  { value: "nivel_2", label: "Nível 2 — Paragem secundária" },
  { value: "nivel_3", label: "Nível 3 — Paragem local" },
];

const refUsers = (tipo?: string): FieldRef => ({
  collection: "users",
  labelField: "nome",
  filter: tipo ? (row) => row.tipo === tipo : undefined,
});

const refVehicles: FieldRef = { collection: "vehicles", labelField: "matricula" };
const refStops: FieldRef = { collection: "stops", labelField: "nome" };
const refRoutes: FieldRef = { collection: "fixed_routes", labelField: "__route" };
const refServiceDays: FieldRef = { collection: "service_days", labelField: "businessDate" };

/** Coluna que mostra o nome de um utilizador a partir do seu identificador. */
const colUser = (key: string, label: string, fallbackKey?: string, width?: string): ColumnDef => ({
  key,
  label,
  format: "ref",
  ref: { collection: "users", labelField: "nome", fallbackKey },
  width,
});

export const COLLECTIONS: CollectionSchema[] = [
  // ---------------------------------------------------------------- Frota
  {
    name: "vehicles",
    slug: "viaturas",
    title: "Viaturas",
    singular: "Viatura",
    description: "Frota registada, capacidade e tripulação atribuída.",
    icon: "van",
    group: "Frota & Rede",
    canCreate: true,
    canEdit: true,
    canDelete: true,
    searchFields: ["matricula", "modelo", "motoristaNome", "cobradorNome"],
    fields: [
      { key: "matricula", label: "Matrícula", type: "text", required: true, placeholder: "LD-00-00-AA" },
      { key: "modelo", label: "Modelo", type: "text", required: true, placeholder: "Toyota Hiace" },
      { key: "capacidade", label: "Capacidade (lugares)", type: "number", required: true, defaultValue: 15 },
      { key: "status", label: "Estado", type: "select", options: STATUS_ATIVO, defaultValue: "ativo" },
      {
        key: "motoristaId",
        label: "Motorista",
        type: "ref",
        ref: refUsers("motorista"),
        help: "A ligação é gravada nos dois sentidos: na viatura e no perfil do motorista.",
      },
      {
        key: "cobradorId",
        label: "Cobrador",
        type: "ref",
        ref: refUsers("cobrador"),
        help: "O cobrador passa a ver as viagens desta viatura na app.",
      },
    ],
    columns: [
      { key: "matricula", label: "Matrícula", width: "140px" },
      { key: "modelo", label: "Modelo" },
      { key: "capacidade", label: "Lugares", width: "90px" },
      colUser("motoristaId", "Motorista", "motoristaNome"),
      colUser("cobradorId", "Cobrador", "cobradorNome"),
      { key: "status", label: "Estado", format: "badge", width: "110px" },
    ],
  },
  {
    name: "stops",
    slug: "paragens",
    title: "Paragens",
    singular: "Paragem",
    description: "Terminais e paragens oficiais da rede de Viana.",
    icon: "pin",
    group: "Frota & Rede",
    canCreate: true,
    canEdit: true,
    canDelete: true,
    searchFields: ["nome", "bairro", "municipio"],
    sortField: "nome",
    fields: [
      { key: "nome", label: "Nome", type: "text", required: true },
      { key: "nivel", label: "Nível", type: "select", options: NIVEIS, required: true, defaultValue: "nivel_2" },
      { key: "municipio", label: "Município", type: "text", required: true, defaultValue: "Viana" },
      { key: "bairro", label: "Bairro", type: "text" },
      { key: "latitude", label: "Latitude", type: "number" },
      { key: "longitude", label: "Longitude", type: "number" },
      {
        key: "destinos",
        label: "Destinos servidos",
        type: "tags",
        full: true,
        help: "Um destino por linha.",
      },
      { key: "status", label: "Estado", type: "select", options: STATUS_ATIVA, defaultValue: "ativa" },
    ],
    columns: [
      { key: "nome", label: "Paragem" },
      { key: "nivel", label: "Nível", format: "badge", width: "120px" },
      { key: "municipio", label: "Município", width: "120px" },
      { key: "bairro", label: "Bairro" },
      { key: "destinos", label: "Destinos", format: "tags" },
      { key: "status", label: "Estado", format: "badge", width: "100px" },
    ],
  },
  {
    name: "fixed_routes",
    slug: "rotas",
    title: "Rotas fixas",
    singular: "Rota",
    description: "Ligações com tarifa fixa entre paragens.",
    icon: "route",
    group: "Frota & Rede",
    canCreate: true,
    canEdit: true,
    canDelete: true,
    searchFields: ["origem", "destino", "descricao"],
    sortField: "origem",
    fields: [
      { key: "origem", label: "Origem", type: "text", required: true },
      { key: "destino", label: "Destino", type: "text", required: true },
      { key: "tarifaFixa", label: "Tarifa fixa", type: "currency", required: true, defaultValue: 300 },
      { key: "paragemOrigemId", label: "Paragem de origem", type: "ref", ref: refStops },
      { key: "paragemDestinoId", label: "Paragem de destino", type: "ref", ref: refStops },
      { key: "duracaoEstimadaMinutos", label: "Duração estimada (min)", type: "number" },
      { key: "nivelHierarquico", label: "Nível", type: "select", options: NIVEIS },
      { key: "status", label: "Estado", type: "select", options: STATUS_ATIVA, defaultValue: "ativa" },
      { key: "descricao", label: "Descrição", type: "textarea", full: true },
    ],
    columns: [
      { key: "origem", label: "Origem" },
      { key: "destino", label: "Destino" },
      { key: "tarifaFixa", label: "Tarifa", format: "currency", width: "120px" },
      { key: "duracaoEstimadaMinutos", label: "Duração", width: "100px" },
      { key: "status", label: "Estado", format: "badge", width: "100px" },
    ],
  },
  {
    name: "route_stops",
    slug: "paragens-de-rota",
    title: "Paragens por rota",
    singular: "Paragem de rota",
    description: "Sequência de paragens de cada rota, com tarifa parcial.",
    icon: "link",
    group: "Frota & Rede",
    canCreate: true,
    canEdit: true,
    canDelete: true,
    searchFields: ["routeName", "stopName"],
    sortField: "ordemParagem",
    fields: [
      { key: "routeId", label: "Rota", type: "ref", ref: refRoutes, required: true },
      { key: "stopId", label: "Paragem", type: "ref", ref: refStops, required: true },
      { key: "ordemParagem", label: "Ordem na rota", type: "number", required: true, defaultValue: 1 },
      { key: "distanciaProximaKm", label: "Distância à seguinte (km)", type: "number" },
      { key: "tempoMedioMin", label: "Tempo médio (min)", type: "number" },
      { key: "tarifaParcialKzs", label: "Tarifa parcial", type: "currency" },
      { key: "ativa", label: "Ativa", type: "boolean", defaultValue: true },
    ],
    columns: [
      {
        key: "routeId",
        label: "Rota",
        format: "ref",
        ref: { collection: "fixed_routes", labelField: "__route", fallbackKey: "routeName" },
      },
      { key: "ordemParagem", label: "Ordem", width: "80px" },
      {
        key: "stopId",
        label: "Paragem",
        format: "ref",
        ref: { collection: "stops", labelField: "nome", fallbackKey: "stopName" },
      },
      { key: "distanciaProximaKm", label: "Dist. (km)", width: "100px" },
      { key: "tarifaParcialKzs", label: "Tarifa parcial", format: "currency", width: "130px" },
      { key: "ativa", label: "Ativa", format: "badge", width: "90px" },
    ],
  },

  // ------------------------------------------------------------- Operação
  {
    name: "service_days",
    slug: "dias-de-servico",
    title: "Dias operacionais",
    singular: "Dia operacional",
    description: "Agregado diário: viagens, receita, incidentes e quilometragem.",
    icon: "calendar",
    group: "Operação",
    canCreate: true,
    canEdit: true,
    canDelete: true,
    searchFields: ["businessDate", "status"],
    sortField: "businessDate",
    customIdField: {
      label: "ID do dia",
      help: "Convenção do sistema: sd_AAAA-MM-DD (ex.: sd_2026-07-27).",
    },
    fields: [
      { key: "businessDate", label: "Data operacional", type: "date", required: true },
      { key: "companyId", label: "Empresa", type: "text", required: true, defaultValue: "company_viana" },
      {
        key: "status",
        label: "Estado",
        type: "select",
        required: true,
        defaultValue: "OPEN",
        options: [
          { value: "PLANNED", label: "Planeado" },
          { value: "OPEN", label: "Aberto" },
          { value: "RUNNING", label: "Em curso" },
          { value: "CLOSING", label: "Em fecho" },
          { value: "CLOSED", label: "Fechado" },
          { value: "ARCHIVED", label: "Arquivado" },
        ],
      },
      { key: "plannedTrips", label: "Viagens planeadas", type: "number", defaultValue: 0 },
      { key: "completedTrips", label: "Viagens concluídas", type: "number", defaultValue: 0 },
      { key: "cancelledTrips", label: "Viagens canceladas", type: "number", defaultValue: 0 },
      { key: "totalPassengers", label: "Passageiros", type: "number", defaultValue: 0 },
      { key: "totalRevenue", label: "Receita total", type: "currency", defaultValue: 0 },
      { key: "totalExpenses", label: "Despesas totais", type: "currency", defaultValue: 0 },
      { key: "totalIncidents", label: "Incidentes", type: "number", defaultValue: 0 },
      { key: "totalEmergencies", label: "Emergências", type: "number", defaultValue: 0 },
      { key: "totalKilometers", label: "Quilómetros", type: "number", defaultValue: 0 },
    ],
    columns: [
      { key: "businessDate", label: "Data", width: "130px" },
      { key: "status", label: "Estado", format: "badge", width: "110px" },
      { key: "completedTrips", label: "Concluídas", width: "110px" },
      { key: "cancelledTrips", label: "Canceladas", width: "110px" },
      { key: "totalPassengers", label: "Passageiros", width: "110px" },
      { key: "totalRevenue", label: "Receita", format: "currency", width: "130px" },
      { key: "totalIncidents", label: "Incidentes", width: "100px" },
    ],
  },
  {
    name: "assignments",
    slug: "escalas",
    title: "Escalas",
    singular: "Escala",
    description: "Atribuição de tripulação, viatura e rota a um dia operacional.",
    icon: "clipboard",
    group: "Operação",
    canCreate: true,
    canEdit: true,
    canDelete: true,
    searchFields: ["driverNome", "conductorNome", "vehicleMatricula", "routeName"],
    fields: [
      { key: "serviceDayId", label: "Dia operacional", type: "ref", ref: refServiceDays, required: true },
      { key: "companyId", label: "Empresa", type: "text", defaultValue: "company_viana" },
      { key: "driverId", label: "Motorista", type: "ref", ref: refUsers("motorista"), required: true },
      { key: "conductorId", label: "Cobrador", type: "ref", ref: refUsers("cobrador") },
      { key: "vehicleId", label: "Viatura", type: "ref", ref: refVehicles, required: true },
      { key: "routeId", label: "Rota", type: "ref", ref: refRoutes },
      { key: "initialStopId", label: "Paragem inicial", type: "ref", ref: refStops },
      { key: "finalStopId", label: "Paragem final", type: "ref", ref: refStops },
      {
        key: "tipoServico",
        label: "Tipo de serviço",
        type: "select",
        defaultValue: "linha_regular",
        options: [
          { value: "linha_regular", label: "Linha regular" },
          { value: "expresso", label: "Expresso" },
          { value: "especial", label: "Especial" },
        ],
      },
      {
        key: "prioridade",
        label: "Prioridade",
        type: "select",
        defaultValue: "normal",
        options: [
          { value: "normal", label: "Normal" },
          { value: "alta", label: "Alta" },
        ],
      },
      {
        key: "status",
        label: "Estado",
        type: "select",
        defaultValue: "PLANNED",
        options: [
          { value: "PLANNED", label: "Planeada" },
          { value: "ACTIVE", label: "Ativa" },
          { value: "COMPLETED", label: "Concluída" },
          { value: "CANCELLED", label: "Cancelada" },
        ],
      },
    ],
    columns: [
      colUser("driverId", "Motorista", "driverNome"),
      colUser("conductorId", "Cobrador", "conductorNome"),
      {
        key: "vehicleId",
        label: "Viatura",
        format: "ref",
        ref: { collection: "vehicles", labelField: "matricula", fallbackKey: "vehicleMatricula" },
        width: "130px",
      },
      {
        key: "routeId",
        label: "Rota",
        format: "ref",
        ref: { collection: "fixed_routes", labelField: "__route", fallbackKey: "routeName" },
      },
      { key: "tipoServico", label: "Serviço", format: "badge", width: "130px" },
      { key: "status", label: "Estado", format: "badge", width: "110px" },
    ],
  },
  {
    name: "shifts",
    slug: "turnos",
    title: "Turnos",
    singular: "Turno",
    description: "Turnos abertos pela tripulação a partir de uma escala.",
    icon: "clock",
    group: "Operação",
    canCreate: false,
    canEdit: true,
    canDelete: true,
    searchFields: ["assignmentId", "status"],
    sortField: "startTime",
    notice:
      "Os turnos são abertos pela tripulação na app. Aqui podes corrigir o estado ou fechar um turno esquecido.",
    fields: [
      {
        key: "status",
        label: "Estado",
        type: "select",
        options: [
          { value: "ACTIVE", label: "Ativo" },
          { value: "PAUSED", label: "Em pausa" },
          { value: "COMPLETED", label: "Concluído" },
        ],
      },
      { key: "endTime", label: "Fim do turno", type: "datetime" },
    ],
    columns: [
      {
        key: "assignmentId",
        label: "Escala",
        format: "ref",
        ref: { collection: "assignments", labelField: "__assignment" },
      },
      {
        key: "serviceDayId",
        label: "Dia operacional",
        format: "ref",
        ref: { collection: "service_days", labelField: "businessDate" },
        width: "150px",
      },
      { key: "startTime", label: "Início", format: "datetime", width: "160px" },
      { key: "endTime", label: "Fim", format: "datetime", width: "160px" },
      { key: "status", label: "Estado", format: "badge", width: "110px" },
    ],
  },
  {
    name: "trip_requests",
    slug: "chamadas",
    title: "Chamadas",
    singular: "Chamada",
    description: "Pedidos de viagem feitos pelos passageiros.",
    icon: "phone",
    group: "Operação",
    canCreate: false,
    canEdit: true,
    canDelete: true,
    searchFields: ["passengerNome", "originStopName", "destinationStopName", "status"],
    notice:
      "As chamadas nascem na app do passageiro. O painel serve para acompanhar, cancelar ou limpar pedidos presos.",
    fields: [
      {
        key: "status",
        label: "Estado",
        type: "select",
        options: [
          { value: "waiting", label: "Em espera" },
          { value: "accepted", label: "Aceite" },
          { value: "expired", label: "Expirada" },
          { value: "cancelled", label: "Cancelada" },
        ],
      },
      {
        key: "prioridade",
        label: "Prioridade",
        type: "select",
        options: [
          { value: "normal", label: "Normal" },
          { value: "alta", label: "Alta" },
          { value: "urgente", label: "Urgente" },
        ],
      },
      { key: "assignedDriverId", label: "Motorista atribuído", type: "ref", ref: refUsers("motorista") },
      { key: "estimatedCost", label: "Custo estimado", type: "currency" },
    ],
    columns: [
      colUser("passengerId", "Passageiro", "passengerNome"),
      { key: "originStopName", label: "Origem" },
      { key: "destinationStopName", label: "Destino" },
      colUser("assignedDriverId", "Motorista", "driverNome"),
      { key: "estimatedCost", label: "Estimado", format: "currency", width: "120px" },
      { key: "status", label: "Estado", format: "badge", width: "110px" },
      { key: "createdAt", label: "Criada", format: "relative", width: "130px" },
    ],
  },
  {
    name: "trips",
    slug: "viagens",
    title: "Viagens",
    singular: "Viagem",
    description: "Viagens efetuadas, com tarifa, pagamento e tripulação.",
    icon: "compass",
    group: "Operação",
    canCreate: false,
    canEdit: true,
    canDelete: true,
    searchFields: ["passengerNome", "driverNome", "vehicleMatricula", "status"],
    fields: [
      {
        key: "status",
        label: "Estado",
        type: "select",
        options: [
          { value: "driver_on_the_way", label: "Motorista a caminho" },
          { value: "arrived", label: "Chegou" },
          { value: "passenger_onboard", label: "Passageiro a bordo" },
          { value: "in_progress", label: "Em curso" },
          { value: "completed", label: "Concluída" },
          { value: "cancelled", label: "Cancelada" },
        ],
      },
      { key: "tarifaKzs", label: "Tarifa", type: "currency" },
      {
        key: "metodoPagamento",
        label: "Método de pagamento",
        type: "select",
        options: [
          { value: "dinheiro", label: "Dinheiro" },
          { value: "express", label: "Multicaixa Express" },
          { value: "carteira", label: "Carteira" },
        ],
      },
      {
        key: "statusPagamento",
        label: "Estado do pagamento",
        type: "select",
        options: [
          { value: "pendente", label: "Pendente" },
          { value: "pago", label: "Pago" },
          { value: "reembolsado", label: "Reembolsado" },
        ],
      },
      { key: "distanceKm", label: "Distância (km)", type: "number" },
    ],
    columns: [
      colUser("passengerId", "Passageiro", "passengerNome"),
      colUser("driverId", "Motorista", "driverNome"),
      {
        key: "vehicleId",
        label: "Viatura",
        format: "ref",
        ref: { collection: "vehicles", labelField: "matricula", fallbackKey: "vehicleMatricula" },
        width: "120px",
      },
      { key: "tarifaKzs", label: "Tarifa", format: "currency", width: "120px" },
      { key: "statusPagamento", label: "Pagamento", format: "badge", width: "120px" },
      { key: "status", label: "Estado", format: "badge", width: "150px" },
      { key: "createdAt", label: "Data", format: "datetime", width: "150px" },
    ],
  },
  {
    name: "trip_ratings",
    slug: "avaliacoes",
    title: "Avaliações",
    singular: "Avaliação",
    description: "Classificações dadas pelos passageiros no fim da viagem.",
    icon: "star",
    group: "Operação",
    canCreate: false,
    canEdit: true,
    canDelete: true,
    searchFields: ["tripId", "driverId", "comentario"],
    fields: [
      { key: "rating", label: "Classificação (1-5)", type: "number" },
      { key: "comentario", label: "Comentário", type: "textarea", full: true },
    ],
    columns: [
      colUser("passengerId", "Passageiro", "passengerNome"),
      colUser("driverId", "Motorista", "driverNome"),
      { key: "rating", label: "Nota", width: "80px" },
      { key: "comentario", label: "Comentário" },
      { key: "createdAt", label: "Data", format: "datetime", width: "150px" },
    ],
  },

  // ------------------------------------------------------------ Financeiro
  {
    name: "payments",
    slug: "pagamentos",
    title: "Pagamentos",
    singular: "Pagamento",
    description: "Cobranças registadas pela tripulação.",
    icon: "card",
    group: "Financeiro",
    canCreate: true,
    canEdit: true,
    canDelete: true,
    searchFields: ["conductorId", "passengerId", "metodo", "status"],
    fields: [
      { key: "conductorId", label: "Cobrador", type: "ref", ref: refUsers("cobrador"), required: true },
      { key: "passengerId", label: "Passageiro", type: "ref", ref: refUsers("passageiro") },
      { key: "tripId", label: "Viagem", type: "text" },
      { key: "valorKzs", label: "Valor", type: "currency", required: true },
      {
        key: "metodo",
        label: "Método",
        type: "select",
        defaultValue: "dinheiro",
        options: [
          { value: "dinheiro", label: "Dinheiro" },
          { value: "express", label: "Multicaixa Express" },
          { value: "carteira", label: "Carteira" },
        ],
      },
      {
        key: "status",
        label: "Estado",
        type: "select",
        defaultValue: "pago",
        options: [
          { value: "pendente", label: "Pendente" },
          { value: "pago", label: "Pago" },
          { value: "reembolsado", label: "Reembolsado" },
        ],
      },
    ],
    columns: [
      colUser("conductorId", "Cobrador", "conductorNome"),
      colUser("passengerId", "Passageiro", "passengerNome"),
      { key: "valorKzs", label: "Valor", format: "currency", width: "130px" },
      { key: "metodo", label: "Método", format: "badge", width: "120px" },
      { key: "status", label: "Estado", format: "badge", width: "120px" },
      { key: "createdAt", label: "Data", format: "datetime", width: "150px" },
    ],
  },
  {
    name: "cashbox",
    slug: "caixas",
    title: "Caixas",
    singular: "Caixa",
    description: "Caixa por cobrador: entradas, saídas e fecho.",
    icon: "receipt",
    group: "Financeiro",
    canCreate: true,
    canEdit: true,
    canDelete: true,
    searchFields: ["conductorId", "status"],
    fields: [
      { key: "conductorId", label: "Cobrador", type: "ref", ref: refUsers("cobrador"), required: true },
      { key: "serviceDayId", label: "Dia operacional", type: "ref", ref: refServiceDays },
      { key: "totalKzs", label: "Total apurado", type: "currency", defaultValue: 0 },
      { key: "totalViagens", label: "Total de viagens", type: "number", defaultValue: 0 },
      {
        key: "status",
        label: "Estado",
        type: "select",
        defaultValue: "aberta",
        options: [
          { value: "aberta", label: "Aberta" },
          { value: "fechada", label: "Fechada" },
        ],
      },
    ],
    columns: [
      colUser("conductorId", "Cobrador", "conductorNome"),
      {
        key: "serviceDayId",
        label: "Dia operacional",
        format: "ref",
        ref: { collection: "service_days", labelField: "businessDate" },
        width: "160px",
      },
      { key: "totalKzs", label: "Total", format: "currency", width: "130px" },
      { key: "totalViagens", label: "Viagens", width: "100px" },
      { key: "status", label: "Estado", format: "badge", width: "110px" },
    ],
  },
  {
    name: "cashbox_expenses",
    slug: "despesas",
    title: "Despesas",
    singular: "Despesa",
    description: "Despesas lançadas pelos cobradores contra a caixa.",
    icon: "trending-down",
    group: "Financeiro",
    canCreate: false,
    canEdit: true,
    canDelete: true,
    searchFields: ["conductorId", "descricao", "categoria"],
    notice:
      "As regras do Firestore só permitem criar despesas ao próprio cobrador. Aqui podes corrigir ou eliminar lançamentos.",
    fields: [
      { key: "descricao", label: "Descrição", type: "text", full: true },
      { key: "valorKzs", label: "Valor", type: "currency" },
      { key: "categoria", label: "Categoria", type: "text" },
    ],
    columns: [
      colUser("conductorId", "Cobrador", "conductorNome"),
      { key: "descricao", label: "Descrição" },
      { key: "categoria", label: "Categoria", width: "140px" },
      { key: "valorKzs", label: "Valor", format: "currency", width: "130px" },
      { key: "createdAt", label: "Data", format: "datetime", width: "150px" },
    ],
  },
  {
    name: "payment_codes",
    slug: "codigos-pagamento",
    title: "Códigos de pagamento",
    singular: "Código",
    description: "Códigos gerados para pagamento por Multicaixa Express.",
    icon: "hash",
    group: "Financeiro",
    canCreate: true,
    canEdit: true,
    canDelete: true,
    searchFields: ["codigo", "status", "tripId"],
    fields: [
      { key: "codigo", label: "Código", type: "text", required: true },
      { key: "valorKzs", label: "Valor", type: "currency" },
      { key: "tripId", label: "Viagem", type: "text" },
      {
        key: "status",
        label: "Estado",
        type: "select",
        defaultValue: "ativo",
        options: [
          { value: "ativo", label: "Ativo" },
          { value: "usado", label: "Usado" },
          { value: "expirado", label: "Expirado" },
        ],
      },
    ],
    columns: [
      { key: "codigo", label: "Código", width: "150px" },
      { key: "valorKzs", label: "Valor", format: "currency", width: "130px" },
      { key: "status", label: "Estado", format: "badge", width: "110px" },
      { key: "createdAt", label: "Criado", format: "datetime", width: "150px" },
    ],
  },

  // -------------------------------------------------------------- Segurança
  {
    name: "ocorrencias",
    slug: "ocorrencias",
    title: "Ocorrências",
    singular: "Ocorrência",
    description: "Incidentes reportados pela tripulação e pelos passageiros.",
    icon: "alert-triangle",
    group: "Segurança",
    canCreate: true,
    canEdit: true,
    canDelete: true,
    searchFields: ["descricao", "envolvidoNome", "localizacao", "status"],
    fields: [
      {
        key: "tipo",
        label: "Tipo",
        type: "select",
        defaultValue: "normal",
        options: [
          { value: "normal", label: "Normal" },
          { value: "emergencia", label: "Emergência" },
        ],
      },
      { key: "descricao", label: "Descrição", type: "textarea", full: true, required: true },
      { key: "localizacao", label: "Localização", type: "text" },
      { key: "envolvidoNome", label: "Envolvido", type: "text" },
      { key: "envolvidoTelefone", label: "Telefone do envolvido", type: "text" },
      { key: "motoristaId", label: "Motorista", type: "ref", ref: refUsers("motorista") },
      { key: "cobradorId", label: "Cobrador", type: "ref", ref: refUsers("cobrador") },
      { key: "veiculoId", label: "Viatura", type: "ref", ref: refVehicles },
      {
        key: "status",
        label: "Estado",
        type: "select",
        defaultValue: "pendente",
        options: [
          { value: "pendente", label: "Pendente" },
          { value: "resolvido", label: "Resolvido" },
        ],
      },
    ],
    columns: [
      { key: "tipo", label: "Tipo", format: "badge", width: "120px" },
      { key: "descricao", label: "Descrição" },
      colUser("autorId", "Autor"),
      {
        key: "veiculoId",
        label: "Viatura",
        format: "ref",
        ref: { collection: "vehicles", labelField: "matricula" },
        width: "130px",
      },
      { key: "localizacao", label: "Local" },
      { key: "status", label: "Estado", format: "badge", width: "110px" },
      { key: "createdAt", label: "Data", format: "datetime", width: "150px" },
    ],
  },
  {
    name: "emergencies",
    slug: "emergencias",
    title: "Emergências",
    singular: "Emergência",
    description: "Alertas SOS disparados a partir da app.",
    icon: "siren",
    group: "Segurança",
    canCreate: false,
    canEdit: true,
    canDelete: true,
    searchFields: ["userNome", "detalhes", "status"],
    notice:
      "Os alertas SOS são criados pelo próprio utilizador em perigo. Aqui acompanha-se e encerra-se cada alerta.",
    fields: [
      {
        key: "status",
        label: "Estado",
        type: "select",
        options: [
          { value: "ativo", label: "Ativo" },
          { value: "em_atendimento", label: "Em atendimento" },
          { value: "resolvido", label: "Resolvido" },
          { value: "falso_alarme", label: "Falso alarme" },
        ],
      },
      { key: "notasGestao", label: "Notas da gestão", type: "textarea", full: true },
    ],
    columns: [
      colUser("userId", "Utilizador", "userNome"),
      { key: "detalhes", label: "Detalhes" },
      { key: "location", label: "Posição", format: "geo", width: "180px" },
      { key: "status", label: "Estado", format: "badge", width: "140px" },
      { key: "createdAt", label: "Disparado", format: "relative", width: "140px" },
    ],
  },
  {
    name: "vehicle_inspections",
    slug: "inspecoes",
    title: "Inspeções de viatura",
    singular: "Inspeção",
    description: "Checklists de estado da viatura feitos pelos motoristas.",
    icon: "wrench",
    group: "Segurança",
    canCreate: true,
    canEdit: true,
    canDelete: true,
    searchFields: ["driverId", "vehicleId", "observacoes"],
    fields: [
      { key: "driverId", label: "Motorista", type: "ref", ref: refUsers("motorista"), required: true },
      { key: "vehicleId", label: "Viatura", type: "ref", ref: refVehicles, required: true },
      { key: "observacoes", label: "Observações", type: "textarea", full: true },
      {
        key: "resultado",
        label: "Resultado",
        type: "select",
        defaultValue: "conforme",
        options: [
          { value: "conforme", label: "Conforme" },
          { value: "nao_conforme", label: "Não conforme" },
        ],
      },
    ],
    columns: [
      {
        key: "vehicleId",
        label: "Viatura",
        format: "ref",
        ref: { collection: "vehicles", labelField: "matricula", fallbackKey: "vehicleMatricula" },
      },
      colUser("driverId", "Motorista", "driverNome"),
      { key: "resultado", label: "Resultado", format: "badge", width: "140px" },
      { key: "observacoes", label: "Observações" },
      { key: "createdAt", label: "Data", format: "datetime", width: "150px" },
    ],
  },
  {
    name: "trip_events",
    slug: "eventos",
    title: "Eventos de viagem",
    singular: "Evento",
    description: "Rasto imutável de tudo o que acontece numa viagem.",
    icon: "history",
    group: "Segurança",
    canCreate: false,
    canEdit: false,
    canDelete: true,
    searchFields: ["tipo", "descricao", "userNome"],
    sortField: "timestamp",
    notice:
      "Coleção de auditoria: cria-se a partir da operação, não se edita. Só a eliminação está disponível, para limpezas pontuais.",
    fields: [],
    columns: [
      { key: "timestamp", label: "Quando", format: "datetime", width: "160px" },
      { key: "tipo", label: "Tipo", format: "badge", width: "170px" },
      colUser("userId", "Utilizador", "userNome"),
      { key: "descricao", label: "Descrição" },
      { key: "tripId", label: "Viagem", width: "160px" },
    ],
  },
  {
    name: "audit_logs",
    slug: "auditoria",
    title: "Registo de auditoria",
    singular: "Registo",
    description: "Ações administrativas, incluindo as feitas neste painel.",
    icon: "shield",
    group: "Segurança",
    canCreate: false,
    canEdit: false,
    canDelete: true,
    searchFields: ["acao", "userNome", "origem"],
    sortField: "createdAt",
    notice: "Coleção de auditoria: as ações do painel são registadas aqui automaticamente.",
    fields: [],
    columns: [
      { key: "createdAt", label: "Quando", format: "datetime", width: "160px" },
      { key: "acao", label: "Ação", width: "220px" },
      colUser("userId", "Autor", "userNome"),
      { key: "origem", label: "Origem", format: "badge", width: "120px" },
      { key: "detalhes", label: "Detalhes" },
    ],
  },

  // ---------------------------------------------------------------- Sistema
  {
    name: "companies",
    slug: "empresas",
    title: "Empresas",
    singular: "Empresa",
    description: "Entidade operadora, tarifa base e políticas.",
    icon: "building",
    group: "Sistema",
    canCreate: true,
    canEdit: true,
    canDelete: true,
    searchFields: ["nome", "municipio", "nif"],
    customIdField: {
      label: "ID da empresa",
      help: "O sistema usa company_viana como empresa por omissão.",
    },
    fields: [
      { key: "nome", label: "Nome", type: "text", required: true },
      { key: "nif", label: "NIF", type: "text" },
      { key: "municipio", label: "Município", type: "text", required: true, defaultValue: "Viana" },
      { key: "tarifaBaseKzs", label: "Tarifa base", type: "currency", defaultValue: 300 },
      { key: "politicas", label: "Políticas (JSON)", type: "json", full: true },
    ],
    columns: [
      { key: "id", label: "ID", width: "180px" },
      { key: "nome", label: "Nome" },
      { key: "municipio", label: "Município", width: "140px" },
      { key: "tarifaBaseKzs", label: "Tarifa base", format: "currency", width: "140px" },
    ],
  },
  {
    name: "system_settings",
    slug: "definicoes",
    title: "Definições do sistema",
    singular: "Definição",
    description: "Parâmetros globais lidos pela app.",
    icon: "settings",
    group: "Sistema",
    canCreate: true,
    canEdit: true,
    canDelete: true,
    searchFields: ["id", "descricao"],
    customIdField: {
      label: "Chave",
      help: "Identificador da definição, tal como a app o procura (ex.: tarifas).",
    },
    fields: [
      { key: "descricao", label: "Descrição", type: "text", full: true },
      { key: "valor", label: "Valor (JSON)", type: "json", full: true },
      { key: "ativo", label: "Ativo", type: "boolean", defaultValue: true },
    ],
    columns: [
      { key: "id", label: "Chave", width: "220px" },
      { key: "descricao", label: "Descrição" },
      { key: "ativo", label: "Ativo", format: "badge", width: "90px" },
      { key: "updatedAt", label: "Atualizado", format: "datetime", width: "160px" },
    ],
  },
  {
    name: "service_categories",
    slug: "categorias",
    title: "Categorias de serviço",
    singular: "Categoria",
    description: "Tipos de serviço oferecidos e respetivo multiplicador.",
    icon: "tag",
    group: "Sistema",
    canCreate: true,
    canEdit: true,
    canDelete: true,
    searchFields: ["nome", "descricao"],
    fields: [
      { key: "nome", label: "Nome", type: "text", required: true },
      { key: "descricao", label: "Descrição", type: "textarea", full: true },
      { key: "multiplicadorTarifa", label: "Multiplicador de tarifa", type: "number", defaultValue: 1 },
      { key: "ativo", label: "Ativo", type: "boolean", defaultValue: true },
    ],
    columns: [
      { key: "nome", label: "Nome" },
      { key: "descricao", label: "Descrição" },
      { key: "multiplicadorTarifa", label: "Multiplicador", width: "140px" },
      { key: "ativo", label: "Ativo", format: "badge", width: "90px" },
    ],
  },
  {
    name: "notifications",
    slug: "notificacoes",
    title: "Notificações",
    singular: "Notificação",
    description: "Mensagens entregues dentro da app a cada utilizador.",
    icon: "bell",
    group: "Sistema",
    canCreate: true,
    canEdit: true,
    canDelete: true,
    searchFields: ["titulo", "mensagem", "userId", "tipo"],
    fields: [
      { key: "userId", label: "Destinatário", type: "ref", ref: refUsers(), required: true },
      { key: "titulo", label: "Título", type: "text", required: true },
      { key: "mensagem", label: "Mensagem", type: "textarea", full: true, required: true },
      {
        key: "tipo",
        label: "Tipo",
        type: "select",
        defaultValue: "system",
        options: [
          { value: "system", label: "Sistema" },
          { value: "trip", label: "Viagem" },
          { value: "payment", label: "Pagamento" },
          { value: "sos", label: "Emergência" },
        ],
      },
      {
        key: "status",
        label: "Estado",
        type: "select",
        defaultValue: "unread",
        options: [
          { value: "unread", label: "Por ler" },
          { value: "read", label: "Lida" },
          { value: "dismissed", label: "Dispensada" },
        ],
      },
    ],
    columns: [
      colUser("userId", "Destinatário"),
      { key: "titulo", label: "Título" },
      { key: "mensagem", label: "Mensagem" },
      { key: "tipo", label: "Tipo", format: "badge", width: "110px" },
      { key: "status", label: "Estado", format: "badge", width: "110px" },
      { key: "createdAt", label: "Enviada", format: "relative", width: "140px" },
    ],
  },
  {
    name: "locations",
    slug: "posicoes",
    title: "Histórico de posições",
    singular: "Posição",
    description: "Rasto GPS das viaturas em serviço.",
    icon: "satellite",
    group: "Sistema",
    canCreate: false,
    canEdit: false,
    canDelete: true,
    searchFields: ["driverId", "vehicleId"],
    sortField: "createdAt",
    notice: "Histórico só de escrita: as posições são gravadas pela app e nunca reescritas.",
    fields: [],
    columns: [
      { key: "createdAt", label: "Quando", format: "datetime", width: "170px" },
      colUser("driverId", "Motorista", "driverNome"),
      {
        key: "vehicleId",
        label: "Viatura",
        format: "ref",
        ref: { collection: "vehicles", labelField: "matricula" },
        width: "140px",
      },
      { key: "latitude", label: "Latitude", width: "120px" },
      { key: "longitude", label: "Longitude", width: "120px" },
    ],
  },
];

export function schemaBySlug(slug: string): CollectionSchema | undefined {
  return COLLECTIONS.find((c) => c.slug === slug);
}

export function schemaByName(name: string): CollectionSchema | undefined {
  return COLLECTIONS.find((c) => c.name === name);
}

/** Grupos do menu lateral, pela ordem em que aparecem. */
export const COLLECTION_GROUPS: { name: CollectionGroup; icon: IconName }[] = [
  { name: "Operação", icon: "traffic" },
  { name: "Frota & Rede", icon: "van" },
  { name: "Financeiro", icon: "money" },
  { name: "Segurança", icon: "shield" },
  { name: "Sistema", icon: "settings" },
];
