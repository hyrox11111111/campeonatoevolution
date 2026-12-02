import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
import {
  getFirestore, initializeFirestore, persistentLocalCache, persistentMultipleTabManager
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";
import { getAuth } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import { firebaseConfig } from "./config.js";

const app = initializeApp(firebaseConfig);

// Cache no aparelho: se a internet cair, os lançamentos ficam guardados e são enviados quando ela voltar.
// Se o navegador não permitir (ex.: aba anônima), segue funcionando sem o cache.
let firestore;
try {
  firestore = initializeFirestore(app, {
    localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() })
  });
} catch (e) {
  console.warn("Cache offline indisponível; seguindo sem ele.", e);
  firestore = getFirestore(app);
}
export const db = firestore;
export const auth = getAuth(app);
