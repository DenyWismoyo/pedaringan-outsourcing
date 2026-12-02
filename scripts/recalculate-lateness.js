/**
 * SCRIPT REKALKULASI KETERLAMBATAN ABSENSI (SESI 1 & SESI 2)
 *
 * Menghitung ulang status keterlambatan (isLate, lateMinutes, shift2IsLate, shift2LateMinutes)
 * pada koleksi `attendance_logs` berdasarkan jam masuk aktual (Date) dan jadwal SPK/Jabatan.
 *
 * Penggunaan:
 *   1. Mode Simulasi / Dry-Run (Default, AMAN, tidak mengubah database):
 *      node scripts/recalculate-lateness.js
 *      node scripts/recalculate-lateness.js --month=2026-10
 *
 *   2. Mode Eksekusi / Live Update (Menulis ke Firestore):
 *      node scripts/recalculate-lateness.js --month=2026-10 --apply
 */

const admin = require('firebase-admin');
const path = require('path');
const serviceAccount = require(path.join(__dirname, 'serviceAccountKey.json'));

if (!admin.apps.length) {
  admin.initializeApp({
    credential: admin.credential.cert(serviceAccount)
  });
}

const db = admin.firestore();

// --- PARSER WAKTU & RUMUS KETERLAMBATAN (SESUAI src/lib/attendance-lateness.ts) ---

function parseScheduleTime(timeStr) {
  if (!timeStr) return null;
  const match = String(timeStr).trim().match(/^(\d{1,2})[:.](\d{2})/);
  if (!match) return null;
  const h = Number(match[1]);
  const m = Number(match[2]);
  if (h > 23 || m > 59) return null;
  return { h, m };
}

function calculateLateness(checkIn, scheduleTime, tolerance) {
  const parsed = parseScheduleTime(scheduleTime);
  if (!checkIn || !(checkIn instanceof Date) || isNaN(checkIn.getTime()) || !parsed) {
    return { isLate: false, lateMinutes: 0, scheduledAt: null };
  }

  const tol = Math.max(0, Number(tolerance) || 0);

  // Normalisasi detik ke 0 untuk granularitas menit yang adil
  const checkInMinute = new Date(checkIn);
  checkInMinute.setSeconds(0, 0);
  checkInMinute.setMilliseconds(0);

  // Cari anchor kemunculan jadwal (-1, 0, +1 hari) yang paling dekat dengan waktu check-in
  let anchor = null;
  let bestDiff = Infinity;
  for (const dayOffset of [-1, 0, 1]) {
    const candidate = new Date(checkInMinute);
    candidate.setDate(candidate.getDate() + dayOffset);
    candidate.setHours(parsed.h, parsed.m, 0, 0);
    const diff = Math.abs(checkInMinute.getTime() - candidate.getTime());
    if (diff < bestDiff) {
      bestDiff = diff;
      anchor = candidate;
    }
  }

  if (!anchor) return { isLate: false, lateMinutes: 0, scheduledAt: null };

  const diffMinutes = Math.round((checkInMinute.getTime() - anchor.getTime()) / 60000);
  const isLate = diffMinutes > tol;

  return { isLate, lateMinutes: isLate ? diffMinutes : 0, scheduledAt: anchor };
}

function formatHHmm(date) {
  if (!date) return "--:--";
  const h = String(date.getHours()).padStart(2, '0');
  const m = String(date.getMinutes()).padStart(2, '0');
  return `${h}:${m}`;
}

