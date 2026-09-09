/**
 * Suite de testes das regras de segurança do Firestore (Taxi Viana v3).
 *
 * Corre contra o emulador do Firestore:
 *   npm run test:rules
 *
 * Cada teste declara QUEM está a agir e O QUE tenta fazer, e verifica se o
 * Firestore permite ou nega. Cobre tanto os fluxos legítimos de cada perfil
 * (que TÊM de funcionar) como as tentativas de abuso (que TÊM de ser negadas).
 */
import {
  initializeTestEnvironment,
  assertSucceeds,
  assertFails,
} from "@firebase/rules-unit-testing";
import {
  doc,
  getDoc,
  setDoc,
  addDoc,
  deleteDoc,
  collection,
  getDocs,
  query,
  where,
} from "firebase/firestore";
import { readFileSync } from "node:fs";

const PROJECT_ID = "taxi-viana-rules-test";

// ---- Identidades usadas nos testes ----
const GESTOR = "uid_gestor";
const MOTORISTA = "uid_motorista";
const COBRADOR = "uid_cobrador";
const COBRADOR2 = "uid_cobrador_2";
const PASSAGEIRO = "uid_passageiro";
const PASSAGEIRO2 = "uid_passageiro_2";
const VEHICLE_ID = "veh_1";
const TODAY = "2026-01-01";

let testEnv;
const results = [];

function ctx(uid, email) {
  return uid ? testEnv.authenticatedContext(uid, email ? { email } : {}).firestore() : testEnv.unauthenticatedContext().firestore();
}

async function check(label, shouldPass, operation) {
  try {
    await (shouldPass ? assertSucceeds(operation()) : assertFails(operation()));
    results.push({ label, ok: true, shouldPass });
  } catch (error) {
    results.push({ label, ok: false, shouldPass, error: String(error?.message || error).split("\n")[0] });
  }
}

