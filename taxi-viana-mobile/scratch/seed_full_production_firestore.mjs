import { initializeApp } from "firebase/app";
import { getFirestore, collection, getDocs, doc, setDoc, deleteDoc, serverTimestamp } from "firebase/firestore";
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

// ----------------------------------------------------
// DADOS OFICIAIS DE PRODUÇÃO DO TAXI VIANA V3
// ----------------------------------------------------

const SEED_USERS = [
  {
    uid: "e585e_admin",
    nome: "Administração Geral (Viana)",
    email: "admin@taxiviana.com",
    telefone: "+244 923 000 001",
    tipo: "gestor",
    status: "ativo",
  },
  {
    uid: "e585e_motorista_1",
    nome: "António Manuel",
    email: "motorista1@taxiviana.com",
    telefone: "+244 923 000 002",
    tipo: "motorista",
    status: "ativo",
    veiculoId: "veh_01",
  },
  {
    uid: "e585e_motorista_2",
    nome: "Carlos Alberto",
    email: "motorista2@taxiviana.com",
    telefone: "+244 923 000 003",
    tipo: "motorista",
    status: "ativo",
    veiculoId: "veh_02",
  },
  {
    uid: "e585e_cobrador_1",
    nome: "João Pedro",
    email: "cobrador1@taxiviana.com",
    telefone: "+244 923 000 004",
    tipo: "cobrador",
    status: "ativo",
    veiculoId: "veh_01",
  },
  {
    uid: "e585e_cobrador_2",
    nome: "Miguel Ângelo",
    email: "cobrador2@taxiviana.com",
    telefone: "+244 923 000 005",
    tipo: "cobrador",
    status: "ativo",
    veiculoId: "veh_02",
  },
  {
    uid: "e585e_passageiro_1",
    nome: "Mateus Francisco",
    email: "passageiro1@taxiviana.com",
    telefone: "+244 923 000 006",
    tipo: "passageiro",
    status: "ativo",
  },
  {
    uid: "e585e_passageiro_2",
    nome: "Ana Paula Silva",
    email: "passageiro2@taxiviana.com",
    telefone: "+244 923 000 007",
    tipo: "passageiro",
    status: "ativo",
  },
];

const SEED_VEHICLES = [
  {
    id: "veh_01",
    matricula: "LD-45-89-AA",
    modelo: "Toyota Hiace (Azul e Branco)",
    ano: 2022,
    capacidade: 15,
    status: "ativo",
    motoristaId: "e585e_motorista_1",
    motoristaNome: "António Manuel",
    cobradorId: "e585e_cobrador_1",
    cobradorNome: "João Pedro",
    rotaAtual: "Estalagem ⇄ Mutamba",
  },
  {
    id: "veh_02",
    matricula: "LD-12-34-BB",
    modelo: "Toyota Hiace (Azul e Branco)",
    ano: 2023,
    capacidade: 15,
    status: "ativo",
    motoristaId: "e585e_motorista_2",
    motoristaNome: "Carlos Alberto",
    cobradorId: "e585e_cobrador_2",
    cobradorNome: "Miguel Ângelo",
    rotaAtual: "Estalagem ⇄ Zango 0 a 5",
  },
];