function formatDateYMD(date) {
  if (!date) return "-";
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

// --- PARSING ARGUMEN CLI ---
const args = process.argv.slice(2);
const isApply = args.includes('--apply');
const monthArg = args.find(a => a.startsWith('--month='));
const startArg = args.find(a => a.startsWith('--startDate='));
const endArg = args.find(a => a.startsWith('--endDate='));

let startDate;
let endDate;

if (startArg && endArg) {
  startDate = new Date(startArg.split('=')[1] + 'T00:00:00');
  endDate = new Date(endArg.split('=')[1] + 'T23:59:59');
} else {
  // Default: Oktober 2026 atau bulan yang ditentukan lewat --month=YYYY-MM
  const targetMonthStr = monthArg ? monthArg.split('=')[1] : '2026-10';
  const [year, month] = targetMonthStr.split('-').map(Number);
  startDate = new Date(year, month - 1, 1, 0, 0, 0);
  endDate = new Date(year, month, 0, 23, 59, 59); // Akhir bulan
}

async function run() {
  console.log("===============================================================");
  console.log(` REKALKULASI KETERLAMBATAN PRESENSI [${isApply ? '🔥 LIVE UPDATE' : '🔍 MODE SIMULASI (DRY-RUN)'}]`);
  console.log("===============================================================");
  console.log(` Rentang Tanggal : ${formatDateYMD(startDate)} s/d ${formatDateYMD(endDate)}`);
  console.log(` Status Mode     : ${isApply ? 'Akan menulis perubahan ke Firestore' : 'Hanya membaca data & membandingkan (database AMAN)'}`);
  console.log("---------------------------------------------------------------\n");

  // 1. Ambil seluruh data SPK
  console.log("-> [1/4] Memuat data SPK...");
  const spkSnap = await db.collection('spk').get();
  const spkMap = {};
  spkSnap.forEach(doc => {
    spkMap[doc.id] = { id: doc.id, ...doc.data() };
  });
  console.log(`   Ditemukan ${spkSnap.size} data SPK.`);

  // 2. Ambil seluruh data Pekerja
  console.log("-> [2/4] Memuat data Pekerja...");
  const workerSnap = await db.collection('workers').get();
  const workerMap = {};
  workerSnap.forEach(doc => {
    workerMap[doc.id] = { id: doc.id, ...doc.data() };
  });
  console.log(`   Ditemukan ${workerSnap.size} data Pekerja.`);

  // 3. Query attendance_logs dalam rentang tanggal
  console.log("-> [3/4] Mengambil log absensi pada rentang tanggal...");
  const logSnap = await db.collection('attendance_logs')
    .where('date', '>=', admin.firestore.Timestamp.fromDate(startDate))
    .where('date', '<=', admin.firestore.Timestamp.fromDate(endDate))
    .get();

  console.log(`   Ditemukan ${logSnap.size} log absensi untuk dianalisis.\n`);

  // 4. Analisis & Hitung Ulang
  console.log("-> [4/4] Menjalankan rekalkulasi keterlambatan...\n");

  const toUpdate = [];
  let alreadyCorrect = 0;
  let skippedNonPresent = 0;
  let changedFromLateToOnTime = 0;
  let changedFromOnTimeToLate = 0;
  let minutesAdjustedCount = 0;

  for (const doc of logSnap.docs) {
    const data = doc.data();

    // Hanya evaluasi status 'present' (sakit/izin tidak memiliki status telat)
    if (data.status !== 'present') {
      skippedNonPresent++;
      continue;
    }

    const logDate = data.date?.toDate ? data.date.toDate() : new Date(data.date);
    const checkInDate = data.checkInTime?.toDate ? data.checkInTime.toDate() : (data.checkInTime ? new Date(data.checkInTime) : null);
    const shift2CheckInDate = data.shift2CheckInTime?.toDate ? data.shift2CheckInTime.toDate() : (data.shift2CheckInTime ? new Date(data.shift2CheckInTime) : null);

    // Cari konfigurasi SPK dan Jabatan
    const spk = spkMap[data.spkId] || null;
    const worker = workerMap[data.workerId] || null;

    let schedule = spk?.defaultSchedule || { checkIn: "08:00", checkOut: "16:00", lateTolerance: 15 };
    if (worker?.currentSpkRequirementId && spk?.requirements) {
      const req = spk.requirements.find(r => r.id === worker.currentSpkRequirementId);
      if (req?.schedule) schedule = req.schedule;
    }

    // Evaluasi Sesi 1
    let targetIsLate = false;
    let targetLateMinutes = 0;
    const s1Time = data.scheduledCheckIn || schedule.checkIn || "08:00";
    const s1Tol = data.lateToleranceUsed !== undefined ? data.lateToleranceUsed : (schedule.lateTolerance ?? 15);

    if (checkInDate) {
      const res1 = calculateLateness(checkInDate, s1Time, s1Tol);
      targetIsLate = res1.isLate;
      targetLateMinutes = res1.lateMinutes;
    }

    // Evaluasi Sesi 2
    let targetShift2IsLate = false;
    let targetShift2LateMinutes = 0;
    const s2Time = data.shift2ScheduledCheckIn || schedule.shift2CheckIn || "13:00";
    const s2Tol = data.lateToleranceUsed !== undefined ? data.lateToleranceUsed : (schedule.lateTolerance ?? 15);

    if (shift2CheckInDate) {
      const res2 = calculateLateness(shift2CheckInDate, s2Time, s2Tol);
      targetShift2IsLate = res2.isLate;
      targetShift2LateMinutes = res2.lateMinutes;
    }

    // Nilai tersimpan saat ini di database
    const currentIsLate = !!data.isLate;
    const currentLateMinutes = Number(data.lateMinutes) || 0;
    const currentShift2IsLate = !!data.shift2IsLate;
    const currentShift2LateMinutes = Number(data.shift2LateMinutes) || 0;

    const isDifferent =
      currentIsLate !== targetIsLate ||
      currentLateMinutes !== targetLateMinutes ||
      currentShift2IsLate !== targetShift2IsLate ||
      currentShift2LateMinutes !== targetShift2LateMinutes;

    if (!isDifferent) {
      alreadyCorrect++;
      continue;
    }

    // Klasifikasi perubahan untuk statistik
    if (currentIsLate && !targetIsLate) changedFromLateToOnTime++;
    if (!currentIsLate && targetIsLate) changedFromOnTimeToLate++;
    if (currentLateMinutes !== targetLateMinutes || currentShift2LateMinutes !== targetShift2LateMinutes) {
      minutesAdjustedCount++;
    }

    toUpdate.push({
      id: doc.id,
      workerName: data.workerName || worker?.fullName || "Pekerja",
      spkTitle: data.spkTitle || spk?.title || "-",
      dateStr: formatDateYMD(logDate),
      checkInStr: formatHHmm(checkInDate),
      shift2CheckInStr: formatHHmm(shift2CheckInDate),
      s1Schedule: `${s1Time} (tol ${s1Tol}m)`,
      s2Schedule: `${s2Time} (tol ${s2Tol}m)`,
      oldState: {
        isLate: currentIsLate,
        lateMinutes: currentLateMinutes,
        shift2IsLate: currentShift2IsLate,
        shift2LateMinutes: currentShift2LateMinutes
      },
      newState: {
        isLate: targetIsLate,
        lateMinutes: targetLateMinutes,
        shift2IsLate: targetShift2IsLate,
        shift2LateMinutes: targetShift2LateMinutes
      }
    });
  }

  // Tampilkan daftar data yang berbeda
  if (toUpdate.length === 0) {
    console.log("✅ SEMUA DATA SUDAH SESUAI! Tidak ada status keterlambatan yang keliru pada rentang ini.");
  } else {
    console.log(`⚠️  DITEMUKAN ${toUpdate.length} DOKUMEN YANG STATUSNYA PERLU DIKOREKSI:\n`);
    toUpdate.forEach((item, idx) => {
      console.log(`[#${idx + 1}] ID: ${item.id} | ${item.dateStr} | ${item.workerName}`);
      console.log(`     Proyek/SPK   : ${item.spkTitle}`);
      if (item.checkInStr !== "--:--") {
        const oldTxt = item.oldState.isLate ? `TERLAMBAT (${item.oldState.lateMinutes}m)` : 'TEPAT WAKTU';
        const newTxt = item.newState.isLate ? `TERLAMBAT (${item.newState.lateMinutes}m)` : 'TEPAT WAKTU';
        console.log(`     Sesi 1 Masuk : ${item.checkInStr} | Jadwal: ${item.s1Schedule} ➔ [${oldTxt}] menjadi [${newTxt}]`);
      }
      if (item.shift2CheckInStr !== "--:--") {
        const oldTxt = item.oldState.shift2IsLate ? `TERLAMBAT S2 (${item.oldState.shift2LateMinutes}m)` : 'TEPAT WAKTU S2';
        const newTxt = item.newState.shift2IsLate ? `TERLAMBAT S2 (${item.newState.shift2LateMinutes}m)` : 'TEPAT WAKTU S2';
        console.log(`     Sesi 2 Masuk : ${item.shift2CheckInStr} | Jadwal: ${item.s2Schedule} ➔ [${oldTxt}] menjadi [${newTxt}]`);
      }
      console.log("");
    });
  }

  // Ringkasan Statistik
  console.log("===============================================================");
  console.log("                      RINGKASAN AUDIT");
  console.log("===============================================================");
  console.log(` Total Log Dianalisis       : ${logSnap.size}`);
  console.log(` Sudah Sesuai (Akurat)      : ${alreadyCorrect}`);
  console.log(` Log Izin / Sakit (Dilewati): ${skippedNonPresent}`);
  console.log(` Perlu Koreksi              : ${toUpdate.length}`);
  console.log(`   - Salah Telat (➔ Tepat)  : ${changedFromLateToOnTime}`);
  console.log(`   - Belum Telat (➔ Telat)  : ${changedFromOnTimeToLate}`);
  console.log(`   - Penyesuaian Menit Sesi : ${minutesAdjustedCount}`);
  console.log("---------------------------------------------------------------");

  // Jika mode LIVE UPDATE (--apply)
  if (isApply && toUpdate.length > 0) {
    console.log("\n🚀 Mengeksekusi penulisan update ke Firestore secara batch...");

    const batchSize = 400;
    for (let i = 0; i < toUpdate.length; i += batchSize) {
      const chunk = toUpdate.slice(i, i + batchSize);
      const batch = db.batch();

      chunk.forEach(item => {
        const ref = db.collection('attendance_logs').doc(item.id);
        batch.update(ref, {
          isLate: item.newState.isLate,
          lateMinutes: item.newState.lateMinutes,
          shift2IsLate: item.newState.shift2IsLate,
          shift2LateMinutes: item.newState.shift2LateMinutes,
          recalculatedAt: admin.firestore.FieldValue.serverTimestamp(),
          recalculateNote: "Auto-recalculated via lateness correction script"
        });
      });

      await batch.commit();
      console.log(`   -> Berhasil menyimpan batch ${Math.min(i + batchSize, toUpdate.length)}/${toUpdate.length}`);
    }

    console.log("\n✅ SEMUA PERUBAHAN BERHASIL DITERAPKAN KE DATABASE FIRESTORE!");
  } else if (!isApply && toUpdate.length > 0) {
    console.log("\nℹ️  CATATAN: Ini adalah SIMULASI (Dry-Run). Database BELUM diubah.");
    console.log("    Untuk menerapkan perubahan ini ke Firestore, jalankan perintah:");
    console.log(`    node scripts/recalculate-lateness.js --startDate=${formatDateYMD(startDate)} --endDate=${formatDateYMD(endDate)} --apply\n`);
  }
}

run().catch(err => {
  console.error("❌ Terjadi kesalahan saat rekalkulasi:", err);
  process.exit(1);
});
