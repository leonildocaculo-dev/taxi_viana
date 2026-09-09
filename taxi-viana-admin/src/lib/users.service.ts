import { createUserWithEmailAndPassword, getAuth, signInWithEmailAndPassword, signOut } from "firebase/auth";
import { doc, getDoc, serverTimestamp, setDoc } from "firebase/firestore";
import { db, withSecondaryApp } from "./firebase";
import { describeAuthError } from "./auth";
import { deleteDocById, setDocById, stripUndefined } from "./db";
import type { AdminUser, DocRecord, UserRole } from "./types";

/**
 * Identificador de um utilizador.
 *
 * O UID vive no campo `uid` e, por convenção, no id do documento. Contas antigas
 * podem ter só o id, por isso a leitura passa sempre por aqui.
 */
export function userId(user: AdminUser): string {
  return user.uid || user.id;
}

/**
 * Cria uma conta no Firebase Authentication SEM terminar a sessão do gestor.
 *
 * Ver `withSecondaryApp` em `firebase.ts` para o porquê da instância isolada.
 * Espelha `services/admin_user.service.ts` da app móvel.
 */
export async function createAuthAccount(email: string, password: string): Promise<string> {
  return withSecondaryApp(async (app) => {
    const secondaryAuth = getAuth(app);
    try {
      const credential = await createUserWithEmailAndPassword(secondaryAuth, email.trim(), password);
      const uid = credential.user.uid;
      await signOut(secondaryAuth);
      return uid;
    } catch (error) {
      throw new Error(describeAuthError(error));
    }
  });
}

/**
 * Descobre o UID de uma conta que JÁ existe no Authentication mas ficou sem
 * documento em `users` — invisível para a gestão, apesar de conseguir entrar.
 *
 * Requer a senha atual da conta porque o SDK cliente não consegue consultar o
 * Authentication por e-mail (só o Admin SDK o faz).
 */
export async function linkExistingAuthAccount(email: string, password: string): Promise<string> {
  return withSecondaryApp(async (app) => {
    const secondaryAuth = getAuth(app);
    try {
      const credential = await signInWithEmailAndPassword(secondaryAuth, email.trim(), password);
      const uid = credential.user.uid;
      await signOut(secondaryAuth);
      return uid;
    } catch (error: any) {
      if (error?.code === "auth/wrong-password" || error?.code === "auth/invalid-credential") {
        throw new Error(
          "A senha indicada não corresponde à conta existente. Escreve a senha correta " +
            "ou pede ao utilizador para a redefinir no ecrã de login."
        );
      }
      if (error?.code === "auth/user-not-found") {
        throw new Error("Não existe nenhuma conta com este e-mail.");
      }
      throw new Error(describeAuthError(error));
    }
  });
}

export interface NewUserInput {
  nome: string;
  email: string;
  password: string;
  telefone?: string;
  tipo: UserRole;
  status?: AdminUser["status"];
  motoristaId?: string;
}

/** Cria a conta de autenticação e o perfil em `users` numa só operação. */
export async function createUserFull(input: NewUserInput): Promise<string> {
  const uid = await createAuthAccount(input.email, input.password);
  await writeUserProfile(uid, input);
  return uid;
}

/** Cria apenas o perfil em `users` para uma conta de Auth já existente. */
export async function linkUserFull(input: NewUserInput): Promise<string> {
  const uid = await linkExistingAuthAccount(input.email, input.password);
  await writeUserProfile(uid, input);
  return uid;
}

async function writeUserProfile(uid: string, input: NewUserInput): Promise<void> {
  let motoristaNome: string | undefined;
  if (input.tipo === "cobrador" && input.motoristaId) {
    const snap = await getDoc(doc(db, "users", input.motoristaId)).catch(() => null);
    motoristaNome = snap?.exists() ? (snap.data() as any)?.nome : undefined;
  }

  await setDoc(
    doc(db, "users", uid),
    stripUndefined({
      uid,
      nome: input.nome.trim(),
      email: input.email.trim().toLowerCase(),
      telefone: input.telefone?.trim() || "",
      tipo: input.tipo,
      status: input.status || "ativo",
      motoristaId: input.motoristaId || undefined,
      motoristaNome,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    }),
    { merge: true }
  );
}

