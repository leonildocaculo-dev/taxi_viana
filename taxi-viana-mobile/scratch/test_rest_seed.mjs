import { initializeApp } from "firebase/app";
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

const PROJECT_ID = "taxi-viana-e585e";

async function runRestSeed() {
  try {
    console.log("🔒 Autenticando com Firebase Auth...");
    const cred = await signInWithEmailAndPassword(auth, "admin@taxiviana.com", "AdminViana2026!");
    const token = await cred.user.getIdToken();
    const uid = cred.user.uid;
    console.log(`✅ Autenticado! UID: ${uid}`);

    // Povoar documento do utilizador no REST
    const url = `https://firestore.googleapis.com/v1/projects/${PROJECT_ID}/databases/(default)/documents/users/${uid}?updateMask.fieldPaths=uid&updateMask.fieldPaths=nome&updateMask.fieldPaths=email&updateMask.fieldPaths=tipo&updateMask.fieldPaths=status`;

    const body = {
      fields: {
        uid: { stringValue: uid },
        nome: { stringValue: "Administração Geral (Viana)" },
        email: { stringValue: "admin@taxiviana.com" },
        tipo: { stringValue: "gestor" },
        status: { stringValue: "ativo" }
      }
    };

    const resp = await fetch(url, {
      method: "PATCH",
      headers: {
        "Authorization": `Bearer ${token}`,
        "Content-Type": "application/json"
      },
      body: JSON.stringify(body)
    });

    const resJson = await resp.json();
    console.log("RESPOSTA REST FIRESTORE:", JSON.stringify(resJson, null, 2));
  } catch (err) {
    console.error("Erro no teste REST:", err);
  }
}

runRestSeed();
