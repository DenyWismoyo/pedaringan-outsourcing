// LOKASI FILE: src/services/patrolService.ts
import {
  addDoc,
  collection,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  Timestamp,
  where,
} from "firebase/firestore";
import { getDownloadURL, ref, uploadBytes } from "firebase/storage";
import { db, storage } from "@/lib/firebase";
import { PatrolCategory, PatrolCondition, PatrolLog } from "@/types/patrol";
import { format } from "date-fns";

const PATROL_COLLECTION = "patrol_logs";

function mapDoc(id: string, data: any): PatrolLog {
  return {
    id,
    workerId: data.workerId || "",
    workerName: data.workerName || "-",
    spkId: data.spkId || "",
    spkTitle: data.spkTitle || "-",
    unitName: data.unitName || "Umum",
    checkpointName: data.checkpointName || "-",
    category: (data.category as PatrolCategory) || "security",
    condition: (data.condition as PatrolCondition) || "aman",
    notes: data.notes || "",
    photoUrl: data.photoUrl || undefined,
    coordinate: data.coordinate || undefined,
    dateKey: data.dateKey || format(new Date(), "yyyy-MM-dd"),
    createdAt: data.createdAt instanceof Timestamp ? data.createdAt.toDate() : new Date(),
  };
}

export const patrolService = {
  uploadPatrolPhoto: async (file: File, workerId: string): Promise<string> => {
    const path = `patrol/${workerId}/${format(new Date(), "yyyy-MM-dd")}_${Date.now()}.jpg`;
    const storageRef = ref(storage, path);
    await uploadBytes(storageRef, file);
    return getDownloadURL(storageRef);
  },

  createPatrolLog: async (payload: {
    workerId: string;
    workerName: string;
    spkId: string;
    spkTitle: string;
    unitName: string;
    checkpointName: string;
    category: PatrolCategory;
    condition: PatrolCondition;
    notes: string;
    photoUrl?: string;
    coordinate?: { lat: number; lng: number };
  }): Promise<string> => {
    const dateKey = format(new Date(), "yyyy-MM-dd");
    const refDoc = await addDoc(collection(db, PATROL_COLLECTION), {
      ...payload,
      photoUrl: payload.photoUrl || null,
      coordinate: payload.coordinate || null,
      dateKey,
      createdAt: serverTimestamp(),
    });
    return refDoc.id;
  },

  getWorkerPatrolsToday: async (workerId: string): Promise<PatrolLog[]> => {
    const dateKey = format(new Date(), "yyyy-MM-dd");
    const q = query(
      collection(db, PATROL_COLLECTION),
      where("workerId", "==", workerId),
      where("dateKey", "==", dateKey),
      limit(30)
    );
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => mapDoc(d.id, d.data()))
      .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
  },

  getRecentPatrols: async (spkId?: string, maxItems = 50): Promise<PatrolLog[]> => {
    const q = spkId && spkId !== "all"
      ? query(
          collection(db, PATROL_COLLECTION),
          where("spkId", "==", spkId),
          limit(maxItems)
        )
      : query(
          collection(db, PATROL_COLLECTION),
          orderBy("createdAt", "desc"),
          limit(maxItems)
        );
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => mapDoc(d.id, d.data()))
      .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
  },
};
