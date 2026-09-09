import { initializeApp } from "firebase/app";
import { getAuth, createUserWithEmailAndPassword, signInWithEmailAndPassword } from "firebase/auth";
import { getFirestore, doc, setDoc, serverTimestamp } from "firebase/firestore";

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

const STANDARD_PASSWORD = "VianaTaxi2026!";

const USERS_TO_CREATE = [
  { email: "motorista1@taxiviana.com", password: STANDARD_PASSWORD, nome: "António Manuel", tipo: "motorista", telefone: "+244 923 000 002", veiculoId: "veh_01" },
  { email: "motorista2@taxiviana.com", password: STANDARD_PASSWORD, nome: "Carlos Alberto", tipo: "motorista", telefone: "+244 923 000 003", veiculoId: "veh_02" },
  { email: "cobrador1@taxiviana.com", password: STANDARD_PASSWORD, nome: "João Pedro", tipo: "cobrador", telefone: "+244 923 000 004", veiculoId: "veh_01" },
  { email: "cobrador2@taxiviana.com", password: STANDARD_PASSWORD, nome: "Miguel Ângelo", tipo: "cobrador", telefone: "+244 923 000 005", veiculoId: "veh_02" },
  { email: "passageiro1@taxiviana.com", password: STANDARD_PASSWORD, nome: "Mateus Francisco", tipo: "passageiro", telefone: "+244 923 000 006" },
  { email: "passageiro2@taxiviana.com", password: STANDARD_PASSWORD, nome: "Ana Paula Silva", tipo: "passageiro", telefone: "+244 923 000 007" },
];

async function createAuthAccounts() {
  console.log("🔐 Criando contas oficiais no Firebase Authentication...");

  for (const u of USERS_TO_CREATE) {
    try {
      const userCred = await createUserWithEmailAndPassword(auth, u.email, u.password);
      const uid = userCred.user.uid;
      console.log(`✅ Conta criada com sucesso no Auth: ${u.email} (UID: ${uid})`);

      // Criar documento no Firestore com UID real do Auth
      await setDoc(doc(db, "users", uid), {
        uid,
        nome: u.nome,
        email: u.email,
        tipo: u.tipo,
        telefone: u.telefone,
        veiculoId: u.veiculoId || null,
        status: "ativo",
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      }, { merge: true });

    } catch (err) {
      if (err.code === "auth/email-already-in-use") {
        console.log(`ℹ️ Conta ${u.email} já existe no Firebase Auth. A fazer login para alinhar...`);
        try {
          const userCred = await signInWithEmailAndPassword(auth, u.email, u.password);
          const uid = userCred.user.uid;
          await setDoc(doc(db, "users", uid), {
            uid,
            nome: u.nome,
            email: u.email,
            tipo: u.tipo,
            telefone: u.telefone,
            veiculoId: u.veiculoId || null,
            status: "ativo",
            updatedAt: serverTimestamp(),
          }, { merge: true });
          console.log(`✅ Documento no Firestore sincronizado com UID real (${uid}) para ${u.email}`);
        } catch (authErr) {
          console.warn(`⚠️ Não foi possível fazer login com ${u.email}:`, authErr.message);
        }
      } else {
        console.error(`❌ Erro ao criar ${u.email}:`, err.message);
      }
    }
  }

  console.log("\n🎉 TODAS AS CONTAS E CREDENCIAIS FORAM CONFIGURADAS NO FIREBASE AUTHENTICATION!");
}

createAuthAccounts();
