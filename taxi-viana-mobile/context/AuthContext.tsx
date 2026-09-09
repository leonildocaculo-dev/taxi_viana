import React, { createContext, useContext, useEffect, useState } from "react";
import {
  signInWithEmailAndPassword,
  sendPasswordResetEmail,
  signOut,
  onAuthStateChanged,
} from "firebase/auth";
import { doc, setDoc, serverTimestamp, onSnapshot, DocumentSnapshot } from "firebase/firestore";
import { router } from "expo-router";
import { Alert } from "react-native";
import { auth, db } from "../services/firebase";
import { LEGACY_FIRESTORE_USERS } from "../services/firestore";
import { estaEmAutoRegisto } from "../services/registration_guard";

interface AppUser {
  uid: string;
  email: string | null;
  tipo: "motorista" | "cobrador" | "passageiro" | "gestor";
  nome?: string;
  telefone?: string;
  veiculoId?: string;
  photoURL?: string | null;
}

interface AuthContextData {
  user: AppUser | null;
  loading: boolean;
  login: (email: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
  resetPassword: (email: string) => Promise<void>;
}

const AuthContext = createContext<AuthContextData>({} as AuthContextData);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<AppUser | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let unsubsDoc: (() => void) | null = null;

    const unsubscribeAuth = onAuthStateChanged(auth, (firebaseUser) => {
      if (unsubsDoc) {
        unsubsDoc();
        unsubsDoc = null;
      }

      if (!firebaseUser) {
        setUser(null);
        setLoading(false);
        return;
      }

      console.log("Sessão detetada para o UID:", firebaseUser.uid);
      const isAdminEmail = firebaseUser.email?.toLowerCase() === "admin@taxiviana.com";

      // Procurar se é utilizador conhecido no LEGACY_FIRESTORE_USERS para fallback mais preciso
      const legacyMatch = LEGACY_FIRESTORE_USERS.find(
        (u) => u.uid === firebaseUser.uid || (u.email && u.email.toLowerCase() === firebaseUser.email?.toLowerCase())
      );

      // Subscrever em TEMPO REAL (onSnapshot) às alterações do documento do utilizador no Firestore
      unsubsDoc = onSnapshot(
        doc(db, "users", firebaseUser.uid),
        async (snapshot: DocumentSnapshot) => {
          try {
            // O Firestore entrega primeiro uma versão LOCAL da escrita (latency
            // compensation) e só depois a confirmada pelo servidor. Reagir à
            // versão local aqui — terminando a sessão de uma conta pendente —
            // desligava o cliente Firestore e DESCARTAVA a escrita que ainda ia
            // a caminho: a conta ficava no Authentication sem perfil no
            // Firestore. Só agimos sobre estado já confirmado pelo servidor.
            if (snapshot.metadata.hasPendingWrites) {
              return;
            }

            // Durante o auto-registo é o próprio ecrã de registo que conduz o
            // fluxo (escreve o perfil, confirma e termina a sessão). Não
            // interferimos para não haver dois avisos e duas navegações.
            if (estaEmAutoRegisto()) {
              return;
            }

            let profileData: any = snapshot.exists() ? snapshot.data() : null;

            // Se o perfil ainda não existir no Firestore
            if (!profileData) {
              console.log("Ficheiro de utilizador não encontrado no Firestore para o UID:", firebaseUser.uid);
              const fallbackTipo = isAdminEmail
                ? "gestor"
                : legacyMatch?.tipo || "passageiro";

              // Uma conta de tripulação sem perfil volta a passar pela validação
              // do Gestor, em vez de ser reposta como ativa.
              //
              // Duas razões: as regras do Firestore só deixam alguém criar o seu
              // próprio perfil de motorista ou cobrador com
              // `status: pendente_aprovacao` — repor "ativo" seria recusado pelo
              // servidor e a reparação falhava em silêncio. E, sobretudo, é o
              // comportamento certo: um perfil que desapareceu levou consigo a
              // ligação à viatura e à tripulação, e isso tem de ser reconstruído
              // por quem gere a frota.
              const fallbackStatus =
                isAdminEmail || fallbackTipo === "passageiro" ? "ativo" : "pendente_aprovacao";

              profileData = {
                uid: firebaseUser.uid,
                nome:
                  isAdminEmail
                    ? "Administrador Geral"
                    : legacyMatch?.nome ||
                      firebaseUser.displayName ||
                      firebaseUser.email?.split("@")[0] ||
                      "Utilizador",
                email: firebaseUser.email,
                photoURL: firebaseUser.photoURL || null,
                tipo: fallbackTipo,
                status: fallbackStatus,
                provider: firebaseUser.providerData?.[0]?.providerId || "email",
                createdAt: serverTimestamp(),
                updatedAt: serverTimestamp(),
              };

              // AUTO-REPARAÇÃO: o perfil é sempre gravado, não apenas para o
              // admin ou contas legadas.
              //
              // Uma conta que exista no Authentication sem documento em `users`
              // é invisível para a gestão — não aparece na lista nem na
              // validação de contas — mas continua a conseguir entrar. Ao
              // gravar o perfil aqui, qualquer conta órfã (por exemplo, criada
              // antes desta correção) volta a aparecer no sistema no primeiro
              // login, e o Gestor pode ajustar-lhe o papel.
              try {
                await setDoc(doc(db, "users", firebaseUser.uid), profileData, { merge: true });
                console.log("Perfil em falta recriado para o UID:", firebaseUser.uid);
              } catch (writeErr) {
                console.warn("Aviso ao inicializar perfil no Firestore:", writeErr);
              }
            }

            // Forçar Admin como gestor ativo se for o email de gestor
            if (isAdminEmail && profileData.tipo !== "gestor") {
              profileData.tipo = "gestor";
              profileData.status = "ativo";
              try {
                await setDoc(doc(db, "users", firebaseUser.uid), { tipo: "gestor", status: "ativo" }, { merge: true });
              } catch (e) {
                console.warn("Aviso ao atualizar perfil admin:", e);
              }
            }

            // Verificação de Status da Conta
            const status = profileData?.status || "ativo";
            if (status === "pendente_aprovacao") {
              Alert.alert(
                "Conta Pendente de Aprovação",
                `A tua conta de ${profileData?.tipo || "utilizador"} foi registada com sucesso e aguarda validação pelo Gestor.`
              );
              await signOut(auth);
              setUser(null);
              setLoading(false);
              return;
            }

            if (status === "inativo") {
              Alert.alert("Acesso Suspenso", "A tua conta está inativa no sistema. Contacta a gestão.");
              await signOut(auth);
              setUser(null);
              setLoading(false);
              return;
            }

            // Normalização flexível de papel a partir do documento do utilizador.
            // A lista LEGACY só entra quando o documento ainda não existe (é a
            // semente de contas antigas, tratada acima); nunca sobrepõe o que
            // está gravado no Firestore, que é a fonte de verdade partilhada
            // com as regras de segurança.
            let rawTipo =
              profileData?.tipo ||
              profileData?.role ||
              profileData?.userType ||
              profileData?.tipo_usuario ||
              profileData?.perfil ||
              (isAdminEmail ? "gestor" : "passageiro");

            let tipo = String(rawTipo).toLowerCase().trim();
            if (tipo === "taxista" || tipo === "driver") tipo = "motorista";
            if (tipo === "admin" || tipo === "manager") tipo = "gestor";
            if (tipo === "collector") tipo = "cobrador";

            const validRoles = ["motorista", "cobrador", "passageiro", "gestor"];
            if (!validRoles.includes(tipo)) {
              tipo = "passageiro";
            }

            console.log("Utilizador sincronizado em TEMPO REAL! Tipo:", tipo, "| UID:", firebaseUser.uid);
            setUser({
              uid: firebaseUser.uid,
              email: firebaseUser.email,
              tipo: tipo as "motorista" | "cobrador" | "passageiro" | "gestor",
              nome: profileData?.nome || legacyMatch?.nome || firebaseUser.displayName || firebaseUser.email?.split("@")[0],
              telefone: profileData?.telefone || legacyMatch?.telefone,
              veiculoId: profileData?.veiculoId,
              photoURL: profileData?.photoURL || firebaseUser.photoURL,
            });
          } catch (err) {
            console.error("Erro no listener de perfil do utilizador:", err);
          } finally {
            setLoading(false);
          }
        },
        (error: any) => {
          console.warn("Aviso ao escutar documento de utilizador no Firestore:", error);

          // Se não conseguimos ler o perfil, NÃO inferimos um papel privilegiado:
          // dar "gestor" ou "motorista" aqui só mostraria painéis cujas consultas
          // seriam todas negadas pelas regras do Firestore. O papel real vive
          // sempre no documento users/{uid}.
          setUser({
            uid: firebaseUser.uid,
            email: firebaseUser.email,
            tipo: isAdminEmail ? "gestor" : "passageiro",
            nome:
              firebaseUser.displayName ||
              firebaseUser.email?.split("@")[0] ||
              "Utilizador",
          });
          setLoading(false);
        }
      );
    });

    return () => {
      unsubscribeAuth();
      if (unsubsDoc) unsubsDoc();
    };
  }, []);

  async function login(email: string, password: string) {
    setLoading(true);
    try {
      await signInWithEmailAndPassword(auth, email.trim(), password);
    } catch (error) {
      setLoading(false);
      throw error;
    }
  }

  async function logout() {
    try {
      await signOut(auth);
      setUser(null);
      console.log("Utilizador deslogado com sucesso.");
      router.replace("/login" as any);
    } catch (error) {
      console.error("Erro ao fazer logout:", error);
      setUser(null);
      router.replace("/login" as any);
    }
  }

  async function resetPassword(email: string) {
    await sendPasswordResetEmail(auth, email.trim());
  }

  return (
    <AuthContext.Provider value={{ user, loading, login, logout, resetPassword }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  return useContext(AuthContext);
}
