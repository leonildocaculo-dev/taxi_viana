import { initializeApp } from "firebase/app";
import { getFirestore, doc, setDoc, collection, getDocs } from "firebase/firestore";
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

async function seedAdminDocAndTestFetch() {
  try {
    console.log("--- LOGGING IN AS ADMIN ---");
    const cred = await signInWithEmailAndPassword(auth, "admin@taxiviana.com", "AdminViana2026!");
    console.log("LOGGED IN! UID:", cred.user.uid);

    console.log("--- CREATING GESTOR DOC IN FIRESTORE FOR ADMIN ---");
    await setDoc(doc(db, "users", cred.user.uid), {
      uid: cred.user.uid,
      nome: "Administrador Geral",
      email: "admin@taxiviana.com",
      tipo: "gestor",
      status: "ativo",
      updatedAt: new Date().toISOString(),
    }, { merge: true });
    console.log("ADMIN DOC CREATED SUCESSFULLY!");

    console.log("--- FETCHING ALL USERS IN FIRESTORE ---");
    const usersSnap = await getDocs(collection(db, "users"));
    console.log("TOTAL USERS IN FIRESTORE:", usersSnap.docs.length);

    usersSnap.docs.forEach((docSnap, i) => {
      const d = docSnap.data();
      const rawName = d.nome || (d.firstName ? `${d.firstName} ${d.lastName || ""}`.trim() : null);
      console.log(`[${i+1}] ID: ${docSnap.id} | Name: ${rawName || d.email || "Sem Nome"} | Email: ${d.email} | Role: ${d.tipo || d.role || "passageiro"}`);
    });

  } catch (err) {
    console.error("ERRO NO SEED:", err);
  }
}

seedAdminDocAndTestFetch();
