"use client";

import { useState, useRef, useEffect } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Button } from "@/components/ui/button";
import { UploadCloud, FileSpreadsheet, Loader2, AlertCircle, Download } from "lucide-react";
import { toast } from "sonner";
import * as XLSX from "xlsx";
import { format } from "date-fns";
import { id as idLocale } from "date-fns/locale";

import { workerService } from "@/services/workerService";
import { spkService } from "@/services/spkService";

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSuccess: (data: any[], importMonth: string, importYear: string) => void;
  activeMonth?: string;
  activeYear?: string;
  exportData?: any[]; 
  spkId?: string; 
  unit?: string;  
}

const parseCustomNumber = (val: any): number => {
  if (val === undefined || val === null || val === '') return 0;
  if (typeof val === 'number') return val;
  const cleaned = String(val).replace(/[^0-9-]/g, '');
  return Number(cleaned) || 0;
};

export function ESPJImportExcelDialog({ 
  open, onOpenChange, onSuccess, 
  activeMonth = new Date().getMonth().toString(), 
  activeYear = new Date().getFullYear().toString(), 
  exportData = [], spkId, unit 
}: Props) {
  const [file, setFile] = useState<File | null>(null);
  const [isProcessing, setIsProcessing] = useState(false);
  const [isDownloading, setIsDownloading] = useState(false);
  
  const [targetMonth, setTargetMonth] = useState(activeMonth);
  const [targetYear, setTargetYear] = useState(activeYear);
  
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (open) {
        setTargetMonth(activeMonth);
        setTargetYear(activeYear);
        setFile(null);
    }
  }, [open, activeMonth, activeYear]);

  const handleDownloadTemplate = async () => {
    setIsDownloading(true);
    try {
        const periodStr = `${format(new Date(Number(targetYear), Number(targetMonth), 1), "MMMM", { locale: idLocale })} , ${targetYear}`;
        let templateData: any[] = [];

        // 1. PRIORITAS UTAMA: UI Data
        if (exportData && exportData.length > 0) {
            templateData = exportData.map(w => {
                const gapok = w.salarySource || 0;
                const insentif = w.insentif || 0;
                const bpjsKes1 = w.bpjsKes || Math.round(gapok * 0.01);
                const jht57 = w.bpjsTk || 0; 
                const angsuran = w.adjustments?.angsuran || 0;
                const jkk = Math.round(gapok * 0.0024);
                const jkm = Math.round(gapok * 0.0030);
                const bpjsKes4 = Math.round(gapok * 0.04);
                
                const totalPotonganPegawai = bpjsKes1 + jht57 + angsuran;
                const thp = (gapok + insentif) - totalPotonganPegawai;
                const totalDibayarkanBpjs = bpjsKes1 + jht57 + jkk + jkm + bpjsKes4;

                return {
                    "Bulan/Tahun": periodStr,
                    "Nama": w.name,
                    "NIK": w.nik,
                    "Posisi": w.position,
                    "Penempatan": w.unit,
                    "Gaji Pokok": gapok,
                    "Insentif": insentif,
                    "BPJS Kesehatan (1%)": bpjsKes1,
                    "JHT (5.7%)": jht57,
                    "Angsuran Kokarda": angsuran,
                    "JKK (0.24%)": jkk,
                    "JKM (0.30%)": jkm,
                    "BPJS Kesehatan (4%)": bpjsKes4,
                    "Total": thp,
                    "Total Dibayarkan BPJS": totalDibayarkanBpjs,
                    "Take Home Pay": thp
                };
            });
            toast.success(`Berhasil memuat ${templateData.length} data personil dari jadual.`);
        }
        // 2. PRIORITAS KEDUA: Database Fetch
        else if (spkId) {
            const spkDetail = await spkService.getSPKById(spkId);
            let workers = await workerService.getWorkers();
            
            workers = workers.filter(w => w.currentSpkId === spkId);
            if (unit && unit !== 'all') {
                workers = workers.filter(w => (w.unit || "Tanpa Unit") === unit || w.assignedUnitId === unit);
            }

            if (workers.length > 0) {
                templateData = workers.map(w => {
                    let gapok = 0;
                    if (spkDetail) {
                        let positionReq = spkDetail.requirements.find(r => r.id === w.currentSpkRequirementId) ||
                                          spkDetail.requirements.find(r => r.title.toLowerCase().trim() === w.position.toLowerCase().trim());
                        if (positionReq) gapok = positionReq.salary;
                    }

                    const insentif = 0;
                    const bpjsKes1 = Math.round(gapok * 0.01);
                    const jht57 = 0; 
                    const angsuran = 0;
                    const jkk = Math.round(gapok * 0.0024);
                    const jkm = Math.round(gapok * 0.0030);
                    const bpjsKes4 = Math.round(gapok * 0.04);
                    
                    const totalPotonganPegawai = bpjsKes1 + jht57 + angsuran;
                    const thp = gapok + insentif - totalPotonganPegawai;
                    const totalDibayarkanBpjs = bpjsKes1 + jht57 + jkk + jkm + bpjsKes4;

                    return {
                        "Bulan/Tahun": periodStr,
                        "Nama": w.fullName,
                        "NIK": w.nik,
                        "Posisi": w.position,
                        "Penempatan": w.assignedUnitName || w.unit || "-",
                        "Gaji Pokok": gapok,
                        "Insentif": insentif,
                        "BPJS Kesehatan (1%)": bpjsKes1,
                        "JHT (5.7%)": jht57,
                        "Angsuran Kokarda": angsuran,
                        "JKK (0.24%)": jkk,
                        "JKM (0.30%)": jkm,
                        "BPJS Kesehatan (4%)": bpjsKes4,
                        "Total": thp,
                        "Total Dibayarkan BPJS": totalDibayarkanBpjs,
                        "Take Home Pay": thp
                    };
                });
                toast.success(`Berhasil menarik ${templateData.length} personil dari database.`);
            }
        }

        // 3. FALLBACK: Data dummy
        if (templateData.length === 0) {
            templateData = [{
                "Bulan/Tahun": periodStr,
                "Nama": "ADITYA BAYU NUGROHO",
                "NIK": "3372020905880001",
                "Posisi": "Petugas Sampah (Driver)",
                "Penempatan": "Danukusuman",
                "Gaji Pokok": 2570000,
                "Insentif": 0,
                "BPJS Kesehatan (1%)": 25700,
                "JHT (5.7%)": 0,
                "Angsuran Kokarda": 813750,
                "JKK (0.24%)": 6168,
                "JKM (0.30%)": 7710,
                "BPJS Kesehatan (4%)": 102800,
                "Total": 1730550,
                "Total Dibayarkan BPJS": 116678,
                "Take Home Pay": 1730550
            }];
            toast.info("Mengunduh templat contoh kerana tiada data dikesan di sistem.");
        }

        const worksheet = XLSX.utils.json_to_sheet(templateData);
        // Hapus 3 kolom terakhir yang berkaitan dengan denda dsb
        const wscols = [
            {wch: 15}, {wch: 30}, {wch: 20}, {wch: 25}, {wch: 15}, {wch: 15}, 
            {wch: 15}, {wch: 20}, {wch: 15}, {wch: 20}, {wch: 15}, {wch: 15}, 
            {wch: 20}, {wch: 15}, {wch: 22}, {wch: 20},
        ];
        worksheet['!cols'] = wscols;

        const workbook = XLSX.utils.book_new();
        XLSX.utils.book_append_sheet(workbook, worksheet, "Template_Gaji");
        XLSX.writeFile(workbook, `Import_Gaji_${targetYear}_${targetMonth}.xlsx`);
    } catch (error) {
        console.error(error);
        toast.error("Gagal membuat templat Excel");
    } finally {
        setIsDownloading(false);
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const selected = e.target.files?.[0];
    if (!selected) return;

    const validExts = ["application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", "application/vnd.ms-excel"];
    if (!validExts.includes(selected.type) && !selected.name.match(/\.(xlsx|xls)$/i)) {
      toast.error("Format fail mestilah Excel (.xlsx / .xls)");
      return;
    }
    setFile(selected);
  };

  const handleProcessExcel = async () => {
    if (!file) return;
    setIsProcessing(true);

    try {
      const reader = new FileReader();
      reader.onload = (e) => {
        try {
          const data = new Uint8Array(e.target?.result as ArrayBuffer);
          const workbook = XLSX.read(data, { type: 'array' });
          const worksheet = workbook.Sheets[workbook.SheetNames[0]];
          const rawData = XLSX.utils.sheet_to_json(worksheet, { header: 1 });
          
          let headerRowIndex = 0;
          for (let i = 0; i < Math.min(20, rawData.length); i++) {
            const row: any = rawData[i];
            if (Array.isArray(row)) {
                const rowStr = row.map(cell => String(cell).toLowerCase()).join(' ');
                if (rowStr.includes('nik') && rowStr.includes('nama')) {
                    headerRowIndex = i;
                    break;
                }
            }
          }

          const jsonData = XLSX.utils.sheet_to_json(worksheet, { range: headerRowIndex });
          const mappedData = jsonData.map((row: any) => {
            const findValue = (keywords: string[]) => {
              const keys = Object.keys(row);
              for (const key of keys) {
                const lowerKey = key.toLowerCase().replace(/[^a-z0-9]/g, '');
                if (keywords.some(kw => lowerKey.includes(kw))) {
                  return row[key];
                }
              }
              return undefined;
            };

            return {
              nik: findValue(['nik', 'noidentitas']),
              name: findValue(['nama', 'name']),
              salarySource: parseCustomNumber(findValue(['gajipokok', 'upahpokok', 'gapok'])),
              insentif: parseCustomNumber(findValue(['insentif', 'tunjangan'])),
              bpjsKes: parseCustomNumber(findValue(['bpjskesehatan1', 'kesehatan1', 'bpjskesehatan'])),
              bpjsTk: parseCustomNumber(findValue(['jht57', 'jht', 'bpjsketenagakerjaan'])),
              angsuran: parseCustomNumber(findValue(['angsurankokarda', 'angsuran', 'kokarda'])),
              // KASBON, DENDA, LAINNYA DIHAPUS DARI PARSER
              netSalary: parseCustomNumber(findValue(['takehomepay', 'thp', 'diterima', 'bersih']))
            };
          });

          const validData = mappedData.filter(d => d.nik || d.name);
          onSuccess(validData, targetMonth, targetYear);
          setTimeout(() => onOpenChange(false), 500);

        } catch (err) {
          toast.error("Gagal memproses struktur jadual Excel. Pastikan menggunakan format templat yang disediakan.");
        } finally {
          setIsProcessing(false);
        }
      };
      reader.readAsArrayBuffer(file);
    } catch (error) {
      setIsProcessing(false);
      toast.error("Ralat sistem berlaku semasa membaca fail.");
    }
  };

  return (
    <Dialog open={open} onOpenChange={(val) => !isProcessing && onOpenChange(val)}>
      <DialogContent className="sm:max-w-[550px]">
        <DialogHeader>
          <div className="flex justify-between items-start">
             <div>
                <DialogTitle>Import Nominal Gaji (Excel)</DialogTitle>
                <DialogDescription className="mt-1.5">
                  Sesuaikan nilai gaji berdasarkan format slip Excel untuk tempoh tertentu.
                </DialogDescription>
             </div>
             <Button 
                variant="outline" 
                size="sm" 
                onClick={handleDownloadTemplate} 
                disabled={isDownloading}
                className="shrink-0 text-blue-700 border-blue-300 hover:bg-blue-50"
             >
                {isDownloading ? <Loader2 className="h-4 w-4 mr-2 animate-spin" /> : <Download className="h-4 w-4 mr-2" />}
                {isDownloading ? "Menyiapkan..." : "Export Templat Data"}
             </Button>
          </div>
        </DialogHeader>

        <div className="bg-slate-50 p-3 rounded-lg border border-slate-200 flex items-center justify-between gap-4 mb-2">
            <span className="text-sm font-semibold text-slate-700">Tempoh Import:</span>
            <div className="flex gap-2">
                <Select value={targetMonth} onValueChange={setTargetMonth}>
                    <SelectTrigger className="w-[140px] bg-white text-sm">
                        <SelectValue placeholder="Bulan" />
                    </SelectTrigger>
                    <SelectContent>
                        {Array.from({ length: 12 }, (_, i) => (
                        <SelectItem key={i} value={i.toString()}>
                            {format(new Date(2024, i, 1), "MMMM", { locale: idLocale })}
                        </SelectItem>
                        ))}
                    </SelectContent>
                </Select>
                <Select value={targetYear} onValueChange={setTargetYear}>
                    <SelectTrigger className="w-[90px] bg-white text-sm">
                        <SelectValue placeholder="Tahun" />
                    </SelectTrigger>
                    <SelectContent>
                        <SelectItem value="2024">2024</SelectItem>
                        <SelectItem value="2025">2025</SelectItem>
                        <SelectItem value="2026">2026</SelectItem>
                    </SelectContent>
                </Select>
            </div>
        </div>

        <div className="grid gap-4 py-2">
          {!file ? (
            <div 
              onClick={() => fileInputRef.current?.click()}
              className="border-2 border-dashed border-slate-300 rounded-xl p-8 flex flex-col items-center justify-center text-center cursor-pointer hover:bg-slate-50 hover:border-green-400 transition-colors"
            >
              <UploadCloud className="h-10 w-10 text-slate-400 mb-2" />
              <p className="text-sm font-medium text-slate-700">Klik untuk memilih fail Excel</p>
              <input type="file" ref={fileInputRef} className="hidden" accept=".xlsx, .xls" onChange={handleFileChange} />
            </div>
          ) : (
            <div className="border rounded-lg p-4 flex items-center gap-3 bg-green-50/50 border-green-200">
              <div className="p-2 bg-green-100 text-green-700 rounded-md">
                <FileSpreadsheet className="h-6 w-6" />
              </div>
              <div className="flex-1 overflow-hidden">
                <p className="text-sm font-medium text-slate-800 truncate">{file.name}</p>
                <p className="text-xs text-slate-500">{(file.size / 1024).toFixed(2)} KB</p>
              </div>
              {!isProcessing && (
                <Button variant="ghost" size="sm" className="text-slate-400 hover:text-red-500" onClick={() => setFile(null)}>Batal</Button>
              )}
            </div>
          )}
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)} disabled={isProcessing}>Tutup</Button>
          <Button onClick={handleProcessExcel} disabled={!file || isProcessing} className="bg-green-600 hover:bg-green-700">
            {isProcessing ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <FileSpreadsheet className="mr-2 h-4 w-4" />}
            {isProcessing ? "Menganalisa Data..." : "Terapkan Data Excel"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}