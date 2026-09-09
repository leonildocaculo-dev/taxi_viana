import React, { createContext, useContext, useEffect, useMemo, useSyncExternalStore } from "react";
import { collection, onSnapshot, query } from "firebase/firestore";
import { db } from "./firebase";
import { sortByDateDesc, toDate } from "./db";
import type { DocRecord } from "./types";

/**
 * STORE PARTILHADO EM TEMPO REAL
 * ==============================
 *
 * Uma única subscrição `onSnapshot` por coleção, partilhada por todos os ecrãs.
 *
 * Porquê: antes, cada ecrã abria as suas próprias subscrições. O painel e a
 * barra lateral escutavam ambos `users`, o que significava duas ligações para os
 * mesmos dados e, pior, dois instantes diferentes de verdade — uma alteração
 * podia aparecer num sítio e ainda não no outro. Com um store central, o que
 * chega do Firestore é escrito uma vez e todos os ecrãs que o usam voltam a
 * desenhar no mesmo instante.
 *
 * Velocidade: os dados ficam em cache durante a sessão. Ao voltar a um ecrã já
 * visitado, a tabela aparece imediatamente com o último estado conhecido
 * enquanto o Firestore confirma, em vez de mostrar um indicador de carregamento.
 */

/**
 * Estado observável de uma coleção.
 *
 * É IMUTÁVEL: cada atualização substitui o objeto em vez de o alterar. O
 * `useSyncExternalStore` compara referências (`Object.is`) para decidir se
 * volta a desenhar — se o objeto fosse mutado no sítio, a referência ficaria
 * igual e o React nunca notaria a mudança.
 */
export interface CollectionState {
  rows: DocRecord[];
  loading: boolean;
  error: string | null;
}

/** Dados internos de gestão da subscrição — nunca chegam aos componentes. */
interface Meta {
  unsubscribe: (() => void) | null;
  refs: number;
  releaseTimer: number | null;
}

/**
 * Coleções de referência: mantidas sempre ligadas porque quase todos os ecrãs
 * precisam delas para traduzir identificadores em nomes legíveis.
 */
const ALWAYS_ON = ["users", "vehicles", "stops", "fixed_routes"];

/**
 * Tolerância antes de cortar a subscrição de uma coleção que deixou de estar em
 * uso. Sem isto, navegar entre dois ecrãs e voltar atrás desligava e voltava a
 * ligar a subscrição — uma ida ao servidor desnecessária a cada clique.
 */
const RELEASE_GRACE_MS = 45_000;

const EMPTY: CollectionState = { rows: [], loading: true, error: null };

class DataStore {
  private states = new Map<string, CollectionState>();
  private meta = new Map<string, Meta>();
  private listeners = new Set<() => void>();

  subscribe(onChange: () => void): () => void {
    this.listeners.add(onChange);
    return () => {
      this.listeners.delete(onChange);
    };
  }

  /** Snapshot estável: a mesma referência enquanto nada mudar. */
  getState(name: string): CollectionState {
    return this.states.get(name) ?? EMPTY;
  }

  private setState(name: string, next: CollectionState): void {
    this.states.set(name, next);
    this.listeners.forEach((l) => l());
  }

  private getMeta(name: string): Meta {
    let m = this.meta.get(name);
    if (!m) {
      m = { unsubscribe: null, refs: 0, releaseTimer: null };
      this.meta.set(name, m);
    }
    return m;
  }

  /** Liga a subscrição (se ainda não estiver ligada) e conta mais um utilizador. */
  acquire(name: string): void {
    const m = this.getMeta(name);
    m.refs += 1;

    if (m.releaseTimer !== null) {
      window.clearTimeout(m.releaseTimer);
      m.releaseTimer = null;
    }

    if (m.unsubscribe) return;

    // Se já houve dados nesta sessão, o ecrã abre com eles em vez de um spinner.
    if (!this.states.has(name)) this.states.set(name, EMPTY);

    m.unsubscribe = onSnapshot(
      query(collection(db, name)),
      (snap) => {
        this.setState(name, {
          rows: snap.docs.map((d) => ({ id: d.id, ...(d.data() as any) })),
          loading: false,
          error: null,
        });
      },
      (err: any) => {
        this.setState(name, {
          rows: this.getState(name).rows,
          loading: false,
          error: describeFirestoreError(err, name),
        });
      }
    );
  }

  /** Menos um utilizador; desliga passado o período de tolerância. */
  release(name: string): void {
    const m = this.meta.get(name);
    if (!m) return;

    m.refs = Math.max(0, m.refs - 1);
    if (m.refs > 0 || ALWAYS_ON.includes(name)) return;

    m.releaseTimer = window.setTimeout(() => {
      const current = this.meta.get(name);
      if (!current || current.refs > 0) return;
      current.unsubscribe?.();
      current.unsubscribe = null;
      current.releaseTimer = null;
      // O estado fica em cache de propósito: da próxima vez o ecrã abre já
      // preenchido enquanto o Firestore reconfirma.
    }, RELEASE_GRACE_MS);
  }

  /** Leitura direta da cache, sem subscrever. Usada nas escritas em cascata. */
  peek(name: string): DocRecord[] {
    return this.states.get(name)?.rows ?? [];
  }

