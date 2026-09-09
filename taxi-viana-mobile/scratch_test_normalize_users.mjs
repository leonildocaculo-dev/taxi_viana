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

async function testFetchAllUsersNormalized() {
  try {
    await signInWithEmailAndPassword(auth, "admin@taxiviana.com", "AdminViana2026!");
    const snapshot = await getDocs(collection(db, "users"));
    console.log("TOTAL UTILIZADORES NO FIRESTORE:", snapshot.docs.length);

    const normalized = snapshot.docs.map((docSnap) => {
      const d = docSnap.data();
      const rawName = d.nome || (d.firstName ? `${d.firstName} ${d.lastName || ""}`.trim() : null);
      const calculatedStatus = d.status || (d.isActive === false ? "inativo" : "ativo");
      const calculatedTipo = d.tipo || d.role || "passageiro";

      return {
        uid: docSnap.id,
        nome: rawName || d.email || "Utilizador",
        email: d.email || null,
        telefone: d.telefone || d.phoneNumber || "",
        tipo: calculatedTipo,
        status: calculatedStatus,
      };
    });

    normalized.forEach((u, i) => {
      console.log(`[${i+1}] UID: ${u.uid} | Nome: ${u.nome} | Email: ${u.email} | Perfil: ${u.tipo} | Status: ${u.status}`);
    });
  } catch (err) {
    console.error("Erro no teste de normalização:", err);
  }
}

testFetchAllUsersNormalized();
