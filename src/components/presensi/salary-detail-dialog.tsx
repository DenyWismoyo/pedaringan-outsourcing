"use client";

import { useState } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { PayrollHistory } from "@/types/payroll";
import { Download, FileText, CalendarDays, Loader2 } from "lucide-react";
import { format } from "date-fns";
import { id as idLocale } from "date-fns/locale";

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  data: PayrollHistory | null;
  onDownload?: (data: PayrollHistory) => void; // Opsional jika ingin dioverride parent
}

export function SalaryDetailDialog({ open, onOpenChange, data, onDownload }: Props) {
  const [isDownloading, setIsDownloading] = useState(false);

  if (!data) return null;

  // Kalkulasi pemisahan BPJS
  const totalBpjs = data.deductions.bpjs || 0;
  const bpjsKes = Math.round(totalBpjs / 3);
  const bpjsTk = totalBpjs - bpjsKes;

  const angsuran = data.deductions.angsuran || 0;
  const kasbon = data.deductions.kasbon || 0;
  const others = data.deductions.others || 0;

  const totalPendapatan = (data.baseSalary || 0) + (data.insentif || 0);

  // --- FUNGSI GENERATE PDF SEMIRIP GAMBAR UI ---
  const handleDownloadPDF = async () => {
    // Jika parent memberikan fungsi onDownload khusus, gunakan itu
    if (onDownload) {
      onDownload(data);
      return;
    }

    setIsDownloading(true);
    try {
      // Import dinamis jspdf untuk menghindari error SSR di Next.js
      const { jsPDF } = await import("jspdf");

      // Menggunakan ukuran A5 Portrait (cocok untuk struk / slip gaji)
      const doc = new jsPDF({
        orientation: "portrait",
        unit: "mm",
        format: [148, 210] 
      });

      const pageWidth = doc.internal.pageSize.getWidth();
      let yPos = 15;

      // 1. HEADER
      doc.setFont("helvetica", "bold");
      doc.setFontSize(16);
      doc.setTextColor(30, 58, 138); // blue-900
      doc.text("SLIP GAJI PEKERJA", pageWidth / 2, yPos, { align: "center" });

      yPos += 10;
      doc.setFontSize(10);
      doc.setTextColor(100, 116, 139); // slate-500
      doc.text("Nama Pegawai", 15, yPos);
      doc.setFont("helvetica", "bold");
      doc.setTextColor(30, 41, 59); // slate-800
      doc.text(`: ${data.workerName || "-"}`, 45, yPos);

      yPos += 6;
      doc.setFont("helvetica", "normal");
      doc.setTextColor(100, 116, 139); // slate-500
      doc.text("Periode", 15, yPos);
      doc.setFont("helvetica", "bold");
      doc.setTextColor(30, 41, 59); // slate-800
      doc.text(`: ${format(data.period, "MMMM yyyy", { locale: idLocale })}`, 45, yPos);

      yPos += 10;

      // 2. KOTAK PENDAPATAN
      const pendHeight = data.insentif > 0 ? 32 : 26;
      doc.setFillColor(239, 246, 255); // blue-50 background
      doc.setDrawColor(219, 234, 254); // blue-200 border
      doc.roundedRect(15, yPos, pageWidth - 30, pendHeight, 3, 3, "FD");

      let pY = yPos + 8;
      doc.setFontSize(10);
      doc.setFont("helvetica", "bold");
      doc.setTextColor(29, 78, 216); // blue-700
      doc.text("PENDAPATAN", 20, pY);

      pY += 8;
      doc.setFont("helvetica", "normal");
      doc.text("Gaji Pokok", 20, pY);
      doc.setFont("helvetica", "bold");
      doc.text(`Rp ${data.baseSalary.toLocaleString("id-ID")}`, pageWidth - 20, pY, { align: "right" });

      if (data.insentif > 0) {
        pY += 6;
        doc.setFont("helvetica", "normal");
        doc.text("Insentif", 20, pY);
        doc.setFont("helvetica", "bold");
        doc.text(`+ Rp ${data.insentif.toLocaleString("id-ID")}`, pageWidth - 20, pY, { align: "right" });
      }

      pY += 6;
      doc.setDrawColor(191, 219, 254); // line separator
      doc.line(20, pY - 3, pageWidth - 20, pY - 3);
      doc.setFont("helvetica", "bold");
      doc.setTextColor(30, 58, 138); // blue-900
      doc.text("Total Pendapatan", 20, pY + 1);
      doc.text(`Rp ${totalPendapatan.toLocaleString("id-ID")}`, pageWidth - 20, pY + 1, { align: "right" });

      yPos += pendHeight + 6;

      // 3. KOTAK POTONGAN
      let potCount = 2; // Default: BPJS Kes, BPJS Tk
      if (angsuran > 0) potCount++;
      if (kasbon > 0) potCount++;
      if (others > 0) potCount++;
      const hasDivider = (angsuran > 0 || kasbon > 0 || others > 0);
      
      const potHeight = 16 + (potCount * 6) + (hasDivider ? 4 : 0);

      doc.setFillColor(255, 255, 255); // white
      doc.setDrawColor(226, 232, 240); // slate-200 border
      doc.roundedRect(15, yPos, pageWidth - 30, potHeight, 3, 3, "FD");

      let dY = yPos + 8;
      doc.setFontSize(10);
      doc.setFont("helvetica", "bold");
      doc.setTextColor(15, 23, 42); // slate-900
      doc.text("RINCIAN POTONGAN", 20, dY);

      dY += 8;
      doc.setFont("helvetica", "normal");
      doc.setTextColor(71, 85, 105); // slate-600
      doc.text("BPJS Kesehatan (1%)", 20, dY);
      doc.setTextColor(220, 38, 38); // red-600
      doc.setFont("helvetica", "bold");
      doc.text(`- Rp ${bpjsKes.toLocaleString("id-ID")}`, pageWidth - 20, dY, { align: "right" });

      dY += 6;
      doc.setFont("helvetica", "normal");
      doc.setTextColor(71, 85, 105);
      doc.text("JHT (BPJS Ketenagakerjaan)", 20, dY);
      doc.setTextColor(220, 38, 38);
      doc.setFont("helvetica", "bold");
      doc.text(`- Rp ${bpjsTk.toLocaleString("id-ID")}`, pageWidth - 20, dY, { align: "right" });

      if (hasDivider) {
        dY += 4;
        doc.setDrawColor(226, 232, 240);
        doc.line(20, dY - 2, pageWidth - 20, dY - 2);
      }

      if (angsuran > 0) {
        dY += 6;
        doc.setFont("helvetica", "normal");
        doc.setTextColor(71, 85, 105);
        doc.text("Angsuran Kokarda", 20, dY);
        doc.setTextColor(220, 38, 38);
        doc.setFont("helvetica", "bold");
        doc.text(`- Rp ${angsuran.toLocaleString("id-ID")}`, pageWidth - 20, dY, { align: "right" });
      }

      if (kasbon > 0) {
        dY += 6;
        doc.setFont("helvetica", "normal");
        doc.setTextColor(71, 85, 105);
        doc.text("Kasbon", 20, dY);
        doc.setTextColor(220, 38, 38);
        doc.setFont("helvetica", "bold");
        doc.text(`- Rp ${kasbon.toLocaleString("id-ID")}`, pageWidth - 20, dY, { align: "right" });
      }

      if (others > 0) {
        dY += 6;
        doc.setFont("helvetica", "normal");
        doc.setTextColor(71, 85, 105);
        doc.text("Lain-lain / Denda", 20, dY);
        doc.setTextColor(220, 38, 38);
        doc.setFont("helvetica", "bold");
        doc.text(`- Rp ${others.toLocaleString("id-ID")}`, pageWidth - 20, dY, { align: "right" });
      }

      yPos += potHeight + 6;

      // 4. KOTAK TAKE HOME PAY (Gaya Dark Mode)
      doc.setFillColor(15, 23, 42); // slate-900 background
      doc.roundedRect(15, yPos, pageWidth - 30, 22, 3, 3, "F");

      yPos += 8;
      doc.setFontSize(10);
      doc.setFont("helvetica", "normal");
      doc.setTextColor(203, 213, 225); // slate-300
      doc.text("Total Diterima", 20, yPos);

      yPos += 6;
      doc.setFont("helvetica", "bold");
      doc.setTextColor(241, 245, 249); // slate-100
      doc.text("TAKE HOME PAY", 20, yPos);

      doc.setFontSize(16);
      doc.setTextColor(74, 222, 128); // green-400
      doc.text(`Rp ${data.netSalary.toLocaleString("id-ID")}`, pageWidth - 20, yPos - 1, { align: "right" });

      // Simpan file
      const fileName = `Slip_Gaji_${data.workerName.replace(/\s+/g, '_')}_${format(data.period, "MMM_yyyy", { locale: idLocale })}.pdf`;
      doc.save(fileName);
      
    } catch (error) {
      console.error("Gagal membuat PDF:", error);
    } finally {
      setIsDownloading(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[450px] bg-slate-50">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <FileText className="h-5 w-5 text-blue-600" />
            Detail Slip Gaji
          </DialogTitle>
          <DialogDescription>
            Rincian penerimaan dan potongan Anda untuk periode ini.
          </DialogDescription>
        </DialogHeader>

        <div className="grid gap-4 py-4 max-h-[70vh] overflow-y-auto px-1">
          
          {/* PERIODE INFO */}
          <div className="flex items-center gap-3 bg-white p-3 rounded-xl border border-slate-200/90 shadow-xs">
            <div className="p-2 bg-blue-100 text-blue-600 rounded-lg">
              <CalendarDays className="h-5 w-5" />
            </div>
            <div>
              <p className="text-xs text-slate-500 font-medium">Periode Penggajian</p>
              <p className="font-bold text-slate-800 capitalize">
                {format(data.period, "MMMM yyyy", { locale: idLocale })}
              </p>
            </div>
          </div>

          {/* INFORMASI PENDAPATAN */}
          <div className="bg-blue-50 p-4 rounded-xl border border-blue-100 space-y-2">
             <div className="flex justify-between items-center">
                <span className="text-blue-700 font-medium text-sm">Gaji Pokok</span>
                <span className="font-semibold text-blue-900 text-sm">Rp {data.baseSalary.toLocaleString('id-ID')}</span>
             </div>
             {data.insentif > 0 && (
                 <div className="flex justify-between items-center">
                    <span className="text-blue-700 font-medium text-sm">Insentif</span>
                    <span className="font-semibold text-blue-900 text-sm">+ Rp {data.insentif.toLocaleString('id-ID')}</span>
                 </div>
             )}
             <div className="pt-2 border-t border-blue-200 flex justify-between items-center mt-2">
                 <span className="text-blue-800 font-bold text-sm">Total Pendapatan</span>
                 <span className="font-bold text-blue-900 text-base">Rp {totalPendapatan.toLocaleString('id-ID')}</span>
             </div>
          </div>

          {/* SECTION POTONGAN */}
          <div className="bg-white border border-slate-200/90 rounded-xl p-4 space-y-4 shadow-xs">
             <h4 className="font-bold text-slate-800 border-b border-slate-200 pb-2 text-sm">Rincian Potongan</h4>
             
             <div className="space-y-3">
                <div className="flex justify-between items-center text-xs">
                    <span className="text-slate-600">BPJS Kesehatan (1%)</span>
                    <span className="font-medium text-red-600">- Rp {bpjsKes.toLocaleString('id-ID')}</span>
                </div>
                <div className="flex justify-between items-center text-xs">
                    <span className="text-slate-600">JHT (BPJS Ketenagakerjaan)</span>
                    <span className="font-medium text-red-600">- Rp {bpjsTk.toLocaleString('id-ID')}</span>
                </div>
                
                {(angsuran > 0 || kasbon > 0 || others > 0) && <div className="border-t border-dashed my-2"></div>}
                
                {angsuran > 0 && (
                    <div className="flex justify-between items-center text-xs">
                        <span className="text-slate-600">Angsuran Kokarda</span>
                        <span className="font-medium text-red-600">- Rp {angsuran.toLocaleString('id-ID')}</span>
                    </div>
                )}
                {kasbon > 0 && (
                    <div className="flex justify-between items-center text-xs">
                        <span className="text-slate-600">Kasbon</span>
                        <span className="font-medium text-red-600">- Rp {kasbon.toLocaleString('id-ID')}</span>
                    </div>
                )}
                {others > 0 && (
                    <div className="flex justify-between items-center text-xs">
                        <span className="text-slate-600">Lain-lain / Denda</span>
                        <span className="font-medium text-red-600">- Rp {others.toLocaleString('id-ID')}</span>
                    </div>
                )}
             </div>
          </div>

          {/* TOTAL THP */}
          <div className="bg-slate-900 text-white p-4 rounded-xl flex justify-between items-center shadow-lg mt-1">
             <div className="text-xs text-slate-300">
                <p>Total Diterima</p>
                <p className="font-medium text-slate-100">Take Home Pay</p>
             </div>
             <span className="text-2xl font-bold text-green-400">Rp {data.netSalary.toLocaleString('id-ID')}</span>
          </div>

        </div>

        {/* TOMBOL UNDUH */}
        <DialogFooter className="sm:justify-center">
          <Button 
            onClick={handleDownloadPDF} 
            disabled={isDownloading}
            className="w-full bg-blue-600 hover:bg-blue-700 h-12 text-base font-semibold shadow-md"
          >
            {isDownloading ? (
              <Loader2 className="mr-2 h-5 w-5 animate-spin" />
            ) : (
              <Download className="mr-2 h-5 w-5" />
            )}
            {isDownloading ? "Memproses PDF..." : "Unduh Slip (PDF)"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}