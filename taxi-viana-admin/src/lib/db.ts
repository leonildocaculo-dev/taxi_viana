import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit as fsLimit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
  type QueryConstraint,
} from "firebase/firestore";
import { db } from "./firebase";
import type { DocRecord } from "./types";

/**
 * O Firestore rejeita documentos com campos `undefined` ("Unsupported field
 * value: undefined"). Todos os formulários passam por aqui antes de escrever.
 */
export function stripUndefined<T extends Record<string, any>>(data: T): T {
  const clean: Record<string, any> = {};
  Object.keys(data).forEach((key) => {
    if (data[key] !== undefined) clean[key] = data[key];
  });
  return clean as T;
}

/** Converte Timestamp do Firestore, ISO string ou número para `Date`. */
export function toDate(value: any): Date | null {
  if (!value) return null;
  if (typeof value?.toDate === "function") return value.toDate();
  if (value instanceof Date) return value;
  if (typeof value === "number") return new Date(value);
  if (typeof value === "string") {
    const parsed = new Date(value);
    return Number.isNaN(parsed.getTime()) ? null : parsed;
  }
  if (typeof value?.seconds === "number") return new Date(value.seconds * 1000);
  return null;
}

export function sortByDateDesc<T extends Record<string, any>>(list: T[], field = "createdAt"): T[] {
  return [...list].sort((a, b) => {
    const da = toDate(a[field])?.getTime() ?? 0;
    const dbv = toDate(b[field])?.getTime() ?? 0;
    return dbv - da;
  });
}

/** Leitura pontual de uma coleção inteira. */
export async function listAll(
  collectionName: string,
  constraints: QueryConstraint[] = []
): Promise<DocRecord[]> {
  const snap = await getDocs(query(collection(db, collectionName), ...constraints));
  return snap.docs.map((d) => ({ id: d.id, ...(d.data() as any) }));
}

/**
 * Subscrição em tempo real a uma coleção.
 *
 * O painel usa `onSnapshot` quase em todo o lado: um gestor a aprovar contas ou
 * a acompanhar viagens precisa de ver o efeito das ações da tripulação sem
 * recarregar a página. Devolve a função para cancelar a subscrição.
 */
export function subscribeAll(
  collectionName: string,
  onData: (rows: DocRecord[]) => void,
  onError?: (error: Error) => void,
  constraints: QueryConstraint[] = []
): () => void {
  return onSnapshot(
    query(collection(db, collectionName), ...constraints),
    (snap) => onData(snap.docs.map((d) => ({ id: d.id, ...(d.data() as any) }))),
    (err) => {
      console.warn(`[db] falha ao escutar "${collectionName}":`, err);
      onError?.(err as Error);
    }
  );
}

export async function getOne(collectionName: string, id: string): Promise<DocRecord | null> {
  const snap = await getDoc(doc(db, collectionName, id));
  return snap.exists() ? { id: snap.id, ...(snap.data() as any) } : null;
}

/** Cria um documento com id automático. */
export async function createDoc(
  collectionName: string,
  data: Record<string, any>
): Promise<string> {
  const ref = await addDoc(collection(db, collectionName), {
    ...stripUndefined(data),
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
  return ref.id;
}

/** Cria (ou substitui por fusão) um documento com id conhecido. */
export async function setDocById(
  collectionName: string,
  id: string,
  data: Record<string, any>
): Promise<void> {
  await setDoc(
    doc(db, collectionName, id),
    { ...stripUndefined(data), updatedAt: serverTimestamp() },
    { merge: true }
  );
}

export async function updateDocById(
  collectionName: string,
  id: string,
  data: Record<string, any>
): Promise<void> {
  await updateDoc(doc(db, collectionName, id), {
    ...stripUndefined(data),
    updatedAt: serverTimestamp(),
  });
}

export async function deleteDocById(collectionName: string, id: string): Promise<void> {
  await deleteDoc(doc(db, collectionName, id));
}

/**
 * Elimina vários documentos de uma vez.
 *
 * O `writeBatch` do Firestore aceita no máximo 500 operações, por isso a lista
 * é partida em blocos.
 */
export async function deleteMany(collectionName: string, ids: string[]): Promise<void> {
  const CHUNK = 450;
  for (let i = 0; i < ids.length; i += CHUNK) {
    const batch = writeBatch(db);
    ids.slice(i, i + CHUNK).forEach((id) => batch.delete(doc(db, collectionName, id)));
    await batch.commit();
  }
}

/** Aplica a mesma alteração a vários documentos (ex.: ativar em massa). */
export async function updateMany(
  collectionName: string,
  ids: string[],
  data: Record<string, any>
): Promise<void> {
  const CHUNK = 450;
  const payload = { ...stripUndefined(data), updatedAt: serverTimestamp() };
  for (let i = 0; i < ids.length; i += CHUNK) {
    const batch = writeBatch(db);
    ids.slice(i, i + CHUNK).forEach((id) => batch.set(doc(db, collectionName, id), payload, { merge: true }));
    await batch.commit();
  }
}

/**
 * Regista uma ação administrativa em `audit_logs`.
 *
 * A coleção é imutável pelas regras (cria-se, não se edita) e é a única forma
 * de saber, mais tarde, quem alterou o quê a partir do painel.
 */
export async function recordAudit(
  actorUid: string,
  actorNome: string,
  acao: string,
  detalhes: Record<string, any> = {}
): Promise<void> {
  try {
    await addDoc(collection(db, "audit_logs"), {
      userId: actorUid,
      userNome: actorNome,
      acao,
      origem: "painel_web",
      detalhes: stripUndefined(detalhes),
      createdAt: serverTimestamp(),
      timestamp: serverTimestamp(),
    });
  } catch (err) {
    // Uma auditoria falhada nunca deve bloquear a operação que a originou.
    console.warn("[db] falha ao registar auditoria:", err);
  }
}

export { collection, doc, orderBy, query, where, fsLimit as limit, serverTimestamp };
