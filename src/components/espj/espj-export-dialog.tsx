"use client";

import { useState, useEffect } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { FileText, FileSpreadsheet, Archive, CheckCircle2, FolderArchive, Image as ImageIcon } from "lucide-react"; 
import { format, endOfMonth, startOfMonth } from "date-fns";

export type ReportType = 'payroll' | 'attendance' | 'activity' | 'documentation' | 'leave_report';
export type ExportFormat = 'pdf' | 'excel' | 'docx' | 'zip';

export interface ExportConfig {
  type: ReportType;
  format: ExportFormat;
  dateRange: { start: Date; end: Date };
  options: {
    includeSignature: boolean;
    includeCover: boolean;
    saveToArchive?: boolean; 
    // TAMBAHAN: Opsi khusus untuk format ZIP
    zipOptions?: {
      includeCheckIn: boolean;
      includeActivity: boolean;
      includeCheckOut: boolean;
    };
  };
}

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onExport: (config: ExportConfig) => void;
  reportType: ReportType | null;
  activeMonth: number;
  activeYear: number;
}

export function ESPJExportDialog({ open, onOpenChange, onExport, reportType, activeMonth, activeYear }: Props) {
  const [formatType, setFormatType] = useState<ExportFormat>("pdf");
  const [includeSignature, setIncludeSignature] = useState(true);
  const [includeCover, setIncludeCover] = useState(true);
  const [saveToArchive, setSaveToArchive] = useState(false);

  // TAMBAHAN: State untuk opsi foto pada format ZIP
  const [includeCheckIn, setIncludeCheckIn] = useState(true);
  const [includeActivity, setIncludeActivity] = useState(true);
  const [includeCheckOut, setIncludeCheckOut] = useState(true);

  useEffect(() => {
    if (open) {
      if (reportType === 'documentation') setFormatType('pdf');
      else setFormatType('pdf'); 
      setSaveToArchive(false); 
      // Reset opsi zip saat dialog dibuka
      setIncludeCheckIn(true);
      setIncludeActivity(true);
      setIncludeCheckOut(true);
    }
  }, [open, reportType]);

  useEffect(() => {
    if (formatType !== 'pdf') {
      setSaveToArchive(false);
    }
  }, [formatType]);

  const handleExport = () => {
    if (!reportType) return;
    const start = startOfMonth(new Date(activeYear, activeMonth));
    const end = endOfMonth(new Date(activeYear, activeMonth));

    onExport({
      type: reportType,
      format: formatType,
      dateRange: { start, end },
      options: {
        includeSignature,
        includeCover,
        saveToArchive,
        // Sertakan konfigurasi ZIP
        zipOptions: {
          includeCheckIn,
          includeActivity,
          includeCheckOut
        }
      }
    });
    onOpenChange(false);
  };

  const getTitle = () => {
    switch (reportType) {
      case 'payroll': return "Cetak Rekap Gaji";
      case 'attendance': return "Cetak Rekap Presensi";
      case 'activity': return "Cetak Log Aktivitas";
      case 'documentation': return "Cetak Dokumentasi Kegiatan";
      case 'leave_report': return "Cetak Laporan Izin & Sakit";
      default: return "Cetak Dokumen";
    }
  };

  const formattedDate = !isNaN(activeYear) && !isNaN(activeMonth) 
    ? format(new Date(activeYear, activeMonth), 'MMMM yyyy')
    : "Periode Saat Ini";

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[425px]">
        <DialogHeader>
          <DialogTitle>{getTitle()}</DialogTitle>
          <DialogDescription>
            Atur preferensi cetak dan penyimpanan untuk periode {formattedDate}.
          </DialogDescription>
        </DialogHeader>

        <div className="grid gap-6 py-4">
          <div className="space-y-3">
            <Label>Format File</Label>
            <Select value={formatType} onValueChange={(val: ExportFormat) => setFormatType(val)}>
              <SelectTrigger>
                <SelectValue placeholder="Pilih format" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="pdf">
                  <div className="flex items-center">
                    <FileText className="w-4 h-4 mr-2 text-red-500" /> Dokumen PDF (.pdf)
                  </div>
                </SelectItem>
                {reportType !== 'documentation' && reportType !== 'leave_report' && (
                  <SelectItem value="excel">
                    <div className="flex items-center">
                      <FileSpreadsheet className="w-4 h-4 mr-2 text-green-600" /> Microsoft Excel (.xlsx)
                    </div>
                  </SelectItem>
                )}
                {reportType === 'documentation' && (
                  <SelectItem value="docx">
                    <div className="flex items-center">
                      <FileText className="w-4 h-4 mr-2 text-blue-600" /> Microsoft Word (.docx)
                    </div>
                  </SelectItem>
                )}
                {reportType === 'documentation' && (
                  <SelectItem value="zip">
                    <div className="flex items-center">
                      <FolderArchive className="w-4 h-4 mr-2 text-orange-500" /> Arsip ZIP (Folder per Unit & Pekerja)
                    </div>
                  </SelectItem>
                )}
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-4 bg-slate-50/70 p-4 rounded-xl border border-slate-200/90 shadow-xs">
            {formatType === 'pdf' && (
              <>
                <div className="flex items-center justify-between">
                  <div className="space-y-0.5">
                    <Label className="text-sm">Gunakan Cover Laporan</Label>
                    <p className="text-xs text-slate-500">Tambahkan halaman sampul di awal.</p>
                  </div>
                  <Switch checked={includeCover} onCheckedChange={setIncludeCover} />
                </div>
                
                <div className="flex items-center justify-between">
                  <div className="space-y-0.5">
                    <Label className="text-sm">Kolom Tanda Tangan</Label>
                    <p className="text-xs text-slate-500">Sertakan area tanda tangan di akhir.</p>
                  </div>
                  <Switch checked={includeSignature} onCheckedChange={setIncludeSignature} />
                </div>
              </>
            )}

            {/* TAMBAHAN: UI Opsi Kategori Foto untuk Export ZIP */}
            {formatType === 'zip' && (
               <div className="space-y-4">
                 <div className="bg-orange-50 p-4 rounded-lg border border-orange-200">
                    <Label className="text-sm font-bold text-slate-800 mb-3 block">Pilih Kategori Foto</Label>
                    <div className="space-y-3">
                        <div className="flex items-center justify-between">
                            <div className="space-y-0.5 flex items-center gap-2">
                                <ImageIcon className="h-4 w-4 text-orange-500" />
                                <Label className="text-sm cursor-pointer" htmlFor="checkin">Foto Masuk (Check In)</Label>
                            </div>
                            <Switch id="checkin" checked={includeCheckIn} onCheckedChange={setIncludeCheckIn} />
                        </div>
                        <div className="flex items-center justify-between">
                            <div className="space-y-0.5 flex items-center gap-2">
                                <ImageIcon className="h-4 w-4 text-blue-500" />
                                <Label className="text-sm cursor-pointer" htmlFor="activity">Foto Aktivitas (Kerja)</Label>
                            </div>
                            <Switch id="activity" checked={includeActivity} onCheckedChange={setIncludeActivity} />
                        </div>
                        <div className="flex items-center justify-between">
                            <div className="space-y-0.5 flex items-center gap-2">
                                <ImageIcon className="h-4 w-4 text-emerald-500" />
                                <Label className="text-sm cursor-pointer" htmlFor="checkout">Foto Pulang (Check Out)</Label>
                            </div>
                            <Switch id="checkout" checked={includeCheckOut} onCheckedChange={setIncludeCheckOut} />
                        </div>
                    </div>
                 </div>
                 <div className="text-xs text-slate-600 bg-white p-3 rounded border border-slate-200 leading-relaxed shadow-sm">
                    💡 <b>Informasi:</b> Sistem akan mengunduh foto yang dipilih dan mengelompokkannya secara otomatis ke dalam folder berdasarkan <b>Unit Kerja</b> dan <b>Nama Pekerja</b>.
                 </div>
               </div>
            )}

            <div className={`flex items-center justify-between pt-2 border-t ${formatType !== 'pdf' ? 'opacity-50' : ''}`}>
              <div className="space-y-0.5 flex-1 pr-4">
                <Label className="text-sm font-bold flex items-center gap-1.5 text-blue-700">
                  <Archive className="h-4 w-4" /> Simpan ke Arsip
                </Label>
                <p className="text-[11px] text-slate-500 leading-tight mt-1">
                  {formatType === 'pdf' 
                    ? "Simpan salinan ke Galeri Arsip agar bisa diunduh kapan saja tanpa perlu kalkulasi ulang." 
                    : "Fitur arsip sistem internal hanya tersedia untuk format PDF."}
                </p>
              </div>
              <Switch 
                checked={saveToArchive} 
                onCheckedChange={setSaveToArchive} 
                disabled={formatType !== 'pdf'}
                className="data-[state=checked]:bg-blue-600"
              />
            </div>
          </div>
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>Batal</Button>
          <Button 
            onClick={handleExport} 
            className="bg-blue-600 hover:bg-blue-700"
            // Cegah export ZIP jika tidak ada satupun opsi yang dipilih
            disabled={formatType === 'zip' && !includeCheckIn && !includeActivity && !includeCheckOut}
          >
            {saveToArchive ? (
              <><Archive className="w-4 h-4 mr-2" /> Cetak & Arsipkan</>
            ) : (
              <><CheckCircle2 className="w-4 h-4 mr-2" /> Download Dokumen</>
            )}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}