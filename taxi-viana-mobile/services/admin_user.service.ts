import { deleteApp, getApp, getApps, initializeApp } from "firebase/app";
import {
  createUserWithEmailAndPassword,
  getAuth,
  signInWithEmailAndPassword,
  signOut,
} from "firebase/auth";
import { firebaseConfig } from "./firebase.config";

const SECONDARY_APP_NAME = "taxi-viana-admin";

/**
 * Cria uma conta no Firebase Authentication SEM afetar a sessão de quem está a criar.
 *
 * O SDK Web do Firebase faz login automático depois de `createUserWithEmailAndPassword`.
 * Se usássemos a instância principal de `auth`, o Gestor seria imediatamente
 * desautenticado e substituído pelo utilizador acabado de criar (era o bug antigo
 * do ecrã "Gestão de Utilizadores"). Por isso a conta é criada numa instância
 * secundária e isolada da aplicação Firebase, que é destruída no fim.
 */
export async function createAuthUserAsAdmin(
  email: string,
  password: string
): Promise<string> {
  const secondaryApp = getApps().some((a) => a.name === SECONDARY_APP_NAME)
    ? getApp(SECONDARY_APP_NAME)
    : initializeApp(firebaseConfig, SECONDARY_APP_NAME);

  const secondaryAuth = getAuth(secondaryApp);

  try {
    const credential = await createUserWithEmailAndPassword(secondaryAuth, email, password);
    const uid = credential.user.uid;
    await signOut(secondaryAuth);
    return uid;
  } catch (error: any) {
    // Os códigos do Firebase chegam em inglês e sem contexto ("Firebase: Error
    // (auth/email-already-in-use)"). Traduzimos para uma mensagem acionável.
    throw new Error(describeCreateUserError(error));
  } finally {
    try {
      await deleteApp(secondaryApp);
    } catch {
      // Ignorado: a app secundária pode já ter sido destruída.
    }
  }
}

/**
 * Descobre o UID de uma conta que JÁ existe no Authentication, para lhe criar
 * o perfil em falta no Firestore.
 *
 * Acontece quando a conta foi criada antes (ou noutro sistema) e ficou sem
 * documento em `users` — a criação normal falha com `email-already-in-use` e
 * o Gestor fica sem forma de a recuperar. Tal como na criação, usa uma app
 * Firebase secundária para não terminar a sessão do Gestor.
 */
export async function linkExistingAuthUserAsAdmin(
  email: string,
  password: string
): Promise<string> {
  const secondaryApp = getApps().some((a) => a.name === SECONDARY_APP_NAME)
    ? getApp(SECONDARY_APP_NAME)
    : initializeApp(firebaseConfig, SECONDARY_APP_NAME);

  const secondaryAuth = getAuth(secondaryApp);

  try {
    const credential = await signInWithEmailAndPassword(secondaryAuth, email, password);
    const uid = credential.user.uid;
    await signOut(secondaryAuth);
    return uid;
  } catch (error: any) {
    if (
      error?.code === "auth/wrong-password" ||
      error?.code === "auth/invalid-credential"
    ) {
      throw new Error(
        "A senha indicada não corresponde à conta existente. Escreve a senha " +
          "correta ou pede ao utilizador para a redefinir pelo ecrã de login."
      );
    }
    if (error?.code === "auth/user-not-found") {
      throw new Error("Não existe nenhuma conta com este e-mail.");
    }
    throw new Error(describeCreateUserError(error));
  } finally {
    try {
      await deleteApp(secondaryApp);
    } catch {
      // Ignorado: a app secundária pode já ter sido destruída.
    }
  }
}

/** Traduz os erros de criação de conta para mensagens úteis ao Gestor. */
export function describeCreateUserError(error: any): string {
  switch (error?.code) {
    case "auth/email-already-in-use":
      return (
        "Já existe uma conta com este e-mail. " +
        "Procura-a na lista de utilizadores: se não aparecer, a conta existe no " +
        "sistema de autenticação mas ainda não tem perfil — nesse caso usa " +
        "\"Associar conta existente\" para lhe atribuir um perfil."
      );
    case "auth/invalid-email":
      return "O endereço de e-mail não é válido.";
    case "auth/weak-password":
      return "A senha é demasiado fraca. Usa pelo menos 6 caracteres.";
    case "auth/network-request-failed":
      return "Sem ligação à internet. Verifica a rede e tenta novamente.";
    case "auth/too-many-requests":
      return "Demasiadas tentativas seguidas. Aguarda alguns minutos.";
    case "auth/operation-not-allowed":
      return "O acesso por e-mail/senha não está ativo no Firebase Authentication.";
    default:
      return error?.message || "Não foi possível criar a conta.";
  }
}
