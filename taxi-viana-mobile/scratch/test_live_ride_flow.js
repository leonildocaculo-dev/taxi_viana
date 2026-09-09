const { initializeApp } = require("firebase/app");
const { getFirestore, collection, addDoc, serverTimestamp, doc, updateDoc } = require("firebase/firestore");

const firebaseConfig = {
  apiKey: process.env.EXPO_PUBLIC_FIREBASE_API_KEY,
  authDomain: process.env.EXPO_PUBLIC_FIREBASE_AUTH_DOMAIN,
  projectId: process.env.EXPO_PUBLIC_FIREBASE_PROJECT_ID,
  storageBucket: process.env.EXPO_PUBLIC_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: process.env.EXPO_PUBLIC_FIREBASE_MESSAGING_SENDER_ID,
  appId: process.env.EXPO_PUBLIC_FIREBASE_APP_ID,
};

const app = initializeApp(firebaseConfig);
const db = getFirestore(app);

async function testRideFlow() {
  console.log("=== TESTANDO FLUXO COMPLETO DE CHAMAMENTO DE TÁXI ===");

  // 1. Passageiro solicita corrida
  const rideData = {
    passengerId: "2U94omCt4OSEUDdbW6aQxxH7gyS2",
    passengerNome: "Leonildo Mulanga Caculo",
    pickup: { latitude: -8.9174, longitude: 13.3468, address: "Calemba 2" },
    destination: { latitude: -8.8402, longitude: 13.2323, address: "Cazenga" },
    distanceKm: 8.5,
    estimatedCost: 350,
    metodoPagamento: "dinheiro",
    statusPagamento: "pendente",
    status: "pendente",
    calcMethod: "fixed_route",
    createdAt: serverTimestamp(),
  };

  const docRef = await addDoc(collection(db, "rides"), rideData);
  console.log("1. ✅ Corrida criada no Firestore com ID:", docRef.id);

  // 2. Motorista aceita corrida após 2 segundos
  setTimeout(async () => {
    console.log("2. 🚖 Motorista (Sasuke Uchiha) a aceitar corrida...");
    await updateDoc(doc(db, "rides", docRef.id), {
      driverId: "zHAV9Bg9NjOIb2xlfb7jEDqd2xV2",
      driverNome: "Sasuke Uchiha",
      status: "em_curso",
      acceptedAt: serverTimestamp(),
    });
    console.log("2. ✅ Corrida aceite e em curso!");
  }, 2000);

  // 3. Motorista/Cobrador conclui viagem após 4 segundos
  setTimeout(async () => {
    console.log("3. 🏁 Motorista a concluir viagem e receber tarifa...");
    await updateDoc(doc(db, "rides", docRef.id), {
      status: "concluida",
      statusPagamento: "pago",
      completedAt: serverTimestamp(),
    });
    console.log("3. 🎉 Viagem concluída com sucesso!");
    process.exit(0);
  }, 4000);
}

testRideFlow().catch(console.error);
