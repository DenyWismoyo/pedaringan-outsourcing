// LOKASI FILE: src/components/espj/espj-report-generator.ts

import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";
import { format, getDate } from "date-fns";
import { id as idLocale } from "date-fns/locale";
import { PayrollRow } from "@/types/payroll";
import { CompanyProfile } from "@/services/settingsService";

// Interface Options dari Dialog (Diperbarui untuk mendukung Arsip)
interface ReportOptions {
  includeSignature: boolean;
  includeCover: boolean;
  returnBlob?: boolean; // BARU: Jika true, tidak auto-download, tapi return file Blob untuk arsip
}

// --- SMART THUMBNAIL GENERATOR ---
const createThumbnail = async (imageUrl: string | undefined): Promise<string> => {
  if (!imageUrl) return "";

  try {
    const res = await fetch(imageUrl, { mode: 'cors', credentials: 'omit', cache: 'force-cache' });
    if (!res.ok) return "";
    const blob = await res.blob();

    const img = new Image();
    const objectUrl = URL.createObjectURL(blob);
    img.src = objectUrl;

    await new Promise((resolve, reject) => {
      img.onload = resolve;
      img.onerror = reject;
    });

    const canvas = document.createElement('canvas');
    const MAX_WIDTH = 500; 
    const scaleSize = MAX_WIDTH / img.width;
    canvas.width = MAX_WIDTH;
    canvas.height = img.height * scaleSize;

    const ctx = canvas.getContext('2d');
    if (!ctx) return "";
    
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    const dataUrl = canvas.toDataURL('image/jpeg', 0.7); 
    
    URL.revokeObjectURL(objectUrl);
    return dataUrl;
  } catch (error) {
    console.warn("Gagal membuat thumbnail:", error);
    return "";
  }
};

// --- HELPER: FOOTER HALAMAN ---
const addFooter = (doc: jsPDF) => {
  // PERBAIKAN TS: Casting internal to any karena TS definitions kadang miss untuk getNumberOfPages
  const pageCount = (doc as any).internal.getNumberOfPages();
  const width = doc.internal.pageSize.width;
  const height = doc.internal.pageSize.height;
  const timestamp = format(new Date(), "dd/MM/yyyy HH:mm", { locale: idLocale });

  doc.setFont("helvetica", "italic");
  doc.setFontSize(8);
  // PERBAIKAN TS: Ubah (150) jadi (150, 150, 150) format RGB lengkap
  doc.setTextColor(150, 150, 150);

  for (let i = 1; i <= pageCount; i++) {
    doc.setPage(i);
    doc.text(`Dicetak: ${timestamp}`, 10, height - 10);
    doc.text(`Halaman ${i} dari ${pageCount}`, width - 10, height - 10, { align: "right" });
  }
};

// --- HELPER: KOP SURAT ---
const drawKopSurat = async (doc: jsPDF, profile: CompanyProfile) => {
    const pageWidth = doc.internal.pageSize.width;
    
    if (profile.logoUrl) {
        try {
            const logoData = await createThumbnail(profile.logoUrl);
            if (logoData) {
                doc.addImage(logoData, 'JPEG', 10, 10, 20, 20); 
            }
        } catch (e) { console.warn("Logo fail to load"); }
    }

    doc.setFont("helvetica", "bold");
    doc.setFontSize(16);
    doc.text(profile.companyName.toUpperCase(), pageWidth / 2, 18, { align: "center" });
    
    doc.setFont("helvetica", "normal");
    doc.setFontSize(10);
    doc.text(profile.companyAddress, pageWidth / 2, 24, { align: "center" });
    doc.text(`Kota ${profile.city}`, pageWidth / 2, 29, { align: "center" });
    
    doc.setLineWidth(0.5);
    doc.line(10, 32, pageWidth - 10, 32);
    doc.setLineWidth(0.2);
    doc.line(10, 33, pageWidth - 10, 33);
};