  /**
   * Corta tudo e esquece a cache.
   *
   * Chamado quando muda a conta autenticada. Sem isto, entrar com outro gestor
   * mostraria por instantes os dados carregados pela sessão anterior — e as
   * subscrições continuariam a correr com o token errado.
   */
  resetAll(): void {
    this.meta.forEach((m) => {
      m.unsubscribe?.();
      m.unsubscribe = null;
      if (m.releaseTimer !== null) window.clearTimeout(m.releaseTimer);
      m.releaseTimer = null;
    });
    this.meta.clear();
    this.states.clear();
    this.listeners.forEach((l) => l());
  }
}

const store = new DataStore();

const StoreContext = createContext<DataStore>(store);

/**
 * Liga o store à sessão.
 *
 * O `uid` é o que ancora tudo: as regras do Firestore avaliam cada subscrição
 * com o token de quem está autenticado, por isso o store só arranca depois de
 * haver sessão, e recomeça do zero quando a conta muda. Montar este componente
 * apenas dentro da área autenticada garante a primeira metade; o efeito abaixo
 * trata da segunda.
 */
export function DataProvider({ uid, children }: { uid: string; children: React.ReactNode }) {
  useEffect(() => {
    // As coleções de referência ficam sempre ligadas: são a tabela de tradução
    // de identificadores para nomes em todo o painel.
    ALWAYS_ON.forEach((name) => store.acquire(name));

    return () => {
      // Trocar de conta invalida tudo o que estava carregado.
      store.resetAll();
    };
  }, [uid]);

  return <StoreContext.Provider value={store}>{children}</StoreContext.Provider>;
}

/**
 * Subscreve uma coleção e devolve as linhas já ordenadas.
 *
 * A ordenação é feita no cliente de propósito: ordenar no Firestore obrigaria a
 * índices compostos para cada combinação de filtro, e as coleções deste sistema
 * são pequenas o suficiente para o custo ser irrelevante.
 */
export function useCollection(name: string, sortField = "createdAt"): CollectionState {
  const dataStore = useContext(StoreContext);

  useEffect(() => {
    dataStore.acquire(name);
    return () => dataStore.release(name);
  }, [dataStore, name]);

  const state = useSyncExternalStore(
    (onChange) => dataStore.subscribe(onChange),
    () => dataStore.getState(name)
  );

  const sorted = useMemo(() => sortRows(state.rows, sortField), [state.rows, sortField]);

  return useMemo(
    () => ({ rows: sorted, loading: state.loading, error: state.error }),
    [sorted, state.loading, state.error]
  );
}

/** Índice `id → documento` de uma coleção, para traduzir referências em nomes. */
export function useLookup(name: string): Map<string, DocRecord> {
  const { rows } = useCollection(name);
  return useMemo(() => new Map(rows.map((r) => [r.id, r])), [rows]);
}

function sortRows(rows: DocRecord[], sortField: string): DocRecord[] {
  if (!rows.length) return rows;
  const sample = rows.find((r) => r[sortField] !== undefined);
  if (!sample) return rows;

  // Datas descendentes (mais recente primeiro); texto e números ascendentes.
  if (toDate(sample[sortField])) return sortByDateDesc(rows, sortField);

  return [...rows].sort((a, b) => {
    const va = a[sortField];
    const vb = b[sortField];
    if (va === undefined) return 1;
    if (vb === undefined) return -1;
    if (typeof va === "number" && typeof vb === "number") return va - vb;
    return String(va).localeCompare(String(vb), "pt");
  });
}

/** Traduz os erros mais comuns do Firestore para linguagem acionável. */
export function describeFirestoreError(err: any, collectionName?: string): string {
  const code = err?.code || "";
  if (code === "permission-denied") {
    return (
      `Sem permissão para ler "${collectionName ?? "esta coleção"}". Confirma que a tua conta ` +
      'tem tipo "gestor" no documento users/{uid} e que as firestore.rules estão publicadas.'
    );
  }
  if (code === "failed-precondition") {
    return "O Firestore precisa de um índice para esta consulta. A mensagem no separador de rede traz o link para o criar.";
  }
  if (code === "unavailable") {
    return "Sem ligação ao Firestore. Verifica a internet.";
  }
  return err?.message || "Erro ao comunicar com o Firestore.";
}

/**
 * Filtra linhas por texto livre.
 *
 * Feito em memória porque o Firestore não tem pesquisa por substring: uma query
 * `>=`/`<=` só apanharia prefixos de um único campo.
 */
export function filterRows(rows: DocRecord[], term: string, fields: string[]): DocRecord[] {
  const q = term.trim().toLowerCase();
  if (!q) return rows;

  return rows.filter((row) => {
    const haystack = (fields.length ? fields : Object.keys(row))
      .map((f) => row[f])
      .filter((v) => v !== null && v !== undefined)
      .map((v) => (typeof v === "object" ? JSON.stringify(v) : String(v)))
      .join(" ")
      .toLowerCase();
    return haystack.includes(q) || row.id?.toLowerCase().includes(q);
  });
}

/** Acesso à cache fora de um componente — usado pelas escritas em cascata. */
export function peekCollection(name: string): DocRecord[] {
  return store.peek(name);
}
