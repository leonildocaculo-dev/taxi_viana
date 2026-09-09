import { initializeApp } from "firebase/app";
import { getFirestore, collection, getDocs, doc, setDoc, addDoc, serverTimestamp } from "firebase/firestore";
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

const DEFAULT_ROUTE_STOPS = [
  // Rota Estalagem ⇄ Mutamba
  { routeId: "rot-01", routeName: "Estalagem ⇄ Mutamba", stopId: "parag-estalagem", stopName: "Estalagem", ordemParagem: 1, distanciaProximaKm: 5.2, tempoMedioMin: 10, tarifaParcialKzs: 300, ativa: true },
  { routeId: "rot-01", routeName: "Estalagem ⇄ Mutamba", stopId: "parag-viana-sede", stopName: "Mercado de Viana", ordemParagem: 2, distanciaProximaKm: 8.5, tempoMedioMin: 15, tarifaParcialKzs: 450, ativa: true },
  { routeId: "rot-01", routeName: "Estalagem ⇄ Mutamba", stopId: "parag-rocha-pinto", stopName: "Rocha Pinto", ordemParagem: 3, distanciaProximaKm: 12.0, tempoMedioMin: 20, tarifaParcialKzs: 700, ativa: true },

  // Rota Estalagem ⇄ Zango
  { routeId: "rot-02", routeName: "Estalagem ⇄ Zango 0 a 5", stopId: "parag-estalagem", stopName: "Estalagem", ordemParagem: 1, distanciaProximaKm: 4.0, tempoMedioMin: 8, tarifaParcialKzs: 300, ativa: true },
  { routeId: "rot-02", routeName: "Estalagem ⇄ Zango 0 a 5", stopId: "parag-zango-0", stopName: "Zango 0", ordemParagem: 2, distanciaProximaKm: 3.5, tempoMedioMin: 7, tarifaParcialKzs: 300, ativa: true },
  { routeId: "rot-02", routeName: "Estalagem ⇄ Zango 0 a 5", stopId: "parag-zango-1", stopName: "Zango 1", ordemParagem: 3, distanciaProximaKm: 3.0, tempoMedioMin: 6, tarifaParcialKzs: 300, ativa: true },

  // Rota Mercado de Viana ⇄ Baía
  { routeId: "rot-03", routeName: "Mercado de Viana ⇄ Baía", stopId: "parag-viana-sede", stopName: "Mercado de Viana", ordemParagem: 1, distanciaProximaKm: 3.0, tempoMedioMin: 7, tarifaParcialKzs: 300, ativa: true },
  { routeId: "rot-03", routeName: "Mercado de Viana ⇄ Baía", stopId: "parag-baia", stopName: "Baía", ordemParagem: 2, distanciaProximaKm: 4.2, tempoMedioMin: 9, tarifaParcialKzs: 300, ativa: true },
];

async function runMigration() {
  try {
    console.log("🔒 Autenticando Administrador...");
    await signInWithEmailAndPassword(auth, "admin@taxiviana.com", "AdminViana2026!");
    console.log("✅ Autenticado com sucesso!");

    // 1. POVOAR COLEÇÃO route_stops
    console.log("\n🚏 Povoando coleção 'route_stops' (Relação Rota ⇄ Paragem)...");
    const routeStopsSnap = await getDocs(collection(db, "route_stops"));
    if (routeStopsSnap.empty) {
      for (const item of DEFAULT_ROUTE_STOPS) {
        await addDoc(collection(db, "route_stops"), {
          ...item,
          createdAt: serverTimestamp(),
        });
      }
      console.log(`✅ ${DEFAULT_ROUTE_STOPS.length} junções 'route_stops' criadas com sucesso.`);
    } else {
      console.log(`ℹ️ Coleção 'route_stops' já possui ${routeStopsSnap.docs.length} documentos.`);
    }

    // 2. MIGRAÇÃO DA COLEÇÃO rides -> trip_requests, trips, trip_events
    console.log("\n🚕 Verificando dados da coleção legada 'rides'...");
    const ridesSnap = await getDocs(collection(db, "rides"));
    console.log(`TOTAL REGISTOS EM 'rides': ${ridesSnap.docs.length}`);

    let countRequests = 0;
    let countTrips = 0;
    let countEvents = 0;

    for (const docSnap of ridesSnap.docs) {
      const data = docSnap.data();
      const legacyId = docSnap.id;

      // a) Criar trip_request equivalente se ainda não existir
      const reqRef = doc(db, "trip_requests", legacyId);
      const reqSnap = await getDocs(collection(db, "trip_requests"));
      const reqExists = reqSnap.docs.some(d => d.id === legacyId);

      if (!reqExists) {
        let reqStatus = "waiting";
        if (data.status === "em_curso" || data.status === "concluida") {
          reqStatus = "accepted";
        } else if (data.status === "cancelada") {
          reqStatus = "cancelled";
        }

        await setDoc(reqRef, {
          passengerId: data.passengerId || "passageiro_legacy",
          passengerNome: data.passengerNome || "Passageiro Viana",
          pickupLocation: data.pickup || { latitude: -8.9174, longitude: 13.3468 },
          destinationLocation: data.destination || { latitude: -8.8402, longitude: 13.2323 },
          originStopName: data.pickup?.address || "Estalagem",
          destinationStopName: data.destination?.address || "Zango 0",
          estimatedCost: data.estimatedCost || 300,
          status: reqStatus,
          createdAt: data.createdAt || serverTimestamp(),
          updatedAt: serverTimestamp(),
        }, { merge: true });
        countRequests++;
      }

      // b) Se a viagem estiver em curso ou concluída, criar documento em 'trips'
      if (data.status === "em_curso" || data.status === "concluida") {
        const tripRef = doc(db, "trips", legacyId);
        const tripStatus = data.status === "concluida" ? "completed" : "started";

        await setDoc(tripRef, {
          tripRequestId: legacyId,
          driverId: data.driverId || "driver_legacy",
          driverNome: data.driverNome || "Motorista Viana",
          vehicleId: data.vehicleId || "veic_legacy",
          passengerId: data.passengerId || "passageiro_legacy",
          passengerNome: data.passengerNome || "Passageiro Viana",
          tarifaKzs: data.estimatedCost || 300,
          metodoPagamento: data.metodoPagamento || "dinheiro",
          statusPagamento: data.statusPagamento || "pago",
          status: tripStatus,
          createdAt: data.createdAt || serverTimestamp(),
          updatedAt: serverTimestamp(),
        }, { merge: true });
        countTrips++;
      }

      // c) Registar evento em trip_events
      await addDoc(collection(db, "trip_events"), {
        tripId: legacyId,
        requestId: legacyId,
        userId: data.passengerId || "system",
        userNome: data.passengerNome || "Passageiro Viana",
        userTipo: "passageiro",
        tipo: "request_created",
        descricao: "Pedido de viagem migrado do sistema legado",
        timestamp: data.createdAt || serverTimestamp(),
      });
      countEvents++;
    }

    console.log("\n🎉 MIGRAÇÃO CONCLUÍDA COM SUCESSO!");
    console.log(`- trip_requests criados/atualizados: ${countRequests}`);
    console.log(`- trips ativas/concluídas migradas: ${countTrips}`);
    console.log(`- trip_events registados: ${countEvents}`);
  } catch (err) {
    console.error("❌ Erro durante a migração:", err);
  }
}

runMigration();