const SEED_STOPS = [
  // NÍVEL 1: GRANDES TERMINAIS
  { id: "stop_estalagem", nome: "Estalagem", codigo: "EST-01", nivel: "nivel_1", municipio: "Viana", bairro: "Estalagem", latitude: -8.9174, longitude: 13.3468, status: "ativa", qtdPassageirosAguardando: 12, tempoMedioEsperaMin: 5, numTaxisDisponiveis: 8, destinos: ["Mutamba", "São Paulo", "Rocha Pinto", "Benfica", "Cazenga", "Golf", "Camama", "Kilamba", "Sequele", "Zango", "Calumbo", "Catete", "Km 30", "Cacuaco"] },
  { id: "stop_viana_sede", nome: "Mercado de Viana (Viana Sede)", codigo: "SED-01", nivel: "nivel_1", municipio: "Viana", bairro: "Viana Sede", latitude: -8.9050, longitude: 13.3520, status: "ativa", qtdPassageirosAguardando: 18, tempoMedioEsperaMin: 7, numTaxisDisponiveis: 6, destinos: ["Estalagem", "Baía", "Calumbo", "Zango 0", "Catinton", "Km 25"] },
  { id: "stop_zango_0", nome: "Zango 0", codigo: "ZAN-00", nivel: "nivel_1", municipio: "Viana", bairro: "Zango 0", latitude: -8.9500, longitude: 13.3800, status: "ativa", qtdPassageirosAguardando: 15, tempoMedioEsperaMin: 6, numTaxisDisponiveis: 10, destinos: ["Estalagem", "Mercado de Viana", "Baía", "Catinton", "Calumbo", "Zango 1 a 5"] },

  // NÍVEL 2: DISTRIBUIÇÃO REGIONAL
  { id: "stop_baia", nome: "Baía", codigo: "BAI-01", nivel: "nivel_2", municipio: "Viana", bairro: "Baía", latitude: -8.9300, longitude: 13.3600, status: "ativa", qtdPassageirosAguardando: 5, tempoMedioEsperaMin: 4, numTaxisDisponiveis: 4, destinos: ["Estalagem", "Mercado de Viana", "Calumbo", "Zango 0", "Catinton"] },
  { id: "stop_catinton", nome: "Catinton", codigo: "CAT-01", nivel: "nivel_2", municipio: "Viana", bairro: "Catinton", latitude: -8.9200, longitude: 13.3300, status: "ativa", qtdPassageirosAguardando: 8, tempoMedioEsperaMin: 5, numTaxisDisponiveis: 3, destinos: ["Estalagem", "Mercado de Viana", "Baía", "Zango 0"] },
  { id: "stop_calumbo", nome: "Calumbo", codigo: "CAL-01", nivel: "nivel_2", municipio: "Viana", bairro: "Calumbo", latitude: -8.9700, longitude: 13.4200, status: "ativa", qtdPassageirosAguardando: 6, tempoMedioEsperaMin: 8, numTaxisDisponiveis: 5, destinos: ["Estalagem", "Mercado de Viana", "Zango 0"] },
  { id: "stop_calemba_2", nome: "Calemba 2", codigo: "CLM-02", nivel: "nivel_2", municipio: "Viana", bairro: "Calemba 2", latitude: -8.9100, longitude: 13.3100, status: "ativa", qtdPassageirosAguardando: 10, tempoMedioEsperaMin: 6, numTaxisDisponiveis: 4, destinos: ["Estalagem", "Vila de Viana"] },
  { id: "stop_km_25", nome: "Km 25", codigo: "KM-25", nivel: "nivel_2", municipio: "Viana", bairro: "Km 25", latitude: -8.8900, longitude: 13.3700, status: "ativa", qtdPassageirosAguardando: 4, tempoMedioEsperaMin: 5, numTaxisDisponiveis: 3, destinos: ["Mercado de Viana", "Km 30"] },
  { id: "stop_km_30", nome: "Km 30", codigo: "KM-30", nivel: "nivel_2", municipio: "Viana", bairro: "Km 30", latitude: -8.8800, longitude: 13.4000, status: "ativa", qtdPassageirosAguardando: 14, tempoMedioEsperaMin: 9, numTaxisDisponiveis: 7, destinos: ["Estalagem", "Catete", "Km 25"] },

  // NÍVEL 3: DISTRIBUIÇÃO LOCAL
  { id: "stop_zango_1", nome: "Zango 1", codigo: "ZAN-01", nivel: "nivel_3", municipio: "Viana", bairro: "Zango 1", latitude: -8.9550, longitude: 13.3850, status: "ativa", qtdPassageirosAguardando: 3, tempoMedioEsperaMin: 3, numTaxisDisponiveis: 2, destinos: ["Zango 0", "Estalagem"] },
  { id: "stop_zango_2", nome: "Zango 2", codigo: "ZAN-02", nivel: "nivel_3", municipio: "Viana", bairro: "Zango 2", latitude: -8.9600, longitude: 13.3900, status: "ativa", qtdPassageirosAguardando: 4, tempoMedioEsperaMin: 4, numTaxisDisponiveis: 2, destinos: ["Zango 0", "Estalagem"] },
  { id: "stop_zango_3", nome: "Zango 3", codigo: "ZAN-03", nivel: "nivel_3", municipio: "Viana", bairro: "Zango 3", latitude: -8.9650, longitude: 13.3950, status: "ativa", qtdPassageirosAguardando: 5, tempoMedioEsperaMin: 4, numTaxisDisponiveis: 3, destinos: ["Zango 0", "Estalagem"] },
  { id: "stop_zango_4", nome: "Zango 4", codigo: "ZAN-04", nivel: "nivel_3", municipio: "Viana", bairro: "Zango 4", latitude: -8.9700, longitude: 13.4000, status: "ativa", qtdPassageirosAguardando: 6, tempoMedioEsperaMin: 5, numTaxisDisponiveis: 3, destinos: ["Zango 0", "Estalagem"] },
  { id: "stop_zango_5", nome: "Zango 5", codigo: "ZAN-05", nivel: "nivel_3", municipio: "Viana", bairro: "Zango 5", latitude: -8.9750, longitude: 13.4050, status: "ativa", qtdPassageirosAguardando: 7, tempoMedioEsperaMin: 5, numTaxisDisponiveis: 4, destinos: ["Zango 0", "Estalagem"] },
  { id: "stop_vida_pacifica", nome: "Vida Pacífica", codigo: "VPA-01", nivel: "nivel_3", municipio: "Viana", bairro: "Zango 0", latitude: -8.9450, longitude: 13.3750, status: "ativa", qtdPassageirosAguardando: 2, tempoMedioEsperaMin: 3, numTaxisDisponiveis: 2, destinos: ["Zango 0", "Estalagem"] },
  { id: "stop_sequele", nome: "Sequele", codigo: "SEQ-01", nivel: "nivel_3", municipio: "Viana", bairro: "Sequele", latitude: -8.8500, longitude: 13.4500, status: "ativa", qtdPassageirosAguardando: 9, tempoMedioEsperaMin: 10, numTaxisDisponiveis: 5, destinos: ["Estalagem", "Cacuaco"] },
  { id: "stop_zona_verde", nome: "Zona Verde", codigo: "ZVE-01", nivel: "nivel_3", municipio: "Viana", bairro: "Zona Verde", latitude: -8.9150, longitude: 13.3400, status: "ativa", qtdPassageirosAguardando: 4, tempoMedioEsperaMin: 4, numTaxisDisponiveis: 2, destinos: ["Estalagem", "Vila de Viana"] },
  { id: "stop_capalanca", nome: "Capalanca", codigo: "CAP-01", nivel: "nivel_3", municipio: "Viana", bairro: "Capalanca", latitude: -8.9000, longitude: 13.3600, status: "ativa", qtdPassageirosAguardando: 5, tempoMedioEsperaMin: 4, numTaxisDisponiveis: 3, destinos: ["Mercado de Viana", "Estalagem"] },
  { id: "stop_vila_viana", nome: "Vila de Viana", codigo: "VIL-01", nivel: "nivel_3", municipio: "Viana", bairro: "Vila de Viana", latitude: -8.9080, longitude: 13.3550, status: "ativa", qtdPassageirosAguardando: 8, tempoMedioEsperaMin: 5, numTaxisDisponiveis: 4, destinos: ["Estalagem", "Mercado de Viana"] },
  { id: "stop_bairro_popular", nome: "Bairro Popular", codigo: "BPO-01", nivel: "nivel_3", municipio: "Viana", bairro: "Bairro Popular", latitude: -8.9120, longitude: 13.3450, status: "ativa", qtdPassageirosAguardando: 3, tempoMedioEsperaMin: 3, numTaxisDisponiveis: 2, destinos: ["Estalagem"] },
  { id: "stop_regedoria", nome: "Regedoria", codigo: "REG-01", nivel: "nivel_3", municipio: "Viana", bairro: "Regedoria", latitude: -8.9020, longitude: 13.3480, status: "ativa", qtdPassageirosAguardando: 2, tempoMedioEsperaMin: 3, numTaxisDisponiveis: 1, destinos: ["Mercado de Viana"] },
  { id: "stop_luanda_sul", nome: "Luanda Sul", codigo: "LSU-01", nivel: "nivel_3", municipio: "Viana", bairro: "Luanda Sul", latitude: -8.8950, longitude: 13.3350, status: "ativa", qtdPassageirosAguardando: 6, tempoMedioEsperaMin: 5, numTaxisDisponiveis: 3, destinos: ["Estalagem", "Kilamba"] },
];

