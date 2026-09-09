import { doc, serverTimestamp, writeBatch } from "firebase/firestore";
import { db } from "./firebase";
import { peekCollection } from "./store";
import type { DocRecord } from "./types";

/**
 * RELAÇÕES ENTRE COLEÇÕES
 * =======================
 *
 * O Firestore não tem chaves estrangeiras nem junções: uma viatura guarda o
 * `motoristaId` do motorista e, para não ter de ir buscar o utilizador a cada
 * linha da tabela, guarda também uma cópia do nome (`motoristaNome`). Essa
 * cópia é o que torna as listagens rápidas — e também o que se desatualiza
 * silenciosamente quando o nome muda.
 *
 * Este ficheiro declara essas ligações uma única vez e resolve as duas metades
 * do problema:
 *
 *   1. AO MOSTRAR — `resolveLabel` traduz um identificador no nome atual, lido
 *      do store em tempo real. As tabelas nunca mostram um ID em bruto nem um
 *      nome velho, mesmo que a cópia gravada esteja desatualizada.
 *
 *   2. AO GRAVAR — `denormalizePayload` preenche as cópias de nome no mesmo
 *      documento, e `propagateLabelChange` reescreve as cópias espalhadas por
 *      outras coleções quando o nome de origem muda.
 *
 * O que NÃO é propagado, de propósito: registos históricos (`trips`,
 * `trip_events`, `payments`). Uma viagem concluída é o relato do que aconteceu
 * naquele momento; reescrever-lhe o nome do motorista falsificaria o histórico.
 * Nesses casos o ecrã mostra o nome atual através do ponto 1, mas o documento
 * guarda o que foi gravado no dia.
 */

export interface RefBinding {
  /** Campo que guarda o identificador do documento referido. */
  idField: string;
  /** Coleção onde esse identificador vive. */
  collection: string;
  /** Campo do documento referido que serve de rótulo legível. */
  labelField: string;
  /**
   * Campo onde o rótulo é copiado. Sem isto, a ligação existe para efeitos de
   * leitura mas nada é denormalizado.
   */
  labelTarget?: string;
}

/**
 * Ligações por coleção.
 *
 * As chaves e os nomes de campo têm de coincidir exatamente com os que a app
 * móvel escreve — estão definidos em `taxi-viana-mobile/types/*.ts`.
 */
