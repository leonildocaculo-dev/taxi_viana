import Constants from "expo-constants";

// Configuração do Firebase, por ordem de prioridade:
//
//   1. Variáveis de ambiente (`.env` local ou variáveis do EAS Build) —
//      permitem apontar para outro projeto sem tocar no código.
//   2. `extra.firebase` do app.config.js — embebida no build.
//
// Porquê a segunda camada: o `.env` está no `.gitignore` e NÃO é enviado para o
// EAS Build. Antes existiam valores fixos aqui, mas de um projeto Firebase
// ANTIGO — um APK compilado sem variáveis ligava-se em silêncio à base de dados
// errada. Agora a reserva vive no app.config.js, junto do resto da configuração
// do build, e é sempre a do projeto atual.
//
// Nota de segurança: a `apiKey` do Firebase Web é um identificador público, não
// um segredo. Quem protege os dados são as regras do Firestore
// (`firestore.rules`, testadas com `npm run test:rules`) e a autenticação.

const extraFirebase = (Constants.expoConfig?.extra?.firebase || {}) as Record<string, string>;

const pick = (envValue: string | undefined, key: string) =>
  envValue || extraFirebase[key] || "";

export const firebaseConfig = {
  apiKey: pick(process.env.EXPO_PUBLIC_FIREBASE_API_KEY, "apiKey"),
  authDomain: pick(process.env.EXPO_PUBLIC_FIREBASE_AUTH_DOMAIN, "authDomain"),
  projectId: pick(process.env.EXPO_PUBLIC_FIREBASE_PROJECT_ID, "projectId"),
  storageBucket: pick(process.env.EXPO_PUBLIC_FIREBASE_STORAGE_BUCKET, "storageBucket"),
  messagingSenderId: pick(
    process.env.EXPO_PUBLIC_FIREBASE_MESSAGING_SENDER_ID,
    "messagingSenderId"
  ),
  appId: pick(process.env.EXPO_PUBLIC_FIREBASE_APP_ID, "appId"),
};

const REQUIRED_KEYS: (keyof typeof firebaseConfig)[] = [
  "apiKey",
  "authDomain",
  "projectId",
  "appId",
];

const ENV_VAR_BY_KEY: Record<string, string> = {
  apiKey: "EXPO_PUBLIC_FIREBASE_API_KEY",
  authDomain: "EXPO_PUBLIC_FIREBASE_AUTH_DOMAIN",
  projectId: "EXPO_PUBLIC_FIREBASE_PROJECT_ID",
  appId: "EXPO_PUBLIC_FIREBASE_APP_ID",
};

export const missingFirebaseConfigKeys = REQUIRED_KEYS.filter((key) => !firebaseConfig[key]);

export const isFirebaseConfigured = missingFirebaseConfigKeys.length === 0;

/** Variáveis de ambiente em falta, para o ecrã de diagnóstico. */
export const missingFirebaseEnvVars = missingFirebaseConfigKeys.map(
  (key) => ENV_VAR_BY_KEY[key] || key
);

if (!isFirebaseConfigured) {
  console.error(
    "[Firebase] Configuração incompleta. Em falta:",
    missingFirebaseEnvVars.join(", ")
  );
} else if (__DEV__) {
  console.log(`[Firebase] Ligado ao projeto: ${firebaseConfig.projectId}`);
}
