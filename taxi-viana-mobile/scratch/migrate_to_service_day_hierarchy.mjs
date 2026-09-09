import { initializeApp } from "firebase/app";
import { getAuth, signInWithEmailAndPassword } from "firebase/auth";
import {
  getFirestore,
  doc,
  setDoc,
  serverTimestamp,
} from "firebase/firestore";
import * as dotenv from "dotenv";

dotenv.config();

const firebaseConfig = {
  apiKey: process.env.EXPO_PUBLIC_FIREBASE_API_KEY,
  authDomain: process.env.EXPO_PUBLIC_FIREBASE_AUTH_DOMAIN,
  projectId: process.env.EXPO_PUBLIC_FIREBASE_PROJECT_ID,
  storageBucket: process.env.EXPO_PUBLIC_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: process.env.EXPO_PUBLIC_FIREBASE_MESSAGING_SENDER_ID,
  appId: process.env.EXPO_PUBLIC_FIREBASE_APP_ID,
};

const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getFirestore(app);

async function migrateServiceDayHierarchy() {
  console.log("🚀 Iniciando autenticação admin@taxiviana.com...");
  await signInWithEmailAndPassword(auth, "admin@taxiviana.com", "AdminViana2026!");
  console.log("🔑 Autenticado com sucesso como Gestor no Firebase Auth!");

  console.log("🚀 Iniciando migração DDD: Company -> ServiceDay -> Assignments -> Shifts...");

  // 1. COMPANY
  const companyRef = doc(db, "companies", "company_viana");
  await setDoc(
    companyRef,
    {
      id: "company_viana",
      nome: "Empresa de Transporte Urbano Táxi Viana Lda.",
      nif: "5412345678",
      municipio: "Viana",
      provincia: "Luanda",
      tarifaBaseKzs: 300,
      politicas: {
        operacao24h: true,
        lotacaoMaxHiace: 15,
        moeda: "Kz",
      },
      updatedAt: serverTimestamp(),
    },
    { merge: true }
  );
  console.log("✅ Company 'company_viana' criada/atualizada.");

  // 2. SERVICE_DAY (24/7)
  const todayStr = new Date().toISOString().split("T")[0];
  const serviceDayId = `sd_${todayStr}`;
  const serviceDayRef = doc(db, "service_days", serviceDayId);
  await setDoc(
    serviceDayRef,
    {
      id: serviceDayId,
      companyId: "company_viana",
      businessDate: todayStr,
      status: "RUNNING",
      startTime: serverTimestamp(),
      plannedAssignments: 2,
      activeAssignments: 2,
      plannedShifts: 2,
      activeShifts: 2,
      plannedTrips: 5,
      completedTrips: 5,
      totalPassengers: 75,
      totalRevenue: 22500,
      totalExpenses: 3000,
      totalIncidents: 0,
      totalEmergencies: 0,
      totalKilometers: 120,
      averageWaitingTime: 5,
      averageTripDuration: 25,
      createdBy: "migracao_ddd",
      updatedAt: serverTimestamp(),
    },
    { merge: true }
  );
  console.log(`✅ ServiceDay '${serviceDayId}' 24/7 criado.`);

  // 3. ASSIGNMENTS
  const assignment1Ref = doc(db, "assignments", "assign_viana_01");
  await setDoc(
    assignment1Ref,
    {
      id: "assign_viana_01",
      companyId: "company_viana",
      serviceDayId,
      driverId: "r2XwZ5F1f4dfX7u2y4z9a8b7c6d5",
      driverNome: "António Manuel",
      conductorId: "c1XwZ5F1f4dfX7u2y4z9a8b7c6d5",
      conductorNome: "João Pedro",
      vehicleId: "veh_01",
      vehicleMatricula: "LD-45-89-AA",
      routeId: "rot-01",
      routeName: "Estalagem ⇄ Mutamba",
      tipoServico: "linha_regular",
      prioridade: "normal",
      status: "ACTIVE",
      updatedAt: serverTimestamp(),
    },
    { merge: true }
  );

  const assignment2Ref = doc(db, "assignments", "assign_viana_02");
  await setDoc(
    assignment2Ref,
    {
      id: "assign_viana_02",
      companyId: "company_viana",
      serviceDayId,
      driverId: "r3YwZ5F1f4dfX7u2y4z9a8b7c6d5",
      driverNome: "Manuel Francisco",
      conductorId: "c2YwZ5F1f4dfX7u2y4z9a8b7c6d5",
      conductorNome: "Mateus Lucas",
      vehicleId: "veh_02",
      vehicleMatricula: "LD-92-34-BB",
      routeId: "rot-02",
      routeName: "Viana Sede ⇄ Zango 0",
      tipoServico: "linha_regular",
      prioridade: "normal",
      status: "ACTIVE",
      updatedAt: serverTimestamp(),
    },
    { merge: true }
  );
  console.log("✅ Assignments 'assign_viana_01' e 'assign_viana_02' criados.");

  // 4. SHIFTS
  const shift1Ref = doc(db, "shifts", "shift_viana_01");
  await setDoc(
    shift1Ref,
    {
      id: "shift_viana_01",
      companyId: "company_viana",
      serviceDayId,
      assignmentId: "assign_viana_01",
      assignmentSnapshot: {
        driverId: "r2XwZ5F1f4dfX7u2y4z9a8b7c6d5",
        driverNome: "António Manuel",
        conductorId: "c1XwZ5F1f4dfX7u2y4z9a8b7c6d5",
        conductorNome: "João Pedro",
        vehicleId: "veh_01",
        vehicleMatricula: "LD-45-89-AA",
        routeId: "rot-01",
        routeName: "Estalagem ⇄ Mutamba",
        assignmentVersion: 1,
      },
      startTime: serverTimestamp(),
      status: "ACTIVE",
      updatedAt: serverTimestamp(),
    },
    { merge: true }
  );
  console.log("✅ Shift 'shift_viana_01' ativo com snapshot imutável.");

  console.log("🎉 MIGRAÇÃO DDD HIERÁRQUICA CONCLUÍDA COM SUCESSO!");
  process.exit(0);
}

migrateServiceDayHierarchy().catch((err) => {
  console.error("❌ Erro na migração DDD:", err);
  process.exit(1);
});