export const RELATIONS: Record<string, RefBinding[]> = {
  users: [{ idField: "motoristaId", collection: "users", labelField: "nome", labelTarget: "motoristaNome" }],

  vehicles: [
    { idField: "motoristaId", collection: "users", labelField: "nome", labelTarget: "motoristaNome" },
    { idField: "cobradorId", collection: "users", labelField: "nome", labelTarget: "cobradorNome" },
  ],

  assignments: [
    { idField: "driverId", collection: "users", labelField: "nome", labelTarget: "driverNome" },
    { idField: "conductorId", collection: "users", labelField: "nome", labelTarget: "conductorNome" },
    { idField: "vehicleId", collection: "vehicles", labelField: "matricula", labelTarget: "vehicleMatricula" },
    { idField: "routeId", collection: "fixed_routes", labelField: "__route", labelTarget: "routeName" },
    { idField: "initialStopId", collection: "stops", labelField: "nome" },
    { idField: "finalStopId", collection: "stops", labelField: "nome" },
    { idField: "serviceDayId", collection: "service_days", labelField: "businessDate" },
  ],

  route_stops: [
    { idField: "routeId", collection: "fixed_routes", labelField: "__route", labelTarget: "routeName" },
    { idField: "stopId", collection: "stops", labelField: "nome", labelTarget: "stopName" },
  ],

  fixed_routes: [
    { idField: "paragemOrigemId", collection: "stops", labelField: "nome" },
    { idField: "paragemDestinoId", collection: "stops", labelField: "nome" },
  ],

  trip_requests: [
    { idField: "passengerId", collection: "users", labelField: "nome" },
    { idField: "assignedDriverId", collection: "users", labelField: "nome" },
    { idField: "assignedConductorId", collection: "users", labelField: "nome" },
    { idField: "originStopId", collection: "stops", labelField: "nome" },
    { idField: "destinationStopId", collection: "stops", labelField: "nome" },
  ],

  trips: [
    { idField: "driverId", collection: "users", labelField: "nome" },
    { idField: "conductorId", collection: "users", labelField: "nome" },
    { idField: "passengerId", collection: "users", labelField: "nome" },
    { idField: "vehicleId", collection: "vehicles", labelField: "matricula" },
  ],

  payments: [
    { idField: "conductorId", collection: "users", labelField: "nome" },
    { idField: "passengerId", collection: "users", labelField: "nome" },
  ],

  cashbox: [
    { idField: "conductorId", collection: "users", labelField: "nome" },
    { idField: "serviceDayId", collection: "service_days", labelField: "businessDate" },
  ],

  cashbox_expenses: [{ idField: "conductorId", collection: "users", labelField: "nome" }],

  ocorrencias: [
    { idField: "motoristaId", collection: "users", labelField: "nome" },
    { idField: "cobradorId", collection: "users", labelField: "nome" },
    { idField: "autorId", collection: "users", labelField: "nome" },
    { idField: "passageiroId", collection: "users", labelField: "nome" },
    { idField: "veiculoId", collection: "vehicles", labelField: "matricula" },
  ],

  emergencies: [{ idField: "userId", collection: "users", labelField: "nome" }],

  vehicle_inspections: [
    { idField: "driverId", collection: "users", labelField: "nome" },
    { idField: "vehicleId", collection: "vehicles", labelField: "matricula" },
  ],

  notifications: [{ idField: "userId", collection: "users", labelField: "nome" }],

  trip_ratings: [
    { idField: "driverId", collection: "users", labelField: "nome" },
    { idField: "passengerId", collection: "users", labelField: "nome" },
  ],

  trip_events: [{ idField: "userId", collection: "users", labelField: "nome" }],

  audit_logs: [{ idField: "userId", collection: "users", labelField: "nome" }],

  locations: [
    { idField: "driverId", collection: "users", labelField: "nome" },
    { idField: "vehicleId", collection: "vehicles", labelField: "matricula" },
  ],

  shifts: [{ idField: "assignmentId", collection: "assignments", labelField: "__assignment" }],

  active_taxis: [{ idField: "uid", collection: "users", labelField: "nome" }],
  online_users: [{ idField: "uid", collection: "users", labelField: "nome" }],
};

/**
 * Coleções onde as cópias de nome são reescritas quando a origem muda.
 *
 * Só as operacionais: o que está em curso tem de refletir a realidade atual. Os
 * registos históricos ficam de fora (ver nota no topo do ficheiro).
 */
const PROPAGATE_TO = ["users", "vehicles", "assignments", "route_stops"];

/**
 * Rótulo legível de um documento.
 *
 * As rotas e as escalas não têm um campo único que sirva de nome — compõem-se a
 * partir de vários. É por isso que existem os rótulos especiais `__route` e
 * `__assignment`.
 */
export function documentLabel(row: DocRecord | undefined, labelField: string): string | null {
  if (!row) return null;

  if (labelField === "__route") {
    if (!row.origem && !row.destino) return null;
    return `${row.origem ?? "?"} → ${row.destino ?? "?"}`;
  }

  if (labelField === "__assignment") {
    const partes = [row.driverNome, row.vehicleMatricula, row.routeName].filter(Boolean);
    return partes.length ? partes.join(" · ") : null;
  }

  const value = row[labelField] ?? row.nome ?? row.matricula ?? row.titulo;
  return value ? String(value) : null;
}

/** Ligação declarada para um campo, se existir. */
export function bindingFor(collectionName: string, fieldKey: string): RefBinding | undefined {
  return RELATIONS[collectionName]?.find((b) => b.idField === fieldKey);
}

/**
 * Traduz um identificador no nome atual do documento referido.
 *
 * Lê do store em tempo real, por isso o nome mostrado é sempre o de agora — mesmo
 * que a cópia gravada no documento esteja desatualizada. Devolve `null` quando o
 * documento referido não existe (apagado, ou de outro projeto), para que quem
 * chama possa distinguir "sem valor" de "referência partida".
 */