// --- HELPER: TANDA TANGAN ---
const drawSignature = (doc: jsPDF, profile: CompanyProfile, yPos: number) => {
    const pageWidth = doc.internal.pageSize.width;
    const pageHeight = doc.internal.pageSize.height;
    
    if (yPos > pageHeight - 50) {
        doc.addPage();
        yPos = 40;
    }

    const today = format(new Date(), "dd MMMM yyyy", { locale: idLocale });

    doc.setFontSize(10);
    doc.setFont("helvetica", "normal");
    // PERBAIKAN TS
    doc.setTextColor(0, 0, 0);

    doc.text(`Dibuat Oleh,`, 30, yPos);
    doc.text(`Bag. Keuangan`, 30, yPos + 5);
    doc.text(`( ${profile.financeName} )`, 30, yPos + 30);

    doc.text(`${profile.city}, ${today}`, pageWidth - 60, yPos);
    doc.text(`Disetujui Oleh,`, pageWidth - 60, yPos + 5);
    doc.text(`Direktur`, pageWidth - 60, yPos + 10);
    doc.text(`( ${profile.directorName} )`, pageWidth - 60, yPos + 30);
};

// --- HELPER: COVER PAGE ---
const drawCoverPage = async (doc: jsPDF, title: string, spkName: string, unitName: string, periodStr: string, profile: CompanyProfile) => {
    const pageWidth = doc.internal.pageSize.width;
    const pageHeight = doc.internal.pageSize.height;

    doc.setLineWidth(1);
    doc.rect(10, 10, pageWidth - 20, pageHeight - 20);
    doc.setLineWidth(0.5);
    doc.rect(12, 12, pageWidth - 24, pageHeight - 24);

    if (profile.logoUrl) {
        try {
            const logoData = await createThumbnail(profile.logoUrl);
            if (logoData) {
                const imgSize = 40;
                doc.addImage(logoData, 'JPEG', (pageWidth - imgSize) / 2, 50, imgSize, imgSize);
            }
        } catch (e) {}
    }

    let y = 110;
    doc.setFont("helvetica", "bold");
    doc.setFontSize(22);
    doc.text("LAPORAN BULANAN", pageWidth / 2, y, { align: "center" });
    
    y += 15;
    doc.setFontSize(16);
    doc.text(title.toUpperCase(), pageWidth / 2, y, { align: "center" });

    y += 40;
    doc.setFontSize(12);
    doc.setFont("helvetica", "normal");
    doc.text("PEKERJAAN:", pageWidth / 2, y, { align: "center" });
    doc.setFont("helvetica", "bold");
    doc.text(spkName, pageWidth / 2, y + 7, { align: "center" });

    y += 25;
    doc.setFont("helvetica", "normal");
    doc.text("UNIT KERJA:", pageWidth / 2, y, { align: "center" });
    doc.setFont("helvetica", "bold");
    doc.text(unitName, pageWidth / 2, y + 7, { align: "center" });

    y += 25;
    doc.setFont("helvetica", "normal");
    doc.text("PERIODE:", pageWidth / 2, y, { align: "center" });
    doc.setFont("helvetica", "bold");
    doc.text(periodStr, pageWidth / 2, y + 7, { align: "center" });

    y = pageHeight - 40;
    doc.setFont("helvetica", "bold");
    doc.setFontSize(14);
    doc.text(profile.companyName.toUpperCase(), pageWidth / 2, y, { align: "center" });
    doc.setFontSize(10);
    doc.setFont("helvetica", "normal");
    doc.text(profile.city, pageWidth / 2, y + 6, { align: "center" });

    doc.addPage(); 
};

