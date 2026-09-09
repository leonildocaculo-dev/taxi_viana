import { FirebaseApp } from "firebase/app";
// @ts-ignore - getReactNativePersistence é exportado em tempo de execução no React Native pelo firebase/auth
import { initializeAuth, getAuth, getReactNativePersistence } from "firebase/auth";
import AsyncStorage from "@react-native-async-storage/async-storage";

/**
 * Inicializa o Firebase Auth com persistência em AsyncStorage.
 *
 * Sem persistência, a sessão vive apenas em memória e o utilizador teria de
 * iniciar sessão sempre que fechasse a aplicação. O Metro resolve
 * `@firebase/auth` para o build React Native (condição "react-native" no mapa
 * de exports do pacote), que é o único que exporta `getReactNativePersistence`.
 */
export const getAppAuth = (app: FirebaseApp) => {
  if (typeof getReactNativePersistence !== "function") {
    // Se isto acontecer, o bundler resolveu o build errado do firebase/auth e a
    // sessão NÃO fica guardada entre arranques — é um erro de configuração do
    // projeto, não uma condição normal de execução.
    console.error(
      "[Auth] getReactNativePersistence indisponível: a sessão não será guardada entre arranques. " +
        "Verifica a resolução do pacote firebase/auth no Metro."
    );
    return getAuth(app);
  }

  try {
    return initializeAuth(app, {
      persistence: getReactNativePersistence(AsyncStorage),
    });
  } catch (error: any) {
    // `initializeAuth` só pode ser chamado uma vez por app; em Fast Refresh a
    // segunda chamada falha e basta reutilizar a instância existente.
    if (
      error?.code === "auth/already-initialized" ||
      error?.message?.includes("already-initialized")
    ) {
      return getAuth(app);
    }

    console.error("[Auth] Falha ao inicializar a persistência de sessão:", error);
    return getAuth(app);
  }
};
