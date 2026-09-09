import React, { createContext, useContext, useEffect, useMemo, useState } from "react";
import {
  onAuthStateChanged,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signOut,
  type User as FirebaseUser,
} from "firebase/auth";
import { doc, onSnapshot } from "firebase/firestore";
import { auth, db } from "./firebase";
import type { UserRole } from "./types";

/**
 * E-mail de arranque do sistema.
 *
 * Está codificado nas `firestore.rules` da app móvel (`isGestor()`): sem ele,
 * o primeiro gestor nunca conseguiria criar o seu próprio perfil de gestor.
 * O painel reconhece-o pela mesma razão — e para que uma conta com o documento
 * `users/{uid}` em falta consiga entrar e repará-lo.
 */
export const BOOTSTRAP_ADMIN_EMAIL = "admin@taxiviana.com";

export interface AdminSession {
  uid: string;
  email: string | null;
  nome: string;
  tipo: UserRole;
}

type AuthState =
  | { status: "loading" }
  | { status: "signed_out" }
  /** Autenticado no Firebase mas SEM perfil de gestor — acesso recusado. */
  | { status: "forbidden"; email: string | null; tipo: string }
  | { status: "authorized"; user: AdminSession };

interface AuthContextValue {
  state: AuthState;
  login: (email: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
  resetPassword: (email: string) => Promise<void>;
}

const AuthContext = createContext<AuthContextValue>({} as AuthContextValue);

/* ------------------------------------------------------- Sessão em cache */

const SESSION_KEY = "taxi-viana-admin:sessao";

/**
 * Última sessão validada, guardada no navegador.
 *
 * Porquê: ao recarregar a página havia duas esperas em série antes de aparecer
 * seja o que for — o Firebase restaurava a sessão do IndexedDB e só depois o
 * Firestore devolvia o documento `users/{uid}`. Durante esse tempo, tipicamente
 * um a dois segundos com rede fraca, o painel mostrava um ecrã de carregamento.
 *
 * Com a sessão em cache, o painel desenha-se imediatamente com o último perfil
 * conhecido e a verificação real corre em paralelo, em segundo plano. Se essa
 * verificação desmentir a cache — conta despromovida, bloqueada ou com sessão
 * terminada — o estado é corrigido em cima e o acesso cai nesse instante.
 *
 * Isto NÃO é um atalho de segurança: nada de sensível é lido a partir da cache.
 * Quem autoriza cada leitura e escrita continua a ser o Firestore, com o token
 * real da sessão. Sem esse token, um painel restaurado da cache mostra a
 * estrutura mas não recebe um único documento.
 */
function readCachedSession(): AdminSession | null {
  try {
    const raw = localStorage.getItem(SESSION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed?.uid || parsed?.tipo !== "gestor") return null;
    return parsed as AdminSession;
  } catch {
    // Armazenamento indisponível (janela privada, definições do navegador):
    // segue-se o caminho normal, apenas sem o arranque instantâneo.
    return null;
  }
}

function writeCachedSession(session: AdminSession | null): void {
  try {
    if (session) localStorage.setItem(SESSION_KEY, JSON.stringify(session));
    else localStorage.removeItem(SESSION_KEY);
  } catch {
    // Ignorado: a cache é uma otimização, não um requisito.
  }
}

/**
 * Papel do utilizador, tal como está gravado.
 *
 * NÃO normaliza sinónimos ("admin", "manager") para "gestor" de propósito: as
 * `firestore.rules` comparam o valor literal (`role() == 'gestor'`). Aceitar um
 * sinónimo aqui deixaria a conta entrar no painel e ver todas as escritas
 * recusadas pelo servidor — um estado pior do que recusar a entrada com uma
 * explicação. Só se apara o espaçamento e a caixa das letras.
 */
function readRole(raw: any): string {
  return String(raw ?? "").toLowerCase().trim();
}

/** Variantes que as pessoas escrevem à mão quando querem dizer "gestor". */
const SINONIMOS_DE_GESTOR = ["admin", "administrador", "manager", "gestora"];

export function AuthProvider({ children }: { children: React.ReactNode }) {
  // Arranque otimista: se houve uma sessão de gestor validada neste navegador,
  // o painel abre já desenhado enquanto o Firebase confirma em segundo plano.
  const [state, setState] = useState<AuthState>(() => {
    const cached = readCachedSession();
    return cached ? { status: "authorized", user: cached } : { status: "loading" };
  });

  useEffect(() => {
    let unsubProfile: (() => void) | null = null;

    const unsubAuth = onAuthStateChanged(auth, (fbUser: FirebaseUser | null) => {
      unsubProfile?.();
      unsubProfile = null;

      if (!fbUser) {
        // A confirmação chegou e não há sessão: a cache estava errada (sessão
        // expirada, ou terminada noutro separador). Deita-se fora.
        writeCachedSession(null);
        setState({ status: "signed_out" });
        return;
      }

      const isBootstrapAdmin = fbUser.email?.toLowerCase().trim() === BOOTSTRAP_ADMIN_EMAIL;

      // Escuta em tempo real: se o gestor for despromovido enquanto tem o
      // painel aberto, a sessão perde o acesso na mesma sessão de navegador.
      unsubProfile = onSnapshot(
        doc(db, "users", fbUser.uid),
        (snap) => {
          const data = snap.exists() ? (snap.data() as any) : null;
          const tipo = readRole(data?.tipo ?? data?.role ?? data?.userType ?? data?.perfil);
          const status = data?.status ?? "ativo";

          const autorizado = tipo === "gestor" || isBootstrapAdmin;

          if (!autorizado) {
            writeCachedSession(null);
            setState({
              status: "forbidden",
              email: fbUser.email,
              tipo: SINONIMOS_DE_GESTOR.includes(tipo)
                ? `${tipo} (as regras do Firestore só reconhecem o valor exato "gestor")`
                : tipo || "sem perfil",
            });
            return;
          }

          if (status === "inativo") {
            writeCachedSession(null);
            setState({ status: "forbidden", email: fbUser.email, tipo: "conta inativa" });
            return;
          }

          const session: AdminSession = {
            uid: fbUser.uid,
            email: fbUser.email,
            nome: data?.nome || fbUser.displayName || fbUser.email?.split("@")[0] || "Gestor",
            tipo: "gestor",
          };

          writeCachedSession(session);
          setState({ status: "authorized", user: session });
        },
        (err) => {
          console.warn("[auth] falha ao ler perfil:", err);
          // Sem conseguir ler o perfil não se infere privilégio: dar "gestor"
          // aqui mostraria painéis cujas consultas seriam todas recusadas. Só o
          // e-mail de arranque passa, porque as regras o reconhecem sempre.
          if (isBootstrapAdmin) {
            const session: AdminSession = {
              uid: fbUser.uid,
              email: fbUser.email,
              nome: "Administrador Geral",
              tipo: "gestor",
            };
            writeCachedSession(session);
            setState({ status: "authorized", user: session });
          } else {
            writeCachedSession(null);
            setState({ status: "forbidden", email: fbUser.email, tipo: "perfil ilegível" });
          }
        }
      );
    });

    return () => {
      unsubAuth();
      unsubProfile?.();
    };
  }, []);

  const value = useMemo<AuthContextValue>(
    () => ({
      state,
      async login(email, password) {
        setState({ status: "loading" });
        try {
          await signInWithEmailAndPassword(auth, email.trim(), password);
        } catch (error) {
          setState({ status: "signed_out" });
          throw new Error(describeAuthError(error));
        }
      },
      async logout() {
        writeCachedSession(null);
        await signOut(auth);
        setState({ status: "signed_out" });
      },
      async resetPassword(email) {
        try {
          await sendPasswordResetEmail(auth, email.trim());
        } catch (error) {
          throw new Error(describeAuthError(error));
        }
      },
    }),
    [state]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  return useContext(AuthContext);
}

/** Sessão do gestor autenticado. Só usar dentro de rotas já protegidas. */
export function useAdminUser(): AdminSession {
  const { state } = useAuth();
  if (state.status !== "authorized") {
    throw new Error("useAdminUser fora de uma rota autenticada");
  }
  return state.user;
}

/** Traduz os códigos de erro do Firebase Auth para português acionável. */
export function describeAuthError(error: any): string {
  switch (error?.code) {
    case "auth/invalid-credential":
    case "auth/wrong-password":
    case "auth/user-not-found":
      return "E-mail ou senha incorretos.";
    case "auth/invalid-email":
      return "O endereço de e-mail não é válido.";
    case "auth/user-disabled":
      return "Esta conta foi desativada no Firebase Authentication.";
    case "auth/too-many-requests":
      return "Demasiadas tentativas seguidas. Aguarda alguns minutos.";
    case "auth/network-request-failed":
      return "Sem ligação à internet. Verifica a rede e tenta novamente.";
    case "auth/email-already-in-use":
      return (
        "Já existe uma conta com este e-mail. Se não aparecer na lista de " +
        'utilizadores, usa "Associar conta existente" para lhe criar o perfil.'
      );
    case "auth/weak-password":
      return "A senha é demasiado fraca. Usa pelo menos 6 caracteres.";
    case "auth/operation-not-allowed":
      return "O acesso por e-mail/senha não está ativo no Firebase Authentication.";
    default:
      return error?.message || "Ocorreu um erro inesperado.";
  }
}
