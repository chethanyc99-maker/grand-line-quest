import { initializeApp } from 'firebase/app';
import { getAuth } from 'firebase/auth';
import { getFirestore } from 'firebase/firestore';

const envVal = (key) => (import.meta.env[key] ?? '').toString().trim();
const isPlaceholder = (val) =>
  !val || /^PASTE_.*_HERE$/i.test(val) || /^YOUR_.*$/i.test(val);

const firebaseConfig = {
  apiKey: envVal('VITE_FIREBASE_API_KEY'),
  authDomain: envVal('VITE_FIREBASE_AUTH_DOMAIN'),
  projectId: envVal('VITE_FIREBASE_PROJECT_ID'),
  storageBucket: envVal('VITE_FIREBASE_STORAGE_BUCKET'),
  messagingSenderId: envVal('VITE_FIREBASE_MESSAGING_SENDER_ID'),
  appId: envVal('VITE_FIREBASE_APP_ID')
};

export const isFirebaseConfigured = Boolean(
  !isPlaceholder(firebaseConfig.apiKey) && !isPlaceholder(firebaseConfig.projectId)
);

let app = null;
let auth = null;
let db = null;

if (isFirebaseConfigured) {
  try {
    app = initializeApp(firebaseConfig);
    auth = getAuth(app);
    db = getFirestore(app);
  } catch (err) {
    console.warn('[Firebase] Initialization failed — using Local Save Mode:', err?.message || err);
    app = null;
    auth = null;
    db = null;
  }
}

export { app, auth, db };
