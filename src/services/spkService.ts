import { 
  collection, 
  addDoc, 
  getDocs, 
  doc, 
  deleteDoc, 
  query, 
  orderBy, 
  where, 
  Timestamp, 
  writeBatch, 
  getDoc, 
  updateDoc,
  limit,
  startAfter, 
  QueryDocumentSnapshot 
} from "firebase/firestore";
import { db } from "@/lib/firebase";
import { SPK, SPKStatus } from "@/types/spk";
import { Worker } from "@/types/worker";

const SPK_COLLECTION = "spk";
const WORKER_COLLECTION = "workers";

// --- HELPER AMAN ---
const toDateSafe = (val: any): Date | undefined => {
  if (!val) return undefined;
  if (val instanceof Date) return val;
  if (typeof val.toDate === 'function') {
    try {
      return val.toDate();
    } catch (e) {
      return undefined;
    }
  }
  if (typeof val === 'string' || typeof val === 'number') {
    const d = new Date(val);
    return isNaN(d.getTime()) ? undefined : d;
  }
  return undefined;
};

const safeTimestamp = (dateInput: any): Timestamp => {
  if (!dateInput) return Timestamp.now();
  if (dateInput instanceof Timestamp) return dateInput;
  if (dateInput instanceof Date) return Timestamp.fromDate(dateInput);
  return Timestamp.now(); 
};