/**
 * E-mails que aparecem em mais do que um documento de `users`.
 *
 * Acontece quando a mesma pessoa fica com dois perfis — por exemplo, uma conta
 * antiga órfã e outra recriada pela auto-reparação do login da app. Cada perfil
 * é uma conta separada, e cada uma continua a poder entrar: escondê-las deixava
 * acessos por controlar, por isso o painel assinala-as em vez de as fundir.
 */
export function encontrarEmailsDuplicados(utilizadores: AdminUser[]): Map<string, AdminUser[]> {
  const porEmail = new Map<string, AdminUser[]>();

  utilizadores.forEach((u) => {
    const email = (u.email || "").toLowerCase().trim();
    if (!email) return;
    porEmail.set(email, [...(porEmail.get(email) ?? []), u]);
  });

  return new Map(Array.from(porEmail.entries()).filter(([, lista]) => lista.length > 1));
}

/**
 * Perfis cujo `tipo` gravado não é um dos quatro papéis do sistema.
 *
 * Um valor como "admin" não é convertido em "gestor" em lado nenhum, de
 * propósito: as `firestore.rules` comparam o texto literal, por isso essa conta
 * veria o painel prometer-lhe poderes que o servidor recusa. Fica assinalada
 * para ser corrigida.
 */
export function encontrarPapeisInvalidos(utilizadores: AdminUser[]): AdminUser[] {
  const validos = ["motorista", "cobrador", "passageiro", "gestor"];
  return utilizadores.filter((u) => u.tipo && !validos.includes(String(u.tipo)));
}

/** Altera papel, estado ou dados de contacto de um utilizador existente. */
export async function updateUser(uid: string, payload: Partial<AdminUser>): Promise<void> {
  await setDocById("users", uid, payload);
}

/** Normaliza um contacto (e-mail ou telefone) para comparação. */
function normalizarContacto(valor?: string | null): string {
  return String(valor ?? "")
    .toLowerCase()
    .replace(/[\s()-]/g, "")
    .trim();
}

/** Normaliza uma matrícula para comparação, ignorando espaços e traços. */
function normalizarMatricula(valor?: string | null): string {
  return String(valor ?? "").toUpperCase().replace(/[\s-]/g, "");
}

/**
 * Procura o motorista que um cobrador indicou no registo.
 *
 * No ecrã de registo da app ainda não há sessão iniciada, e as regras do
 * Firestore só deixam ler `users` a quem já entrou. Por isso o cobrador não
 * escolhe de uma lista: escreve o e-mail ou o telefone do motorista, e é aqui —
 * já com a sessão do gestor — que esse contacto vira um perfil real.
 */
export function resolverMotoristaDeCobrador(
  user: AdminUser,
  todosUtilizadores: AdminUser[]
): AdminUser | null {
  if (user.motoristaId) {
    const porId = todosUtilizadores.find((u) => userId(u) === user.motoristaId);
    if (porId) return porId;
  }

  const contacto = normalizarContacto(user.motoristaPendente?.contacto);
  if (!contacto) return null;

  return (
    todosUtilizadores.find(
      (u) =>
        u.tipo === "motorista" &&
        (normalizarContacto(u.email) === contacto || normalizarContacto(u.telefone) === contacto)
    ) || null
  );
}

/** Viatura já registada com esta matrícula, se existir. */
export function encontrarViaturaPorMatricula(
  matricula: string,
  frota: DocRecord[]
): DocRecord | null {
  const alvo = normalizarMatricula(matricula);
  if (!alvo) return null;
  return frota.find((v) => normalizarMatricula(v.matricula) === alvo) || null;
}

/** Ajustes que o gestor pode fazer no momento da aprovação. */
export interface ApprovalOverrides {
  /** Dados da viatura, já confirmados ou corrigidos pelo gestor. */
  veiculo?: { modelo: string; matricula: string; capacidade: number };
  /** Viatura existente escolhida em vez de criar uma nova. */
  veiculoExistenteId?: string;
  /** Motorista escolhido para um cobrador. */
  motoristaId?: string;
}

export interface ApprovalResult {
  veiculoId?: string;
  motoristaId?: string;
  /** O que ficou por fazer, sem impedir a aprovação. */
  avisos: string[];
}

