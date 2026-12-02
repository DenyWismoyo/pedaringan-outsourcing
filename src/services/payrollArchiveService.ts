// LOKASI FILE: src/services/payrollArchiveService.ts

import { doc, setDoc, getDoc, getDocs, collection, query, where, Timestamp, deleteDoc } from "firebase/firestore";
import { ref, uploadBytesResumable, getDownloadURL, deleteObject } from "firebase/storage";
import { db, storage } from "@/lib/firebase";
import { PayrollUnitArchive } from "@/types/payroll-archive";
import { ReportType } from "@/components/espj/espj-export-dialog";

const ARCHIVE_COLLECTION = "payroll_unit_archives";

export const payrollArchiveService = {
  // 1. Generate ID Unik berdasarkan kombinasi parameter
  generateArchiveId: (spkId: string, unitId: string, month: number, year: number, type: string = 'payroll') => {
    return `${spkId}_${unitId}_${year}_${month}_${type}`;
  },

  // 2. Ambil daftar arsip berdasarkan SPK dan Periode (Bulan/Tahun)
  getArchivesByPeriod: async (spkId: string, month: number, year: number): Promise<PayrollUnitArchive[]> => {
    try {
      const q = query(
        collection(db, ARCHIVE_COLLECTION),
        where("spkId", "==", spkId),
        where("periodMonth", "==", month),
        where("periodYear", "==", year)
      );
      
      const snap = await getDocs(q);
      return snap.docs.map(doc => {
        const data = doc.data();
        return { 
          ...data, 
          uploadedAt: (data.uploadedAt as Timestamp).toDate() 
        } as PayrollUnitArchive;
      });
    } catch (error) {
      console.error("Error fetching archives:", error);
      return [];
    }
  },

  // 3. Upload file PDF (berbentuk BLOB) dari sistem generate langsung ke Firebase Storage
  uploadGeneratedArchive: async (
    fileBlob: Blob,
    fileName: string,
    spkId: string, 
    unitId: string, 
    unitName: string, 
    month: number, 
    year: number,
    reportType: ReportType,
    uploaderName: string = "Admin",
    onProgress?: (progress: number) => void
  ): Promise<string> => {
    try {
      const id = payrollArchiveService.generateArchiveId(spkId, unitId, month, year, reportType);
      const filePath = `arsip_laporan/${year}/${month}/${id}_${Date.now()}.pdf`;
      const storageRef = ref(storage, filePath);

      const uploadTask = uploadBytesResumable(storageRef, fileBlob, { contentType: 'application/pdf' });

      return new Promise((resolve, reject) => {
        uploadTask.on(
          'state_changed',
          (snapshot) => {
            const progress = (snapshot.bytesTransferred / snapshot.totalBytes) * 100;
            if (onProgress) onProgress(progress);
          },
          (error) => reject(error),
          async () => {
            const downloadURL = await getDownloadURL(uploadTask.snapshot.ref);
            
            const archiveData: Omit<PayrollUnitArchive, 'id'> = {
              spkId, unitId, unitName, periodMonth: month, periodYear: year, reportType,
              fileUrl: downloadURL, fileName: fileName, fileSize: fileBlob.size,
              uploadedAt: Timestamp.now(), uploadedBy: uploaderName
            };

            await setDoc(doc(db, ARCHIVE_COLLECTION, id), archiveData);
            resolve(downloadURL);
          }
        );
      });
    } catch (error) {
      console.error("Gagal upload arsip generate:", error);
      throw error;
    }
  },

  // 4. Upload File PDF secara manual (Fungsi Legacy untuk mendukung espj-import-pdf-dialog)
  uploadArchive: async (
    file: File, 
    spkId: string, 
    unitId: string, 
    unitName: string, 
    month: number, 
    year: number,
    onProgress?: (progress: number) => void
  ): Promise<string> => {
    try {
      const reportType: ReportType = 'payroll'; // Default type untuk upload manual
      const id = payrollArchiveService.generateArchiveId(spkId, unitId, month, year, reportType);
      const filePath = `payroll_slips/${year}/${month}/${id}_${file.name}`;
      const storageRef = ref(storage, filePath);

      const uploadTask = uploadBytesResumable(storageRef, file, { contentType: 'application/pdf' });

      return new Promise((resolve, reject) => {
        uploadTask.on(
          'state_changed',
          (snapshot) => {
            const progress = (snapshot.bytesTransferred / snapshot.totalBytes) * 100;
            if (onProgress) onProgress(progress);
          },
          (error) => reject(error),
          async () => {
            const downloadURL = await getDownloadURL(uploadTask.snapshot.ref);
            
            const archiveData: Omit<PayrollUnitArchive, 'id'> = {
              spkId, unitId, unitName, periodMonth: month, periodYear: year, reportType,
              fileUrl: downloadURL, fileName: file.name, fileSize: file.size,
              uploadedAt: Timestamp.now(), uploadedBy: "Admin" 
            };

            await setDoc(doc(db, ARCHIVE_COLLECTION, id), archiveData);
            resolve(downloadURL);
          }
        );
      });
    } catch (error) {
      console.error("Upload failed:", error);
      throw error;
    }
  },

  // 5. Hapus Arsip dari Database dan Storage
  deleteArchive: async (archiveId: string, fileUrl: string) => {
    try {
      // Hapus data dari firestore
      await deleteDoc(doc(db, ARCHIVE_COLLECTION, archiveId));
      
      // Hapus file fisik dari storage
      try {
        const fileRef = ref(storage, fileUrl);
        await deleteObject(fileRef);
      } catch (storageErr) {
        console.warn("File fisik mungkin sudah dihapus sebelumnya dari storage", storageErr);
      }
    } catch (error) {
      console.error("Gagal menghapus arsip:", error);
      throw error;
    }
  }
};