// --- REPORT 1: REKAP GAJI ---
export const generatePayrollPDF = async (
  data: PayrollRow[], 
  spkName: string, 
  unitName: string, 
  periodStr: string,
  profile: CompanyProfile,
  options: ReportOptions
): Promise<Blob | void> => {
  const doc = new jsPDF({ orientation: 'l', unit: 'mm', format: 'a4', compress: true });
  
  doc.setProperties({
      title: `Rekap Gaji - ${unitName}`,
      subject: `Periode ${periodStr}`,
      author: profile.companyName
  });

  if (options.includeCover) {
      await drawCoverPage(doc, "REKAPITULASI GAJI", spkName, unitName, periodStr, profile);
  }

  await drawKopSurat(doc, profile);
  
  doc.setFontSize(12); doc.setFont("helvetica", "bold");
  doc.text(`REKAPITULASI DAFTAR GAJI`, 14, 42);
  doc.setFontSize(10); doc.setFont("helvetica", "normal");
  doc.text(`SPK: ${spkName} | Unit: ${unitName}`, 14, 47);
  doc.text(`Periode: ${periodStr}`, 14, 52);

  const totalPokok = data.reduce((a, b) => a + b.salarySource, 0);
  const totalNet = data.reduce((a, b) => a + b.netSalary, 0);
  const totalPersonil = data.length;
  
  doc.setFillColor(245, 247, 250);
  doc.rect(14, 56, 100, 20, 'F');
  
  // PERBAIKAN TS
  doc.setDrawColor(200, 200, 200);
  doc.rect(14, 56, 100, 20, 'S');

  doc.setFontSize(8); 
  doc.setTextColor(100, 100, 100);
  doc.text("Total Personil", 18, 62);
  doc.text("Total Payroll (Net)", 60, 62);
  
  doc.setFontSize(11); 
  doc.setTextColor(0, 0, 0); 
  doc.setFont("helvetica", "bold");
  doc.text(`${totalPersonil} Orang`, 18, 68);
  doc.text(`Rp ${totalNet.toLocaleString('id-ID')}`, 60, 68);

  const head = [['No', 'Nama', 'Jabatan', 'Rekening', 'Hadir', 'Gaji Pokok', 'Pot. BPJS', 'Pot. Lain', 'Diterima (Net)']];
  const body = data.map((row, i) => {
      const totalBpjs = (row.bpjsKes || 0) + (row.bpjsTk || 0);
      const totalOther = (row.adjustments.kasbon || 0) + (row.adjustments.denda || 0) + (row.adjustments.lainnya || 0);
      return [
          (i + 1).toString(), row.name, row.position, row.bankAccount || "-", row.totalHadir.toString(),
          `Rp ${row.salarySource.toLocaleString('id-ID')}`, `Rp ${totalBpjs.toLocaleString('id-ID')}`,
          `Rp ${totalOther.toLocaleString('id-ID')}`, `Rp ${row.netSalary.toLocaleString('id-ID')}`
      ];
  });

  const foot = [['', 'TOTAL', '', '', '', `Rp ${totalPokok.toLocaleString('id-ID')}`, '-', '-', `Rp ${totalNet.toLocaleString('id-ID')}`]];

  autoTable(doc, {
      startY: 82, head: head, body: body, foot: foot, theme: 'grid',
      styles: { fontSize: 8, cellPadding: 2, valign: 'middle', lineWidth: 0.1 },
      headStyles: { fillColor: [44, 62, 80], textColor: 255 },
      footStyles: { fillColor: [240, 240, 240], fontStyle: 'bold' },
      columnStyles: { 
          0: { cellWidth: 10 }, 5: { halign: 'right' }, 6: { halign: 'right' }, 7: { halign: 'right' }, 8: { halign: 'right', fontStyle: 'bold' } 
      }
  });

  if (options.includeSignature) {
      const finalY = (doc as any).lastAutoTable.finalY + 15;
      drawSignature(doc, profile, finalY);
  }

  addFooter(doc);

  if (options.returnBlob) {
      return doc.output('blob');
  } else {
      doc.save(`Rekap_Gaji_${unitName}_${periodStr.replace(/\s/g, "_")}.pdf`);
  }
};

