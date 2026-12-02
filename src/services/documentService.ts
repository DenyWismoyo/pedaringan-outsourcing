import { 
  collection, addDoc, getDocs, doc, updateDoc, deleteDoc, 
  query, orderBy, Timestamp, where 
} from "firebase/firestore";
import { ref, uploadBytes, getDownloadURL, deleteObject } from "firebase/storage";
import { db, storage } from "@/lib/firebase";
import { compressImage } from "@/lib/image-compression"; // IMPORT KOMPRESI
import { CompanyDocument, DocumentStatus } from "@/types/company-document";
import { differenceInDays } from "date-fns";

const COLLECTION_NAME = "company_documents";

export const documentService = {
  // 1. Ambil Semua Dokumen
  getDocuments: async (): Promise<CompanyDocument[]> => {
    try {
      const q = query(collection(db, COLLECTION_NAME), orderBy("category", "asc"));
      const snapshot = await getDocs(q);
      
      const docs = snapshot.docs.map((doc) => {
        const data = doc.data();
        const docData = {
          id: doc.id,
          ...data,
          issueDate: (data.issueDate as Timestamp)?.toDate(),
          expiryDate: (data.expiryDate as Timestamp)?.toDate() || null,
          createdAt: (data.createdAt as Timestamp)?.toDate(),
          updatedAt: (data.updatedAt as Timestamp)?.toDate(),
        } as CompanyDocument;

        // Recalculate status on fetch (untuk memastikan realtime)
        return {
            ...docData,
            status: calculateStatus(docData.expiryDate, docData.hasExpiry)
        };
      });

      return docs;
    } catch (error) {
      console.error("Error getting documents:", error);
      return [];
    }
  },

  // 2. Upload File & Simpan Data
  addDocument: async (docData: Omit<CompanyDocument, "id" | "fileUrl" | "status" | "createdAt" | "updatedAt">, file: File) => {
    try {
      // A. Kompres File jika itu Gambar
      // Gunakan mode 'document' agar teks tetap terbaca jelas (Resolusi 1080p, Quality 0.9)
      const processedFile = await compressImage(file, 'document');

      // B. Upload File
      const storageRef = ref(storage, `legal-docs/${Date.now()}_${processedFile.name}`);
      
      const metadata = {
        contentType: processedFile.type,
        cacheControl: 'public, max-age=31536000',
      };

      const uploadResult = await uploadBytes(storageRef, processedFile, metadata);
      const downloadURL = await getDownloadURL(uploadResult.ref);

      // C. Hitung Status Awal
      const status = calculateStatus(docData.expiryDate, docData.hasExpiry);

      // D. Simpan ke Firestore
      await addDoc(collection(db, COLLECTION_NAME), {
        ...docData,
        fileUrl: downloadURL,
        fileName: processedFile.name,
        status: status,
        createdAt: Timestamp.now(),
        updatedAt: Timestamp.now()
      });
    } catch (error) {
      console.error("Error adding document:", error);
      throw error;
    }
  },

  // 3. Update Dokumen (Termasuk ganti file opsional)
  updateDocument: async (id: string, data: Partial<CompanyDocument>, newFile?: File) => {
    try {
      const docRef = doc(db, COLLECTION_NAME, id);
      const updates: any = { ...data, updatedAt: Timestamp.now() };

      // Jika ada file baru
      if (newFile) {
        // Kompres dulu
        const processedFile = await compressImage(newFile, 'document');

        const storageRef = ref(storage, `legal-docs/${Date.now()}_${processedFile.name}`);
        const metadata = {
            contentType: processedFile.type,
            cacheControl: 'public, max-age=31536000',
        };

        const uploadResult = await uploadBytes(storageRef, processedFile, metadata);
        updates.fileUrl = await getDownloadURL(uploadResult.ref);
        updates.fileName = processedFile.name;
      }

      // Recalculate status jika tanggal berubah
      if (data.expiryDate !== undefined || data.hasExpiry !== undefined) {
         // Note: Logic ini asumsikan data expiryDate sudah dalam bentuk Date object atau null
         updates.status = calculateStatus(data.expiryDate, data.hasExpiry);
      }

      await updateDoc(docRef, updates);
    } catch (error) {
      console.error("Error updating document:", error);
      throw error;
    }
  },

  // 4. Hapus Dokumen
  deleteDocument: async (id: string, fileUrl: string) => {
    try {
      // Hapus Data
      await deleteDoc(doc(db, COLLECTION_NAME, id));
      
      // Hapus File (Best effort, ignore error jika file tidak ada)
      try {
          // Extract path from URL is complex, simplified logic often creates separate storage ref field.
          // Disini kita skip delete file fisik untuk keamanan data backup, atau implementasi nanti.
          // Untuk implementasi production: Parse URL untuk dapat path storageRef.
      } catch (e) {
          console.warn("File storage not deleted", e);
      }
    } catch (error) {
      console.error("Error deleting document:", error);
      throw error;
    }
  }
};

// Helper: Hitung Status (Active/Warning/Expired)
function calculateStatus(expiryDate: Date | null | undefined, hasExpiry: boolean | undefined): DocumentStatus {
    if (!hasExpiry || !expiryDate) return "active";
    
    const today = new Date();
    const daysLeft = differenceInDays(expiryDate, today);

    if (daysLeft < 0) return "expired";
    if (daysLeft <= 60) return "warning"; // Warning jika < 60 hari
    return "active";
}