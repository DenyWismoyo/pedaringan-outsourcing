import * as XLSX from 'xlsx';
import { PayrollRow } from "@/types/payroll";
import { AttendanceLog } from "@/types/attendance";
import { format, getDate } from "date-fns";
import { id as idLocale } from "date-fns/locale";

export const exportToExcel = {
  /**
   * 1. Export Presensi Detail (Matriks Tanggal 1-31 dengan Jam)
   * Format Sel Tanggal: "08:00 - 16:00" atau Status (S/I/A)
   */
  attendance: (data: PayrollRow[], logs: AttendanceLog[], days: Date[], unitName: string, periodName: string) => {
    // A. Buat Lookup Map untuk Log agar cepat (Key: workerId_date)
    const logMap = new Map<string, AttendanceLog>();
    logs.forEach(log => {
        const dateKey = getDate(new Date(log.date)).toString();
        const key = `${log.workerId}_${dateKey}`;
        // Prioritaskan log yang statusnya 'present' jika ada duplikat
        if (!logMap.has(key) || log.status === 'present') {
            logMap.set(key, log);
        }
    });

    // B. Setup Header
    const dateHeaders = days.map(d => getDate(d).toString());
    const headers = [
      "No", 
      "Nama Personil", 
      "Jabatan", 
      "Unit Kerja", 
      ...dateHeaders, 
      "Total Hadir", 
      "Total Gaji"
    ];

    // C. Setup Data Rows
    const rows = data.map((row, index) => {
      // Mapping kehadiran per tanggal
      const dailyAttendance = days.map(d => {
        const dayNum = getDate(d);
        const logKey = `${row.id}_${dayNum}`;
        const log = logMap.get(logKey);

        if (!log) return "."; // Alpha/Kosong

        if (log.status === 'present') {
            const inTime = log.checkInTime ? format(new Date(log.checkInTime), "HH:mm") : "?";
            const outTime = log.checkOutTime ? format(new Date(log.checkOutTime), "HH:mm") : "?";
            return `${inTime} - ${outTime}`;
        } else if (log.status === 'sick') {
            return "Sakit";
        } else if (log.status === 'permission') {
            return "Izin";
        }
        return ".";
      });

      return [
        index + 1,
        row.name,
        row.position,
        row.unit,
        ...dailyAttendance,
        row.totalHadir,
        row.netSalary
      ];
    });

    // D. Create Worksheet
    const worksheet = XLSX.utils.aoa_to_sheet([
      [`REKAP PRESENSI DETAIL - ${unitName.toUpperCase()}`], 
      [`PERIODE: ${periodName.toUpperCase()}`],
      [`Catatan: Format waktu adalah "Jam Masuk - Jam Pulang"`],
      [], // Spasi
      headers,
      ...rows
    ]);

    // E. Styling Lebar Kolom
    const wscols = [
      { wch: 5 },  // No
      { wch: 30 }, // Nama
      { wch: 20 }, // Jabatan
      { wch: 15 }, // Unit
      ...dateHeaders.map(() => ({ wch: 12 })), // Tanggal (Lebar cukup untuk "00:00 - 00:00")
      { wch: 10 }, // Total
      { wch: 15 }  // Gaji
    ];
    worksheet['!cols'] = wscols;

    // F. Create Workbook & Download
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, "Presensi Detail");
    
    const fileName = `Rekap_Presensi_Detail_${unitName}_${periodName.replace(/\s/g, "_")}.xlsx`;
    XLSX.writeFile(workbook, fileName);
  },

  /**
   * 2. Export Laporan Kegiatan Harian
   */
  activities: (logs: AttendanceLog[], unitName: string, periodName: string) => {
    const sortedLogs = logs
      .filter(l => l.status === 'present')
      .sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime());

    const headers = [
      "No", "Hari/Tanggal", "Nama Personil", "Unit Kerja", 
      "Jam Masuk", "Jam Pulang", "Uraian Kegiatan"
    ];

    const rows = sortedLogs.map((log, index) => {
        return [
            index + 1,
            format(new Date(log.date), "EEEE, dd MMM yyyy", { locale: idLocale }),
            log.workerName,
            log.targetLocationName || unitName, 
            format(new Date(log.checkInTime), "HH:mm"),
            log.checkOutTime ? format(new Date(log.checkOutTime), "HH:mm") : "-",
            log.activityLog || "-"
        ];
    });

    const worksheet = XLSX.utils.aoa_to_sheet([
      [`LAPORAN KEGIATAN HARIAN - ${unitName.toUpperCase()}`],
      [`PERIODE: ${periodName.toUpperCase()}`],
      [],
      headers,
      ...rows
    ]);

    const wscols = [
      { wch: 5 }, { wch: 25 }, { wch: 30 }, { wch: 20 }, 
      { wch: 10 }, { wch: 10 }, { wch: 50 }
    ];
    worksheet['!cols'] = wscols;

    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, "Laporan Harian");

    const fileName = `Laporan_Harian_${unitName}_${periodName.replace(/\s/g, "_")}.xlsx`;
    XLSX.writeFile(workbook, fileName);
  },

  /**
   * 3. Export Rekap Gaji (NEW)
   * Format sesuai PDF Rekap Gaji: No, Nama, Jabatan, Unit, Rekening, Gaji, Potongan, Net
   */
  payroll: (data: PayrollRow[], unitName: string, periodName: string) => {
    const headers = [
      "No", 
      "Nama Personil", 
      "Jabatan", 
      "Unit Kerja", 
      "No. Rekening", // Ditambahkan sesuai request
      "Hadir (Hari)", 
      "Gaji Pokok", 
      "Pot. BPJS", 
      "Pot. Lain", 
      "Total Diterima (Net)"
    ];

    const rows = data.map((row, index) => {
      const totalBpjs = (row.bpjsKes || 0) + (row.bpjsTk || 0);
      const totalOther = (row.adjustments.kasbon || 0) + (row.adjustments.denda || 0) + (row.adjustments.lainnya || 0);

      return [
        index + 1,
        row.name,
        row.position,
        row.unit,
        row.bankAccount || "-", // Bank Account dari Worker Type
        row.totalHadir,
        row.salarySource,
        totalBpjs,
        totalOther,
        row.netSalary
      ];
    });

    // Tambahkan Footer Total
    const totalPokok = data.reduce((a, b) => a + b.salarySource, 0);
    const totalNet = data.reduce((a, b) => a + b.netSalary, 0);
    
    const footer = [
      "", "TOTAL KESELURUHAN", "", "", "", "", 
      totalPokok, 
      "-", "-", 
      totalNet
    ];

    const worksheet = XLSX.utils.aoa_to_sheet([
      [`REKAPITULASI DAFTAR GAJI - ${unitName.toUpperCase()}`], 
      [`PERIODE: ${periodName.toUpperCase()}`],
      [],
      headers,
      ...rows,
      footer
    ]);

    const wscols = [
      { wch: 5 },  // No
      { wch: 30 }, // Nama
      { wch: 20 }, // Jabatan
      { wch: 15 }, // Unit
      { wch: 25 }, // Rekening
      { wch: 10 }, // Hadir
      { wch: 15 }, // Gaji
      { wch: 15 }, // BPJS
      { wch: 15 }, // Pot Lain
      { wch: 20 }  // Net
    ];
    worksheet['!cols'] = wscols;

    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, "Rekap Gaji");
    
    const fileName = `Rekap_Gaji_${unitName}_${periodName.replace(/\s/g, "_")}.xlsx`;
    XLSX.writeFile(workbook, fileName);
  }
};