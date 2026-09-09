import { initializeApp } from "firebase/app";
import { getFirestore, doc, setDoc, getDocs, collection, updateDoc } from "firebase/firestore";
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

const ADMIN_USER = {
  uid: "q7i2PHhpA4SRqqJOVSQW9hfOjNB3",
  nome: "Administrador Geral",
  email: "admin@taxiviana.com",
  telefone: "+244 923 000 111",
  tipo: "gestor",
  status: "ativo",
};

const OTHER_LEGACY_USERS = [
  {
    uid: "2U94omCt4OSEUDdbW6aQxxH7gyS2",
    nome: "Naulilia Neto",
    email: "fofa.nareth@gmail.com",
    telefone: "+244 923 111 222",
    tipo: "passageiro",
    status: "ativo",
  },
  {
    uid: "aFw5LecwzZOPkaU7nf4IGYl9RAZ2",
    nome: "Leonildo Caculo",
    email: "leonildo.caculo@gmail.com",
    telefone: "+244 931 999 888",
    tipo: "passageiro",
    status: "ativo",
  },
  {
    uid: "zHAV9Bg9NjOIb2xlfb7jEDqd2xV2",
    nome: "Sasuke Uchiha",
    email: "sasuke@gmail.com",
    telefone: "+244 912 345 678",
    tipo: "motorista",
    status: "ativo",
  },
  {
    uid: "wL2Gs9Fd9zgf48pzY1EaEauojMF2",
    nome: "Walter Caculo",
    email: "waltercaculo8@gmail.com",
    telefone: "+244 924 555 444",
    tipo: "passageiro",
    status: "ativo",
  },
  {
    uid: "T0rVv033Jqaah9zwltGFXJ2GJjA2",
    nome: "Leonardo Rafa",
    email: "leonardorafa83@gmail.com",
    telefone: "+244 923 777 666",
    tipo: "motorista",
    status: "ativo",
  },
  {
    uid: "KVKcSplarSgYyLOPVlPwnTulL4P2",
    nome: "EPAL Project",
    email: "epalproject24@gmail.com",
    telefone: "+244 912 000 999",
    tipo: "cobrador",
    status: "ativo",
  },
  {
    uid: "ngmWfWdIfkZYKXUSBsKMcKiVpy73",
    nome: "Leonardo Hotmail",
    email: "leonardorafa83@hotmail.com",
    telefone: "+244 922 444 333",
    tipo: "passageiro",
    status: "ativo",
  },
];

async function syncAllUsers() {
  console.log("🔄 Autenticando com Conta de Gestor (Admin)...");
  try {
    const cred = await signInWithEmailAndPassword(auth, "admin@taxiviana.com", "AdminViana2026!");
    console.log("✅ Autenticado no Auth! UID Admin:", cred.user.uid);

    console.log("🔄 Passo 1: Criar o documento do Administrador (isOwner rule)...");
    await setDoc(doc(db, "users", cred.user.uid), {
      ...ADMIN_USER,
      uid: cred.user.uid,
      updatedAt: new Date().toISOString()
    }, { merge: true });
    console.log("✅ Documento do Administrador criado com sucesso!");

    console.log("🔄 Passo 2: Sincronizar todos os outros utilizadores como Gestor...");
    for (const u of OTHER_LEGACY_USERS) {
      await setDoc(doc(db, "users", u.uid), {
        ...u,
        updatedAt: new Date().toISOString()
      }, { merge: true });
      console.log(`  -> Sincronizado: ${u.nome} (${u.email}) => ${u.tipo}`);
    }

    console.log("\n🔄 Passo 3: Verificando e corrigindo todos os documentos na coleção 'users'...");
    const snapshot = await getDocs(collection(db, "users"));
    console.log(`Total de documentos na coleção 'users': ${snapshot.docs.length}`);

    for (const docSnap of snapshot.docs) {
      const d = docSnap.data();
      let targetTipo = d.tipo || d.role;

      if (d.email === "sasuke@gmail.com" || d.email === "leonardorafa83@gmail.com") {
        targetTipo = "motorista";
      } else if (d.email === "epalproject24@gmail.com") {
        targetTipo = "cobrador";
      } else if (d.email === "admin@taxiviana.com") {
        targetTipo = "gestor";
      }

      if (targetTipo && d.tipo !== targetTipo) {
        console.log(`  -> Atualizando UID ${docSnap.id} (${d.email}): ${d.tipo} -> ${targetTipo}`);
        await updateDoc(doc(db, "users", docSnap.id), {
          tipo: targetTipo,
          status: d.status || "ativo"
        });
      }
    }

    console.log("\n🎉 TODOS OS UTILIZADORES E CARGOS FORAM SINCRONIZADOS COM SUCESSO NO FIRESTORE!");
  } catch (err) {
    console.error("❌ Erro ao sincronizar utilizadores:", err);
  }
}

syncAllUsers();
