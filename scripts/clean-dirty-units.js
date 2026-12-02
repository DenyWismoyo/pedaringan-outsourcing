/**
 * SCRIPT PEMBERSIHAN DATA GHOST UNIT PEKERJA
 * Menghapus assignedUnitId dari pekerja yang unitnya tidak sinkron dengan SPK saat ini,
 * atau pekerja yang sudah tidak berada di SPK namun masih menempel di unit lama.
 *
 * Cara Pakai:
 * node scripts/clean-dirty-units.js
 */

const admin = require('firebase-admin');
const serviceAccount = require('./serviceAccountKey.json');

admin.initializeApp({
  credential: admin.credential.cert(serviceAccount)
});

const db = admin.firestore();

async function cleanDirtyUnits() {
  console.log("===================================================");
  console.log("   MEMBERSIHKAN DATA PEKERJA (GHOST UNITS)");
  console.log("===================================================");

  try {
    // 1. Ambil data semua SPK dan petakan Work Units-nya
    console.log("-> Mengambil data SPK...");
    const spkSnapshot = await db.collection('spks').get();
    const spkData = {};
    
    spkSnapshot.forEach(doc => {
      const data = doc.data();
      // Simpan array ID dari workUnits yang valid untuk SPK ini
      const validUnitIds = (data.workUnits || []).map(u => u.unitId);
      spkData[doc.id] = { validUnitIds };
    });
    console.log(`   Ditemukan ${spkSnapshot.size} SPK.`);

    // 2. Ambil data semua pekerja
    console.log("-> Mengambil data Pekerja...");
    const workersSnapshot = await db.collection('workers').get();
    console.log(`   Ditemukan ${workersSnapshot.size} Pekerja.`);

    // 3. Proses pengecekan
    const batch = db.batch();
    let dirtyCount = 0;

    workersSnapshot.forEach(doc => {
      const worker = doc.data();
      let isDirty = false;

      // KASUS 1: Pekerja tidak ada di SPK (atau unassigned), tapi masih punya assignedUnitId
      if (!worker.currentSpkId || worker.currentSpkId === "unassigned") {
        if (worker.assignedUnitId) {
          console.log(`   ⚠️ [GHOST UNIT] ${worker.fullName} (${worker.id}): Tidak di SPK tapi nempel di unit ${worker.assignedUnitId}`);
          isDirty = true;
        }
      } 
      // KASUS 2: Pekerja ada di SPK, tapi assignedUnitId bukan milik SPK tersebut
      else if (worker.currentSpkId && worker.assignedUnitId) {
        const spk = spkData[worker.currentSpkId];
        
        if (!spk) {
          // SPK tidak ditemukan sama sekali di database!
          console.log(`   ⚠️ [ORPHAN SPK] ${worker.fullName} (${worker.id}): Berada di SPK ${worker.currentSpkId} yang tidak valid/dihapus.`);
          isDirty = true;
        } else if (!spk.validUnitIds.includes(worker.assignedUnitId)) {
          // Unit ID-nya tidak ada di dalam daftar unit SPK saat ini
          console.log(`   ⚠️ [MISMATCH UNIT] ${worker.fullName} (${worker.id}): SPK valid, tapi unit ${worker.assignedUnitId} bukan milik SPK ini.`);
          isDirty = true;
        }
      }

      // Jika data kotor, masukkan ke batch pembersihan
      if (isDirty) {
        const docRef = db.collection('workers').doc(doc.id);
        batch.update(docRef, {
          assignedUnitId: null,
          assignedUnitName: null,
          unit: "Tanpa Unit",
          updatedAt: admin.firestore.FieldValue.serverTimestamp()
        });
        dirtyCount++;
      }
    });

    // 4. Eksekusi Batch Update
    if (dirtyCount > 0) {
      console.log(`\n-> Ditemukan ${dirtyCount} data pekerja yang kotor. Melakukan pembersihan...`);
      await batch.commit();
      console.log("✅ Pembersihan selesai dan berhasil disimpan!");
    } else {
      console.log("\n✅ Database bersih! Tidak ada pekerja yang menempel di unit yang salah.");
    }

  } catch (error) {
    console.error("❌ Terjadi kesalahan saat pembersihan:", error);
  }
}

cleanDirtyUnits();
