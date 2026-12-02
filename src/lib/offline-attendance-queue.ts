// LOKASI FILE: src/lib/offline-attendance-queue.ts
// Antrean presensi offline berbasis IndexedDB untuk area minim sinyal (basement/RSUD/pasar)

export interface OfflineAttendanceItem {
  id: string;
  kind: "checkin" | "activity" | "checkout";
  workerId: string;
  workerName: string;
  session: 1 | 2;
  logId?: string;
  payload: Record<string, any>;
  photoBlob: Blob;
  photoPath: string;
  createdAtIso: string;
}

const DB_NAME = "pedaringan_offline_attendance_db";
const STORE_NAME = "pending_queue";
const DB_VERSION = 1;

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof window === "undefined" || !("indexedDB" in window)) {
      reject(new Error("IndexedDB tidak didukung di browser ini"));
      return;
    }
    const req = window.indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: "id" });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error || new Error("Gagal membuka IndexedDB"));
  });
}

export async function enqueueOfflineAttendance(item: OfflineAttendanceItem): Promise<void> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, "readwrite");
    tx.objectStore(STORE_NAME).put(item);
    tx.oncomplete = () => {
      db.close();
      resolve();
    };
    tx.onerror = () => {
      db.close();
      reject(tx.error || new Error("Gagal menyimpan antrean offline"));
    };
  });
}

export async function getPendingOfflineQueue(workerId?: string): Promise<OfflineAttendanceItem[]> {
  try {
    const db = await openDb();
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, "readonly");
      const req = tx.objectStore(STORE_NAME).getAll();
      req.onsuccess = () => {
        db.close();
        const all = (req.result || []) as OfflineAttendanceItem[];
        const filtered = workerId ? all.filter((i) => i.workerId === workerId) : all;
        filtered.sort((a, b) => a.createdAtIso.localeCompare(b.createdAtIso));
        resolve(filtered);
      };
      req.onerror = () => {
        db.close();
        reject(req.error);
      };
    });
  } catch {
    return [];
  }
}

export async function removeOfflineQueueItem(id: string): Promise<void> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, "readwrite");
    tx.objectStore(STORE_NAME).delete(id);
    tx.oncomplete = () => {
      db.close();
      resolve();
    };
    tx.onerror = () => {
      db.close();
      reject(tx.error);
    };
  });
}

export function isLikelyNetworkError(err: unknown): boolean {
  if (typeof navigator !== "undefined" && !navigator.onLine) return true;
  const msg = (err instanceof Error ? err.message : String(err || "")).toLowerCase();
  return (
    msg.includes("network") ||
    msg.includes("offline") ||
    msg.includes("failed to fetch") ||
    msg.includes("unavailable") ||
    msg.includes("timeout") ||
    msg.includes("retry-limit-exceeded")
  );
}