/** Semeia dados com as regras desligadas, para preparar o cenário. */
async function seed() {
  await testEnv.withSecurityRulesDisabled(async (context) => {
    const db = context.firestore();

    await setDoc(doc(db, "users", GESTOR), { uid: GESTOR, nome: "Gestor", tipo: "gestor", status: "ativo" });
    await setDoc(doc(db, "users", MOTORISTA), { uid: MOTORISTA, nome: "Motorista", tipo: "motorista", status: "ativo", veiculoId: VEHICLE_ID });
    await setDoc(doc(db, "users", COBRADOR), { uid: COBRADOR, nome: "Cobrador", tipo: "cobrador", status: "ativo", veiculoId: VEHICLE_ID });
    await setDoc(doc(db, "users", COBRADOR2), { uid: COBRADOR2, nome: "Cobrador 2", tipo: "cobrador", status: "ativo" });
    await setDoc(doc(db, "users", PASSAGEIRO), { uid: PASSAGEIRO, nome: "Passageiro", tipo: "passageiro", status: "ativo" });
    await setDoc(doc(db, "users", PASSAGEIRO2), { uid: PASSAGEIRO2, nome: "Passageiro 2", tipo: "passageiro", status: "ativo" });

    // Alvo isolado para o teste de promoção a gestor: promover o PASSAGEIRO
    // daria-lhe privilégios nos testes de bloqueio seguintes.
    await setDoc(doc(db, "users", "uid_promovivel"), { uid: "uid_promovivel", nome: "A Promover", tipo: "passageiro", status: "ativo" });

    // Documento de utilizador antigo, sem os campos tipo/status.
    await setDoc(doc(db, "users", "uid_legado"), { uid: "uid_legado", nome: "Legado" });

    await setDoc(doc(db, "vehicles", VEHICLE_ID), {
      modelo: "Toyota Hiace", matricula: "LD-45-89-VZ", capacidade: 15,
      status: "ativo", motoristaId: MOTORISTA, cobradorId: COBRADOR,
    });

    await setDoc(doc(db, "fixed_routes", "rota_1"), { origem: "Estalagem", destino: "Mutamba", tarifaFixa: 700, status: "ativa" });
    await setDoc(doc(db, "stops", "stop_1"), { nome: "Estalagem", municipio: "Viana", nivel: "nivel_1", destinos: [], status: "ativa" });
    await setDoc(doc(db, "service_days", "sd_2026-01-01"), { id: "sd_2026-01-01", status: "RUNNING" });

    await setDoc(doc(db, "trip_requests", "req_1"), {
      passengerId: PASSAGEIRO, passengerNome: "Passageiro", status: "waiting",
      originStopName: "Estalagem", destinationStopName: "Mutamba", estimatedCost: 700,
    });

    await setDoc(doc(db, "trips", "trip_1"), {
      tripRequestId: "req_1", passengerId: PASSAGEIRO, driverId: MOTORISTA,
      conductorId: COBRADOR, vehicleId: VEHICLE_ID, tarifaKzs: 700, status: "driver_on_the_way",
    });

    await setDoc(doc(db, "payments", "pay_1"), { conductorId: COBRADOR, passengerId: PASSAGEIRO, valorKzs: 700 });
    await setDoc(doc(db, "payments", "pay_2"), { conductorId: COBRADOR2, passengerId: PASSAGEIRO2, valorKzs: 300 });

    await setDoc(doc(db, "cashbox", `${COBRADOR}_${TODAY}`), { conductorId: COBRADOR, totalKzs: 700, totalViagens: 1 });
    await setDoc(doc(db, "cashbox", `${COBRADOR2}_${TODAY}`), { conductorId: COBRADOR2, totalKzs: 300, totalViagens: 1 });
    await setDoc(doc(db, "cashbox_expenses", "exp_1"), { conductorId: COBRADOR, valorKzs: 2000, descricao: "Combustível" });

    await setDoc(doc(db, "ocorrencias", "oco_motorista"), { autorId: MOTORISTA, motoristaId: MOTORISTA, tipo: "normal", descricao: "Avaria", status: "pendente" });
    await setDoc(doc(db, "ocorrencias", "oco_passageiro"), { autorId: PASSAGEIRO, passageiroId: PASSAGEIRO, tipo: "emergencia", descricao: "SOS", status: "pendente" });
    // Ocorrência legada: sem autorId.
    await setDoc(doc(db, "ocorrencias", "oco_legada"), { motoristaId: MOTORISTA, tipo: "normal", descricao: "Antiga", status: "pendente" });

    await setDoc(doc(db, "emergencies", "eme_1"), { userId: MOTORISTA, descricao: "SOS", status: "pendente" });
    await setDoc(doc(db, "notifications", "notif_1"), { userId: PASSAGEIRO, titulo: "Chamada aceite", status: "unread" });
    await setDoc(doc(db, "notifications", "notif_2"), { userId: PASSAGEIRO2, titulo: "Outra", status: "unread" });
    await setDoc(doc(db, "active_taxis", MOTORISTA), { uid: MOTORISTA, status: "online", latitude: -8.9, longitude: 13.3 });
    await setDoc(doc(db, "vehicle_inspections", "insp_1"), { driverId: MOTORISTA, vehicleId: VEHICLE_ID, conforme: true });
  });
}

