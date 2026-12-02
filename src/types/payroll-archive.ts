// LOKASI FILE: src/types/payroll-archive.ts

import { Timestamp } from "firebase/firestore";
import { ReportType } from "@/components/espj/espj-export-dialog";

export interface PayrollUnitArchive {
  id: string; 
  spkId: string;
  unitId: string;
  unitName: string;
  periodMonth: number;
  periodYear: number;
  
  // --- TAMBAHAN BARU: Kategori Laporan ---
  reportType: ReportType; // 'payroll' | 'attendance' | 'activity' | 'documentation' | 'leave_report'
  
  // File Info
  fileUrl: string;
  fileName: string;
  fileSize: number; // dalam bytes
  
  // Audit
  uploadedAt: Timestamp | Date;
  uploadedBy: string; 
}