// --- REPORT 2: ATTENDANCE MATRIX ---
export const generateAttendanceMatrixPDF = async (
  data: PayrollRow[], 
  days: Date[], 
  spkName: string,
  unitName: string, 
  periodStr: string,
  profile: CompanyProfile,
  options: ReportOptions
): Promise<Blob | void> => {
  const doc = new jsPDF({ orientation: 'l', unit: 'mm', format: 'a4', compress: true });
  
  doc.setProperties({
      title: `Rekap Presensi - ${unitName}`,
      subject: `Periode ${periodStr}`,
      author: profile.companyName
  });

  if (options.includeCover) {
      await drawCoverPage(doc, "REKAPITULASI PRESENSI", spkName, unitName, periodStr, profile);
  }

  await drawKopSurat(doc, profile);

  doc.setFontSize(12); doc.setFont("helvetica", "bold");
  doc.text(`REKAP PRESENSI HARIAN`, 14, 42);
  doc.setFontSize(9); doc.setFont("helvetica", "normal");
  doc.text(`SPK: ${spkName} | Unit: ${unitName}`, 14, 47);
  doc.text(`Periode: ${periodStr}`, 14, 52);

  const dateColumns = days.map(d => getDate(d).toString());
  const head = [['No', 'Nama Personil', ...dateColumns, 'Total']];
  
  const body = data.map((row, i) => {
      const dailyStatus = days.map(d => row.attendance[getDate(d)] || ".");
      return [ (i + 1).toString(), row.name, ...dailyStatus, row.totalHadir.toString() ];
  });

  autoTable(doc, {
      startY: 58, head: head, body: body, theme: 'grid',
      styles: { fontSize: 6, cellPadding: 1, halign: 'center', lineWidth: 0.1 },
      headStyles: { fillColor: [220, 220, 220], textColor: [20, 20, 20] }, // PERBAIKAN TS array RGB
      columnStyles: { 0: { cellWidth: 8 }, 1: { halign: 'left', cellWidth: 35 } }, 
  });

  if (options.includeSignature) {
      const finalY = (doc as any).lastAutoTable.finalY + 15;
      drawSignature(doc, profile, finalY);
  }

  addFooter(doc);

  if (options.returnBlob) {
      return doc.output('blob');
  } else {
      doc.save(`Rekap_Presensi_Matrix_${unitName}_${periodStr.replace(/\s/g, "_")}.pdf`);
  }
};

// --- REPORT 3: ACTIVITY LOG ---
export const generateActivityPDF = async (
  logs: any[], 
  spkName: string,
  unitName: string, 
  periodStr: string,
  profile: CompanyProfile,
  options: ReportOptions
): Promise<Blob | void> => {
  const doc = new jsPDF({ orientation: 'p', unit: 'mm', format: 'a4', compress: true });
  
  doc.setProperties({
      title: `Jurnal Aktivitas - ${unitName}`,
      author: profile.companyName
  });

  if (options.includeCover) {
      await drawCoverPage(doc, "LAPORAN AKTIVITAS", spkName, unitName, periodStr, profile);
  }

  await drawKopSurat(doc, profile);

  doc.setFontSize(12); doc.setFont("helvetica", "bold");
  doc.text(`LAPORAN KEGIATAN HARIAN`, 14, 42);
  doc.setFontSize(10); doc.setFont("helvetica", "normal");
  doc.text(`Unit: ${unitName}`, 14, 47);
  doc.text(`Periode: ${periodStr}`, 14, 52);

  const sortedLogs = [...logs].sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime() || a.workerName.localeCompare(b.workerName));

  const head = [['Tgl', 'Nama', 'Masuk', 'Plg', 'Aktivitas']];
  const body = sortedLogs.filter(l => l.status === 'present').map(log => [
      format(new Date(log.date), 'dd/MM'),
      log.workerName,
      format(new Date(log.checkInTime), 'HH:mm'),
      log.checkOutTime ? format(new Date(log.checkOutTime), 'HH:mm') : '-',
      log.activityLog || '-'
  ]);

  autoTable(doc, {
      startY: 58, head: head, body: body, theme: 'striped',
      styles: { fontSize: 8, cellPadding: 2 },
      headStyles: { fillColor: [41, 128, 185] },
      columnStyles: { 0: { cellWidth: 15 }, 2: { cellWidth: 15 }, 3: { cellWidth: 15 }, 4: { cellWidth: 'auto' } }
  });

  if (options.includeSignature) {
      const finalY = (doc as any).lastAutoTable.finalY + 15;
      drawSignature(doc, profile, finalY);
  }

  addFooter(doc);

  if (options.returnBlob) {
      return doc.output('blob');
  } else {
      doc.save(`Laporan_Harian_${unitName}_${periodStr.replace(/\s/g, "_")}.pdf`);
  }
};

