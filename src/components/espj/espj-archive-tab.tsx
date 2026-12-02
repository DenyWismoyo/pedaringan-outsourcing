// LOKASI FILE: src/components/espj/espj-archive-tab.tsx

"use client";

import { useState, useEffect } from "react";
import { payrollArchiveService } from "@/services/payrollArchiveService";
import { PayrollUnitArchive } from "@/types/payroll-archive";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { FileText, Download, Trash2, Loader2, Image as ImageIcon, Banknote, CalendarCheck, Stethoscope } from "lucide-react";
import { format } from "date-fns";
import { id as idLocale } from "date-fns/locale";
import { toast } from "sonner";

interface Props {
  spkId: string;
  month: number;
  year: number;
}

export function ESPJArchiveTab({ spkId, month, year }: Props) {
  const [archives, setArchives] = useState<PayrollUnitArchive[]>([]);
  const [loading, setLoading] = useState(false);

  const fetchArchives = async () => {
    if (!spkId) return;
    setLoading(true);
    try {
      const data = await payrollArchiveService.getArchivesByPeriod(spkId, month, year);
      setArchives(data);
    } catch (error) {
      toast.error("Gagal mengambil daftar arsip");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchArchives();
  }, [spkId, month, year]);

  const handleDelete = async (archive: PayrollUnitArchive) => {
    if (!confirm(`Hapus arsip ${archive.fileName} ini? Data tidak dapat dikembalikan.`)) return;
    try {
      // PERBAIKAN: Gunakan backup ID generator jika .id kosong/undefined
      const archiveId = archive.id || payrollArchiveService.generateArchiveId(archive.spkId, archive.unitId, archive.periodMonth, archive.periodYear, archive.reportType);
      
      await payrollArchiveService.deleteArchive(archiveId, archive.fileUrl);
      toast.success("Arsip berhasil dihapus");
      fetchArchives();
    } catch (error) {
      toast.error("Gagal menghapus arsip");
    }
  };

  // Fungsi untuk mendapatkan icon yang sesuai dengan reportType
  const getIcon = (type: string) => {
    switch(type) {
      case 'payroll': return <Banknote className="h-6 w-6 text-blue-500" />;
      case 'documentation': return <ImageIcon className="h-6 w-6 text-orange-500" />;
      case 'attendance': return <CalendarCheck className="h-6 w-6 text-indigo-500" />;
      case 'leave_report': return <Stethoscope className="h-6 w-6 text-red-500" />;
      case 'activity': return <FileText className="h-6 w-6 text-emerald-500" />;
      default: return <FileText className="h-6 w-6 text-slate-500" />;
    }
  };

  if (loading) {
    return (
      <div className="p-8 text-center text-slate-500 flex flex-col items-center justify-center">
        <Loader2 className="animate-spin h-8 w-8 mb-2" />
        <p>Memuat daftar arsip...</p>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center mb-4 gap-2">
        <h3 className="font-bold text-slate-800">
          Berkas Arsip Laporan ({format(new Date(year, month), 'MMMM yyyy', {locale: idLocale})})
        </h3>
        <Button variant="outline" size="sm" onClick={fetchArchives}>
          Refresh Data Arsip
        </Button>
      </div>

      {archives.length === 0 ? (
        <div className="border-2 border-dashed border-slate-200 rounded-xl p-10 text-center bg-slate-50/50">
          <FileText className="h-12 w-12 text-slate-300 mx-auto mb-3" />
          <p className="text-slate-600 font-medium">Belum ada laporan yang diarsipkan.</p>
          <p className="text-slate-400 text-sm mt-1">Anda dapat mencentang opsi "Simpan ke Arsip" saat melakukan export data di Tab Cetak Laporan.</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4 auto-rows-fr">
          {/* PERBAIKAN KEY: Gunakan index sebagai fallback jika doc.id undefined */}
          {archives.map((doc, index) => (
            <Card key={doc.id || `archive-${index}`} className="flex flex-col h-full hover:shadow-md hover:border-blue-300 transition-all border-slate-200">
              <CardContent className="p-4 flex flex-col flex-1">
                
                {/* Header Card */}
                <div className="flex items-start gap-3 mb-4">
                  <div className="p-2.5 bg-slate-100 rounded-lg shrink-0">
                    {getIcon(doc.reportType || 'payroll')}
                  </div>
                  <div className="flex-1 min-w-0">
                    <h4 className="font-semibold text-sm truncate text-slate-800 block" title={doc.fileName}>
                      {doc.fileName}
                    </h4>
                    <span className="inline-block mt-1 px-2 py-0.5 rounded bg-blue-50 text-blue-700 text-[10px] font-bold uppercase tracking-wider">
                      {(doc.reportType || 'Dokumen').replace('_', ' ')}
                    </span>
                  </div>
                </div>

                {/* Informasi Detail (Fleksibel mengisi ruang kosong) */}
                <div className="flex-1">
                  <div className="text-xs text-slate-500 space-y-2 bg-slate-50 p-3 rounded-md border border-slate-100">
                    <div className="flex justify-between items-center">
                      <span className="font-medium text-slate-400">Unit:</span> 
                      <span className="font-semibold text-slate-700 truncate max-w-[120px]" title={doc.unitName}>{doc.unitName}</span>
                    </div>
                    <div className="flex justify-between items-center">
                      <span className="font-medium text-slate-400">Ukuran:</span> 
                      <span className="font-semibold text-slate-700">{(doc.fileSize / 1024 / 1024).toFixed(2)} MB</span>
                    </div>
                    <div className="flex justify-between items-center">
                      <span className="font-medium text-slate-400">Dibuat:</span> 
                      <span className="font-semibold text-slate-700">{doc.uploadedAt ? format(doc.uploadedAt as Date, 'dd MMM yy, HH:mm') : '-'}</span>
                    </div>
                  </div>
                </div>

                {/* PERBAIKAN LAYOUT: Tombol diletakkan stabil di bawah */}
                <div className="flex gap-2 mt-4 pt-4 border-t border-slate-100">
                  <Button size="sm" className="flex-1 text-xs bg-blue-600 hover:bg-blue-700 h-9" onClick={() => window.open(doc.fileUrl, '_blank')}>
                    <Download className="h-3.5 w-3.5 mr-1.5" /> Unduh PDF
                  </Button>
                  <Button size="icon" variant="outline" className="h-9 w-9 shrink-0 border-red-200 text-red-600 hover:bg-red-50" onClick={() => handleDelete(doc)}>
                    <Trash2 className="h-4 w-4" />
                  </Button>
                </div>

              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}