const SEED_FIXED_ROUTES = [
  { id: "rot-01", origem: "Estalagem", destino: "Mutamba", tarifaFixa: 700, status: "ativa", duracaoEstimadaMinutos: 45 },
  { id: "rot-02", origem: "Estalagem", destino: "São Paulo", tarifaFixa: 600, status: "ativa", duracaoEstimadaMinutos: 40 },
  { id: "rot-03", origem: "Estalagem", destino: "Zango 0 a 5", tarifaFixa: 300, status: "ativa", duracaoEstimadaMinutos: 25 },
  { id: "rot-04", origem: "Estalagem", destino: "Catete", tarifaFixa: 700, status: "ativa", duracaoEstimadaMinutos: 50 },
  { id: "rot-05", origem: "Mercado de Viana", destino: "Estalagem", tarifaFixa: 300, status: "ativa", duracaoEstimadaMinutos: 15 },
  { id: "rot-06", origem: "Mercado de Viana", destino: "Baía", tarifaFixa: 300, status: "ativa", duracaoEstimadaMinutos: 15 },
  { id: "rot-07", origem: "Mercado de Viana", destino: "Calumbo", tarifaFixa: 350, status: "ativa", duracaoEstimadaMinutos: 20 },
  { id: "rot-08", origem: "Mercado de Viana", destino: "Zango 0", tarifaFixa: 300, status: "ativa", duracaoEstimadaMinutos: 20 },
];