// --- REPORT 4: DOKUMENTASI (GRID FOTO) ---
export const generateDocumentationPDF = async (
  workers: PayrollRow[],
  logs: any[],
  spkName: string,
  unitName: string,
  periodStr: string,
  profile: CompanyProfile,
  options: ReportOptions,
  onProgress: (progress: number, message: string) => void,
  abortSignal?: AbortSignal
): Promise<Blob | void> => {
  const doc = new jsPDF({ orientation: 'p', unit: 'mm', format: 'a4', compress: true });
  
  doc.setProperties({
      title: `Dokumentasi - ${unitName}`,
      author: profile.companyName
  });

  const PAGE_WIDTH = 210; 
  const PAGE_HEIGHT = 297; 
  const MARGIN_X = 10;
  const CONTENT_WIDTH = PAGE_WIDTH - (MARGIN_X * 2);
  
  const COLS = 5;
  const GAP_X = 3;
  const CELL_W = (CONTENT_WIDTH - ((COLS - 1) * GAP_X)) / COLS; 
  const IMG_H = CELL_W * 0.75; 
  const TEXT_H = 9; 
  const CELL_H = IMG_H + TEXT_H + 4; 

  let cursorY = 45; 

  if (options.includeCover) {
      await drawCoverPage(doc, "DOKUMENTASI KEGIATAN", spkName, unitName, periodStr, profile);
  }

  const drawHeader = () => {
      doc.setFontSize(12); doc.setFont("helvetica", "bold"); 
      doc.setTextColor(0, 0, 0); // PERBAIKAN TS
      doc.text(`DOKUMENTASI FOTO KEGIATAN`, PAGE_WIDTH/2, 10, { align: "center" });
      doc.setFontSize(9); doc.setFont("helvetica", "normal");
      doc.text(`SPK: ${spkName}`, MARGIN_X, 18);
      doc.text(`Unit: ${unitName}`, MARGIN_X, 23);
      doc.text(`Periode: ${periodStr}`, PAGE_WIDTH - MARGIN_X, 23, { align: "right" });
      doc.setLineWidth(0.5); doc.line(MARGIN_X, 26, PAGE_WIDTH - MARGIN_X, 26);
  };
  
  drawHeader();

  for (let i = 0; i < workers.length; i++) {
      if (abortSignal?.aborted) throw new Error("Dibatalkan User");
      const worker = workers[i];
      
      onProgress(Math.round(((i) / workers.length) * 100), `Memproses Foto: ${worker.name}`);
      await new Promise(r => setTimeout(r, 0));

      const workerLogs = logs
          .filter(l => l.workerId === worker.id && l.status === 'present')
          .sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime());
      
      if (workerLogs.length === 0) continue;

      if (i > 0) {
          doc.addPage();
          drawHeader();
          cursorY = 30;
      } else if (cursorY > PAGE_HEIGHT - 60) {
          doc.addPage();
          drawHeader();
          cursorY = 30;
      }

      // PERBAIKAN TS: Selalu isi 3 argumen untuk RGB grayscale
      doc.setFillColor(240, 240, 240); 
      doc.rect(MARGIN_X, cursorY, CONTENT_WIDTH, 7, 'F');
      
      doc.setFontSize(10); doc.setFont("helvetica", "bold"); 
      doc.setTextColor(0, 0, 0); // PERBAIKAN TS
      doc.text(`${i+1}. ${worker.name} - ${worker.position}`, MARGIN_X + 2, cursorY + 5);
      cursorY += 10;

      let colCounter = 0;
      
      for (const log of workerLogs) {
          if (cursorY + CELL_H > PAGE_HEIGHT - 10) {
              doc.addPage();
              drawHeader();
              cursorY = 30;
              doc.setFontSize(8); doc.setFont("helvetica", "italic"); 
              doc.setTextColor(150, 150, 150); // PERBAIKAN TS
              doc.text(`Lanjutan: ${worker.name}...`, MARGIN_X, cursorY - 2);
              colCounter = 0; 
          }

          const xPos = MARGIN_X + (colCounter * (CELL_W + GAP_X));
          
          try {
              const photoUrl = log.checkInPhotoUrl || log.activityPhotoUrl || log.checkOutPhotoUrl;
              const thumb = await createThumbnail(photoUrl);
              
              if (thumb) {
                doc.setDrawColor(220, 220, 220); // PERBAIKAN TS
                doc.rect(xPos, cursorY, CELL_W, IMG_H);
                doc.addImage(thumb, 'JPEG', xPos, cursorY, CELL_W, IMG_H);
              } else {
                doc.setFillColor(245, 245, 245); doc.setDrawColor(220, 220, 220); // PERBAIKAN TS
                doc.rect(xPos, cursorY, CELL_W, IMG_H, 'FD');
                doc.setFontSize(6); doc.setTextColor(180, 180, 180); // PERBAIKAN TS
                doc.text("No Img", xPos + (CELL_W/2), cursorY + (IMG_H/2), {align: "center"});
              }
              
              doc.setFillColor(50, 50, 50); // PERBAIKAN TS
              doc.rect(xPos, cursorY + IMG_H, CELL_W, TEXT_H, 'F');
              
              doc.setTextColor(255, 255, 255); // PERBAIKAN TS
              doc.setFontSize(7); doc.setFont("helvetica", "bold");
              doc.text(format(new Date(log.date), 'dd MMM'), xPos + 2, cursorY + IMG_H + 3.5);
              
              doc.setFontSize(6); doc.setFont("helvetica", "normal"); 
              doc.setTextColor(220, 220, 220); // PERBAIKAN TS
              const timeStr = `${format(new Date(log.checkInTime), 'HH:mm')} - ${log.checkOutTime ? format(new Date(log.checkOutTime), 'HH:mm') : '?'}`;
              doc.text(timeStr, xPos + 2, cursorY + IMG_H + 7);

          } catch (e) { console.error(e); }

          colCounter++;
          if (colCounter >= COLS) {
              colCounter = 0;
              cursorY += CELL_H;
          }
      }

      if (colCounter > 0) {
          cursorY += CELL_H;
      }
      cursorY += 5;
  }

  addFooter(doc);
  onProgress(100, "Menyimpan PDF...");
  await new Promise(r => setTimeout(r, 500));

  if (options.returnBlob) {
      return doc.output('blob');
  } else {
      doc.save(`Dokumentasi_Grid_${unitName}_${periodStr.replace(/\s/g, "_")}.pdf`);
  }
};

