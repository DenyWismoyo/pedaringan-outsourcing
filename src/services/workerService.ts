// LOKASI FILE: src/services/workerService.ts

import { 
  collection, 
  addDoc, 
  getDocs, 
  doc, 
  updateDoc, 
  deleteDoc,
  query,
  orderBy,
  Timestamp,
  writeBatch,
  where,
  limit,
  startAfter,
  QueryDocumentSnapshot,
  getCountFromServer
} from "firebase/firestore";
import { db } from "@/lib/firebase";
import { Worker, WorkerHistory, WorkerStatus } from "@/types/worker";

const WORKER_COLLECTION = "workers";

// Helper konversi Tanggal
const toDateSafe = (val: any): Date | undefined => {
  if (!val) return undefined;
  if (val instanceof Timestamp) return val.toDate();
  if (val instanceof Date) return val;
  return undefined;
};

export const workerService = {
  // --- 1. BASIC CRUD OPERATIONS ---
  getWorkers: async (filters?: {
    status?: string;
    unit?: string;
    availability?: string;
  }): Promise<Worker[]> => {
    try {
      const constraints: any[] = [orderBy("createdAt", "desc")];

      if (filters?.status && filters.status !== 'all') {
        constraints.push(where("status", "==", filters.status));
      }
      
      if (filters?.unit && filters.unit !== 'all') {
        constraints.push(where("unit", "==", filters.unit));
      }

      const q = query(collection(db, WORKER_COLLECTION), ...constraints);
      const snapshot = await getDocs(q);
      
      return snapshot.docs.map((doc) => {
        const d = doc.data();
        return {
          id: doc.id,
          ...d,
          createdAt: toDateSafe(d.createdAt),
          updatedAt: toDateSafe(d.updatedAt),
          birthDate: toDateSafe(d.birthDate),
          joinDate: toDateSafe(d.joinDate),
        };
      }) as Worker[];
    } catch (error: any) {
      console.error("Error getting workers:", error);
      return [];
    }
  },

  addWorker: async (worker: Omit<Worker, "id" | "createdAt" | "updatedAt">) => {
    try {
      const q = query(collection(db, WORKER_COLLECTION), where("nik", "==", worker.nik));
      const snap = await getDocs(q);
      
      if (!snap.empty) {
        throw new Error("NIK sudah terdaftar dalam sistem.");
      }

      const docRef = await addDoc(collection(db, WORKER_COLLECTION), {
        ...worker,
        currentSpkId: null,
        currentSpkRequirementId: null,
        assignedUnitId: null,
        assignedUnitName: null,
        createdAt: Timestamp.now(),
        updatedAt: Timestamp.now(),
        status: "active",
        availability: "available"
      });

      await addDoc(collection(db, WORKER_COLLECTION, docRef.id, "history"), {
        date: Timestamp.now(), 
        action: "created", 
        title: "Data Dibuat", 
        description: "Worker didaftarkan ke dalam sistem.", 
        performedBy: "Admin"
      });

      return docRef.id;
    } catch (error) {
      console.error("Error adding worker:", error);
      throw error;
    }
  },

  updateWorker: async (id: string, data: Partial<Worker>) => {
    try {
      const docRef = doc(db, WORKER_COLLECTION, id);
      await updateDoc(docRef, {
        ...data,
        updatedAt: Timestamp.now()
      });
      
      await addDoc(collection(db, WORKER_COLLECTION, id, "history"), { 
         date: Timestamp.now(), 
         action: "update", 
         title: "Update Data", 
         description: "Perubahan data profil worker.", 
         performedBy: "Admin" 
      });
    } catch (error) {
      console.error("Error updating worker:", error);
      throw error;
    }
  },

  changeWorkerStatus: async (
    id: string, 
    newStatus: WorkerStatus, 
    reason: string, 
    note: string
  ) => {
    try {
        const docRef = doc(db, WORKER_COLLECTION, id);
        
        const updates: any = {
            status: newStatus,
            updatedAt: Timestamp.now()
        };

        if (newStatus === 'inactive' || newStatus === 'blacklisted') {
            updates.availability = 'available'; 
            updates.currentSpkId = null;
            updates.currentSpkRequirementId = null;
            updates.assignedUnitId = null;
            updates.assignedUnitName = null;
        }

        await updateDoc(docRef, updates);

        await addDoc(collection(db, WORKER_COLLECTION, id, "history"), {
            date: Timestamp.now(),
            action: newStatus === 'active' ? "status_change" : "termination",
            title: newStatus === 'active' ? "Diaktifkan Kembali" : "Dinonaktifkan",
            description: `Status berubah menjadi ${newStatus.toUpperCase()}. Alasan: ${reason}. Catatan: ${note}`,
            performedBy: "Admin"
        });
    } catch (error) {
        console.error("Error changing worker status:", error);
        throw error;
    }
  },

  getWorkerHistory: async (id: string): Promise<WorkerHistory[]> => {
      try {
        const q = query(
            collection(db, WORKER_COLLECTION, id, "history"), 
            orderBy("date", "desc")
        );
        const snapshot = await getDocs(q);
        
        return snapshot.docs.map(doc => {
            const d = doc.data();
            return {
                id: doc.id,
                ...d,
                date: (d.date as Timestamp).toDate()
            } as WorkerHistory;
        });
      } catch (error) {
          console.error("Error fetching history:", error);
          return [];
      }
  },

  // --- 2. BATCH & SYNC OPERATIONS ---
  updateWorkersBatch: async (ids: string[], data: Partial<Worker>) => {
    try {
      const chunkSize = 400; 
      for (let i = 0; i < ids.length; i += chunkSize) {
        const chunk = ids.slice(i, i + chunkSize);
        const batch = writeBatch(db);

        chunk.forEach((id) => {
          const docRef = doc(db, WORKER_COLLECTION, id);
          batch.update(docRef, { ...data, updatedAt: Timestamp.now() });
        });

        await batch.commit();
      }
    } catch (error) { 
      console.error("Batch update error:", error);
      throw error; 
    }
  },

  syncImportBatch: async (newWorkers: any[], updatedWorkers: { id: string, updates: any }[]) => {
      try {
          let createdCount = 0;
          let updatedCount = 0;
          const chunkSize = 400; 
          
          let batch = writeBatch(db);
          let opCount = 0;

          const commitBatch = async () => {
              if (opCount > 0) {
                  await batch.commit();
                  batch = writeBatch(db); // Reset batch setelah di commit
                  opCount = 0;
              }
          };

          // 1. Eksekusi Tambah Data Baru
          for (const worker of newWorkers) {
              const newDocRef = doc(collection(db, WORKER_COLLECTION));
              const cleanWorker = { ...worker };
              delete cleanWorker._meta;

              batch.set(newDocRef, {
                  ...cleanWorker,
                  createdAt: Timestamp.now(),
                  updatedAt: Timestamp.now(),
                  status: "active",
                  availability: "available",
                  skills: worker.skills || []
              });
              
              createdCount++;
              opCount++;
              
              if (opCount >= chunkSize) await commitBatch();
          }

          // 2. Eksekusi Pembaruan Data (Dari Hasil Validasi Checkbox Admin)
          for (const item of updatedWorkers) {
              const docRef = doc(db, WORKER_COLLECTION, item.id);
              batch.update(docRef, {
                  ...item.updates,
                  updatedAt: Timestamp.now()
              });
              
              updatedCount++;
              opCount++;
              
              if (opCount >= chunkSize) await commitBatch();
          }

          // Pastikan sisa operasi yang belum mencapai chunkSize tetap dieksekusi
          await commitBatch();
          
          return { created: createdCount, updated: updatedCount };
      } catch (error) { 
          console.error("Error in syncImportBatch:", error);
          throw error; 
      }
  },

  deleteWorker: async (id: string) => {
    try {
      await deleteDoc(doc(db, WORKER_COLLECTION, id));
    } catch (error) { 
      console.error("Error deleting worker:", error);
      throw error; 
    }
  },

  deleteWorkersBatch: async (ids: string[]) => {
     try {
        const chunkSize = 400; 
        for (let i = 0; i < ids.length; i += chunkSize) {
          const chunk = ids.slice(i, i + chunkSize);
          const batch = writeBatch(db);
          chunk.forEach((id) => batch.delete(doc(db, WORKER_COLLECTION, id)));
          await batch.commit();
        }
    } catch (error) { 
      console.error("Error batch deleting workers:", error);
      throw error; 
    }
  },

  // --- 3. PAGINATION (HEMAT BIAYA & READ FIRESTORE) ---
  getWorkersPaginated: async (
    limitCount: number = 10,
    lastDoc?: QueryDocumentSnapshot | null,
    filters?: { spkId?: string; unitId?: string }
  ) => {
    try {
      const constraints: any[] = [
        where("status", "==", "active"),
        orderBy("fullName", "asc") 
      ];

      if (filters?.spkId && filters.spkId !== 'all') {
        constraints.push(where("currentSpkId", "==", filters.spkId));
      }
      if (filters?.unitId && filters.unitId !== 'all') {
        constraints.push(where("assignedUnitId", "==", filters.unitId));
      }

      if (lastDoc) {
        constraints.push(startAfter(lastDoc));
      }

      constraints.push(limit(limitCount + 1));

      const q = query(collection(db, WORKER_COLLECTION), ...constraints);
      const snapshot = await getDocs(q);

      const workers = snapshot.docs.map((doc) => {
        const d = doc.data();
        return {
          id: doc.id,
          ...d,
          createdAt: toDateSafe(d.createdAt),
        } as Worker;
      });

      const hasMore = workers.length > limitCount;
      if (hasMore) {
        workers.pop(); 
      }

      const newLastDoc = (snapshot.docs.length > 0 && hasMore) 
         ? snapshot.docs[workers.length - 1] 
         : (snapshot.docs.length > 0 && snapshot.docs.length <= limitCount ? snapshot.docs[workers.length - 1] : null);

      return {
        data: workers,
        lastDoc: newLastDoc || null,
        hasMore
      };
    } catch (error) {
      console.error("Error paginated workers:", error);
      return { data: [], lastDoc: null, hasMore: false };
    }
  },

  // --- 4. DASHBOARD AGGREGATION ---
  getWorkerDashboardStats: async () => {
    try {
      const coll = collection(db, WORKER_COLLECTION);
      
      const qActive = query(coll, where("status", "==", "active"));
      
      try {
        const snapActive = await getCountFromServer(qActive);
        
        const qOnDuty = query(coll, where("status", "==", "active"), where("currentSpkId", "!=", null));
        const snapOnDuty = await getCountFromServer(qOnDuty);

        const totalActive = snapActive.data().count;
        const onDuty = snapOnDuty.data().count;

        return {
          totalActive,
          onDuty,
          available: Math.max(0, totalActive - onDuty)
        };
      } catch (aggregationError) {
        // Fallback jika tidak ada composite index
        console.warn("Aggregation failed (Index not ready?), switching to client-side counting.", aggregationError);
        
        const snapshot = await getDocs(qActive);
        const workers = snapshot.docs.map(d => d.data());
        
        const totalActive = workers.length;
        const onDuty = workers.filter(w => w.currentSpkId && w.currentSpkId !== "" && w.currentSpkId !== "null").length;
        
        return {
          totalActive,
          onDuty,
          available: Math.max(0, totalActive - onDuty)
        };
      }
    } catch (error) {
      console.error("Critical error getting worker stats:", error);
      return { totalActive: 0, onDuty: 0, available: 0 };
    }
  }
};