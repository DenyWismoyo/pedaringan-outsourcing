// src/lib/firebase.ts
import { initializeApp, getApps, getApp } from "firebase/app";
import { getAuth } from "firebase/auth";
import { getFirestore } from "firebase/firestore";
import { getStorage } from "firebase/storage";

// Mengambil konfigurasi dari Environment Variables (.env.local)
const firebaseConfig = {
  apiKey: process.env.NEXT_PUBLIC_FIREBASE_API_KEY,
  authDomain: process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN,
  projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID,
  storageBucket: process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: process.env.NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID,
  appId: process.env.NEXT_PUBLIC_FIREBASE_APP_ID,
  measurementId: process.env.NEXT_PUBLIC_FIREBASE_MEASUREMENT_ID
};

// Cek apakah API Key berhasil dimuat dari .env.local
if (!firebaseConfig.apiKey) {
  console.error(
    "🔥 FIREBASE ERROR: API Key tidak ditemukan! \n" +
    "1. Pastikan file .env.local ada di root folder (sejajar dengan package.json).\n" +
    "2. Pastikan isi .env.local sudah benar.\n" +
    "3. COBA RESTART SERVER (Ctrl + C lalu npm run dev)."
  );
} else {
  console.log("✅ Firebase Config loaded successfully for Project:", firebaseConfig.projectId);
}

// 1. Inisialisasi App (Singleton pattern untuk Next.js)
const app = !getApps().length ? initializeApp(firebaseConfig) : getApp();

// 2. Setup Auth & Storage (Mendukung custom bucket seperti 'pedaringan')
export const auth = getAuth(app);
const bucketName = firebaseConfig.storageBucket?.trim();
export const storage = bucketName
  ? getStorage(app, bucketName.startsWith("gs://") ? bucketName : `gs://${bucketName}`)
  : getStorage(app);

// 3. Setup Firestore Dinamis (Mendukung named database 'pedaringan')
const dbId = process.env.NEXT_PUBLIC_FIREBASE_DATABASE_ID;

export const db = (dbId && dbId.trim() !== "")
  ? getFirestore(app, dbId.trim())
  : getFirestore(app);
