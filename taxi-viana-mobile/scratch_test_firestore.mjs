import { initializeApp } from "firebase/app";
import { getFirestore, collection, getDocs } from "firebase/firestore";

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
const db = getFirestore(app);

async function testFetch() {
  console.log("--- TESTANDO FIRESTORE UNAUTHENTICATED READS ---");
  try {
    const usersSnap = await getDocs(collection(db, "users"));
    console.log("USERS Count:", usersSnap.docs.length);
    usersSnap.docs.forEach(d => console.log("User:", d.id, d.data().email, d.data().tipo, d.data().status));
  } catch (e) {
    console.error("Erro em Users:", e.message);
  }

  try {
    const vehiclesSnap = await getDocs(collection(db, "vehicles"));
    console.log("VEHICLES Count:", vehiclesSnap.docs.length);
    vehiclesSnap.docs.forEach(d => console.log("Vehicle:", d.id, d.data()));
  } catch (e) {
    console.error("Erro em Vehicles:", e.message);
  }

  try {
    const routesSnap = await getDocs(collection(db, "fixed_routes"));
    console.log("ROUTES Count:", routesSnap.docs.length);
    routesSnap.docs.forEach(d => console.log("Route:", d.id, d.data()));
  } catch (e) {
    console.error("Erro em Fixed Routes:", e.message);
  }

  try {
    const ocorrenciasSnap = await getDocs(collection(db, "ocorrencias"));
    console.log("OCORRENCIAS Count:", ocorrenciasSnap.docs.length);
  } catch (e) {
    console.error("Erro em Ocorrencias:", e.message);
  }
}

testFetch();
