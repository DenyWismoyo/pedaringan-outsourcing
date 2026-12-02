// LOKASI FILE: src/services/attendanceService.ts
import { 
    collection, 
    addDoc, 
    getDocs, 
    query, 
    orderBy, 
    Timestamp,
    where,
    limit,
    startAfter, 
    updateDoc,
    doc,
    getDoc,
    writeBatch,
    QueryDocumentSnapshot,
    getCountFromServer,
    serverTimestamp
  } from "firebase/firestore";
import { ref, uploadBytes, getDownloadURL } from "firebase/storage";
import { db, storage } from "@/lib/firebase";

import { AttendanceLog, ApprovalStatus } from "@/types/attendance";
import { SPK } from "@/types/spk";
import { Worker } from "@/types/worker";
import {
  calculateLateness,
  getSessionScheduleRef,
  resolveWorkerSchedule,
  SessionScheduleRef
} from "@/lib/attendance-lateness";

const ATTENDANCE_COLLECTION = "attendance_logs";
const SPK_COLLECTION = "spk";
const WORKER_COLLECTION = "workers";
const SERVER_SIDE_TOLERANCE_BUFFER = 300; // Buffer toleransi sinyal/drift dalam meter

// HELPER: Hitung Jarak (Haversine Formula)
function calculateDistance(lat1: number, lon1: number, lat2: number, lon2: number): number {
  if (!lat1 || !lon1 || !lat2 || !lon2) return 999999; 
  const R = 6371e3; // Radius bumi dalam meter
  const φ1 = lat1 * Math.PI / 180;
  const φ2 = lat2 * Math.PI / 180;
  const Δφ = (lat2 - lat1) * Math.PI / 180;
  const Δλ = (lon2 - lon1) * Math.PI / 180;
  const a = Math.sin(Δφ / 2) * Math.sin(Δφ / 2) +
            Math.cos(φ1) * Math.cos(φ2) *
            Math.sin(Δλ / 2) * Math.sin(Δλ / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c; // Hasil dalam meter
}

interface ValidationResult {
    isValid: boolean;
    distance: number;
    message: string;
    targetName: string;
    validationMethod: "UNIT_SPECIFIC" | "SPK_DEFAULT" | "MANUAL" | "GPS_TOLERANT" | "ERROR" | "QR_SCAN";
    allowedRadius: number;
}

interface PaginatedLogs {
    data: AttendanceLog[];
    lastDoc: QueryDocumentSnapshot | null; 
    hasMore: boolean;
}

// HELPER: Rekalkulasi keterlambatan berdasarkan jam SERVER (serverTimestamp) setelah check-in tersimpan.
// Mencegah status "Terlambat" palsu akibat jam HP pekerja yang tidak sinkron / terlalu cepat.
async function finalizeLatenessFromServer(
  logId: string,
  session: 1 | 2,
  scheduleRef: SessionScheduleRef,
  workerId?: string
) {
  try {
    const logRef = doc(db, ATTENDANCE_COLLECTION, logId);
    const snap = await getDoc(logRef);
    if (!snap.exists()) return;

    const d = snap.data();
    const rawCheckIn = session === 2 ? d.shift2CheckInTime : d.checkInTime;
    const serverCheckIn: Date | undefined = (rawCheckIn as Timestamp)?.toDate?.();
    if (!serverCheckIn) return;

    const result = calculateLateness(serverCheckIn, scheduleRef.time, scheduleRef.tolerance);
    const storedIsLate = session === 2 ? d.shift2IsLate : d.isLate;
    const storedMinutes = session === 2 ? d.shift2LateMinutes : d.lateMinutes;
    if (storedIsLate === result.isLate && storedMinutes === result.lateMinutes) return;

    const batch = writeBatch(db);
    batch.update(logRef, session === 2
      ? { shift2IsLate: result.isLate, shift2LateMinutes: result.lateMinutes }
      : { isLate: result.isLate, lateMinutes: result.lateMinutes });

    if (workerId) {
      batch.set(doc(db, WORKER_COLLECTION, workerId), { todayStatus: { isLate: result.isLate } }, { merge: true });
    }
    await batch.commit();
  } catch (e) {
    // Gagal rekalkulasi tidak boleh menggagalkan absen; nilai dari client tetap dipakai
    console.warn("Gagal rekalkulasi keterlambatan (server time):", e);
  }
}

// HELPER: Cari referensi jadwal (Sesi 1 & Sesi 2) untuk sebuah log absensi (dipakai saat revisi admin)
async function resolveScheduleRefsForLog(logData: any): Promise<{ s1: SessionScheduleRef | null; s2: SessionScheduleRef | null }> {
  // Prioritas 1: snapshot jadwal yang tersimpan saat check-in
  const snapTol = Number(logData.lateToleranceUsed);
  const hasSnapTol = logData.lateToleranceUsed !== undefined && !isNaN(snapTol);
  let s1: SessionScheduleRef | null = logData.scheduledCheckIn && hasSnapTol
    ? { time: logData.scheduledCheckIn, tolerance: snapTol } : null;
  let s2: SessionScheduleRef | null = logData.shift2ScheduledCheckIn && hasSnapTol
    ? { time: logData.shift2ScheduledCheckIn, tolerance: snapTol } : null;
  if (s1 && s2) return { s1, s2 };

  // Prioritas 2: jadwal SPK saat ini (jadwal jabatan menimpa default)
  if (!logData.spkId) return { s1, s2 };
  const spkSnap = await getDoc(doc(db, SPK_COLLECTION, logData.spkId));
  if (!spkSnap.exists()) return { s1, s2 };

  let requirementId: string | undefined;
  if (logData.workerId) {
    const wSnap = await getDoc(doc(db, WORKER_COLLECTION, logData.workerId));
    if (wSnap.exists()) {
      const w = wSnap.data() as Worker;
      if (w.currentSpkId === logData.spkId) requirementId = w.currentSpkRequirementId || undefined;
    }
  }

  const schedule = resolveWorkerSchedule(spkSnap.data() as SPK, requirementId)
    || { checkIn: "08:00", checkOut: "16:00", lateTolerance: 15 };
  s1 = s1 || getSessionScheduleRef(schedule, 1);
  s2 = s2 || getSessionScheduleRef(schedule, 2);
  return { s1, s2 };
}

export const attendanceService = {

  // 1. Cek apakah pekerja sudah absen hari ini (SMART CROSS-DAY LOGIC)
  getTodayLog: async (workerId: string, isDualShift?: boolean): Promise<AttendanceLog | null> => {
    try {
      if (!workerId) return null;
      
      const q = query(
        collection(db, ATTENDANCE_COLLECTION),
        where("workerId", "==", workerId),
        orderBy("date", "desc"),
        limit(1)
      );
      const snapshot = await getDocs(q);
      
      if (snapshot.empty) return null;
      
      const data = snapshot.docs[0].data();
      const logDate = (data.date as Timestamp)?.toDate();
      const now = new Date();
      
      // KONDISI 1: Dibuat di hari yang sama persis -> Pasti log hari ini
      const isSameDay = logDate.getDate() === now.getDate() && 
                        logDate.getMonth() === now.getMonth() &&
                        logDate.getFullYear() === now.getFullYear();
      
      if (isSameDay) {
          return {
            id: snapshot.docs[0].id,
            ...data,
            date: logDate,
            checkInTime: (data.checkInTime as Timestamp)?.toDate(),
            checkOutTime: (data.checkOutTime as Timestamp)?.toDate(),
            shift2CheckInTime: (data.shift2CheckInTime as Timestamp)?.toDate(),
            shift2CheckOutTime: (data.shift2CheckOutTime as Timestamp)?.toDate(),
            createdAt: (data.createdAt as Timestamp)?.toDate(),
          } as unknown as AttendanceLog;
      }
      
      // KONDISI 2: BEDA HARI (LINTAS HARI)
      // Cek apakah pekerja ini memiliki jadwal Dual Shift
      let isDualShiftWorker = false;
      if (typeof isDualShift === "boolean") {
          isDualShiftWorker = isDualShift;
      } else {
          try {
              const workerSnap = await getDoc(doc(db, WORKER_COLLECTION, workerId));
              if (workerSnap.exists()) {
                  const workerData = workerSnap.data() as Worker;
                  if (workerData.currentSpkId) {
                      const spkSnap = await getDoc(doc(db, SPK_COLLECTION, workerData.currentSpkId));
                      if (spkSnap.exists()) {
                          const spkData = spkSnap.data() as SPK;
                          let schedule = spkData.defaultSchedule;
                          
                          // Timpa dengan jadwal spesifik jika ada
                          if (workerData.currentSpkRequirementId) {
                              const req = spkData.requirements?.find(r => r.id === workerData.currentSpkRequirementId);
                              if (req?.schedule) schedule = req.schedule;
                          }
                          
                          if (schedule?.isDualShift) {
                              isDualShiftWorker = true;
                          }
                      }
                  }
              }
          } catch (e) {
              console.warn("Gagal mengecek jadwal SPK untuk logika lintas hari", e);
          }
      }

      // Jika dia pekerja 1 shift (Normal) dan sudah beda hari, paksa reset (lembaran baru)
      if (!isDualShiftWorker) {
          return null;
      }

      // Jika dia pekerja 2 shift, berikan toleransi waktu lintas hari
      const hoursDiff = (now.getTime() - logDate.getTime()) / (1000 * 60 * 60);
      if (hoursDiff > 30) {
          return null;
      }
      
      // LOGIKA YANG DISEMPURNAKAN:
      // 1. Sesi 1 masih aktif jika sudah check-in dan belum check-out (maks 18 jam)
      const shift1Active = !!(data.checkInTime) && !data.checkOutTime && hoursDiff <= 18;

      // 2. Sedang istirahat (Sesi 1 selesai, menunggu Sesi 2):
      // Jeda istirahat hanya valid jika durasi jeda <= 8 jam dan belum memasuki pagi hari berikutnya (jam 05:00 ke atas)
      let inBreak = false;
      if (data.checkOutTime && !data.shift2CheckInTime) {
          const shift1Out = (data.checkOutTime as Timestamp)?.toDate ? (data.checkOutTime as Timestamp).toDate() : new Date(data.checkOutTime);
          const hoursSinceCheckOut = (now.getTime() - shift1Out.getTime()) / (1000 * 60 * 60);
          const isNextDayMorning = (now.getDate() !== shift1Out.getDate() || now.getMonth() !== shift1Out.getMonth()) && now.getHours() >= 5;
          inBreak = hoursSinceCheckOut <= 8 && !isNextDayMorning;
      }

      // 3. Sesi 2 aktif jika sudah check-in Sesi 2 dan belum check-out Sesi 2
      const shift2Date = data.shift2CheckInTime ? ((data.shift2CheckInTime as Timestamp)?.toDate ? (data.shift2CheckInTime as Timestamp).toDate() : new Date(data.shift2CheckInTime)) : null;
      const hoursSinceShift2In = shift2Date ? (now.getTime() - shift2Date.getTime()) / (1000 * 60 * 60) : 0;
      const shift2Active = !!(data.shift2CheckInTime) && !data.shift2CheckOutTime && hoursSinceShift2In <= 18;

      // Dokumen aktif HANYA jika salah satu kondisi aktif terpenuhi
      const isCrossDayActive = shift1Active || inBreak || shift2Active;

      if (isCrossDayActive) {
          return {
            id: snapshot.docs[0].id,
            ...data,
            date: logDate,
            checkInTime: (data.checkInTime as Timestamp)?.toDate(),
            checkOutTime: (data.checkOutTime as Timestamp)?.toDate(),
            shift2CheckInTime: (data.shift2CheckInTime as Timestamp)?.toDate(),
            shift2CheckOutTime: (data.shift2CheckOutTime as Timestamp)?.toDate(),
            createdAt: (data.createdAt as Timestamp)?.toDate(),
          } as unknown as AttendanceLog;
      }
      
      return null;
    } catch (error) {
      console.error("Error checking today log:", error);
      return null;
    }
  },

  // 2. Validasi Posisi GPS saat Check-In
  validateCheckInPosition: async (
    workerId: string, 
    spkId: string, 
    userLat: number, 
    userLng: number
  ): Promise<ValidationResult> => {
    const failureResult: ValidationResult = {
        isValid: false,
        distance: -1,
        message: "Gagal memuat data validasi",
        targetName: "Unknown",
        validationMethod: "ERROR",
        allowedRadius: 0
    };

    try {
        if (!workerId || !spkId) return { ...failureResult, message: "ID Worker/SPK tidak valid" };
        
        const workerSnap = await getDoc(doc(db, WORKER_COLLECTION, workerId));
        const spkSnap = await getDoc(doc(db, SPK_COLLECTION, spkId));
        
        if (!workerSnap.exists() || !spkSnap.exists()) {
            return { ...failureResult, message: "Data Referensi Hapus/Tidak Ada" };
        }

        const worker = workerSnap.data() as Worker;
        const spk = spkSnap.data() as SPK;

        // 1. Cek Seluruh Unit Kerja yang terdaftar dalam SPK (Prioritaskan assignedUnitId jika ada)
        let closestCandidate: { name: string; distance: number; maxAllowed: number; type: "UNIT" | "GLOBAL_SPK" } | null = null;

        if (spk.workUnits && Array.isArray(spk.workUnits) && spk.workUnits.length > 0) {
            // Urutkan agar assignedUnit diperiksa paling awal
            const sortedUnits = [...spk.workUnits].sort((a, b) => {
                if (a.unitId === worker.assignedUnitId) return -1;
                if (b.unitId === worker.assignedUnitId) return 1;
                return 0;
            });

            for (const unit of sortedUnits) {
                if (!unit.location?.latitude || !unit.location?.longitude) continue;
                const distUnit = calculateDistance(userLat, userLng, unit.location.latitude, unit.location.longitude);
                const unitRadius = unit.location.radius || 100;
                const maxAllowed = unitRadius + SERVER_SIDE_TOLERANCE_BUFFER;

                if (distUnit <= maxAllowed) {
                    return {
                        isValid: true,
                        distance: Math.round(distUnit),
                        targetName: unit.name,
                        validationMethod: distUnit > unitRadius ? "GPS_TOLERANT" : "UNIT_SPECIFIC",
                        allowedRadius: maxAllowed,
                        message: `Valid: Area Unit ${unit.name}`
                    };
                }

                if (!closestCandidate || distUnit < closestCandidate.distance) {
                    closestCandidate = { name: unit.name, distance: distUnit, maxAllowed, type: "UNIT" };
                }
            }
        }

        // 2. Fallback ke Lokasi SPK Pusat jika tidak masuk radius unit manapun
        if (spk.location && spk.location.lat && spk.location.lng) {
            const distSpk = calculateDistance(userLat, userLng, spk.location.lat, spk.location.lng);
            const radiusSpk = spk.location.radiusMeter || 100;
            const maxAllowed = radiusSpk + SERVER_SIDE_TOLERANCE_BUFFER;
            
            if (distSpk <= maxAllowed) {
                return {
                    isValid: true,
                    distance: Math.round(distSpk),
                    targetName: spk.location.address || "Lokasi Pusat SPK",
                    validationMethod: distSpk > radiusSpk ? "GPS_TOLERANT" : "SPK_DEFAULT",
                    allowedRadius: maxAllowed,
                    message: `Valid: Area Pusat (Backup)`
                };
            }

            // Jika ada unit kerja yang posisinya lebih dekat dari lokasi pusat SPK, tampilkan unit terdekat tersebut
            if (closestCandidate && closestCandidate.distance < distSpk) {
                return {
                    isValid: false,
                    distance: Math.round(closestCandidate.distance),
                    targetName: closestCandidate.name,
                    validationMethod: "UNIT_SPECIFIC",
                    allowedRadius: closestCandidate.maxAllowed,
                    message: `Jarak terlalu jauh (${Math.round(closestCandidate.distance)}m dari ${closestCandidate.name})`
                };
            }

            return {
                isValid: false,
                distance: Math.round(distSpk),
                targetName: spk.location.address || "Lokasi Pusat SPK",
                validationMethod: "SPK_DEFAULT",
                allowedRadius: maxAllowed,
                message: `Jarak terlalu jauh (${Math.round(distSpk)}m)`
            };
        }

        if (closestCandidate) {
            return {
                isValid: false,
                distance: Math.round(closestCandidate.distance),
                targetName: closestCandidate.name,
                validationMethod: "UNIT_SPECIFIC",
                allowedRadius: closestCandidate.maxAllowed,
                message: `Jarak terlalu jauh (${Math.round(closestCandidate.distance)}m dari ${closestCandidate.name})`
            };
        }

        return { ...failureResult, message: "Koordinat belum diatur admin." };
    } catch (error: any) {
        console.error("Validation Error:", error);
        return { ...failureResult, message: error.message || "Internal Error" };
    }
  },

  // 3. Validasi QR Code
  validateQrCode: async (spkId: string, scannedUnitId: string): Promise<ValidationResult> => {
     try {
        const spkSnap = await getDoc(doc(db, SPK_COLLECTION, spkId));
        if (!spkSnap.exists()) return { 
             isValid: false, distance: 0, message: "SPK Tidak Ditemukan", 
             targetName: "-", validationMethod: "ERROR", allowedRadius: 0 
         };
         
        const spk = spkSnap.data() as SPK;
        const matchedUnit = (spk.workUnits || []).find(u => u.unitId === scannedUnitId);
         
        if (matchedUnit) {
            return {
                isValid: true,
                distance: 0, 
                message: "Validasi QR Code Berhasil",
                targetName: matchedUnit.name,
                validationMethod: "QR_SCAN",
                allowedRadius: 0
            };
        } else {
            return {
                isValid: false,
                distance: 0,
                message: "QR Code ini bukan bagian dari Kontrak/SPK Anda.",
                targetName: "Unit Lain",
                validationMethod: "QR_SCAN",
                allowedRadius: 0
            };
        }
     } catch (error) {
         console.error("QR Validation Error:", error);
         return { isValid: false, distance: 0, message: "Gagal Validasi QR", targetName: "-", validationMethod: "ERROR", allowedRadius: 0 };
     }
  },

  // 4. Proses Check-In (Absen Masuk)
  // scheduleRef: jam masuk sesi + toleransi yang dipakai untuk rekalkulasi telat berbasis jam server
  checkIn: async (data: any, existingLogId?: string, session: 1 | 2 = 1, scheduleRef?: SessionScheduleRef | null) => {
    try {
      const sanitizedData: any = {};
      Object.keys(data).forEach(key => {
        const val = data[key];
        sanitizedData[key] = val === undefined ? null : val;
      });

      const clientIsLate = !!data.isLate;
      const clientLateMinutes = Number(data.lateMinutes) || 0;

      // JIKA SESI 2: Lakukan Update pada dokumen absensi yang sudah ada hari ini
      if (session === 2) {
          let targetLogId = existingLogId;
          // Guard B6: Jika existingLogId tidak ter-passing, cek apakah log hari ini sudah ada agar tidak membuat dokumen duplikat
          if (!targetLogId && data.workerId) {
              try {
                  const currentLog = await attendanceService.getTodayLog(data.workerId, true);
                  if (currentLog?.id) {
                      targetLogId = currentLog.id;
                  }
              } catch (fetchErr) {
                  console.warn("Gagal cek existing log sesi 2:", fetchErr);
              }
          }

          if (targetLogId) {
              const logRef = doc(db, ATTENDANCE_COLLECTION, targetLogId);
              const batch = writeBatch(db);

              const shift2Payload: any = {
                 shift2CheckInTime: serverTimestamp(),
                 shift2CheckInPhotoUrl: sanitizedData.checkInPhotoUrl || null,
                 shift2ActivityLog: "-",
                 status: "present",
                 updatedAt: serverTimestamp()
              };

              if (sanitizedData.coordinate) shift2Payload.shift2Coordinate = sanitizedData.coordinate;
              if (sanitizedData.distanceFromSite !== undefined) shift2Payload.shift2DistanceFromSite = sanitizedData.distanceFromSite;
              if (sanitizedData.validationMethod) shift2Payload.shift2ValidationMethod = sanitizedData.validationMethod;
              if (sanitizedData.targetLocationName) shift2Payload.shift2TargetLocationName = sanitizedData.targetLocationName;
              if (sanitizedData.scannedUnitId) shift2Payload.shift2ScannedUnitId = sanitizedData.scannedUnitId;
              shift2Payload.shift2IsLate = clientIsLate;
              shift2Payload.shift2LateMinutes = clientLateMinutes;
              if (scheduleRef) {
                  shift2Payload.shift2ScheduledCheckIn = scheduleRef.time;
                  shift2Payload.lateToleranceUsed = scheduleRef.tolerance;
              }

              batch.update(logRef, shift2Payload);

              // Update todayStatus worker di koleksi workers
              if (data.workerId) {
                  const workerRef = doc(db, WORKER_COLLECTION, data.workerId);
                  batch.set(workerRef, {
                    todayStatus: {
                        date: serverTimestamp(),
                        status: "present",
                        checkInTime: serverTimestamp(),
                        isLate: clientIsLate,
                        session: 2
                    },
                    updatedAt: serverTimestamp()
                  }, { merge: true });
              }

              await batch.commit();
              if (scheduleRef) await finalizeLatenessFromServer(targetLogId, 2, scheduleRef, data.workerId);
              return targetLogId;
          }
      }

      // JIKA SESI 1 (Reguler) ATAU SESI 2 (Melewati Sesi 1): Buat Dokumen Baru
      const batch = writeBatch(db);
      const newLogRef = doc(collection(db, ATTENDANCE_COLLECTION));
      
      let workerUnit = data.workerUnit || "Umum";
      if (!data.workerUnit && data.workerId) {
         try {
            const wSnap = await getDoc(doc(db, WORKER_COLLECTION, data.workerId));
            if (wSnap.exists()) {
                workerUnit = wSnap.data().unit || "Umum";
            }
         } catch(e) {}
      }

      const logPayload: any = {
        ...sanitizedData,
        workerUnit: workerUnit,
        activityLog: "-",
        date: serverTimestamp(),
        createdAt: serverTimestamp(),
        status: "present",
        validationMethod: sanitizedData.validationMethod || "MANUAL",
        targetLocationName: sanitizedData.targetLocationName || "Unknown",
        distanceFromSite: sanitizedData.distanceFromSite || 0,
        isValid: true,
        approvalStatus: "approved"
      };

      // KUNCI CERDAS YANG DISEMPURNAKAN:
      // Pemisahan peletakan waktu berdasarkan parameter session (Tab yang di-klik)
      if (session === 2) {
          logPayload.shift2CheckInTime = serverTimestamp();
          logPayload.shift2CheckInPhotoUrl = sanitizedData.checkInPhotoUrl || null;
          logPayload.shift2ActivityLog = "-";
          // field 'checkInTime' (Sesi 1) sengaja TIDAK diset agar terekam sebagai bolos sesi 1
          // Keterlambatan dicatat di field Sesi 2, bukan menimpa field Sesi 1
          logPayload.isLate = false;
          logPayload.lateMinutes = 0;
          logPayload.shift2IsLate = clientIsLate;
          logPayload.shift2LateMinutes = clientLateMinutes;
          if (scheduleRef) {
              logPayload.shift2ScheduledCheckIn = scheduleRef.time;
              logPayload.lateToleranceUsed = scheduleRef.tolerance;
          }
      } else {
          logPayload.checkInTime = serverTimestamp();
          logPayload.isLate = clientIsLate;
          logPayload.lateMinutes = clientLateMinutes;
          if (scheduleRef) {
              logPayload.scheduledCheckIn = scheduleRef.time;
              logPayload.lateToleranceUsed = scheduleRef.tolerance;
          }
      }

      batch.set(newLogRef, logPayload);

      if (data.workerId) {
          const workerRef = doc(db, WORKER_COLLECTION, data.workerId);
          batch.set(workerRef, {
            todayStatus: {
                date: serverTimestamp(),
                status: "present",
                checkInTime: serverTimestamp(),
                isLate: clientIsLate,
                session: session
            },
            updatedAt: serverTimestamp()
          }, { merge: true });
      }

      await batch.commit();
      if (scheduleRef) await finalizeLatenessFromServer(newLogRef.id, session, scheduleRef, data.workerId);
      return newLogRef.id;

    } catch (error) {
        console.error("CheckIn Failed:", error);
        throw error;
     }
  },

  // 5. Submit Laporan Aktivitas
  submitActivity: async (logId: string, activityLog: string, activityPhotoUrl: string, session: 1 | 2 = 1) => {
    try {
      const logRef = doc(db, ATTENDANCE_COLLECTION, logId);
      if (session === 2) {
          await updateDoc(logRef, { shift2ActivityLog: activityLog, shift2ActivityPhotoUrl: activityPhotoUrl });
      } else {
          await updateDoc(logRef, { activityLog, activityPhotoUrl });
      }
    } catch (error) { throw error; }
  },

  // 6. Check-Out (Absen Pulang)
  checkOut: async (logId: string, checkOutPhotoUrl: string, session: 1 | 2 = 1) => {
    try {
      const logRef = doc(db, ATTENDANCE_COLLECTION, logId);
      if (session === 2) {
          await updateDoc(logRef, { shift2CheckOutTime: serverTimestamp(), shift2CheckOutPhotoUrl: checkOutPhotoUrl });
      } else {
          await updateDoc(logRef, { checkOutTime: serverTimestamp(), checkOutPhotoUrl });
      }
    } catch (error) { throw error; }
  },

  // 7. Upload Foto ke Firebase Storage (Pure upload tanpa double kompresi + Timeout Guard)
  uploadActivityPhoto: async (file: File | Blob, path: string, timeoutMs: number = 45000): Promise<string> => {
    try {
      const storageRef = ref(storage, path);
      const metadata = {
        contentType: file.type || 'image/jpeg',
        cacheControl: 'public, max-age=31536000',
      };
      
      const uploadPromise = uploadBytes(storageRef, file, metadata);
      const timeoutPromise = new Promise<never>((_, reject) => {
        setTimeout(() => {
          reject(new Error("Waktu unggah foto habis. Periksa koneksi internet Anda dan coba lagi."));
        }, timeoutMs);
      });

      const snapshot = await Promise.race([uploadPromise, timeoutPromise]);
      const downloadURL = await getDownloadURL(snapshot.ref);
      return downloadURL;
    } catch (error: any) {
       console.error("Upload Error:", error);
       throw error;
     }
  },

  // 8. Pengajuan Izin/Sakit
  submitLeave: async (data: any) => {
    try {
      const start = new Date(data.startDate || new Date());
      start.setHours(0, 0, 0, 0);
      
      const end = new Date(data.endDate || new Date());
      end.setHours(23, 59, 59, 999);

      if (end < start) throw new Error("Tanggal akhir tidak boleh mendahului tanggal mulai.");

      const q = query(
        collection(db, ATTENDANCE_COLLECTION),
        where("workerId", "==", data.workerId),
        where("date", ">=", Timestamp.fromDate(start)),
        where("date", "<=", Timestamp.fromDate(end))
      );
      const snap = await getDocs(q);
      
      if (!snap.empty) {
        throw new Error("Terdapat data presensi/izin yang sudah ada pada rentang tanggal tersebut. Silakan cek riwayat Anda.");
      }

      let workerUnit = "Umum";
      try {
         const wSnap = await getDoc(doc(db, WORKER_COLLECTION, data.workerId));
         if (wSnap.exists()) workerUnit = wSnap.data().unit || "Umum";
      } catch(e) {}

      const batch = writeBatch(db);
      let currentDate = new Date(start);
      let daysCount = 0;

      while (currentDate <= end) {
        const newLogRef = doc(collection(db, ATTENDANCE_COLLECTION));
        
        const logDate = new Date(currentDate);
        logDate.setHours(8, 0, 0, 0); 
        
        const logOutDate = new Date(currentDate);
        logOutDate.setHours(16, 0, 0, 0);

        batch.set(newLogRef, {
          workerId: data.workerId,
          workerName: data.workerName,
          workerUnit: workerUnit,
          spkId: data.spkId,
          spkTitle: data.spkTitle,
          dinasName: data.dinasName || "",
          
          date: Timestamp.fromDate(logDate),
          checkInTime: Timestamp.fromDate(logDate),
          checkOutTime: Timestamp.fromDate(logOutDate),
          
          status: data.status,
          activityLog: data.reason, 
          activityPhotoUrl: data.attachmentUrl || null, 
          
          isValid: false, 
          approvalStatus: "pending",
          
          createdAt: serverTimestamp(),
          isLate: false,
          lateMinutes: 0
        });
        daysCount++;
        currentDate.setDate(currentDate.getDate() + 1);
        }

      if (daysCount === 0) throw new Error("Tidak ada hari kerja yang valid untuk diajukan.");
      
      await batch.commit();
    } catch (error) {
       console.error("Submit Leave Error:", error);
      throw error;
     }
  },

  // 9. Ambil Data Log
  getLogs: async (filters?: {
    startDate?: Date;
    endDate?: Date;
    spkId?: string;
    workerId?: string;
    unit?: string;
    limitCount?: number;
    lastDoc?: QueryDocumentSnapshot | null; 
   }): Promise<PaginatedLogs> => {
    try {
      const constraints: any[] = [orderBy("date", "desc")];

      if (filters?.startDate) {
        const start = new Date(filters.startDate);
        start.setHours(0,0,0,0);
        constraints.push(where("date", ">=", Timestamp.fromDate(start)));
      }

      if (filters?.endDate) {
        const end = new Date(filters.endDate);
        end.setHours(23, 59, 59, 999);
        constraints.push(where("date", "<=", Timestamp.fromDate(end)));
      }

      if (filters?.spkId && filters.spkId !== 'all') {
        constraints.push(where("spkId", "==", filters.spkId));
      }

      if (filters?.unit && filters.unit !== 'all') {
        constraints.push(where("workerUnit", "==", filters.unit));
      }

      if (filters?.workerId) {
        constraints.push(where("workerId", "==", filters.workerId));
      }

      if (filters?.lastDoc) {
        constraints.push(startAfter(filters.lastDoc));
      }

      const limitVal = filters?.limitCount || 20;
      constraints.push(limit(limitVal + 1));

      const q = query(collection(db, ATTENDANCE_COLLECTION), ...constraints);
      const snapshot = await getDocs(q);
      
      const logs = snapshot.docs.map((doc) => {
        const data = doc.data();
        return {
          id: doc.id,
          ...data,
          date: (data.date as Timestamp)?.toDate(),
          checkInTime: (data.checkInTime as Timestamp)?.toDate(),
          checkOutTime: (data.checkOutTime as Timestamp)?.toDate(),
          shift2CheckInTime: (data.shift2CheckInTime as Timestamp)?.toDate(),
          shift2CheckOutTime: (data.shift2CheckOutTime as Timestamp)?.toDate(),
          createdAt: (data.createdAt as Timestamp)?.toDate(),
        };
      }) as unknown as AttendanceLog[];

      const hasMore = logs.length > limitVal;
      if (hasMore) logs.pop();

      const lastVisible = snapshot.docs.length > 0 && hasMore
           ? snapshot.docs[logs.length - 1]
           : (snapshot.docs.length > 0 && snapshot.docs.length <= limitVal ? snapshot.docs[snapshot.docs.length - 1] : null);

      return { data: logs, lastDoc: lastVisible || null, hasMore: hasMore };

    } catch (error: any) {
      console.error("Error getting logs:", error);
      if (error.message.includes("index")) {
        console.warn("Firestore Index Required for Unit Filtering. Please check console link.");
      }
      return { data: [], lastDoc: null, hasMore: false };
    }
  },

  // 10. Laporan Bulanan
  getMonthlyReport: async (startDate: Date, endDate: Date, spkId?: string): Promise<AttendanceLog[]> => {
    try {
      let constraints: any[] = [
        orderBy("date", "asc"),
        where("date", ">=", Timestamp.fromDate(startDate)),
        where("date", "<=", Timestamp.fromDate(endDate))
      ];

      if (spkId && spkId !== "all") {
        constraints.push(where("spkId", "==", spkId));
      }

      const q = query(collection(db, ATTENDANCE_COLLECTION), ...constraints);
      const snapshot = await getDocs(q);

      return snapshot.docs.map((doc) => {
        const data = doc.data();
        return {
          id: doc.id,
          ...data,
          date: (data.date as Timestamp)?.toDate(),
          checkInTime: (data.checkInTime as Timestamp)?.toDate(),
          checkOutTime: (data.checkOutTime as Timestamp)?.toDate(),
        };
      }) as AttendanceLog[];
    } catch (error: any) {
      console.error("Error getting monthly report:", error);
      return [];
    }
  },

  // 11. Toggle Validasi Tunggal
  toggleValidation: async (logId: string, isValid: boolean) => {
    try {
      const logRef = doc(db, ATTENDANCE_COLLECTION, logId);
      await updateDoc(logRef, { isValid: isValid });
    } catch (error) { throw error; }
  },

  // 12. Validasi Massal
  batchValidate: async (logIds: string[], isValid: boolean) => {
    try {
      const batch = writeBatch(db);
      
      logIds.forEach(id => {
        const logRef = doc(db, ATTENDANCE_COLLECTION, id);
        batch.update(logRef, { 
             isValid: isValid,
            reviewedBy: "Admin (Batch)"
          });
      });

      await batch.commit();
    } catch (error) {
       console.error("Batch validate error:", error);
      throw error;
     }
  },

  // 13. Proses Approval Izin
  processApproval: async (logId: string, status: ApprovalStatus, reason?: string, reviewer?: string) => {
    try {
        const logRef = doc(db, ATTENDANCE_COLLECTION, logId);
        const logSnap = await getDoc(logRef);
        
        if (!logSnap.exists()) throw new Error("Log tidak ditemukan");
        const logData = logSnap.data();

        await updateDoc(logRef, { 
             approvalStatus: status,
            isValid: status === 'approved', 
            rejectionReason: reason || "",
            reviewedBy: reviewer || "Admin"
        });

        if (status === 'approved' && logData.workerId && logData.date) {
            const logDate = logData.date instanceof Timestamp ? logData.date.toDate() : new Date(logData.date);
            const today = new Date();
            
            if (
                logDate.getDate() === today.getDate() &&
                logDate.getMonth() === today.getMonth() &&
                logDate.getFullYear() === today.getFullYear()
            ) {
                const workerRef = doc(db, WORKER_COLLECTION, logData.workerId);
                await updateDoc(workerRef, {
                    "todayStatus.status": logData.status,
                    "todayStatus.date": serverTimestamp(),
                    updatedAt: serverTimestamp()
                });
            }
        }

    } catch (error) { throw error; }
  },

  // 14. History Worker (Paginated)
  getWorkerHistoryPaginated: async (workerId: string, limitCount: number = 5, lastDoc?: QueryDocumentSnapshot | null): Promise<PaginatedLogs> => {
    try {
      const constraints: any[] = [where("workerId", "==", workerId), orderBy("date", "desc")];
      
      if (lastDoc) constraints.push(startAfter(lastDoc));
      constraints.push(limit(limitCount + 1));
      
      const q = query(collection(db, ATTENDANCE_COLLECTION), ...constraints);
      const snapshot = await getDocs(q);
      
      const logs = snapshot.docs.map((doc) => {
        const data = doc.data();
        return {
          id: doc.id,
          ...data,
          date: (data.date as Timestamp)?.toDate(),
          checkInTime: (data.checkInTime as Timestamp)?.toDate(),
          checkOutTime: (data.checkOutTime as Timestamp)?.toDate(),
          shift2CheckInTime: (data.shift2CheckInTime as Timestamp)?.toDate(),
          shift2CheckOutTime: (data.shift2CheckOutTime as Timestamp)?.toDate(),
          createdAt: (data.createdAt as Timestamp)?.toDate(),
        };
      }) as unknown as AttendanceLog[];
      
      const hasMore = logs.length > limitCount;
      if (hasMore) logs.pop();
      
      const newLastDoc = (snapshot.docs.length > 0 && hasMore)
           ? snapshot.docs[logs.length - 1]
           : (snapshot.docs.length > 0 && snapshot.docs.length <= limitCount ? snapshot.docs[snapshot.docs.length - 1] : null);
               
      return { data: logs, lastDoc: newLastDoc || null, hasMore };
    } catch (error) { return { data: [], lastDoc: null, hasMore: false }; }
  },

  // 15. Buat Log Manual (Oleh Admin)
  createManualLog: async (data: any) => {
    try {
      let workerUnit = "Umum";
      try {
         const wSnap = await getDoc(doc(db, WORKER_COLLECTION, data.workerId));
         if (wSnap.exists()) workerUnit = wSnap.data().unit || "Umum";
      } catch(e) {}

      await addDoc(collection(db, ATTENDANCE_COLLECTION), {
        ...data,
        workerUnit: workerUnit,
        date: Timestamp.fromDate(data.date),
        checkInTime: Timestamp.fromDate(data.checkInTime),
        checkOutTime: Timestamp.fromDate(data.checkOutTime),
        ...(data.shift2CheckInTime ? { shift2CheckInTime: Timestamp.fromDate(data.shift2CheckInTime) } : {}),
        ...(data.shift2CheckOutTime ? { shift2CheckOutTime: Timestamp.fromDate(data.shift2CheckOutTime) } : {}),
        createdAt: Timestamp.now(),
        activityLog: data.notes || "Input Manual Admin",
        isValid: true,
        approvalStatus: "approved",
        isLate: false,
        lateMinutes: 0,
        isManualEntry: true,
        revisedBy: data.createdBy,
        revisionNote: data.notes,
        revisedAt: Timestamp.now(),
        validationMethod: "MANUAL",
        targetLocationName: "Input Admin"
      });
    } catch (error) { throw error; }
  },

  // 16. Revisi Log
  reviseLog: async (id: string, data: any) => {
    try {
      const logRef = doc(db, ATTENDANCE_COLLECTION, id);
      const updatePayload: any = {
        checkInTime: data.checkInTime ? Timestamp.fromDate(data.checkInTime) : null,
        checkOutTime: data.checkOutTime ? Timestamp.fromDate(data.checkOutTime) : null,
        status: data.status,
        isManualEntry: true,
        revisedBy: data.revisedBy,
        revisionNote: data.notes,
        revisedAt: Timestamp.now()
      };

      if (data.shift2CheckInTime !== undefined) {
        updatePayload.shift2CheckInTime = data.shift2CheckInTime ? Timestamp.fromDate(data.shift2CheckInTime) : null;
      }
      if (data.shift2CheckOutTime !== undefined) {
        updatePayload.shift2CheckOutTime = data.shift2CheckOutTime ? Timestamp.fromDate(data.shift2CheckOutTime) : null;
      }

      // Rekalkulasi keterlambatan berdasarkan jam hasil revisi admin
      // (sebelumnya status telat lama tetap menempel walau jam sudah dikoreksi)
      try {
        const logSnap = await getDoc(logRef);
        if (logSnap.exists()) {
          const isPresent = data.status === "present";
          const { s1, s2 } = await resolveScheduleRefsForLog(logSnap.data());

          const r1 = isPresent && data.checkInTime && s1
            ? calculateLateness(data.checkInTime, s1.time, s1.tolerance) : null;
          updatePayload.isLate = r1?.isLate ?? false;
          updatePayload.lateMinutes = r1?.lateMinutes ?? 0;

          if (data.shift2CheckInTime !== undefined) {
            const r2 = isPresent && data.shift2CheckInTime && s2
              ? calculateLateness(data.shift2CheckInTime, s2.time, s2.tolerance) : null;
            updatePayload.shift2IsLate = r2?.isLate ?? false;
            updatePayload.shift2LateMinutes = r2?.lateMinutes ?? 0;
          }
        }
      } catch (lateErr) {
        console.warn("Gagal rekalkulasi keterlambatan saat revisi:", lateErr);
      }

      await updateDoc(logRef, updatePayload);
    } catch (error) { throw error; }
  },

  // 17. Riwayat Sederhana Worker
  getWorkerHistory: async (workerId: string): Promise<AttendanceLog[]> => {
    try {
      const q = query(
        collection(db, ATTENDANCE_COLLECTION),
        where("workerId", "==", workerId),
        orderBy("date", "desc"),
        limit(30)
      );
      const snapshot = await getDocs(q);
      
      return snapshot.docs.map((doc) => {
        const data = doc.data();
        return {
          id: doc.id,
          ...data,
          date: (data.date as Timestamp)?.toDate(),
          checkInTime: (data.checkInTime as Timestamp)?.toDate(),
          checkOutTime: (data.checkOutTime as Timestamp)?.toDate(),
          shift2CheckInTime: (data.shift2CheckInTime as Timestamp)?.toDate(),
          shift2CheckOutTime: (data.shift2CheckOutTime as Timestamp)?.toDate(),
          createdAt: (data.createdAt as Timestamp)?.toDate(),
        };
      }) as unknown as AttendanceLog[];
    } catch (error) { return []; }
  },

  // 18. Ambil Data Berdasarkan List ID (Batch Fetching)
  getAttendanceByWorkerIds: async (workerIds: string[], date: Date): Promise<AttendanceLog[]> => {
    if (workerIds.length === 0) return [];

    try {
      const startOfDay = new Date(date); startOfDay.setHours(0,0,0,0);
      const endOfDay = new Date(date); endOfDay.setHours(23,59,59,999);
      
      const chunks = [];
      for (let i = 0; i < workerIds.length; i += 10) {
        chunks.push(workerIds.slice(i, i + 10));
      }
      
      const results: AttendanceLog[] = [];

      for (const chunk of chunks) {
        const q = query(
            collection(db, ATTENDANCE_COLLECTION),
            where("workerId", "in", chunk),
            where("date", ">=", Timestamp.fromDate(startOfDay)),
            where("date", "<=", Timestamp.fromDate(endOfDay))
        );
        const snap = await getDocs(q);
        
        snap.forEach(doc => {
            const data = doc.data();
            results.push({ 
                 id: doc.id, 
                 ...data,
                date: (data.date as Timestamp)?.toDate(),
                checkInTime: (data.checkInTime as Timestamp)?.toDate(),
                checkOutTime: (data.checkOutTime as Timestamp)?.toDate(),
                shift2CheckInTime: (data.shift2CheckInTime as Timestamp)?.toDate(),
                shift2CheckOutTime: (data.shift2CheckOutTime as Timestamp)?.toDate(),
                createdAt: (data.createdAt as Timestamp)?.toDate(),
            } as any);
        });
      }

      return results;
    } catch (e) { return []; }
  },

  // 19. Statistik Dashboard
  getDashboardStats: async () => {
    try {
      const today = new Date();
      today.setHours(0,0,0,0);
      const startOfDay = Timestamp.fromDate(today);
      const coll = collection(db, ATTENDANCE_COLLECTION);
      
      const [snapPresent, snapLate, snapPermission, snapFeed] = await Promise.all([
          getCountFromServer(query(coll, where("date", ">=", startOfDay), where("status", "==", "present"))),
          getCountFromServer(query(coll, where("date", ">=", startOfDay), where("isLate", "==", true))),
          getCountFromServer(query(coll, where("date", ">=", startOfDay), where("status", "in", ["sick", "permission"]))),
          getDocs(query(coll, where("date", ">=", startOfDay), orderBy("date", "desc"), limit(5)))
      ]);

      const feedLogs = snapFeed.docs.map(doc => {
          const d = doc.data();
          return {
            id: doc.id,
            workerName: d.workerName,
            spkTitle: d.spkTitle,
            status: d.status,
            checkInTime: (d.checkInTime as Timestamp)?.toDate(),
            isLate: !!(d.isLate || d.shift2IsLate),
            date: (d.date as Timestamp)?.toDate()
          } as AttendanceLog;
      });

      return {
        present: snapPresent.data().count,
        late: snapLate.data().count,
        permission: snapPermission.data().count,
        recentLogs: feedLogs
      };
    } catch (error: any) {
      console.error("Error attendance stats:", error);
      return { present: 0, late: 0, permission: 0, recentLogs: [] };
    }
  },

  // 20. Helper untuk mendapatkan Set WorkerID yang HADIR pada tanggal/SPK tertentu
  getPresentWorkerIds: async (spkId: string, date: Date): Promise<Set<string>> => {
      try {
          const startOfDay = new Date(date); startOfDay.setHours(0,0,0,0);
          const endOfDay = new Date(date); endOfDay.setHours(23,59,59,999);
          
          // Log hari ini
          const qToday = query(
              collection(db, ATTENDANCE_COLLECTION),
              where("spkId", "==", spkId),
              where("date", ">=", Timestamp.fromDate(startOfDay)),
              where("date", "<=", Timestamp.fromDate(endOfDay))
          );

          // Cek juga log kemarin untuk shift malam / dual-shift yang masih aktif hari ini
          const yesterday = new Date(startOfDay);
          yesterday.setDate(yesterday.getDate() - 1);
          const qYesterday = query(
              collection(db, ATTENDANCE_COLLECTION),
              where("spkId", "==", spkId),
              where("date", ">=", Timestamp.fromDate(yesterday)),
              where("date", "<", Timestamp.fromDate(startOfDay))
          );
          
          const [snapToday, snapYesterday] = await Promise.all([
              getDocs(qToday),
              getDocs(qYesterday)
          ]);

          const presentIds = new Set<string>();
          
          snapToday.forEach(doc => {
              const data = doc.data();
              if (data.workerId) presentIds.add(data.workerId);
          });

          // Pekerja shift malam kemarin yang Sesi 1 atau Sesi 2 masih berjalan atau aktif hari ini
          snapYesterday.forEach(doc => {
              const data = doc.data();
              if (data.workerId) {
                  const checkOut = (data.checkOutTime as Timestamp)?.toDate?.();
                  const shift2In = (data.shift2CheckInTime as Timestamp)?.toDate?.();
                  const shift2Out = (data.shift2CheckOutTime as Timestamp)?.toDate?.();
                  
                  const isStillWorkingToday = (!checkOut) || (shift2In && shift2In >= startOfDay) || (shift2In && !shift2Out);
                  if (isStillWorkingToday) {
                      presentIds.add(data.workerId);
                  }
              }
          });
          
          return presentIds;
      } catch (e) {
          console.error("Error fetching present IDs:", e);
          return new Set();
      }
  }
};