async function run() {
  testEnv = await initializeTestEnvironment({
    projectId: PROJECT_ID,
    firestore: {
      host: "127.0.0.1",
      port: 8080,
      rules: readFileSync("firestore.rules", "utf8"),
    },
  });

  await testEnv.clearFirestore();
  await seed();

  // =====================================================================
  // A. FLUXOS LEGÍTIMOS — têm de FUNCIONAR
  // =====================================================================

  // --- Passageiro ---
  await check("Passageiro cria chamada de táxi", true, () =>
    addDoc(collection(ctx(PASSAGEIRO), "trip_requests"), {
      passengerId: PASSAGEIRO, passengerNome: "Passageiro", status: "waiting",
      originStopName: "Estalagem", destinationStopName: "Mutamba", estimatedCost: 700,
      passengerGps: { latitude: -8.9, longitude: 13.3, accuracy: 12, capturedAt: "2026-01-01T10:00:00Z" },
    })
  );
  await check("Passageiro cria/atualiza o dia operacional", true, () =>
    setDoc(doc(ctx(PASSAGEIRO), "service_days", "sd_2026-01-02"), { id: "sd_2026-01-02", status: "RUNNING" }, { merge: true })
  );
  await check("Passageiro lê rotas fixas e paragens", true, async () => {
    await getDocs(collection(ctx(PASSAGEIRO), "fixed_routes"));
    await getDocs(collection(ctx(PASSAGEIRO), "stops"));
  });
  await check("Passageiro lê táxis ativos", true, () =>
    getDocs(query(collection(ctx(PASSAGEIRO), "active_taxis"), where("status", "in", ["ativo", "online"])))
  );
  await check("Passageiro cancela a sua chamada", true, () =>
    setDoc(doc(ctx(PASSAGEIRO), "trip_requests", "req_1"), { status: "cancelled" }, { merge: true })
  );
  await check("Passageiro consulta o seu histórico de viagens", true, () =>
    getDocs(query(collection(ctx(PASSAGEIRO), "trips"), where("passengerId", "==", PASSAGEIRO)))
  );
  await check("Passageiro lista as suas ocorrências (autorId)", true, () =>
    getDocs(query(collection(ctx(PASSAGEIRO), "ocorrencias"), where("autorId", "==", PASSAGEIRO)))
  );
  await check("Passageiro cria ocorrência", true, () =>
    addDoc(collection(ctx(PASSAGEIRO), "ocorrencias"), { autorId: PASSAGEIRO, tipo: "normal", descricao: "Teste", status: "pendente" })
  );
  await check("Passageiro aciona SOS (emergencies)", true, () =>
    addDoc(collection(ctx(PASSAGEIRO), "emergencies"), { userId: PASSAGEIRO, descricao: "SOS", status: "pendente" })
  );
  await check("Passageiro lê as suas notificações", true, () =>
    getDocs(query(collection(ctx(PASSAGEIRO), "notifications"), where("userId", "==", PASSAGEIRO)))
  );
  await check("Passageiro marca notificação como lida", true, () =>
    setDoc(doc(ctx(PASSAGEIRO), "notifications", "notif_1"), { status: "read" }, { merge: true })
  );
  await check("Passageiro avalia a viagem", true, () =>
    addDoc(collection(ctx(PASSAGEIRO), "trip_ratings"), { passengerId: PASSAGEIRO, tripId: "trip_1", stars: 5 })
  );
  await check("Passageiro edita o seu nome e telefone", true, () =>
    setDoc(doc(ctx(PASSAGEIRO), "users", PASSAGEIRO), { nome: "Novo Nome", telefone: "+244900000000" }, { merge: true })
  );
  await check("Passageiro regista a sua posição (locations)", true, () =>
    addDoc(collection(ctx(PASSAGEIRO), "locations"), { motoristaId: PASSAGEIRO, latitude: -8.9, longitude: 13.3 })
  );

  await check("Passageiro reabre a viagem em curso (chamada ativa)", true, () =>
    getDocs(
      query(
        collection(ctx(PASSAGEIRO), "trip_requests"),
        where("passengerId", "==", PASSAGEIRO),
        where("status", "in", ["waiting", "driver_on_the_way", "arrived"])
      )
    )
  );
  await check("Passageiro lista apenas as suas chamadas", true, () =>
    getDocs(query(collection(ctx(PASSAGEIRO), "trip_requests"), where("passengerId", "==", PASSAGEIRO)))
  );

  // --- Motorista ---
  await check("Motorista lista chamadas em espera", true, () =>
    getDocs(query(collection(ctx(MOTORISTA), "trip_requests"), where("status", "==", "waiting")))
  );
  await check("Motorista aceita a chamada (atualiza pedido)", true, () =>
    setDoc(doc(ctx(MOTORISTA), "trip_requests", "req_1"), { status: "driver_on_the_way", assignedDriverId: MOTORISTA }, { merge: true })
  );
  await check("Motorista cria a viagem", true, () =>
    setDoc(doc(ctx(MOTORISTA), "trips", "trip_novo"), { passengerId: PASSAGEIRO, driverId: MOTORISTA, status: "driver_on_the_way", tarifaKzs: 700 })
  );
  await check("Motorista atualiza o estado da viagem", true, () =>
    setDoc(doc(ctx(MOTORISTA), "trips", "trip_1"), { status: "arrived" }, { merge: true })
  );
  await check("Motorista escreve no espelho rides", true, () =>
    setDoc(doc(ctx(MOTORISTA), "rides", "trip_1"), { status: "arrived" }, { merge: true })
  );
  await check("Motorista notifica o passageiro", true, () =>
    addDoc(collection(ctx(MOTORISTA), "notifications"), { userId: PASSAGEIRO, titulo: "A caminho", status: "unread" })
  );
  await check("Motorista grava evento de auditoria", true, () =>
    addDoc(collection(ctx(MOTORISTA), "trip_events"), { tipo: "driver_accepted", userId: MOTORISTA, descricao: "Aceitou" })
  );
  await check("Motorista atualiza a sua presença", true, () =>
    setDoc(doc(ctx(MOTORISTA), "active_taxis", MOTORISTA), { status: "online", latitude: -8.9, longitude: 13.3 }, { merge: true })
  );
  await check("Motorista regista telemetria de posição", true, () =>
    addDoc(collection(ctx(MOTORISTA), "locations"), { motoristaId: MOTORISTA, latitude: -8.9, longitude: 13.3 })
  );
  await check("Motorista submete inspeção da viatura", true, () =>
    addDoc(collection(ctx(MOTORISTA), "vehicle_inspections"), { driverId: MOTORISTA, vehicleId: VEHICLE_ID, conforme: true })
  );
  await check("Motorista lista as suas ocorrências (autorId)", true, () =>
    getDocs(query(collection(ctx(MOTORISTA), "ocorrencias"), where("autorId", "==", MOTORISTA)))
  );
  await check("Motorista consulta o seu histórico", true, () =>
    getDocs(query(collection(ctx(MOTORISTA), "trips"), where("driverId", "==", MOTORISTA)))
  );
  await check("Motorista atualiza a sua viatura", true, () =>
    setDoc(doc(ctx(MOTORISTA), "vehicles", VEHICLE_ID), { rotaAtual: "Estalagem ⇄ Mutamba" }, { merge: true })
  );
  await check("Motorista regista pagamento sem cobrador", true, () =>
    addDoc(collection(ctx(MOTORISTA), "payments"), { conductorId: null, passengerId: PASSAGEIRO, valorKzs: 700 })
  );

  // --- Cobrador ---
  await check("Cobrador vê a viagem da sua tripulação", true, () =>
    getDocs(query(collection(ctx(COBRADOR), "trips"), where("conductorId", "==", COBRADOR)))
  );
  await check("Cobrador atualiza lugares e lotação", true, () =>
    setDoc(doc(ctx(COBRADOR), "trips", "trip_1"), { seatsList: [], lotacaoAtual: 3 }, { merge: true })
  );
  await check("Cobrador regista pagamento", true, () =>
    addDoc(collection(ctx(COBRADOR), "payments"), { conductorId: COBRADOR, passengerId: PASSAGEIRO, valorKzs: 700 })
  );
  await check("Cobrador atualiza a sua caixa", true, () =>
    setDoc(doc(ctx(COBRADOR), "cashbox", `${COBRADOR}_${TODAY}`), { conductorId: COBRADOR, totalKzs: 1400 }, { merge: true })
  );
  await check("Cobrador lê a sua caixa", true, () =>
    getDoc(doc(ctx(COBRADOR), "cashbox", `${COBRADOR}_${TODAY}`))
  );
  await check("Cobrador regista despesa de caixa", true, () =>
    addDoc(collection(ctx(COBRADOR), "cashbox_expenses"), { conductorId: COBRADOR, valorKzs: 2000, descricao: "Combustível" })
  );
  await check("Cobrador lista as suas despesas", true, () =>
    getDocs(query(collection(ctx(COBRADOR), "cashbox_expenses"), where("conductorId", "==", COBRADOR)))
  );
  await check("Cobrador lista os seus pagamentos", true, () =>
    getDocs(query(collection(ctx(COBRADOR), "payments"), where("conductorId", "==", COBRADOR)))
  );

  // --- Gestor ---
  await check("Gestor lista todos os utilizadores", true, () => getDocs(collection(ctx(GESTOR), "users")));
  await check("Gestor lista todas as ocorrências", true, () => getDocs(collection(ctx(GESTOR), "ocorrencias")));
  await check("Gestor lista todas as viagens", true, () => getDocs(collection(ctx(GESTOR), "trips")));
  await check("Gestor lista viaturas e emergências", true, async () => {
    await getDocs(collection(ctx(GESTOR), "vehicles"));
    await getDocs(collection(ctx(GESTOR), "emergencies"));
  });
  await check("Gestor cria viatura", true, () =>
    addDoc(collection(ctx(GESTOR), "vehicles"), { modelo: "Hiace", matricula: "LD-11-22-AA", capacidade: 15, status: "ativo" })
  );
  await check("Gestor cria rota fixa e paragem", true, async () => {
    await addDoc(collection(ctx(GESTOR), "fixed_routes"), { origem: "A", destino: "B", tarifaFixa: 300, status: "ativa" });
    await addDoc(collection(ctx(GESTOR), "stops"), { nome: "Nova", municipio: "Viana", nivel: "nivel_2", destinos: [], status: "ativa" });
  });
  await check("Gestor aprova utilizador (altera tipo e status)", true, () =>
    setDoc(doc(ctx(GESTOR), "users", MOTORISTA), { status: "ativo", tipo: "motorista" }, { merge: true })
  );
  await check("Gestor liga tripulação à viatura", true, () =>
    setDoc(doc(ctx(GESTOR), "vehicles", VEHICLE_ID), { cobradorId: COBRADOR, cobradorNome: "Cobrador" }, { merge: true })
  );
  await check("Gestor resolve ocorrência", true, () =>
    setDoc(doc(ctx(GESTOR), "ocorrencias", "oco_motorista"), { status: "resolvido" }, { merge: true })
  );
  await check("Gestor elimina utilizador", true, () => deleteDoc(doc(ctx(GESTOR), "users", PASSAGEIRO2)));
  await check("Gestor lê registos de auditoria", true, () => getDocs(collection(ctx(GESTOR), "audit_logs")));
  await check("Gestor cria escala (assignments)", true, () =>
    addDoc(collection(ctx(GESTOR), "assignments"), { driverId: MOTORISTA, vehicleId: VEHICLE_ID, status: "ACTIVE" })
  );

  // --- Gestão de contas pelo Gestor ---
  await check("Gestor cria OUTRO gestor (admin cria admin)", true, () =>
    setDoc(doc(ctx(GESTOR), "users", "uid_novo_gestor"), {
      uid: "uid_novo_gestor", nome: "Segundo Gestor", email: "gestor2@taxiviana.com",
      tipo: "gestor", status: "ativo",
    })
  );
  await check("Gestor promove utilizador existente a gestor", true, () =>
    setDoc(doc(ctx(GESTOR), "users", "uid_promovivel"), { tipo: "gestor" }, { merge: true })
  );
  await check("Gestor lista contas pendentes de aprovação", true, () =>
    getDocs(query(collection(ctx(GESTOR), "users"), where("status", "==", "pendente_aprovacao")))
  );
  await check("Gestor aprova conta pendente e limpa o pedido de viatura", true, () =>
    setDoc(doc(ctx(GESTOR), "users", MOTORISTA), { status: "ativo", veiculoPendente: null }, { merge: true })
  );
  await check("Gestor desativa conta (bloqueio de acesso)", true, () =>
    setDoc(doc(ctx(GESTOR), "users", COBRADOR2), { status: "inativo", motivoDesativacao: "Teste" }, { merge: true })
  );
  await check("Gestor exporta corridas por período (filtro de data)", true, () =>
    getDocs(collection(ctx(GESTOR), "trips"))
  );

  // --- Auto-registo ---
  await check("Novo passageiro cria o seu perfil", true, () =>
    setDoc(doc(ctx("uid_novo_pass"), "users", "uid_novo_pass"), { uid: "uid_novo_pass", nome: "Novo", tipo: "passageiro", status: "ativo" })
  );
  await check("Novo motorista regista-se como pendente", true, () =>
    setDoc(doc(ctx("uid_novo_mot"), "users", "uid_novo_mot"), {
      uid: "uid_novo_mot", nome: "Novo Motorista", tipo: "motorista", status: "pendente_aprovacao",
      veiculoPendente: { modelo: "Hiace", matricula: "LD-99-99-ZZ", capacidade: 15 },
    })
  );
  await check("Utilizador legado (sem tipo) edita o seu nome", true, () =>
    setDoc(doc(ctx("uid_legado"), "users", "uid_legado"), { nome: "Legado Atualizado" }, { merge: true })
  );
  await check("Admin arranca o sistema como gestor", true, () =>
    setDoc(doc(ctx("uid_admin", "admin@taxiviana.com"), "users", "uid_admin"), { uid: "uid_admin", tipo: "gestor", status: "ativo" })
  );

  // =====================================================================
  // B. ABUSOS — têm de ser NEGADOS
  // =====================================================================

  await check("BLOQUEIO: passageiro promove-se a gestor", false, () =>
    setDoc(doc(ctx(PASSAGEIRO), "users", PASSAGEIRO), { tipo: "gestor" }, { merge: true })
  );
  await check("BLOQUEIO: motorista desbloqueia a própria conta", false, () =>
    setDoc(doc(ctx(MOTORISTA), "users", MOTORISTA), { status: "ativo", tipo: "gestor" }, { merge: true })
  );
  await check("BLOQUEIO: auto-registo como gestor", false, () =>
    setDoc(doc(ctx("uid_intruso"), "users", "uid_intruso"), { uid: "uid_intruso", tipo: "gestor", status: "ativo" })
  );
  // O estado inicial nao pode ser escolhido por quem se regista: sem esta
  // regra, a aplicacao pedia aprovacao mas as regras nao a exigiam, e um
  // cliente modificado entrava em servico sem passar pelo Gestor.
  await check("BLOQUEIO: motorista auto-regista-se ja ativo", false, () =>
    setDoc(doc(ctx("uid_mot_esperto"), "users", "uid_mot_esperto"), {
      uid: "uid_mot_esperto", nome: "Atalho", tipo: "motorista", status: "ativo",
    })
  );
  await check("BLOQUEIO: cobrador auto-regista-se ja ativo", false, () =>
    setDoc(doc(ctx("uid_cob_esperto"), "users", "uid_cob_esperto"), {
      uid: "uid_cob_esperto", nome: "Atalho", tipo: "cobrador", status: "ativo",
    })
  );
  await check("BLOQUEIO: motorista auto-regista-se sem estado", false, () =>
    setDoc(doc(ctx("uid_mot_sem_estado"), "users", "uid_mot_sem_estado"), {
      uid: "uid_mot_sem_estado", nome: "Sem estado", tipo: "motorista",
    })
  );
  await check("Novo cobrador regista-se como pendente, com contacto do motorista", true, () =>
    setDoc(doc(ctx("uid_novo_cob"), "users", "uid_novo_cob"), {
      uid: "uid_novo_cob", nome: "Novo Cobrador", tipo: "cobrador", status: "pendente_aprovacao",
      motoristaPendente: { contacto: "motorista@taxiviana.com" },
    })
  );
  await check("BLOQUEIO: motorista cria uma conta de gestor", false, () =>
    setDoc(doc(ctx(MOTORISTA), "users", "uid_gestor_falso"), {
      uid: "uid_gestor_falso", tipo: "gestor", status: "ativo",
    })
  );
  await check("BLOQUEIO: motorista promove outro utilizador a gestor", false, () =>
    setDoc(doc(ctx(MOTORISTA), "users", PASSAGEIRO2), { tipo: "gestor" }, { merge: true })
  );
  await check("BLOQUEIO: cobrador aprova conta pendente", false, () =>
    setDoc(doc(ctx(COBRADOR), "users", "uid_novo_mot"), { status: "ativo" }, { merge: true })
  );
  await check("BLOQUEIO: passageiro cria viatura", false, () =>
    addDoc(collection(ctx(PASSAGEIRO), "vehicles"), { modelo: "Falso", matricula: "XX", capacidade: 15, status: "ativo" })
  );
  await check("BLOQUEIO: passageiro altera tarifa de uma rota", false, () =>
    setDoc(doc(ctx(PASSAGEIRO), "fixed_routes", "rota_1"), { tarifaFixa: 1 }, { merge: true })
  );
  await check("BLOQUEIO: passageiro elimina paragem", false, () =>
    deleteDoc(doc(ctx(PASSAGEIRO), "stops", "stop_1"))
  );
  await check("BLOQUEIO: cobrador lê a caixa de outro cobrador", false, () =>
    getDoc(doc(ctx(COBRADOR), "cashbox", `${COBRADOR2}_${TODAY}`))
  );
  await check("BLOQUEIO: cobrador lista pagamentos de outro cobrador", false, () =>
    getDocs(query(collection(ctx(COBRADOR), "payments"), where("conductorId", "==", COBRADOR2)))
  );
  await check("BLOQUEIO: cobrador lista TODOS os pagamentos", false, () =>
    getDocs(collection(ctx(COBRADOR), "payments"))
  );
  await check("BLOQUEIO: cobrador cria despesa em nome de outro", false, () =>
    addDoc(collection(ctx(COBRADOR), "cashbox_expenses"), { conductorId: COBRADOR2, valorKzs: 5000 })
  );
  await check("BLOQUEIO: passageiro lista TODAS as ocorrências", false, () =>
    getDocs(collection(ctx(PASSAGEIRO), "ocorrencias"))
  );
  await check("BLOQUEIO: passageiro lê ocorrência de outro", false, () =>
    getDoc(doc(ctx(PASSAGEIRO), "ocorrencias", "oco_motorista"))
  );
  await check("BLOQUEIO: motorista resolve a própria ocorrência", false, () =>
    setDoc(doc(ctx(MOTORISTA), "ocorrencias", "oco_motorista"), { status: "resolvido" }, { merge: true })
  );
  await check("BLOQUEIO: passageiro lê notificação de outro", false, () =>
    getDoc(doc(ctx(PASSAGEIRO), "notifications", "notif_2"))
  );
  await check("BLOQUEIO: passageiro lista TODAS as notificações", false, () =>
    getDocs(collection(ctx(PASSAGEIRO), "notifications"))
  );
  await check("BLOQUEIO: passageiro cria chamada em nome de outro", false, () =>
    addDoc(collection(ctx(PASSAGEIRO), "trip_requests"), { passengerId: PASSAGEIRO2, status: "waiting" })
  );
  await check("BLOQUEIO: passageiro lista TODAS as chamadas (mapa alheio)", false, () =>
    getDocs(collection(ctx(PASSAGEIRO), "trip_requests"))
  );
  await check("BLOQUEIO: passageiro lista chamadas de outro passageiro", false, () =>
    getDocs(query(collection(ctx(PASSAGEIRO), "trip_requests"), where("passengerId", "==", PASSAGEIRO2)))
  );
  await check("BLOQUEIO: passageiro cria viagem (trips)", false, () =>
    setDoc(doc(ctx(PASSAGEIRO), "trips", "trip_falso"), { passengerId: PASSAGEIRO, driverId: MOTORISTA, status: "started" })
  );
  await check("BLOQUEIO: passageiro aciona SOS em nome de outro", false, () =>
    addDoc(collection(ctx(PASSAGEIRO), "emergencies"), { userId: MOTORISTA, descricao: "Falso" })
  );
  await check("BLOQUEIO: passageiro lista emergências", false, () =>
    getDocs(collection(ctx(PASSAGEIRO), "emergencies"))
  );
  await check("BLOQUEIO: passageiro lê registos de auditoria", false, () =>
    getDocs(collection(ctx(PASSAGEIRO), "audit_logs"))
  );
  await check("BLOQUEIO: motorista apaga evento de auditoria", false, () =>
    deleteDoc(doc(ctx(MOTORISTA), "trip_events", "qualquer"))
  );
  await check("BLOQUEIO: motorista falsifica presença de outro", false, () =>
    setDoc(doc(ctx(MOTORISTA), "active_taxis", "outro_uid"), { status: "online" })
  );
  await check("BLOQUEIO: motorista elimina utilizador", false, () =>
    deleteDoc(doc(ctx(MOTORISTA), "users", PASSAGEIRO))
  );
  await check("BLOQUEIO: cobrador atribui-se a outra viatura", false, () =>
    setDoc(doc(ctx(COBRADOR2), "vehicles", VEHICLE_ID), { cobradorId: COBRADOR2 }, { merge: true })
  );
  await check("BLOQUEIO: utilizador não autenticado lê utilizadores", false, () =>
    getDocs(collection(ctx(null), "users"))
  );
  await check("BLOQUEIO: não autenticado cria chamada", false, () =>
    addDoc(collection(ctx(null), "trip_requests"), { passengerId: "x", status: "waiting" })
  );
  await check("BLOQUEIO: coleção não declarada nas regras", false, () =>
    addDoc(collection(ctx(GESTOR), "coleccao_inexistente"), { qualquer: "coisa" })
  );

  await testEnv.cleanup();

  // ---- Relatório ----
  const failed = results.filter((r) => !r.ok);
  const legit = results.filter((r) => r.shouldPass);
  const abuse = results.filter((r) => !r.shouldPass);

  console.log("\n" + "=".repeat(72));
  console.log("  TESTES DAS REGRAS DE SEGURANÇA — TAXI VIANA v3");
  console.log("=".repeat(72));

  for (const r of results) {
    const mark = r.ok ? "  OK  " : " FALHA";
    const kind = r.shouldPass ? "permitir" : "  negar";
    console.log(`[${mark}] (${kind}) ${r.label}`);
    if (!r.ok) console.log(`          └─ ${r.error}`);
  }

  console.log("-".repeat(72));
  console.log(`  Fluxos legítimos: ${legit.filter((r) => r.ok).length}/${legit.length}`);
  console.log(`  Abusos bloqueados: ${abuse.filter((r) => r.ok).length}/${abuse.length}`);
  console.log(`  TOTAL: ${results.length - failed.length}/${results.length}`);
  console.log("=".repeat(72) + "\n");

  process.exit(failed.length > 0 ? 1 : 0);
}

run().catch((error) => {
  console.error("Erro fatal na suite de testes:", error);
  process.exit(1);
});