/**
 * Aprova uma conta pendente e deixa-a mesmo utilizável.
 *
 * Aprovar não é só mudar um campo. Um motorista sem viatura ligada não consegue
 * abrir turno; um cobrador sem tripulação não vê viagem nenhuma. Por isso esta
 * função faz o trabalho todo e só considera a aprovação feita quando confirma,
 * lendo de volta, que o servidor gravou `status: "ativo"`.
 *
 * Ordem das operações, e porquê:
 *
 *   1. A viatura primeiro. Se a matrícula já existe na frota, é reutilizada em
 *      vez de criar um duplicado — dois documentos com a mesma matrícula partem
 *      os relatórios e a atribuição de turnos.
 *   2. A ligação da tripulação a seguir, nos dois sentidos (`vehicles` e
 *      `users`), porque é isso que a app de cada perfil procura.
 *   3. O estado por último. Se algo acima falhar, a conta continua pendente e o
 *      gestor vê o erro — em vez de ficar "aprovada" mas inutilizável.
 */
export async function approveUser(
  user: AdminUser,
  todosUtilizadores: AdminUser[] = [],
  frota: DocRecord[] = [],
  overrides: ApprovalOverrides = {}
): Promise<ApprovalResult> {
  const uid = userId(user);
  if (!uid) throw new Error("Conta sem identificador. Recarrega a lista e tenta novamente.");

  const avisos: string[] = [];
  let veiculoId: string | undefined;
  let motoristaId: string | undefined;

  // ---- 1. Motorista: garantir a viatura ----
  if (user.tipo === "motorista") {
    const pedido = overrides.veiculo ?? user.veiculoPendente ?? null;

    if (overrides.veiculoExistenteId) {
      veiculoId = overrides.veiculoExistenteId;
    } else if (pedido?.matricula) {
      const existente = encontrarViaturaPorMatricula(pedido.matricula, frota);

      if (existente) {
        veiculoId = existente.id;
        avisos.push(
          `A matrícula ${pedido.matricula} já estava registada na frota. A conta foi ligada a essa viatura, sem criar um duplicado.`
        );
      } else {
        const ref = doc(db, "vehicles", crypto.randomUUID());
        await setDoc(ref, {
          modelo: String(pedido.modelo ?? "").trim() || "Sem modelo",
          matricula: String(pedido.matricula).trim().toUpperCase(),
          capacidade: Number(pedido.capacidade) || 15,
          status: "ativo",
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        veiculoId = ref.id;
      }
    } else {
      avisos.push(
        "Este motorista não tem viatura associada. Regista-lhe uma em Viaturas antes de ele iniciar turno."
      );
    }

    if (veiculoId) await assignDriverToVehicle(veiculoId, uid);
  }

  // ---- 2. Cobrador: ligar à tripulação ----
  if (user.tipo === "cobrador") {
    const motorista = overrides.motoristaId
      ? todosUtilizadores.find((u) => userId(u) === overrides.motoristaId)
      : resolverMotoristaDeCobrador(user, todosUtilizadores);

    if (!motorista) {
      avisos.push(
        "Não foi possível identificar o motorista deste cobrador. Associa a tripulação no ecrã de Viaturas."
      );
    } else {
      motoristaId = userId(motorista);

      if (!motorista.veiculoId) {
        avisos.push(
          `${motorista.nome || "O motorista indicado"} ainda não tem viatura atribuída. Assim que tiver, liga também este cobrador.`
        );
      } else {
        veiculoId = motorista.veiculoId;
        await assignConductorToVehicle(veiculoId, uid, user.nome || user.email || null);
      }
    }
  }

  // ---- 3. Estado, e limpeza dos pedidos já tratados ----
  const motoristaFinal = motoristaId
    ? todosUtilizadores.find((u) => userId(u) === motoristaId)
    : undefined;

  await setDocById("users", uid, {
    status: "ativo",
    aprovadoEm: serverTimestamp(),
    ...(user.veiculoPendente ? { veiculoPendente: null } : {}),
    ...(user.motoristaPendente ? { motoristaPendente: null } : {}),
    ...(motoristaId ? { motoristaId, motoristaNome: motoristaFinal?.nome ?? null } : {}),
  });

  // ---- 4. Confirmar que o servidor aceitou ----
  //
  // Sem esta leitura, uma escrita recusada pelas regras (ou perdida por falha de
  // rede) passava por aprovação bem-sucedida: o ecrã dizia "aprovado" e a conta
  // continuava a não conseguir entrar.
  const confirmacao = await getDoc(doc(db, "users", uid));
  const estadoFinal = confirmacao.exists() ? (confirmacao.data() as any)?.status : null;

  if (estadoFinal !== "ativo") {
    throw new Error(
      "A aprovação não ficou registada no servidor. Confirma que a tua conta tem perfil de gestor e tenta novamente."
    );
  }

  return { veiculoId, motoristaId, avisos };
}

/** Rejeita uma conta pendente, mantendo o registo para auditoria. */
export async function rejectUser(user: AdminUser, motivo?: string): Promise<void> {
  await setDocById("users", userId(user), {
    status: "inativo",
    rejeitadoEm: serverTimestamp(),
    motivoRejeicao: motivo || "Registo recusado pela gestão",
  });
}

/**
 * Desativa uma conta em vez de apagar o documento.
 *
 * O SDK cliente NÃO consegue eliminar contas do Firebase Authentication (só o
 * Admin SDK). Apagar apenas o documento deixaria a conta a conseguir entrar na
 * app — e, sem perfil, seria tratada como passageiro. Marcar `status: inativo`
 * é o que bloqueia mesmo o acesso: o AuthContext da app termina a sessão.
 */
export async function deactivateUser(uid: string, motivo?: string): Promise<void> {
  await setDocById("users", uid, {
    status: "inativo",
    desativadoEm: serverTimestamp(),
    motivoDesativacao: motivo || "Conta desativada pela gestão",
  });
}

export async function reactivateUser(uid: string): Promise<void> {
  await setDocById("users", uid, {
    status: "ativo",
    desativadoEm: null,
    motivoDesativacao: null,
  });
}

/**
 * Apaga o perfil no Firestore. NÃO remove a conta do Authentication — para isso
 * é preciso a consola do Firebase ou o Admin SDK. Usar apenas para limpar
 * documentos órfãos; para bloquear acesso, usa `deactivateUser`.
 */
export async function deleteUserProfile(uid: string): Promise<void> {
  await deleteDocById("users", uid);
}

/** Liga motorista e viatura nos dois sentidos. */
export async function assignDriverToVehicle(
  vehicleId: string,
  newDriverUid: string | null,
  oldDriverUid?: string | null
): Promise<void> {
  if (oldDriverUid && oldDriverUid !== newDriverUid) {
    await setDoc(doc(db, "users", oldDriverUid), { veiculoId: null }, { merge: true }).catch((e) =>
      console.warn("Aviso ao desatribuir motorista anterior:", e)
    );
  }

  if (newDriverUid) {
    let driverName = "Motorista";
    const snap = await getDoc(doc(db, "users", newDriverUid)).catch(() => null);
    if (snap?.exists()) {
      const d = snap.data() as any;
      driverName = d?.nome || d?.email || "Motorista";
    }

    await setDoc(
      doc(db, "vehicles", vehicleId),
      {
        motoristaId: newDriverUid,
        motoristaNome: driverName,
        status: "ativo",
        updatedAt: serverTimestamp(),
      },
      { merge: true }
    );
    await setDoc(doc(db, "users", newDriverUid), { veiculoId: vehicleId }, { merge: true });
  } else {
    await setDoc(
      doc(db, "vehicles", vehicleId),
      { motoristaId: null, motoristaNome: null, updatedAt: serverTimestamp() },
      { merge: true }
    );
  }
}

/** Liga cobrador e viatura nos dois sentidos. */
export async function assignConductorToVehicle(
  vehicleId: string,
  conductorUid: string | null,
  conductorNome?: string | null
): Promise<void> {
  if (!vehicleId) return;

  await setDoc(
    doc(db, "vehicles", vehicleId),
    {
      cobradorId: conductorUid,
      cobradorNome: conductorUid ? conductorNome || "Cobrador" : null,
      updatedAt: serverTimestamp(),
    },
    { merge: true }
  );

  if (conductorUid) {
    await setDoc(doc(db, "users", conductorUid), { veiculoId: vehicleId }, { merge: true });
  }
}
