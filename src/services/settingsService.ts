import { doc, getDoc, setDoc, updateDoc } from "firebase/firestore";
import { ref, uploadBytes, getDownloadURL } from "firebase/storage";
import { db, storage } from "@/lib/firebase";
import { compressImage } from "@/lib/image-compression"; // IMPORT KOMPRESI

// --- INTERFACES ---

// Interface Profil Perusahaan
export interface CompanyProfile {
  companyName: string;
  companyAddress: string;
  city: string;
  directorName: string;
  directorNIP: string;
  financeName: string;
  logoUrl?: string;
}

// Interface Kebijakan Absensi
export interface AttendancePolicy {
  defaultCheckIn: string; // Contoh: "08:00"
  defaultCheckOut: string; // Contoh: "16:00"
  lateTolerance: number; // Menit (misal 15)
  maxRadius: number; // Meter (misal 100)
}

// Interface Konfigurasi Gaji & Potongan (Baru)
export interface PayrollConfig {
  bpjs: {
    useGlobalRate: boolean; // Pakai rate global atau per orang
    kesehatanPercent: number; // Standar 1% pekerja
    ketenagakerjaanPercent: number; // Standar 2% pekerja
    basisGaji: "basic" | "umk"; // Dasar perhitungan
  };
  fines: {
    lateFlat: number; // Denda telat flat (Rp 10.000)
    alphaFlat: number; // Denda alpha (Rp 50.000)
    useLateFine: boolean;
    useAlphaFine: boolean;
  };
  allowances: {
    mealAllowance: number; // Uang makan harian default
    transportAllowance: number;
  };
}

// Interface Master Jabatan (Legacy/Opsional)
export interface JobPosition {
  id: string;
  title: string;
  baseSalary: number; 
}

// Gabungan semua settings menjadi satu tipe data utama
export interface AppSettings extends CompanyProfile {
  attendancePolicy?: AttendancePolicy;
  jobPositions?: JobPosition[];
  
  // UBAH: Sekarang payrollConfig menyimpan Map (SPK ID -> Config)
  // Key "DEFAULT" digunakan untuk template dasar
  payrollConfigMap?: Record<string, PayrollConfig>; 
  
  // Backward compatibility sementara (opsional, bisa dihapus jika yakin migrasi bersih)
  payrollConfig?: PayrollConfig; 
}

// Konstanta Database
const SETTINGS_COLLECTION = "settings";
const DOC_ID = "general_profile"; 

// --- SERVICE IMPLEMENTATION ---

export const settingsService = {
  // 1. Mengambil Data Settings
  getSettings: async (): Promise<AppSettings> => {
    try {
      const docRef = doc(db, SETTINGS_COLLECTION, DOC_ID);
      const docSnap = await getDoc(docRef);
      
      const defaultConfig: PayrollConfig = {
        bpjs: { useGlobalRate: true, kesehatanPercent: 1.0, ketenagakerjaanPercent: 2.0, basisGaji: "basic" },
        fines: { lateFlat: 0, alphaFlat: 0, useLateFine: false, useAlphaFine: false },
        allowances: { mealAllowance: 0, transportAllowance: 0 }
      };

      if (docSnap.exists()) {
        const data = docSnap.data();
        
        return {
          companyName: data.companyName || "Perumda PAU Pedaringan Kota Surakarta",
          companyAddress: data.companyAddress || "Jl. Kentingan No. 1, Jebres, Kota Surakarta, Jawa Tengah 57126",
          city: data.city || "Surakarta",
          directorName: data.directorName || "-",
          directorNIP: data.directorNIP || "-",
          financeName: data.financeName || "-",
          logoUrl: data.logoUrl || "",
          
          attendancePolicy: data.attendancePolicy || {
            defaultCheckIn: "08:00",
            defaultCheckOut: "16:00",
            lateTolerance: 15,
            maxRadius: 50
          },
          
          // Logic baru: Ambil Map atau buat default map
          payrollConfigMap: data.payrollConfigMap || { "DEFAULT": data.payrollConfig || defaultConfig },

          jobPositions: data.jobPositions || []
        };
      } else {
        return {
          companyName: "", companyAddress: "", city: "", 
          directorName: "", directorNIP: "", financeName: "", logoUrl: "",
          attendancePolicy: { defaultCheckIn: "08:00", defaultCheckOut: "16:00", lateTolerance: 15, maxRadius: 50 },
          jobPositions: [],
          payrollConfigMap: { "DEFAULT": defaultConfig }
        };
      }
    } catch (error) {
      console.error("Error getting settings:", error);
      throw error;
    }
  },

  // 2. Menyimpan Settings (Partial Update)
  saveSettings: async (data: Partial<AppSettings>) => {
    try {
      const docRef = doc(db, SETTINGS_COLLECTION, DOC_ID);
      await setDoc(docRef, data, { merge: true });
    } catch (error) {
      console.error("Error saving settings:", error);
      throw error;
    }
  },

  // 3. Upload Logo Perusahaan
  uploadLogo: async (file: File): Promise<string> => {
    try {
      // 1. Kompres Logo (Gunakan mode 'avatar' agar kecil tapi rapi)
      const compressedFile = await compressImage(file, 'avatar');

      const storageRef = ref(storage, `settings/company_logo_${Date.now()}_${compressedFile.name}`);
      
      // 2. Metadata Cache agar logo cepat dimuat di laporan
      const metadata = {
        contentType: compressedFile.type,
        cacheControl: 'public, max-age=31536000',
      };

      const snapshot = await uploadBytes(storageRef, compressedFile, metadata);
      return await getDownloadURL(snapshot.ref);
    } catch (error) {
      console.error("Error uploading logo:", error);
      throw error;
    }
  }
};