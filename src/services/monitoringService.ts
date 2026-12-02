// LOKASI FILE: src/services/monitoringService.ts
import { 
  collection, 
  query, 
  where, 
  getDocs, 
  getDoc, 
  doc, 
  Timestamp,
  orderBy
} from "firebase/firestore";
import { db } from "@/lib/firebase";
import { Worker } from "@/types/worker";
import { AttendanceLog } from "@/types/attendance";

const appId = typeof window !== 'undefined' && (window as any).__app_id ? (window as any).__app_id : 'default-app-id';
const UNIT_COLLECTION = `artifacts/${appId}/public/data/work_units`;

export interface UnitMonitoringStats {
  unitId: string;
  unitName: string;
  totalWorkers: number;
  presentCount: number;
  lateCount: number;
  leaveCount: number; 
  absentCount: number; 
  workers: MonitoringWorkerDetail[];
}

export interface MonitoringWorkerDetail {
  workerId: string;
  name: string;
  position: string;
  photoUrl?: string;
  status: "present" | "sick" | "permission" | "absent";
  checkInTime?: Date;
  checkOutTime?: Date;
  isLate: boolean;
  activityLog?: string;
  checkInPhoto?: string; // URL Foto Check-in
}

export interface MonthlyAttendanceRecord {
  workerId: string;
  workerName: string;
  position: string;
  attendanceMap: Record<number, {
    status: "present" | "sick" | "permission" | "alpha";
    isLate: boolean;
    time?: string;
  }>;
  summary: {
    hadir: number;
    sakit: number;
    izin: number;
    alpha: number;
    telat: number;
  };
}

