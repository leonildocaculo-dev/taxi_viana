import { initializeApp } from "firebase/app";
import { getFirestore, doc, getDoc, collection, getDocs } from "firebase/firestore";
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

async function testRead() {
  try {
    const cred = await signInWithEmailAndPassword(auth, "admin@taxiviana.com", "AdminViana2026!");
    console.log("Logged in UID:", cred.user.uid);

    const docSnap = await getDoc(doc(db, "users", cred.user.uid));
    console.log("Admin doc exists:", docSnap.exists());
    if (docSnap.exists()) {
      console.log("Admin doc data:", docSnap.data());
    }

    const snapshot = await getDocs(collection(db, "users"));
    console.log("Users count:", snapshot.docs.length);
    snapshot.docs.forEach(d => console.log(d.id, d.data()));
  } catch (err) {
    console.error("Error reading users:", err);
  }
}

testRead();