const SEED_ROUTE_STOPS = [
  { id: "rs-01", routeId: "rot-01", routeName: "Estalagem ⇄ Mutamba", stopId: "stop_estalagem", stopName: "Estalagem", ordemParagem: 1, distanciaProximaKm: 5.2, tempoMedioMin: 10, tarifaParcialKzs: 300, ativa: true },
  { id: "rs-02", routeId: "rot-01", routeName: "Estalagem ⇄ Mutamba", stopId: "stop_viana_sede", stopName: "Mercado de Viana", ordemParagem: 2, distanciaProximaKm: 8.5, tempoMedioMin: 15, tarifaParcialKzs: 450, ativa: true },
  { id: "rs-03", routeId: "rot-03", routeName: "Estalagem ⇄ Zango 0 a 5", stopId: "stop_estalagem", stopName: "Estalagem", ordemParagem: 1, distanciaProximaKm: 4.0, tempoMedioMin: 8, tarifaParcialKzs: 300, ativa: true },
  { id: "rs-04", routeId: "rot-03", routeName: "Estalagem ⇄ Zango 0 a 5", stopId: "stop_zango_0", stopName: "Zango 0", ordemParagem: 2, distanciaProximaKm: 3.5, tempoMedioMin: 7, tarifaParcialKzs: 300, ativa: true },
];

