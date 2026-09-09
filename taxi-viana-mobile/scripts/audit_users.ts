import { initializeApp } from "firebase/app";
import { getFirestore, collection, getDocs } from "firebase/firestore";

const firebaseConfig = {
  apiKey: "AIzaSyBM1OZXOPwAwafPgwdRR-TlFLn2liNM-LY",
  authDomain: "taxi-viana-e585e.firebaseapp.com",
  projectId: "taxi-viana-e585e",
  storageBucket: "taxi-viana-e585e.firebasestorage.app",
  messagingSenderId: "422594236682",
  appId: "1:422594236682:web:92f5d0d4728cbfd53d6af3",
};

const app = initializeApp(firebaseConfig);
const db = getFirestore(app);

async function auditUsers() {
  console.log("🔍 Iniciando Auditoria de Utilizadores no Firestore...\n");
  
  try {
    const usersCol = collection(db, "users");
    const snapshot = await getDocs(usersCol);
    
    if (snapshot.empty) {
      console.log("⚠️ Nenhuma conta encontrada na coleção 'users'.");
      console.log("DICA: Se o Auth tem utilizadores mas o Firestore não, o login ficará preso.");
      return;
    }

    console.log(`✅ Encontrados ${snapshot.size} documentos na coleção 'users':\n`);
    
    const results = snapshot.docs.map(doc => {
      const data = doc.data();
      const id = doc.id;
      
      // Verificação de campos obrigatórios
      const issues = [];
      if (!data.tipo) issues.push("Falta campo 'tipo'");
      if (!data.nome) issues.push("Falta campo 'nome'");
      if (!data.email) issues.push("Falta campo 'email'");
      
      const isValidRole = ["motorista", "cobrador", "passageiro", "gestor", "taxista"].includes(data.tipo);
      if (data.tipo && !isValidRole) issues.push(`Tipo inválido: '${data.tipo}'`);

      return {
        ID: id,
        Nome: data.nome || "---",
        Email: data.email || "---",
        Tipo: data.tipo || "---",
        Status: issues.length === 0 ? "✅ OK" : `❌ ERRO: ${issues.join(", ")}`
      };
    });

    console.table(results);
    
    console.log("\n--- Resumo ---");
    const erros = results.filter(r => r.Status.includes("❌")).length;
    if (erros > 0) {
      console.log(`⚠️ Atenção: ${erros} utilizadores têm problemas de configuração e podem não conseguir fazer login.`);
    } else {
      console.log("🎉 Todos os utilizadores configurados corretamente no Firestore!");
    }

  } catch (error: any) {
    console.error("❌ Erro ao ler Firestore:", error.message);
    if (error.message.includes("permission")) {
      console.log("DICA: Verifica se as Security Rules do Firestore estão abertas para leitura.");
    }
  }
}

auditUsers();
