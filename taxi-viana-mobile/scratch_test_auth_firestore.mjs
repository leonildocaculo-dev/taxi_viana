import { initializeApp } from "firebase/app";
import { getFirestore, collection, getDocs } from "firebase/firestore";
import { getAuth, signInWithEmailAndPassword } from "firebase/auth";

const firebaseConfig = {
  apiKey: "AIzaSyBM1OZXOPwAwafPgwdRR-TlFLn2liNM-LY",
  authDomain: "taxi-viana-e585e.firebaseapp.com",
  databaseURL: "https://taxi-viana-e585e-default-rtdb.firebaseio.com",
  projectId: "taxi-viana-e585e",
  storageBucket: "taxi-viana-e585e.firebasestorage.app",
  messagingSenderId: "422594236682",
  appId: "1:422594236682:web:92f5d0d4728cbfd53d6af3"
};

const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getFirestore(app);

async function testAuthenticatedFetch() {
  console.log("--- FAZENDO LOGIN COMO ADMIN ---");
  try {
    const cred = await signInWithEmailAndPassword(auth, "admin@taxiviana.com", "AdminViana2026!");
    console.log("LOGIN SUCESSO! UID:", cred.user.uid);

    console.log("--- TESTANDO LEITURA DA COLECÇÃO 'users' ---");
    const usersSnap = await getDocs(collection(db, "users"));
    console.log("USERS Count:", usersSnap.docs.length);
    usersSnap.docs.forEach(d => console.log("User doc:", d.id, d.data().email, d.data().tipo, d.data().status));

    console.log("--- TESTANDO LEITURA DA COLECÇÃO 'vehicles' ---");
    const vehiclesSnap = await getDocs(collection(db, "vehicles"));
    console.log("VEHICLES Count:", vehiclesSnap.docs.length);
    vehiclesSnap.docs.forEach(d => console.log("Vehicle doc:", d.id, d.data()));

    console.log("--- TESTANDO LEITURA DA COLECÇÃO 'fixed_routes' ---");
    const routesSnap = await getDocs(collection(db, "fixed_routes"));
    console.log("ROUTES Count:", routesSnap.docs.length);
    routesSnap.docs.forEach(d => console.log("Route doc:", d.id, d.data()));

    console.log("--- TESTANDO LEITURA DA COLECÇÃO 'ocorrencias' ---");
    const ocorrenciasSnap = await getDocs(collection(db, "ocorrencias"));
    console.log("OCORRENCIAS Count:", ocorrenciasSnap.docs.length);

    console.log("--- TESTANDO LEITURA DA COLECÇÃO 'emergencies' ---");
    const emergenciesSnap = await getDocs(collection(db, "emergencies"));
    console.log("EMERGENCIES Count:", emergenciesSnap.docs.length);

  } catch (e) {
    console.error("ERRO NO TESTE:", e);
  }
}

testAuthenticatedFetch();
