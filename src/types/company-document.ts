export type DocumentCategory = 
  | "legal_basic"       // Akta, SK, NIB
  | "operational"       // Izin Disnaker/Polri
  | "hr"                // BPJS, WLK
  | "finance"           // Pajak, Rekening
  | "iso"               // Sertifikasi
  | "other";

export type DocumentStatus = "active" | "warning" | "expired" | "processing";

export interface CompanyDocument {
  id: string;
  
  // Informasi Utama
  category: DocumentCategory;
  title: string;          // Contoh: "Izin Operasional Disnaker 2024"
  docNumber: string;      // Nomor Surat/SK
  issuer: string;         // Instansi Penerbit (misal: DPMPTSP)
  
  // Tanggal
  issueDate: Date;        // Tanggal Terbit
  expiryDate?: Date | null; // Tanggal Kadaluarsa (Bisa null jika seumur hidup)
  hasExpiry: boolean;     // Flag apakah ada masa berlaku
  
  // File & Aset
  fileUrl: string;        // Link ke Firebase Storage
  fileName: string;       // Nama asli file
  
  // Metadata & Status
  status: DocumentStatus; 
  notes?: string;         
  
  // Audit Trail
  createdAt: Date;
  updatedAt: Date;
}