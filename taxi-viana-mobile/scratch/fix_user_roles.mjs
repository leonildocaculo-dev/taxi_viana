import { initializeApp } from "firebase/app";
import { getFirestore, collection, getDocs, doc, setDoc, updateDoc } from "firebase/firestore";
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

async function inspectAndFixUsers() {
  try {
    const cred = await signInWithEmailAndPassword(auth, "admin@taxiviana.com", "AdminViana2026!");
    console.log("Logged in as Admin. UID:", cred.user.uid);

    // Call setDoc WITHOUT merge option so it triggers 'create' rule
    console.log("Creating Admin doc via setDoc (create)...");
    await setDoc(doc(db, "users", cred.user.uid), {
      uid: cred.user.uid,
      nome: "Administrador Geral",
      email: "admin@taxiviana.com",
      tipo: "gestor",
      status: "ativo",
      updatedAt: new Date().toISOString()
    });
    console.log("✅ Admin doc created successfully!");

    const snapshot = await getDocs(collection(db, "users"));
    console.log(`\n--- ENCONTRADOS ${snapshot.docs.length} UTILIZADORES NO FIRESTORE ---`);

    for (const docSnap of snapshot.docs) {
      const d = docSnap.data();
      console.log(`UID: ${docSnap.id} | Email: ${d.email} | Nome: ${d.nome} | Tipo Atual: ${d.tipo || d.role} | Status: ${d.status}`);
      
      let newTipo = d.tipo || d.role;
      if (d.email?.includes("motorista") || d.nome?.toLowerCase().includes("motorista")) {
        newTipo = "motorista";
      } else if (d.email?.includes("cobrador") || d.nome?.toLowerCase().includes("cobrador")) {
        newTipo = "cobrador";
      } else if (d.email?.includes("admin") || d.email === "admin@taxiviana.com") {
        newTipo = "gestor";
      }

      if (newTipo && newTipo !== d.tipo) {
        console.log(`  -> Corrigindo tipo do utilizador ${d.email} para: ${newTipo}`);
        await updateDoc(doc(db, "users", docSnap.id), {
          tipo: newTipo,
          status: d.status || "ativo"
        });
      }
    }

  } catch (err) {
    console.error("Erro ao inspecionar/corrigir utilizadores:", err);
  }
}

inspectAndFixUsers();
