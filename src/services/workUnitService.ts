// Filepath: src/services/workUnitService.ts

import { 
  collection, 
  addDoc, 
  updateDoc, 
  deleteDoc, 
  doc, 
  getDocs, 
  query, 
  orderBy,
  serverTimestamp,
  writeBatch,
  Timestamp
} from 'firebase/firestore';
import { db } from '@/lib/firebase';
import { WorkUnit } from '@/types/work-unit';

const appId = typeof window !== 'undefined' && (window as any).__app_id ? (window as any).__app_id : 'default-app-id';

// Menggunakan path public agar bisa diakses admin
const COLLECTION_NAME = `artifacts/${appId}/public/data/work_units`;

export const workUnitService = {
  // Ambil semua unit kerja
  getWorkUnits: async (): Promise<WorkUnit[]> => {
    try {
      const q = query(collection(db, COLLECTION_NAME), orderBy('name', 'asc'));
      const snapshot = await getDocs(q);
      return snapshot.docs.map(doc => ({
        id: doc.id,
        ...doc.data()
      } as WorkUnit));
    } catch (error) {
      console.error('Error fetching work units:', error);
      throw error;
    }
  },

  // Tambah unit kerja baru
  createWorkUnit: async (unit: Omit<WorkUnit, 'id' | 'createdAt' | 'updatedAt'>): Promise<string> => {
    try {
      const docRef = await addDoc(collection(db, COLLECTION_NAME), {
        ...unit,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp()
      });
      return docRef.id;
    } catch (error) {
      console.error('Error creating work unit:', error);
      throw error;
    }
  },

  // Update unit kerja
  updateWorkUnit: async (id: string, unit: Partial<WorkUnit>): Promise<void> => {
    try {
      const docRef = doc(db, COLLECTION_NAME, id);
      await updateDoc(docRef, {
        ...unit,
        updatedAt: serverTimestamp()
      });
    } catch (error) {
      console.error('Error updating work unit:', error);
      throw error;
    }
  },

  // Hapus unit kerja
  deleteWorkUnit: async (id: string): Promise<void> => {
    try {
      await deleteDoc(doc(db, COLLECTION_NAME, id));
    } catch (error) {
      console.error('Error deleting work unit:', error);
      throw error;
    }
  },

  // --- FITUR BARU: IMPORT BATCH ---
  importWorkUnitsBatch: async (data: any[]): Promise<number> => {
    try {
      const batch = writeBatch(db);
      const collectionRef = collection(db, COLLECTION_NAME);
      let count = 0;

      data.forEach((item) => {
        // Validasi minimal
        if (!item.name || !item.latitude || !item.longitude) return;

        const newDocRef = doc(collectionRef);
        batch.set(newDocRef, {
          name: item.name,
          code: item.code || "",
          address: item.address || "",
          location: {
            latitude: Number(item.latitude) || 0,
            longitude: Number(item.longitude) || 0
          },
          radius: Number(item.radius) || 100,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp()
        });
        count++;
      });

      await batch.commit();
      return count;
    } catch (error) {
      console.error("Error batch import work units:", error);
      throw error;
    }
  }
};