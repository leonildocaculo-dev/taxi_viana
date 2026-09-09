import { initializeApp, getApp, getApps, deleteApp, type FirebaseApp } from "firebase/app";
import { getAuth } from "firebase/auth";
import { getFirestore } from "firebase/firestore";

/**
 * Configuração do Firebase.
 *
 * Aponta para o MESMO projeto da app móvel (`taxi-viana-v3-novo`), por isso o
 * painel lê e escreve exatamente os mesmos dados. As variáveis de ambiente têm
 * prioridade (permitem apontar para staging sem tocar no código) e os valores
 * de reserva garantem que um build colocado no htdocs funciona sem `.env`.
 *
 * Nota de segurança: a `apiKey` do Firebase Web é um identificador público, não
 * um segredo. Quem protege os dados são as `firestore.rules` do projeto móvel,
 * que só concedem escrita total ao perfil `gestor`.
 */
const FALLBACK = {
  apiKey: "AIzaSyACSCwYrV7fhSJd-TJ6Np_8C3eQK2nHfaU",
  authDomain: "taxi-viana-v3-novo.firebaseapp.com",
  projectId: "taxi-viana-v3-novo",
  storageBucket: "taxi-viana-v3-novo.firebasestorage.app",
  messagingSenderId: "882034355918",
  appId: "1:882034355918:web:fabaa83b3d8b92ae80aa9f",
};

const env = import.meta.env;

export const firebaseConfig = {
  apiKey: env.VITE_FIREBASE_API_KEY || FALLBACK.apiKey,
  authDomain: env.VITE_FIREBASE_AUTH_DOMAIN || FALLBACK.authDomain,
  projectId: env.VITE_FIREBASE_PROJECT_ID || FALLBACK.projectId,
  storageBucket: env.VITE_FIREBASE_STORAGE_BUCKET || FALLBACK.storageBucket,
  messagingSenderId: env.VITE_FIREBASE_MESSAGING_SENDER_ID || FALLBACK.messagingSenderId,
  appId: env.VITE_FIREBASE_APP_ID || FALLBACK.appId,
};

const app = getApps().length ? getApp() : initializeApp(firebaseConfig);

export const auth = getAuth(app);
export const db = getFirestore(app);

const SECONDARY_APP_NAME = "taxi-viana-admin-secondary";

/**
 * Executa uma operação numa instância Firebase SECUNDÁRIA e isolada.
 *
 * Porquê: `createUserWithEmailAndPassword` autentica automaticamente a conta
 * acabada de criar. Feito na instância principal, o gestor era imediatamente
 * expulso da sua própria sessão e substituído pelo novo utilizador. A app móvel
 * resolve isto da mesma forma (`services/admin_user.service.ts`).
 */
export async function withSecondaryApp<T>(
  fn: (secondaryApp: FirebaseApp) => Promise<T>
): Promise<T> {
  const secondary = getApps().some((a) => a.name === SECONDARY_APP_NAME)
    ? getApp(SECONDARY_APP_NAME)
    : initializeApp(firebaseConfig, SECONDARY_APP_NAME);

  try {
    return await fn(secondary);
  } finally {
    try {
      await deleteApp(secondary);
    } catch {
      // Ignorado: a instância secundária pode já ter sido destruída.
    }
  }
}
