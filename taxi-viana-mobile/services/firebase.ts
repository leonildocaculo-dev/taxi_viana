import { getApp, getApps, initializeApp } from "firebase/app";
import { getFirestore } from "firebase/firestore";
import { firebaseConfig } from "./firebase.config";
import { getAppAuth } from "./auth_init";

// Initialize Firebase
const app = getApps().length ? getApp() : initializeApp(firebaseConfig);

// Inicialização de Auth segregada por plataforma (Web vs Native)
export const auth = getAppAuth(app);

export const db = getFirestore(app);