// --- REPORT 5: LAPORAN IZIN & SURAT DOKTER ---
export const generateLeaveReportPDF = async (
  logs: any[],
  spkName: string,
  unitName: string,
  periodStr: string,
  profile: CompanyProfile,
  options: ReportOptions,
  onProgress: (progress: number, message: string) => void,
  abortSignal?: AbortSignal
): Promise<Blob | void> => {
  const doc = new jsPDF({ orientation: 'p', unit: 'mm', format: 'a4', compress: true });
  
  doc.setProperties({
      title: `Laporan Izin & Sakit - ${unitName}`,
      author: profile.companyName
  });

  if (options.includeCover) {
      await drawCoverPage(doc, "LAPORAN KETIDAKHADIRAN (IZIN/SAKIT)", spkName, unitName, periodStr, profile);
  }

  await drawKopSurat(doc, profile);
  
  doc.setFontSize(12); doc.setFont("helvetica", "bold");
  doc.text(`REKAPITULASI IZIN & SAKIT`, 14, 42);
  doc.setFontSize(10); doc.setFont("helvetica", "normal");
  doc.text(`Unit: ${unitName}`, 14, 47);
  doc.text(`Periode: ${periodStr}`, 14, 52);

  const leaveLogs = logs.filter(l => l.status === 'sick' || l.status === 'permission')
    .sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime());

  if (leaveLogs.length === 0) {
      doc.setFont("helvetica", "italic");
      doc.text("Tidak ada data izin atau sakit pada periode ini.", 14, 60);
  } else {
      const head = [['No', 'Tgl', 'Nama', 'Tipe', 'Keterangan', 'Status']];
      const body = leaveLogs.map((log, i) => [
          (i + 1).toString(),
          format(new Date(log.date), 'dd/MM/yyyy'),
          log.workerName,
          log.status === 'sick' ? 'SAKIT' : 'IZIN',
          log.activityLog || '-',
          log.isValid ? 'Valid' : 'Menunggu'
      ]);

      autoTable(doc, {
          startY: 58, head: head, body: body, theme: 'grid',
          styles: { fontSize: 9, cellPadding: 2 },
          headStyles: { fillColor: [192, 57, 43] }, 
      });
  }

  if (leaveLogs.length > 0) {
      doc.addPage();
      doc.setFontSize(14); doc.setFont("helvetica", "bold");
      doc.text("LAMPIRAN BUKTI SURAT / DOKUMEN", 14, 20);
      
      let cursorY = 30;
      const PAGE_HEIGHT = 297;
      
      for (let i = 0; i < leaveLogs.length; i++) {
        if (abortSignal?.aborted) throw new Error("Dibatalkan User");
        const log = leaveLogs[i];
        
        onProgress(Math.round(((i + 1) / leaveLogs.length) * 100), `Memproses Bukti: ${log.workerName}`);
        await new Promise(r => setTimeout(r, 0));

        if (cursorY > PAGE_HEIGHT - 120) { 
            doc.addPage();
            cursorY = 20;
        }

        doc.setFontSize(10); doc.setFont("helvetica", "bold");
        
        // PERBAIKAN TS: Selalu 3 param
        doc.setFillColor(240, 240, 240); 
        doc.rect(14, cursorY, 180, 8, 'F');
        
        doc.text(`${i+1}. ${log.workerName} (${log.status === 'sick' ? 'SAKIT' : 'IZIN'}) - ${format(new Date(log.date), 'dd MMM yyyy')}`, 16, cursorY + 5.5);
        cursorY += 15;

        const evidenceUrl = log.photoUrl || log.activityPhotoUrl; 

        if (evidenceUrl) {
            try {
                const thumb = await createThumbnail(evidenceUrl);
                if (thumb) {
                     const maxHeight = 100; 
                     const maxWidth = 150;
                     
                     if (cursorY + maxHeight > PAGE_HEIGHT - 10) {
                         doc.addPage();
                         cursorY = 20;
                     }

                     doc.addImage(thumb, 'JPEG', 25, cursorY, maxWidth, maxHeight, undefined, 'FAST');
                     cursorY += maxHeight + 10;
                } else {
                     doc.setFont("helvetica", "italic");
                     doc.text("[Gagal memuat gambar / format tidak didukung]", 25, cursorY + 5);
                     cursorY += 15;
                }
            } catch (e) {
                doc.text("[Error memuat gambar]", 25, cursorY + 5);
                cursorY += 15;
            }
        } else {
            doc.setFont("helvetica", "italic");
            doc.setFontSize(9);
            doc.text("[Tidak ada lampiran dokumen]", 25, cursorY + 5);
            cursorY += 15;
        }
      }
  }

  if (options.includeSignature) {
      doc.addPage(); 
      drawSignature(doc, profile, 40);
  }

  addFooter(doc);
  onProgress(100, "Menyimpan PDF...");
  await new Promise(r => setTimeout(r, 500));

  if (options.returnBlob) {
      return doc.output('blob');
  } else {
      doc.save(`Laporan_Izin_${unitName}_${periodStr.replace(/\s/g, "_")}.pdf`);
  }
};