export const monitoringService = {
  
  verifyUnitAccess: async (unitId: string): Promise<{ valid: boolean; name?: string }> => {
    try {
      const docRef = doc(db, UNIT_COLLECTION, unitId);
      const snap = await getDoc(docRef);

      if (snap.exists()) {
        return { valid: true, name: snap.data().name };
      }
      return { valid: false };
    } catch (error) {
      console.error("Error verifying unit:", error);
      return { valid: false };
    }
  },

  // REVISI: Fetch Data Lebih Robust
  getUnitDailyStats: async (unitId: string): Promise<UnitMonitoringStats> => {
    try {
      // 1. Setup Batas Waktu Hari Ini (Local Midnight)
      const todayStart = new Date();
      todayStart.setHours(0,0,0,0);
      
      // 2. Fetch Parallel: Info Unit, Workers
      const [unitSnap, workersSnap] = await Promise.all([
          getDoc(doc(db, UNIT_COLLECTION, unitId)),
          getDocs(query(collection(db, "workers"), where("assignedUnitId", "==", unitId), where("status", "==", "active")))
      ]);

      if (!unitSnap.exists()) throw new Error("Unit not found");
      const unitName = unitSnap.data().name;

      const workers = workersSnap.docs.map(d => ({id: d.id, ...d.data()} as Worker));
      
      // 3. Fetch Real Logs Hari Ini
      const spkIds = Array.from(new Set(workers.map(w => w.currentSpkId).filter(id => id)));
      const todayLogsMap = new Map<string, any>();
      
      if (spkIds.length > 0) {
          const chunkedSpkIds = [];
          for (let i = 0; i < spkIds.length; i += 10) {
             chunkedSpkIds.push(spkIds.slice(i, i + 10));
          }

          await Promise.all(chunkedSpkIds.map(async (chunk) => {
              const qLogs = query(
                  collection(db, "attendance_logs"),
                  where("date", ">=", Timestamp.fromDate(todayStart)),
                  where("spkId", "in", chunk)
              );
              const snap = await getDocs(qLogs);
              snap.forEach(doc => {
                  const log = doc.data();
                  if (log.workerId && (!todayLogsMap.has(log.workerId) || log.status === 'present')) {
                       todayLogsMap.set(log.workerId, log);
                  }
              });
          }));
      }

      // 4. Mapping Data
      const monitoringWorkers: MonitoringWorkerDetail[] = workers.map(w => {
        
        let currentStatus: "present" | "sick" | "permission" | "absent" = "absent";
        let checkInTime = undefined;
        let isLate = false;
        let activityLog = "-";
        let checkInPhoto = undefined;

        // Prioritas 1: Cek Real Logs
        const realLog = todayLogsMap.get(w.id);
        
        if (realLog) {
             currentStatus = realLog.status;
             checkInTime = realLog.checkInTime instanceof Timestamp ? realLog.checkInTime.toDate() : realLog.checkInTime;
             isLate = realLog.isLate || false;
             activityLog = realLog.activityLog || "-";
             // AMBIL FOTO CHECKIN JIKA ADA
             checkInPhoto = realLog.checkInPhotoUrl;
        } 
        // Prioritas 2: Cek Cache di Worker (Backup)
        else if (w.todayStatus) {
            const statusDate = w.todayStatus.date instanceof Timestamp 
                ? w.todayStatus.date.toDate() 
                : new Date(w.todayStatus.date);

            if (statusDate >= todayStart) {
                currentStatus = w.todayStatus.status;
                checkInTime = w.todayStatus.checkInTime instanceof Timestamp 
                    ? w.todayStatus.checkInTime.toDate() 
                    : w.todayStatus.checkInTime;
                isLate = w.todayStatus.isLate || false;
            }
        }

        return {
          workerId: w.id,
          name: w.fullName,
          position: w.position,
          photoUrl: w.photoUrl,
          status: currentStatus,
          checkInTime: checkInTime,
          checkOutTime: undefined, 
          isLate: isLate,
          activityLog: activityLog,
          checkInPhoto: checkInPhoto // Return Foto Checkin
        };
      });

      // 5. Statistik
      return {
        unitId,
        unitName,
        totalWorkers: monitoringWorkers.length,
        presentCount: monitoringWorkers.filter(w => w.status === 'present').length,
        leaveCount: monitoringWorkers.filter(w => w.status === 'sick' || w.status === 'permission').length,
        lateCount: monitoringWorkers.filter(w => w.isLate).length,
        absentCount: monitoringWorkers.filter(w => w.status === 'absent').length,
        workers: monitoringWorkers
      };
    } catch (error) {
      console.error("Error getting unit stats:", error);
      throw error;
    }
  },

  getUnitMonthlyReport: async (unitId: string, month: number, year: number): Promise<MonthlyAttendanceRecord[]> => {
    try {
      const workersQ = query(
        collection(db, "workers"), 
        where("assignedUnitId", "==", unitId),
        where("status", "==", "active")
      );
      const workersSnap = await getDocs(workersQ);
      const workers = workersSnap.docs.map(d => ({ id: d.id, ...d.data() } as Worker));

      if (workers.length === 0) return [];

      const uniqueSpkIds = Array.from(new Set(workers.map(w => w.currentSpkId).filter(id => id)));
      
      if (uniqueSpkIds.length === 0) {
        return workers.map(worker => ({
            workerId: worker.id,
            workerName: worker.fullName,
            position: worker.position,
            attendanceMap: {},
            summary: { hadir: 0, sakit: 0, izin: 0, alpha: 0, telat: 0 }
        }));
      }

      const startDate = new Date(year, month, 1);
      const endDate = new Date(year, month + 1, 0, 23, 59, 59);

      const chunkedSpkIds = [];
      for (let i = 0; i < uniqueSpkIds.length; i += 10) {
        chunkedSpkIds.push(uniqueSpkIds.slice(i, i + 10));
      }

      let allLogs: any[] = [];

      await Promise.all(chunkedSpkIds.map(async (chunk) => {
        const logsQ = query(
            collection(db, "attendance_logs"),
            where("spkId", "in", chunk),
            where("date", ">=", Timestamp.fromDate(startDate)),
            where("date", "<=", Timestamp.fromDate(endDate))
        );
        const snap = await getDocs(logsQ);
        snap.forEach(d => allLogs.push(d.data()));
      }));

      const report: MonthlyAttendanceRecord[] = workers.map(worker => {
        const workerLogs = allLogs.filter(l => l.workerId === worker.id);
        const attendanceMap: Record<number, any> = {};
        
        let hadir = 0, sakit = 0, izin = 0, alpha = 0, telat = 0;

        workerLogs.sort((a, b) => (a.date.seconds - b.date.seconds));

        workerLogs.forEach(log => {
          const logDate = log.date instanceof Timestamp ? log.date.toDate() : new Date(log.date);
          const day = logDate.getDate();
          
          let statusLabel = "alpha";
          if (log.status === 'present') {
             statusLabel = "present";
             hadir++;
             if (log.isLate) telat++;
          } else if (log.status === 'sick') {
             statusLabel = "sick";
             sakit++;
          } else if (log.status === 'permission') {
             statusLabel = "permission";
             izin++;
          }

          const checkInTimeDate = log.checkInTime instanceof Timestamp ? log.checkInTime.toDate() : new Date(log.checkInTime);

          attendanceMap[day] = {
            status: statusLabel as any,
            isLate: log.isLate,
            time: checkInTimeDate ? 
                  `${checkInTimeDate.getHours().toString().padStart(2, '0')}:${checkInTimeDate.getMinutes().toString().padStart(2, '0')}` 
                  : "-"
          };
        });

        return {
          workerId: worker.id,
          workerName: worker.fullName,
          position: worker.position,
          attendanceMap,
          summary: { hadir, sakit, izin, alpha, telat }
        };
      });

      return report;

    } catch (error) {
      console.error("Error getting monthly report:", error);
      throw error;
    }
  }
};