import { initializeApp } from "firebase/app";
import { getFirestore, doc, setDoc, updateDoc } from "firebase/firestore";
import { getAuth, signInWithEmailAndPassword } from "firebase/auth";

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

const MOTORISTA_UID = "LFfLyvEnW7RHQoyjWxbhi4qayEY2"; // UID do motorista@teste.com
const COBRADOR_UID = "gt0H0DH3OAWH2Hb4HBXtRSOuEBN2"; // UID do cobrador@teste.com

async function seedData() {
  console.log("🌱 Iniciando o plantio de dados (Seed)...");

  try {
    const auth = getAuth(app);
    console.log("- Autenticando para ganhar permissão de escrita...");
    await signInWithEmailAndPassword(auth, "motorista@teste.com", "viana123");
    console.log("✅ Autenticado!");
    // 1. Criar Rotas Reais de Viana
    console.log("- Criando Rotas...");
    const rota1 = {
      id: "rota_viana_estalagem",
      nome: "Viana Sede - Estalagem",
      paragens: ["Paragem da Regência", "Robalo", "Estalagem"],
      tarifa: 200,
    };
    const rota2 = {
      id: "rota_viana_vila",
      nome: "Viana - Vila de Viana",
      paragens: ["Ponte Amarela", "Vila de Viana", "Casa Branca"],
      tarifa: 150,
    };

    await setDoc(doc(db, "routes", rota1.id), rota1);
    await setDoc(doc(db, "routes", rota2.id), rota2);

    // 2. Criar Viaturas (Hiaces)
    console.log("- Criando Viaturas...");
    const v1 = {
      id: "vI001",
      matricula: "LD-45-22-AX",
      modelo: "Toyota Hiace (Quadradinho)",
      cor: "Branco e Azul",
      motoristaId: MOTORISTA_UID,
      cobradorId: COBRADOR_UID,
      status: "operacional",
    };
    const v2 = {
      id: "vI002",
      matricula: "LD-99-10-BZ",
      modelo: "Toyota Hiace",
      cor: "Branco",
      status: "manutencao",
    };

    await setDoc(doc(db, "vehicles", v1.id), v1);
    await setDoc(doc(db, "vehicles", v2.id), v2);

    // 3. Atualizar Perfil do Motorista com os Vínculos
    console.log("- Vinculando Motorista à viatura vI001...");
    await updateDoc(doc(db, "users", MOTORISTA_UID), {
      veiculoId: v1.id,
      rotaId: rota1.id,
      telefone: "923 000 000"
    });

    // 4. Criar um táxi ativo para aparecer no mapa do passageiro
    console.log("- Criando táxi ativo para o mapa...");
    await setDoc(doc(db, "active_taxis", MOTORISTA_UID), {
      uid: MOTORISTA_UID,
      nome: "João Motorista (Teste)",
      latitude: -8.889, // Viana aprox
      longitude: 13.356,
      status: "ativo",
      lastUpdate: new Date().toISOString()
    });

    console.log("\n✅ Dados inicializados com sucesso!");
    console.log("Agora o Motorista e o Cobrador de teste verão a viatura 'LD-45-22-AX' nos seus Dashboards.");

  } catch (error: any) {
    console.error("❌ Erro ao semear dados:", error.message);
  }
}

seedData();
