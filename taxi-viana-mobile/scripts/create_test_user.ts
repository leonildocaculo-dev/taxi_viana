import { initializeApp } from "firebase/app";
import { getAuth, createUserWithEmailAndPassword, signOut } from "firebase/auth";
import { getFirestore, doc, setDoc } from "firebase/firestore";

// Credenciais oficiais do projeto
const firebaseConfig = {
  apiKey: "AIzaSyBM1OZXOPwAwafPgwdRR-TlFLn2liNM-LY",
  authDomain: "taxi-viana-e585e.firebaseapp.com",
  projectId: "taxi-viana-e585e",
  storageBucket: "taxi-viana-e585e.firebasestorage.app",
  messagingSenderId: "422594236682",
  appId: "1:422594236682:web:92f5d0d4728cbfd53d6af3",
};

const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getFirestore(app);

async function createTestUser(email: string, pass: string, nome: string, tipo: string) {
  console.log(`🚀 Criando utilizador: ${nome} (${tipo})...`);
  
  try {
    // 1. Criar no Firebase Auth
    const userCredential = await createUserWithEmailAndPassword(auth, email, pass);
    const user = userCredential.user;
    console.log(`✅ Sucesso no Auth! UID: ${user.uid}`);

    // 2. Criar no Firestore (Aproveitando que o script está logado agora)
    await setDoc(doc(db, "users", user.uid), {
      uid: user.uid,
      nome: nome,
      email: email,
      tipo: tipo,
      status: "ativo",
      createdAt: new Date().toISOString()
    });
    
    console.log(`✅ Sucesso no Firestore! Perfil configurado como ${tipo}.`);
    
    // 3. Deslogar script
    await signOut(auth);
    console.log("\n-------------------------------------------");
    console.log("DADOS PARA TESTE NO APP:");
    console.log(`EMAIL: ${email}`);
    console.log(`SENHA: ${pass}`);
    console.log(`CARGO: ${tipo.toUpperCase()}`);
    console.log("-------------------------------------------\n");

  } catch (error: any) {
    if (error.code === "auth/email-already-in-use") {
      console.log(`⚠️ O email ${email} já está em uso no Auth.`);
      console.log("DICA: Tenta fazer login com ele no App ou apaga o utilizador no Console do Firebase.");
    } else {
      console.error("❌ Erro ao criar utilizador:", error.message);
    }
  }
}

// Criar utilizadores de teste
async function run() {
  await createTestUser("motorista@teste.com", "viana123", "Motorista de Teste", "motorista");
  await createTestUser("cobrador@teste.com", "viana123", "Cobrador de Teste", "cobrador");
  await createTestUser("passageiro@teste.com", "viana123", "Passageiro de Teste", "passageiro");
  process.exit(0);
}

run();
