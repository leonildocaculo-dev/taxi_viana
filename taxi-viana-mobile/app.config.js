// Configuração dinâmica do Expo.
// Mantém app.json como base estática e injeta a partir do ambiente apenas os
// valores que não podem ficar num ficheiro versionado.
//
// NOTA: a app deixou de usar mapas nativos e login Google, por isso já não são
// necessárias chaves do Google Maps SDK nem Client IDs de OAuth.
// Documentação: https://docs.expo.dev/workflow/configuration/
const appJson = require("./app.json");

const EAS_PROJECT_ID = process.env.EAS_PROJECT_ID || "";

/**
 * Configuração do Firebase embebida no build.
 *
 * Estes valores NÃO são segredos: a chave `apiKey` do Firebase Web é um
 * identificador público do projeto (documentado pela Google). Quem protege os
 * dados são as regras do Firestore (`firestore.rules`, com suite de testes em
 * `npm run test:rules`) e a autenticação por e-mail/senha.
 *
 * Ficam aqui para que um APK compilado no EAS se ligue SEMPRE ao projeto certo,
 * mesmo sem variáveis de ambiente registadas na nuvem — o `.env` está no
 * `.gitignore` e não é enviado para o EAS Build.
 *
 * As variáveis de ambiente continuam a ter prioridade, para poderes apontar
 * para outro projeto (staging, testes) sem tocar no código.
 */
const FIREBASE_FALLBACK = {
  apiKey: "AIzaSyACSCwYrV7fhSJd-TJ6Np_8C3eQK2nHfaU",
  authDomain: "taxi-viana-v3-novo.firebaseapp.com",
  projectId: "taxi-viana-v3-novo",
  storageBucket: "taxi-viana-v3-novo.firebasestorage.app",
  messagingSenderId: "882034355918",
  appId: "1:882034355918:web:fabaa83b3d8b92ae80aa9f",
};

const firebase = {
  apiKey: process.env.EXPO_PUBLIC_FIREBASE_API_KEY || FIREBASE_FALLBACK.apiKey,
  authDomain: process.env.EXPO_PUBLIC_FIREBASE_AUTH_DOMAIN || FIREBASE_FALLBACK.authDomain,
  projectId: process.env.EXPO_PUBLIC_FIREBASE_PROJECT_ID || FIREBASE_FALLBACK.projectId,
  storageBucket:
    process.env.EXPO_PUBLIC_FIREBASE_STORAGE_BUCKET || FIREBASE_FALLBACK.storageBucket,
  messagingSenderId:
    process.env.EXPO_PUBLIC_FIREBASE_MESSAGING_SENDER_ID || FIREBASE_FALLBACK.messagingSenderId,
  appId: process.env.EXPO_PUBLIC_FIREBASE_APP_ID || FIREBASE_FALLBACK.appId,
};

module.exports = ({ config }) => {
  const base = { ...appJson.expo, ...config };

  const extra = {
    ...(base.extra || {}),
    firebase,
    ...(EAS_PROJECT_ID ? { eas: { projectId: EAS_PROJECT_ID } } : {}),
  };

  return {
    ...base,
    extra,
  };
};