export const spkService = {
  // 1. Get ALL (Legacy / Admin List)
  getSPK: async (): Promise<SPK[]> => {
    try {
      const q = query(collection(db, SPK_COLLECTION), orderBy("createdAt", "desc"));
      const snapshot = await getDocs(q);
      
      return snapshot.docs.map((doc) => {
        const data = doc.data();
        return {
          id: doc.id,
          ...data,
          startDate: toDateSafe(data.startDate),
          endDate: toDateSafe(data.endDate),
          createdAt: toDateSafe(data.createdAt),
        };
      }) as SPK[];
    } catch (error) {
      console.error("Error getting SPK:", error);
      throw error;
    }
  },

  // 2. NEW: Get Only ACTIVE SPK (Optimasi Dropdown)
  getActiveSPK: async (): Promise<SPK[]> => {
    try {
      const q = query(
        collection(db, SPK_COLLECTION), 
        where("status", "==", "active"),
        orderBy("createdAt", "desc")
      );
      const snapshot = await getDocs(q);
      
      return snapshot.docs.map((doc) => {
        const data = doc.data();
        return {
          id: doc.id,
          ...data,
          startDate: toDateSafe(data.startDate),
          endDate: toDateSafe(data.endDate),
          createdAt: toDateSafe(data.createdAt),
        };
      }) as SPK[];
    } catch (error) {
      console.error("Error getting Active SPK:", error);
      const all = await spkService.getSPK();
      return all.filter(s => s.status === 'active');
    }
  },

  addSPK: async (spk: any) => {
    try {
      const docRef = await addDoc(collection(db, SPK_COLLECTION), {
        ...spk,
        startDate: safeTimestamp(spk.startDate),
        endDate: safeTimestamp(spk.endDate),
        createdAt: Timestamp.now(),
        status: "active",
        requirements: [],
        documents: []
      });
      return docRef.id;
    } catch (error) {
      console.error("Error adding SPK:", error);
      throw error;
    }
  },

  // Soft Delete (Terminated)
  deleteSPK: async (id: string) => {
    try {
      const batch = writeBatch(db);
      const spkRef = doc(db, SPK_COLLECTION, id);
      batch.update(spkRef, { 
        status: "terminated",
        updatedAt: Timestamp.now() 
      });

      const qWorkers = query(collection(db, WORKER_COLLECTION), where("currentSpkId", "==", id));
      const workerSnaps = await getDocs(qWorkers);

      workerSnaps.forEach((wDoc) => {
        const workerRef = doc(db, WORKER_COLLECTION, wDoc.id);
        batch.update(workerRef, {
          currentSpkId: null,
          currentSpkRequirementId: null,
          assignedUnitId: null,
          assignedUnitName: null,
          availability: "available",
          updatedAt: Timestamp.now()
        });
      });

      await batch.commit();
    } catch (error) {
      console.error("Error soft deleting SPK:", error);
      throw error;
    }
  },

  // FUNGSI BARU: Mengubah Status (Arsip / Aktifkan Kembali)
  changeSPKStatus: async (id: string, newStatus: SPKStatus) => {
    try {
        const spkRef = doc(db, SPK_COLLECTION, id);
        await updateDoc(spkRef, {
            status: newStatus,
            updatedAt: Timestamp.now()
        });
    } catch (error) {
        console.error("Error changing SPK status:", error);
        throw error;
    }
  },

  getSPKById: async (id: string): Promise<SPK | null> => {
    try {
      const docRef = doc(db, SPK_COLLECTION, id);
      const docSnap = await getDoc(docRef);
      
      if (docSnap.exists()) {
        const data = docSnap.data();
        return {
          id: docSnap.id,
          ...data,
          startDate: toDateSafe(data.startDate),
          endDate: toDateSafe(data.endDate),
          createdAt: toDateSafe(data.createdAt),
          requirements: data.requirements || [], 
          documents: data.documents || [],
          workUnits: data.workUnits || []
        } as SPK;
      } else {
        return null;
      }
    } catch (error) {
      console.error("Error get SPK by ID:", error);
      throw error;
    }
  },

  updateSPK: async (id: string, data: Partial<SPK>) => {
    try {
      const docRef = doc(db, SPK_COLLECTION, id);
      const updateData: any = { ...data };

      if (data.startDate) updateData.startDate = safeTimestamp(data.startDate);
      if (data.endDate) updateData.endDate = safeTimestamp(data.endDate);

      await updateDoc(docRef, updateData);
    } catch (error) {
      console.error("Error updating SPK:", error);
      throw error;
    }
  },
  
  getWorkersBySPK: async (spkId: string): Promise<Worker[]> => {
    try {
      const q = query(collection(db, WORKER_COLLECTION), where("currentSpkId", "==", spkId));
      const snapshot = await getDocs(q);
      return snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Worker));
    } catch (error) {
      console.error("Error get workers by SPK:", error);
      return [];
    }
  },

  getWorkersBySPKPaginated: async (
    spkId: string, 
    limitCount: number = 10,
    lastDoc?: QueryDocumentSnapshot | null,
    unitFilter?: string
  ): Promise<{ data: Worker[], lastDoc: QueryDocumentSnapshot | null, hasMore: boolean }> => {
    try {
        let constraints: any[] = [
            where("currentSpkId", "==", spkId),
            orderBy("fullName", "asc"), 
            limit(limitCount + 1)
        ];

        if (unitFilter && unitFilter !== 'all' && unitFilter !== 'unassigned') {
             constraints.push(where("assignedUnitId", "==", unitFilter));
        }

        if (lastDoc) {
            constraints.push(startAfter(lastDoc));
        }

        const q = query(collection(db, WORKER_COLLECTION), ...constraints);
        const snapshot = await getDocs(q);
        
        const workers = snapshot.docs.map(doc => ({ 
            id: doc.id, 
            ...doc.data(),
            createdAt: toDateSafe(doc.data().createdAt),
        } as Worker));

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
        console.error("Error fetching paginated workers:", error);
        return { data: [], lastDoc: null, hasMore: false };
    }
  },

  getAvailableWorkers: async (): Promise<Worker[]> => {
    try {
      const q = query(
        collection(db, WORKER_COLLECTION), 
        where("status", "==", "active")
      );
      const snapshot = await getDocs(q);
      
      const allActiveWorkers = snapshot.docs.map(doc => {
        const d = doc.data();
        return { 
          id: doc.id, 
          ...d,
          createdAt: toDateSafe(d.createdAt),
          birthDate: toDateSafe(d.birthDate),
        } as Worker;
      });

      const availableWorkers = allActiveWorkers.filter(w => {
        const hasSpk = w.currentSpkId && w.currentSpkId !== "" && w.currentSpkId !== "null";
        if (hasSpk) return false;
        return true;
      });

      return availableWorkers;
    } catch (error: any) {
      console.error("Error getAvailableWorkers:", error);
      return [];
    }
  },

  assignWorkerToSPK: async (spkId: string, workerId: string, requirementId: string, unitInfo?: { id: string, name: string } | null) => {
    try {
      const workerRef = doc(db, WORKER_COLLECTION, workerId);
      const payload: any = {
        currentSpkId: spkId,
        currentSpkRequirementId: requirementId, 
        availability: "on_duty", 
        updatedAt: Timestamp.now()
      };
      if (unitInfo) {
        payload.assignedUnitId = unitInfo.id;
        payload.assignedUnitName = unitInfo.name;
        payload.unit = unitInfo.name;
      } else {
        payload.assignedUnitId = null;
        payload.assignedUnitName = null;
        payload.unit = "Tanpa Unit";
      }
      await updateDoc(workerRef, payload);
    } catch (error) { throw error; }
  },

  removeWorkerFromSPK: async (workerId: string) => {
    try {
      const workerRef = doc(db, WORKER_COLLECTION, workerId);
      await updateDoc(workerRef, {
        currentSpkId: null,
        currentSpkRequirementId: null, 
        assignedUnitId: null,
        assignedUnitName: null,
        availability: "available", 
        updatedAt: Timestamp.now()
      });
    } catch (error) { throw error; }
  },

  removeWorkersBatch: async (workerIds: string[]) => {
    try {
      const batch = writeBatch(db);
      workerIds.forEach(id => {
          const workerRef = doc(db, WORKER_COLLECTION, id);
          batch.update(workerRef, {
            currentSpkId: null,
            currentSpkRequirementId: null,
            assignedUnitId: null,
            assignedUnitName: null,
            availability: "available",
            updatedAt: Timestamp.now()
          });
      });
      await batch.commit();
    } catch (error) { throw error; }
  }
};