/**
 * SCRIPT MIGRASI DATA FIREBASE
 * Dari: Database (default) -> Ke: Database presensiparuhwaktu
 * * Cara Pakai:
 * 1. Download Service Account Key dari Firebase Console -> Project Settings -> Service Accounts.
 * 2. Simpan file json tersebut dengan nama 'serviceAccountKey.json' di folder yang sama dengan script ini.
 * 3. Jalankan: node scripts/migrate-data.js
 */

const admin = require('firebase-admin');
const serviceAccount = require('./serviceAccountKey.json'); // Pastikan file ini ada!

// 1. Inisialisasi App Admin
admin.initializeApp({
  credential: admin.credential.cert(serviceAccount)
});

// 2. Koneksi ke Dua Database
// Database Sumber (Default)
const sourceDb = admin.firestore(); 

// Database Tujuan (presensiparuhwaktu)
const targetDb = admin.firestore(admin.app(), 'presensiparuhwaktu');

// --- KONFIGURASI: DAFTAR KOLEKSI YANG MAU DIPINDAHKAN ---
// Masukkan nama koleksi yang ingin Anda copy di sini.
const COLLECTIONS_TO_MIGRATE = [
  'artifacts',      // Pengaturan Perusahaan
];

/**
 * Fungsi untuk menyalin satu koleksi
 */
async function migrateCollection(collectionName) {
  console.log(`\n🚀 Memulai migrasi koleksi: [${collectionName}]...`);
  
  try {
    const snapshot = await sourceDb.collection(collectionName).get();
    
    if (snapshot.empty) {
      console.log(`   ⚠️ Koleksi '${collectionName}' kosong di database sumber.`);
      return;
    }

    let count = 0;
    const batchSize = 500; // Batas batch Firestore
    let batch = targetDb.batch();
    let batchCount = 0;

    for (const doc of snapshot.docs) {
      const data = doc.data();
      const docRef = targetDb.collection(collectionName).doc(doc.id);
      
      batch.set(docRef, data);
      count++;
      batchCount++;

      // Commit jika batch penuh
      if (batchCount >= batchSize) {
        await batch.commit();
        console.log(`   ...menyimpan ${count} dokumen...`);
        batch = targetDb.batch();
        batchCount = 0;
      }
    }

    // Commit sisa batch
    if (batchCount > 0) {
      await batch.commit();
    }

    console.log(`✅ Selesai! Berhasil memindahkan ${count} dokumen dari '${collectionName}'.`);
  } catch (error) {
    console.error(`❌ Gagal memigrasi koleksi '${collectionName}':`, error);
  }
}

/**
 * Fungsi Utama
 */
async function main() {
  console.log("===================================================");
  console.log("   MIGRASI DATABASE FIREBASE INTER-PROJECT");
  console.log("   From: (default) -> To: presensiparuhwaktu");
  console.log("===================================================");

  for (const col of COLLECTIONS_TO_MIGRATE) {
    await migrateCollection(col);
  }

  console.log("\n✨ Semua proses selesai.");
}

main();