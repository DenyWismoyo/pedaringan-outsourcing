// LOKASI FILE: src/types/worker.ts

export type WorkerStatus = "active" | "inactive" | "blacklisted";
export type WorkerAvailability = "available" | "on_duty";

export interface EmergencyContact {
  name: string;
  phone: string;
  relationship: string;
}

// Tipe Data Baru untuk History
export interface WorkerHistory {
  id: string;
  date: Date;
  action: "created" | "update" | "status_change" | "assignment" | "termination";
  title: string;       // Judul aksi, misal: "Status Berubah"
  description: string; // Detail, misal: "Menjadi Non-Aktif karena Resign"
  performedBy: string; // "Admin" (atau nama user jika ada auth context)
}

// --- BARU: Interface untuk status harian yang ditempel di worker ---
export interface WorkerTodayStatus {
  date: Date;          // Tanggal status terakhir diupdate
  status: "present" | "sick" | "permission" | "absent";
  checkInTime?: Date;
  isLate?: boolean;
}

export interface Worker {
  id: string; 
  nik: string;
  fullName: string;
  email?: string;
  phone: string;
  address: string;
  
  bankAccount: string; 
  bpjsKesehatan: string;       
  bpjsKetenagakerjaan: string; 
  
  unit: string; // String manual (Legacy/Profil Asal)
  shirtSize: string;
  shoeSize: number;
  
  emergencyContact?: EmergencyContact;

  birthDate?: Date;
  joinDate?: Date; 
  
  position: string; 
  skills: string[]; 
  status: WorkerStatus; 
  availability: WorkerAvailability; 
  
  // -- FIELD RELASI SPK (SINKRONISASI) --
  currentSpkId?: string | null; 
  currentSpkRequirementId?: string | null; 
  
  // --- PENEMPATAN LOKASI ---
  assignedUnitId?: string | null; 
  assignedUnitName?: string | null;
  
  photoUrl?: string;
  
  // --- BARU: Field Optimasi Monitoring (Denormalisasi) ---
  todayStatus?: WorkerTodayStatus;

  // Metadata Firestore
  createdAt: Date;
  updatedAt: Date;
}