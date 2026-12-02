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

const ATTENDANCE_COLLECTION = "attendance_logs";
const SPK_COLLECTION = "spk";
const WORKER_COLLECTION = "workers";

const SERVER_SIDE_TOLERANCE_BUFFER = 200; 

function calculateDistance(lat1: number, lon1: number, lat2: number, lon2: number): number {
  if (!lat1 || !lon1 || !lat2 || !lon2) return 999999; 
  const R = 6371e3; 
  const φ1 = lat1 * Math.PI / 180;
  const φ2 = lat2 * Math.PI / 180;
  const Δφ = (lat2 - lat1) * Math.PI / 180;
  const Δλ = (lon2 - lon1) * Math.PI / 180;
  const a = Math.sin(Δφ / 2) * Math.sin(Δφ / 2) +
            Math.cos(φ1) * Math.cos(φ2) *
            Math.sin(Δλ / 2) * Math.sin(Δλ / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c; 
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

export const attendanceService = {
  
  getTodayLog: async (workerId: string): Promise<AttendanceLog | null> => {
    try {
      if (!workerId) return null;
      const startOfDay = new Date();
      startOfDay.setHours(0, 0, 0, 0);
      const q = query(
        collection(db, ATTENDANCE_COLLECTION),
        where("workerId", "==", workerId),
        where("date", ">=", Timestamp.fromDate(startOfDay)),
        orderBy("date", "desc"),
        limit(1)
      );
      const snapshot = await getDocs(q);
      if (snapshot.empty) return null;
      const data = snapshot.docs[0].data();
      return {
        id: snapshot.docs[0].id,
        ...data,
        date: (data.date as Timestamp)?.toDate(),
        checkInTime: (data.checkInTime as Timestamp)?.toDate(),
        checkOutTime: (data.checkOutTime as Timestamp)?.toDate(),
        createdAt: (data.createdAt as Timestamp)?.toDate(),
      } as unknown as AttendanceLog;
    } catch (error) {
      console.error("Error checking today log:", error);
      return null;
    }
  },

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

        if (worker.assignedUnitId && spk.workUnits && Array.isArray(spk.workUnits)) {
            const assignedUnit = spk.workUnits.find(u => u.unitId === worker.assignedUnitId);
            if (assignedUnit) {
                const distUnit = calculateDistance(userLat, userLng, assignedUnit.location.latitude, assignedUnit.location.longitude);
                const maxAllowed = assignedUnit.location.radius + SERVER_SIDE_TOLERANCE_BUFFER;
                if (distUnit <= maxAllowed) {
                    return {
                        isValid: true,
                        distance: Math.round(distUnit),
                        targetName: assignedUnit.name,
                        validationMethod: distUnit > assignedUnit.location.radius ? "GPS_TOLERANT" : "UNIT_SPECIFIC",
                        allowedRadius: maxAllowed,
                        message: `Valid: Area Unit ${assignedUnit.name}`
                    };
                }
            }
        }
        if (spk.location) {
            const distSpk = calculateDistance(userLat, userLng, spk.location.lat, spk.location.lng);
            const radiusSpk = spk.location.radiusMeter || 50;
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
            } else {
                return {
                    isValid: false,
                    distance: Math.round(distSpk),
                    targetName: spk.location.address || "Lokasi Pusat SPK",
                    validationMethod: "SPK_DEFAULT",
                    allowedRadius: maxAllowed,
                    message: `Jarak terlalu jauh (${Math.round(distSpk)}m)`
                };
            }
        }
        return { ...failureResult, message: "Koordinat belum diatur admin." };
    } catch (error: any) {
        console.error("Validation Error:", error);
        return { ...failureResult, message: error.message || "Internal Error" };
    }
  },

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
  checkIn: async (data: any, existingLogId?: string, session: 1 | 2 = 1) => {
    try {
      const sanitizedData: any = {};
      Object.keys(data).forEach(key => {
        const val = data[key];
        sanitizedData[key] = val === undefined ? null : val;
      });

      // SKENARIO 1: Pekerja SUDAH absen Sesi 1, sekarang mau absen Sesi 2 (Update Data)
      if (session === 2 && existingLogId) {
          const logRef = doc(db, ATTENDANCE_COLLECTION, existingLogId);
          await updateDoc(logRef, {
             shift2CheckInTime: serverTimestamp(),
             shift2CheckInPhotoUrl: sanitizedData.checkInPhotoUrl,
          });
          return existingLogId;
      }

      // SKENARIO 2: Pekerja absen PERTAMA KALI hari ini (Bisa Sesi 1, atau LANGSUNG Sesi 2)
      const batch = writeBatch(db);
      const newLogRef = doc(collection(db, ATTENDANCE_COLLECTION));
      
      let workerUnit = data.workerUnit || "Umum";
      if (!data.workerUnit && data.workerId) {
         try {
            const wSnap = await getDoc(doc(db, WORKER_COLLECTION, data.workerId));
            if (wSnap.exists()) workerUnit = wSnap.data().unit || "Umum";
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

      // KUNCI CERDASNYA DI SINI: Pisahkan peletakan waktu berdasarkan Tab yang di-klik
      if (session === 2) {
          logPayload.shift2CheckInTime = serverTimestamp();
          logPayload.shift2CheckInPhotoUrl = sanitizedData.checkInPhotoUrl;
          logPayload.checkInPhotoUrl = null; // Kosongkan foto sesi 1 karena bolos
          // Catatan: checkInTime tidak kita set ke serverTimestamp() agar sistem tahu Sesi 1 kosong
      } else {
          logPayload.checkInTime = serverTimestamp();
      }

      batch.set(newLogRef, logPayload);

      if (data.workerId) {
          const workerRef = doc(db, WORKER_COLLECTION, data.workerId);
          batch.set(workerRef, {
            todayStatus: {
                date: serverTimestamp(),
                status: "present",
                checkInTime: serverTimestamp(),
                isLate: data.isLate || false
            },
            updatedAt: serverTimestamp()
          }, { merge: true });
      }

      await batch.commit();
      return newLogRef.id;
    } catch (error) { 
        console.error("CheckIn Failed:", error);
        throw error; 
    }
  },

  submitActivity: async (logId: string, activityLog: string, activityPhotoUrl: string) => {
    try {
      const logRef = doc(db, ATTENDANCE_COLLECTION, logId);
      await updateDoc(logRef, { activityLog, activityPhotoUrl });
    } catch (error) { throw error; }
  },

  checkOut: async (logId: string, checkOutPhotoUrl: string) => {
    try {
      const logRef = doc(db, ATTENDANCE_COLLECTION, logId);
      await updateDoc(logRef, { checkOutTime: Timestamp.now(), checkOutPhotoUrl });
    } catch (error) { throw error; }
  },

  uploadActivityPhoto: async (file: File, path: string): Promise<string> => {
    try {
      const storageRef = ref(storage, path);
      const snapshot = await uploadBytes(storageRef, file);
      const downloadURL = await getDownloadURL(snapshot.ref);
      return downloadURL;
    } catch (error) { throw error; }
  },

  submitLeave: async (data: any) => {
    try {
      await addDoc(collection(db, ATTENDANCE_COLLECTION), {
        workerId: data.workerId,
        workerName: data.workerName,
        spkId: data.spkId,
        spkTitle: data.spkTitle,
        dinasName: data.dinasName || "",
        date: Timestamp.now(),
        checkInTime: Timestamp.now(),
        status: data.status,
        activityLog: data.reason, 
        photoUrl: data.attachmentUrl, 
        isValid: null,
        approvalStatus: "pending",
        createdAt: Timestamp.now(),
        isLate: false,
        lateMinutes: 0
      });
    } catch (error) { throw error; }
  },

  getLogs: async (filters?: {
    startDate?: Date;
    endDate?: Date;
    spkId?: string;
    workerId?: string;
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
          createdAt: (data.createdAt as Timestamp)?.toDate(),
        };
      }) as unknown as AttendanceLog[];
      const hasMore = logs.length > limitVal;
      if (hasMore) logs.pop();
      const lastVisible = snapshot.docs.length > 0 && hasMore ? snapshot.docs[logs.length - 1] : (snapshot.docs.length > 0 && snapshot.docs.length <= limitVal ? snapshot.docs[snapshot.docs.length - 1] : null);
      return { data: logs, lastDoc: lastVisible || null, hasMore: hasMore };
    } catch (error: any) {
      console.error("Error getting logs:", error);
      return { data: [], lastDoc: null, hasMore: false };
    }
  },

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
  
  toggleValidation: async (logId: string, isValid: boolean) => {
    try {
      const logRef = doc(db, ATTENDANCE_COLLECTION, logId);
      await updateDoc(logRef, { isValid: isValid });
    } catch (error) { throw error; }
  },

  processApproval: async (logId: string, status: ApprovalStatus, reason?: string, reviewer?: string) => {
    try {
        const logRef = doc(db, ATTENDANCE_COLLECTION, logId);
        await updateDoc(logRef, { 
            approvalStatus: status,
            isValid: status === 'approved', 
            rejectionReason: reason || "",
            reviewedBy: reviewer || "Admin"
        });
    } catch (error) { throw error; }
  },
  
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
          createdAt: (data.createdAt as Timestamp)?.toDate(),
        };
      }) as unknown as AttendanceLog[];
      const hasMore = logs.length > limitCount;
      if (hasMore) logs.pop();
      const newLastDoc = (snapshot.docs.length > 0 && hasMore) ? snapshot.docs[logs.length - 1] : (snapshot.docs.length > 0 && snapshot.docs.length <= limitCount ? snapshot.docs[snapshot.docs.length - 1] : null);
      return { data: logs, lastDoc: newLastDoc || null, hasMore };
    } catch (error) { return { data: [], lastDoc: null, hasMore: false }; }
  },

  createManualLog: async (data: any) => {
    try {
      await addDoc(collection(db, ATTENDANCE_COLLECTION), {
        ...data,
        date: Timestamp.fromDate(data.date),
        checkInTime: Timestamp.fromDate(data.checkInTime),
        checkOutTime: Timestamp.fromDate(data.checkOutTime),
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

  reviseLog: async (id: string, data: any) => {
    try {
      const logRef = doc(db, ATTENDANCE_COLLECTION, id);
      await updateDoc(logRef, {
        checkInTime: Timestamp.fromDate(data.checkInTime),
        checkOutTime: Timestamp.fromDate(data.checkOutTime),
        status: data.status,
        isManualEntry: true,
        revisedBy: data.revisedBy,
        revisionNote: data.notes,
        revisedAt: Timestamp.now()
      });
    } catch (error) { throw error; }
  },
  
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
          createdAt: (data.createdAt as Timestamp)?.toDate(),
        };
      }) as unknown as AttendanceLog[];
    } catch (error) { return []; }
  },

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
            } as any);
        });
      }
      return results;
    } catch (e) { return []; }
  },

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
            isLate: d.isLate,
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
      if (error.message.includes("index")) {
          console.warn("Please create Firestore Indexes for 'attendance_logs' collection based on date+status and date+isLate.");
      }
      return { present: 0, late: 0, permission: 0, recentLogs: [] };
    }
  }
};