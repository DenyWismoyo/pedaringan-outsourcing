import { 
  collection, 
  query, 
  where, 
  getDocs, 
  orderBy, 
  Timestamp,
  addDoc,
  writeBatch,
  doc
} from "firebase/firestore";
import { db } from "@/lib/firebase";
import { PayrollHistory, PayrollRow } from "@/types/payroll";
import { SPK } from "@/types/spk";

const PAYROLL_COLLECTION = "payroll_history";

export const payrollService = {
  // 1. Ambil List Slip Gaji milik Worker tertentu (Untuk Aplikasi Pegawai)
  getWorkerPayrolls: async (workerId: string): Promise<PayrollHistory[]> => {
    try {
      const q = query(
        collection(db, PAYROLL_COLLECTION),
        where("workerId", "==", workerId),
        where("status", "in", ["published", "paid"]), // Hanya yang sudah rilis
        orderBy("period", "desc")
      );

      const snapshot = await getDocs(q);
      const data = snapshot.docs.map(doc => {
        const d = doc.data();
        return {
          id: doc.id,
          ...d,
          // Konversi Timestamp dari Firestore kembali ke Date untuk Frontend
          period: (d.period as Timestamp)?.toDate(),
          generatedAt: (d.generatedAt as Timestamp)?.toDate(),
        };
      }) as PayrollHistory[];

      return data;
    } catch (error) {
      console.error("Error getting payrolls:", error);
      return [];
    }
  },

  // BARU: Cek data gaji yang sudah dipublish berdasarkan SPK dan Periode (Untuk E-SPJ Admin)
  getPublishedPayrollBySpkAndPeriod: async (spkId: string, period: Date): Promise<PayrollHistory[]> => {
    try {
      const q = query(
        collection(db, PAYROLL_COLLECTION),
        where("spkId", "==", spkId),
        where("period", "==", Timestamp.fromDate(period)),
        where("status", "in", ["published", "paid"])
      );

      const snapshot = await getDocs(q);
      return snapshot.docs.map(doc => {
        const d = doc.data();
        return {
          id: doc.id,
          ...d,
          period: (d.period as Timestamp)?.toDate(),
          generatedAt: (d.generatedAt as Timestamp)?.toDate(),
        } as PayrollHistory;
      });
    } catch (error) {
      console.error("Error getting published payroll:", error);
      return [];
    }
  },

  // 2. Simpan / Finalisasi Gaji (Snapshot)
  // Menerima data mentah dari E-SPJ (matrixData) dan menyimpannya secara permanen
  publishPayroll: async (
    spk: SPK, 
    period: Date, 
    rows: PayrollRow[]
  ) => {
    try {
      // 1. Cek & Bersihkan data lama untuk SPK dan Periode yang sama (Mencegah Duplikasi)
      const existingQuery = query(
        collection(db, PAYROLL_COLLECTION),
        where("spkId", "==", spk.id),
        where("period", "==", Timestamp.fromDate(period))
      );
      const existingSnapshot = await getDocs(existingQuery);
      
      // Hapus dokumen lama jika ada (agar tidak terjadi duplikasi saat rilis ulang)
      if (!existingSnapshot.empty) {
        const DELETE_CHUNK = 400;
        for (let i = 0; i < existingSnapshot.docs.length; i += DELETE_CHUNK) {
          const deleteBatch = writeBatch(db);
          const chunk = existingSnapshot.docs.slice(i, i + DELETE_CHUNK);
          chunk.forEach(d => {
            deleteBatch.delete(d.ref);
          });
          await deleteBatch.commit();
        }
      }

      // 2. Simpan snapshot data baru dalam batch (chunking max 400 docs per batch)
      const historyRef = collection(db, PAYROLL_COLLECTION);
      const CHUNK_SIZE = 400;
      
      for (let i = 0; i < rows.length; i += CHUNK_SIZE) {
        const chunk = rows.slice(i, i + CHUNK_SIZE);
        const batch = writeBatch(db);

        chunk.forEach(row => {
          const newDocRef = doc(historyRef);
          
          const payrollRecord: Omit<PayrollHistory, "id"> = {
            workerId: row.id,
            workerName: row.name,
            spkId: spk.id,
            spkTitle: spk.title,
            
            period: period, 
            
            // SNAPSHOT NILAI 
            baseSalary: row.salarySource,
            insentif: row.insentif || 0, // Simpan Insentif
            totalAllowance: 0, 
            
            totalPresent: row.totalHadir,
            attendanceSnapshot: row.attendance, 
            
            deductions: {
              bpjs: row.bpjsKes + row.bpjsTk,
              angsuran: row.adjustments.angsuran || 0, // Simpan Angsuran
              kasbon: row.adjustments.kasbon,
              others: row.adjustments.denda + row.adjustments.lainnya,
              description: row.adjustments.keterangan || "-"
            },
            
            netSalary: row.netSalary,
            status: "published", 
            
            generatedAt: new Date() 
          };

          batch.set(newDocRef, payrollRecord);
        });

        await batch.commit();
      }

      return true;
    } catch (error) {
      console.error("Error publishing payroll:", error);
      throw error;
    }
  },

  // (Legacy) Fungsi manual satuan
  savePayrollRecord: async (record: Omit<PayrollHistory, "id">) => {
    try {
        await addDoc(collection(db, PAYROLL_COLLECTION), record);
    } catch (error) {
        console.error("Error saving payroll:", error);
        throw error;
    }
  }
};