export function resolveLabel(collectionName: string, id: any, labelField = "nome"): string | null {
  if (!id || typeof id !== "string") return null;
  const row = peekCollection(collectionName).find((r) => r.id === id);
  return documentLabel(row, labelField);
}

/**
 * Preenche as cópias de nome de um documento a partir das suas referências.
 *
 * Corre antes de cada escrita: gravar `motoristaId` sem `motoristaNome` deixaria
 * a listagem a mostrar um identificador em bruto até alguém reeditar o registo.
 */
export function denormalizePayload(
  collectionName: string,
  payload: Record<string, any>
): Record<string, any> {
  const bindings = RELATIONS[collectionName];
  if (!bindings) return payload;

  const out = { ...payload };

  bindings.forEach((binding) => {
    if (!binding.labelTarget) return;
    if (!(binding.idField in out)) return;

    const id = out[binding.idField];

    if (!id) {
      // A referência foi limpa: a cópia do nome tem de desaparecer com ela, ou
      // ficaria a apontar para alguém que já não está associado.
      out[binding.labelTarget] = null;
      return;
    }

    const referido = peekCollection(binding.collection).find((r) => r.id === id);
    const label = documentLabel(referido, binding.labelField);
    if (label) out[binding.labelTarget] = label;
  });

  return out;
}

export interface PropagationResult {
  /** Quantos documentos foram reescritos, por coleção. */
  updated: Record<string, number>;
  total: number;
}

/**
 * Reescreve as cópias do nome de um documento nas coleções operacionais.
 *
 * Chamado quando o rótulo de origem muda — o nome de um utilizador, a matrícula
 * de uma viatura, os extremos de uma rota. Sem isto, mudar o nome de um motorista
 * deixava-o certo em `users` e errado em todas as viaturas e escalas onde a cópia
 * tinha sido gravada.
 *
 * Escreve em lote e só toca nos documentos cuja cópia está de facto diferente.
 */
export async function propagateLabelChange(
  sourceCollection: string,
  sourceId: string,
  newLabel: string
): Promise<PropagationResult> {
  const result: PropagationResult = { updated: {}, total: 0 };
  const batch = writeBatch(db);
  let pending = 0;

  for (const targetCollection of PROPAGATE_TO) {
    const bindings = (RELATIONS[targetCollection] ?? []).filter(
      (b) => b.collection === sourceCollection && b.labelTarget
    );
    if (!bindings.length) continue;

    for (const row of peekCollection(targetCollection)) {
      const patch: Record<string, any> = {};

      for (const binding of bindings) {
        if (row[binding.idField] !== sourceId) continue;
        if (row[binding.labelTarget!] === newLabel) continue;
        patch[binding.labelTarget!] = newLabel;
      }

      if (!Object.keys(patch).length) continue;

      // Um lote do Firestore aceita no máximo 500 operações. Na prática este
      // número é muito menor (as viaturas e escalas de um único motorista), por
      // isso um lote chega; o limite fica guardado para não passar despercebido.
      if (pending >= 450) break;

      batch.set(doc(db, targetCollection, row.id), { ...patch, updatedAt: serverTimestamp() }, { merge: true });
      pending += 1;
      result.updated[targetCollection] = (result.updated[targetCollection] ?? 0) + 1;
      result.total += 1;
    }
  }

  if (pending > 0) await batch.commit();
  return result;
}

/**
 * Rótulo atual de um documento de origem, para decidir se houve mudança.
 *
 * Devolve `null` quando a coleção não é fonte de nenhuma cópia — assim quem
 * chama sabe que não há nada a propagar.
 */
export function sourceLabelOf(collectionName: string, row: Record<string, any>): string | null {
  switch (collectionName) {
    case "users":
      return row.nome ? String(row.nome) : null;
    case "vehicles":
      return row.matricula ? String(row.matricula) : null;
    case "fixed_routes":
      return row.origem || row.destino ? `${row.origem ?? "?"} → ${row.destino ?? "?"}` : null;
    case "stops":
      return row.nome ? String(row.nome) : null;
    default:
      return null;
  }
}
