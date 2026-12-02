export interface PayrollAdjustment {
  kasbon: number;
  denda: number;
  angsuran: number; // BARU: Untuk angsuran Koperasi/Kokarda dll
  lainnya: number;
  bpjsKes?: number; 
  bpjsTk?: number;
  keterangan: string;
}

export interface PayrollRow {
  id: string;
  nik: string;
  name: string;
  position: string;
  unit: string;
  bankAccount: string;
  attendance: Record<number, string>;
  totalHadir: number;
  
  // Income
  salarySource: number; // Gaji Pokok
  insentif: number;     // BARU: Tambahan Insentif
  
  // Deductions (Wajib)
  bpjsKes: number;
  bpjsTk: number;
  
  // Deductions (Variabel)
  adjustments: PayrollAdjustment;
  
  // Totals
  totalPendapatan: number;     // BARU: salarySource + insentif
  totalPotonganWajib: number;
  totalPotonganVariabel: number;
  netSalary: number;           // Take Home Pay (THP)
}

export type SalaryStatus = "draft" | "published" | "paid";

export interface PayrollHistory {
  id: string;
  workerId: string;
  workerName: string;
  spkId: string; 
  spkTitle: string; 
  period: Date; 
  
  // Rincian
  baseSalary: number;
  insentif: number; // BARU
  totalAllowance: number; 
  
  totalPresent: number;
  attendanceSnapshot?: Record<number, string>; 
  
  // Potongan
  deductions: {
    bpjs: number;
    angsuran: number; // BARU
    kasbon: number;
    others: number;
    description?: string;
  };
  
  netSalary: number; 
  status: SalaryStatus;
  generatedAt: Date;
}