async function seedFullFirestore() {
  try {
    console.log("🔒 Autenticando Administrador...");
    const userCredential = await signInWithEmailAndPassword(auth, "admin@taxiviana.com", "AdminViana2026!");
    const adminUid = userCredential.user.uid;
    console.log(`✅ Administrador Autenticado! UID: ${adminUid}`);

    // Bootstrap do documento do Gestor com seu UID real do Auth
    console.log("\n🔑 Garantindo privilégios de Gestor no Firestore (isGestor)...");
    await setDoc(doc(db, "users", adminUid), {
      uid: adminUid,
      nome: "Administração Geral (Viana)",
      email: "admin@taxiviana.com",
      telefone: "+244 923 000 001",
      tipo: "gestor",
      status: "ativo",
      updatedAt: serverTimestamp(),
    }, { merge: true });

    // Limpar coleções antigas/descontinuadas
    const oldCollections = ["system_settings", "paragens", "rotas"];
    console.log("\n🧹 Limpando coleções antigas do Firestore...");
    for (const colName of oldCollections) {
      try {
        const snap = await getDocs(collection(db, colName));
        for (const d of snap.docs) {
          await deleteDoc(doc(db, colName, d.id));
        }
        console.log(`  └─ Coleção antiga '${colName}' limpa (${snap.docs.length} docs removidos).`);
      } catch (e) {
        console.warn(`  └─ Coleção '${colName}' já limpa ou inacessível.`);
      }
    }

    console.log("\n🌱 Povoando e alinhando coleção 'users'...");
    for (const u of SEED_USERS) {
      await setDoc(doc(db, "users", u.uid), { ...u, createdAt: serverTimestamp(), updatedAt: serverTimestamp() }, { merge: true });
    }
    console.log(`  └─ ${SEED_USERS.length} utilizadores criados e alinhados.`);

    console.log("\n🌱 Povoando e alinhando coleção 'vehicles'...");
    for (const v of SEED_VEHICLES) {
      await setDoc(doc(db, "vehicles", v.id), { ...v, createdAt: serverTimestamp(), updatedAt: serverTimestamp() }, { merge: true });
    }
    console.log(`  └─ ${SEED_VEHICLES.length} viaturas ativas criadas e alinhadas.`);

    console.log("\n🌱 Povoando e alinhando coleção 'stops' (22 Terminais e Paragens de Viana)...");
    for (const s of SEED_STOPS) {
      await setDoc(doc(db, "stops", s.id), { ...s, createdAt: serverTimestamp(), updatedAt: serverTimestamp() }, { merge: true });
    }
    console.log(`  └─ ${SEED_STOPS.length} paragens oficiais registadas.`);

    console.log("\n🌱 Povoando e alinhando coleção 'fixed_routes' & 'routes'...");
    for (const r of SEED_FIXED_ROUTES) {
      await setDoc(doc(db, "fixed_routes", r.id), { ...r, createdAt: serverTimestamp(), updatedAt: serverTimestamp() }, { merge: true });
      await setDoc(doc(db, "routes", r.id), { ...r, createdAt: serverTimestamp(), updatedAt: serverTimestamp() }, { merge: true });
    }
    console.log(`  └─ ${SEED_FIXED_ROUTES.length} rotas oficiais registadas.`);

    console.log("\n🌱 Povoando e alinhando coleção 'route_stops' (Junction Rota ⇄ Paragem)...");
    for (const rs of SEED_ROUTE_STOPS) {
      await setDoc(doc(db, "route_stops", rs.id), { ...rs, createdAt: serverTimestamp(), updatedAt: serverTimestamp() }, { merge: true });
    }
    console.log(`  └─ ${SEED_ROUTE_STOPS.length} troços de rotas registados.`);

    console.log("\n🌱 Registando Presença Online inicial em 'online_users' e 'active_taxis'...");
    for (const v of SEED_VEHICLES) {
      const activePayload = {
        uid: v.motoristaId,
        nome: v.motoristaNome,
        tipo: "motorista",
        status: "online",
        latitude: -8.9174,
        longitude: 13.3468,
        routeName: v.rotaAtual,
        battery: 100,
        network: "4G",
        last_seen: serverTimestamp(),
      };
      await setDoc(doc(db, "online_users", v.motoristaId), activePayload, { merge: true });
      await setDoc(doc(db, "active_taxis", v.motoristaId), activePayload, { merge: true });
    }
    console.log("  └─ Táxis ativas registados em 'online_users' e 'active_taxis'.");

    console.log("\n🎉 ALINHAMENTO TOTAL DO FIRESTORE CONCLUÍDO COM SUCESSO!");
  } catch (err) {
    console.error("❌ Erro durante o povoamento do Firestore:", err);
  }
}

seedFullFirestore();
