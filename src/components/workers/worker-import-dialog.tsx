// LOKASI FILE: src/components/workers/worker-import-dialog.tsx

"use client";

import { useState, useEffect } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Checkbox } from "@/components/ui/checkbox";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { FileSpreadsheet, Loader2, Download, CheckCircle2, RefreshCw, Settings2, CheckSquare, Square, Search, ArrowRight, CheckCheck, UserPlus } from "lucide-react";
import * as XLSX from "xlsx"; 
import { toast } from "sonner";
import { workerService } from "@/services/workerService";
import { spkService } from "@/services/spkService";
import { SPK } from "@/types/spk";
import { Worker } from "@/types/worker";
import { format } from "date-fns";

interface Props {
  onSuccess: () => void;
}

// Konfigurasi Field yang tersedia untuk dipilih (Dipetakan dengan field database)
const FIELD_CONFIG = [
  { key: "fullName", label: "Nama Lengkap" },
  { key: "phone", label: "No HP / WA" },
  { key: "position", label: "Jabatan" },
  { key: "joinDate", label: "Tanggal Masuk" },
  { key: "address", label: "Alamat Domisili" },
  { key: "unit", label: "Nama Unit (Legacy)" },
  { key: "shirtSize", label: "Ukuran Baju" },
  { key: "shoeSize", label: "Ukuran Sepatu" },
  { key: "bankAccount", label: "No Rekening" },
  { key: "bpjsKesehatan", label: "BPJS Kesehatan" },
  { key: "bpjsKetenagakerjaan", label: "BPJS Ketenagakerjaan" },
];

// Helper: Konversi Tanggal dari Excel Serial ke Object Date JS
function excelDateToJSDate(serial: any) {
   if (!serial) return undefined;
   if (typeof serial === 'string') {
       const d = new Date(serial);
       if (!isNaN(d.getTime())) return d;
   }
   if (typeof serial === 'number') {
       // Konversi dari sistem penanggalan default excel (dimulai 1900)
       return new Date((Math.floor(serial - 25569) * 86400) * 1000);
   }
   return undefined;
}

// Helper: Bersihkan kutip tunggal dari import Excel agar bersih di database
function cleanString(val: any): string {
  if (val === null || val === undefined) return "";
  let str = String(val).trim();
  if (str.startsWith("'") || str.startsWith('"')) str = str.substring(1);
  return str.trim();
}

// Helper: Pencarian kolom berdasarkan berbagai kemungkinan nama (Case Insensitive)
function findColumnValue(row: any, keys: string[], possibleNames: string[]): any {
    const targets = possibleNames.map(n => n.toLowerCase().trim());
    const foundKey = keys.find(k => targets.includes(k.toLowerCase().trim().replace(/\s+/g, ' ')));
    return foundKey ? row[foundKey] : undefined;
}

// Interfaces untuk Diffing Validation
interface DiffField {
    key: string;
    label: string;
    oldVal: string;
    newVal: string;
    rawNewVal: any; // Nilai asli Excel untuk dikirim ke database
    selected: boolean; // Status checkbox validasi
}

interface WorkerConflict {
    id: string;
    nik: string;
    name: string;
    diffs: DiffField[];
}

export function WorkerImportDialog({ onSuccess }: Props) {
  const [open, setOpen] = useState(false);
  const [step, setStep] = useState<1 | 2 | 3>(1); // Step 1: Upload, Step 2: Konfigurasi, Step 3: Validasi & Diffing
  const [isSubmitting, setIsSubmitting] = useState(false);
  
  const [fileName, setFileName] = useState<string | null>(null);
  const [parsedData, setParsedData] = useState<any[]>([]);
  
  const [selectedFields, setSelectedFields] = useState<Record<string, boolean>>({});
  
  // Data Referensi Internal
  const [activeSpks, setActiveSpks] = useState<SPK[]>([]);
  const [existingWorkers, setExistingWorkers] = useState<Worker[]>([]);
  const [isLoadingRef, setIsLoadingRef] = useState(false);

  // Hasil Analisis Engine Diffing
  const [newWorkers, setNewWorkers] = useState<any[]>([]);
  const [conflictWorkers, setConflictWorkers] = useState<WorkerConflict[]>([]);

  // Inisialisasi: Pilih Semua Field secara default saat aplikasi dimuat
  useEffect(() => {
    const initialSelection: Record<string, boolean> = {};
    FIELD_CONFIG.forEach(f => initialSelection[f.key] = true);
    setSelectedFields(initialSelection);
  }, []);

  // Fetch Master Data untuk validasi saat modal dibuka
  useEffect(() => {
    if (open) {
        const loadRefs = async () => {
            setIsLoadingRef(true);
            try {
                const [spks, workers] = await Promise.all([
                    spkService.getSPK(),
                    workerService.getWorkers() // Tarik semua pekerja untuk data pembanding (diffing)
                ]);
                setActiveSpks(spks.filter(s => s.status === 'active'));
                setExistingWorkers(workers);
            } catch (e) {
                console.error("Gagal memuat referensi SPK dan Worker", e);
            } finally {
                setIsLoadingRef(false);
            }
        };
        loadRefs();
    } else {
        // Bersihkan state (Reset Modal) jika Modal ditutup
        setStep(1); 
        setFileName(null); 
        setParsedData([]);
        setNewWorkers([]); 
        setConflictWorkers([]);
    }
  }, [open]);

  // Ekstrak & Standarisasi Baris dari Excel
  const processRow = (row: any) => {
    const keys = Object.keys(row);
    
    // NIK Wajib Ada sebagai kunci utama
    const nik = cleanString(findColumnValue(row, keys, ["nik", "no ktp", "ktp", "nomor induk"]));
    if (!nik) return null;

    const joinDate = excelDateToJSDate(findColumnValue(row, keys, ["tanggal masuk", "join date", "mulai bekerja"]));
    
    const data: any = {
        nik,
        fullName: cleanString(findColumnValue(row, keys, ["nama", "nama lengkap", "pegawai"])),
        phone: cleanString(findColumnValue(row, keys, ["no hp", "hp", "telepon", "wa", "whatsapp"])),
        address: cleanString(findColumnValue(row, keys, ["alamat", "domisili", "tempat tinggal"])),
        position: cleanString(findColumnValue(row, keys, ["jabatan", "posisi"])) || "Staff",
        bankAccount: cleanString(findColumnValue(row, keys, ["rekening", "no rek", "bank"])),
        bpjsKesehatan: cleanString(findColumnValue(row, keys, ["bpjs kesehatan", "kis"])),
        bpjsKetenagakerjaan: cleanString(findColumnValue(row, keys, ["bpjs ketenagakerjaan", "kpj", "jamsostek"])),
        shirtSize: cleanString(findColumnValue(row, keys, ["ukuran baju", "baju", "size"]))?.toUpperCase() || "-",
        shoeSize: Number(cleanString(findColumnValue(row, keys, ["ukuran sepatu", "sepatu"]))) || 0,
        unit: cleanString(findColumnValue(row, keys, ["unit", "penempatan"])),
        joinDate: joinDate || new Date()
    };
    return data;
  };

  // Fungsi Handler: Baca FIle Excel
  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setFileName(file.name);
    const reader = new FileReader();
    reader.onload = (evt) => {
      try {
        const wb = XLSX.read(evt.target?.result, { type: "binary" });
        const ws = wb.Sheets[wb.SheetNames[0]];
        const data = XLSX.utils.sheet_to_json(ws, { defval: "" });
        setParsedData(data);
        setStep(2); // Pindah ke layar konfigurasi kolom
      } catch (error) {
        toast.error("Format file tidak didukung atau corrupt.");
      }
    };
    reader.readAsBinaryString(file);
  };

  // -----------------------------------------------------------
  // ENGINE DIFFING: Bandingkan Data Excel vs Database Aktif
  // -----------------------------------------------------------
  const analyzeData = () => {
      if (parsedData.length === 0) return toast.error("Data di Excel kosong");
      
      const newW: any[] = [];
      const confW: WorkerConflict[] = [];

      // Buat struktur Map agar pencarian ribuan data instan (O(1))
      const dbMap = new Map(existingWorkers.map(w => [w.nik, w]));

      parsedData.forEach(rawRow => {
          const row = processRow(rawRow);
          if (!row) return; // Skip baris tanpa NIK

          const existing = dbMap.get(row.nik);

          if (!existing) {
              // KASUS 1: PEKERJA BARU (NIK Belum Terdaftar)
              const finalNewRow: any = {};
              Object.keys(row).forEach(k => {
                  // Hanya masukkan data ke database jika fieldnya dicentang di langkah 2
                  if (k === 'nik' || selectedFields[k]) finalNewRow[k] = row[k];
              });
              newW.push(finalNewRow);
          } else {
              // KASUS 2: PEKERJA SUDAH ADA (Cari ketidaksamaan)
              const diffs: DiffField[] = [];

              FIELD_CONFIG.forEach(field => {
                  // Jika admin uncheck field ini, tidak perlu di cek/diupdate
                  if (!selectedFields[field.key]) return; 
                  
                  const excelVal = row[field.key];
                  const dbVal = (existing as any)[field.key];

                  // Abaikan sel excel yang murni kosong
                  if (excelVal === "" || excelVal === null || excelVal === undefined || excelVal === 0 || excelVal === "-") return;

                  let isDifferent = false;
                  let strOld = String(dbVal || "-");
                  let strNew = String(excelVal);

                  // Formatting khusus tanggal agar komparasi string valid
                  if (field.key === 'joinDate') {
                      const dbDate = dbVal instanceof Date ? dbVal : (dbVal?.toDate ? dbVal.toDate() : null);
                      // Cek jika berbeda secara waktu (time)
                      if (!dbDate || (excelVal as Date).getTime() !== dbDate.getTime()) {
                          isDifferent = true;
                          strOld = dbDate ? format(dbDate, 'dd/MM/yyyy') : '-';
                          strNew = format(excelVal as Date, 'dd/MM/yyyy');
                      }
                  } else {
                      // Perbandingan String biasa
                      if (strNew !== strOld) isDifferent = true;
                  }

                  // Jika terbukti beda, masukkan ke keranjang validasi
                  if (isDifferent) {
                      diffs.push({
                          key: field.key,
                          label: field.label,
                          oldVal: strOld,
                          newVal: strNew,
                          rawNewVal: excelVal,
                          selected: true // Default dicentang (direkomendasikan update)
                      });
                  }
              });

              // Jika worker tersebut punya minimal 1 field yang berbeda, render di tabel
              if (diffs.length > 0) {
                  confW.push({ 
                    id: existing.id, 
                    nik: existing.nik, 
                    name: existing.fullName, 
                    diffs 
                  });
              }
          }
      });

      setNewWorkers(newW);
      setConflictWorkers(confW);
      setStep(3); // Pindah ke layar Validasi Checkbox
  };

  // CHECKBOX HANDLERS (Untuk UI Validasi)
  const toggleDiffSelection = (workerId: string, fieldKey: string, val: boolean) => {
      setConflictWorkers(prev => prev.map(w => {
          if (w.id !== workerId) return w;
          return {
              ...w,
              diffs: w.diffs.map(d => d.key === fieldKey ? { ...d, selected: val } : d)
          };
      }));
  };

  const toggleAllDiffs = (val: boolean) => {
      setConflictWorkers(prev => prev.map(w => ({
          ...w,
          diffs: w.diffs.map(d => ({ ...d, selected: val }))
      })));
  };

  // -----------------------------------------------------------
  // EKSEKUSI PENYIMPANAN DATA AKHIR
  // -----------------------------------------------------------
  const handleFinalImport = async () => {
    setIsSubmitting(true);
    try {
        // Susun payload untuk data yang di-update (Hanya mengambil yang diff-nya di-centang)
        const updates = conflictWorkers.map(w => {
            const patch: any = {};
            w.diffs.filter(d => d.selected).forEach(d => {
                patch[d.key] = d.rawNewVal;
            });
            return { id: w.id, updates: patch };
        }).filter(w => Object.keys(w.updates).length > 0); // Buang jika pekerja tidak punya 1 pun yg dicentang

        // Jika tidak ada data baru DAN tidak ada update yang dicentang
        if (newWorkers.length === 0 && updates.length === 0) {
            toast.info("Operasi dibatalkan: Tidak ada data baru atau update yang dicentang.");
            setIsSubmitting(false);
            setOpen(false);
            return;
        }

        // Panggil Service Backend Khusus
        const result = await workerService.syncImportBatch(newWorkers, updates);
        
        toast.success("Sinkronisasi Selesai!", {
            description: `Data Baru Ditambah: ${result.created} | Data Diperbarui: ${result.updated}`
        });

        setOpen(false);
        onSuccess();
    } catch (error: any) {
        toast.error(error.message || "Gagal melakukan sinkronisasi dengan database.");
    } finally {
        setIsSubmitting(false);
    }
  };

  // Unduh Format File Excel Standar
  const downloadTemplate = () => {
    const headers = [{ "Nama Lengkap": "Budi Santoso", "NIK": "'337205...", "No HP": "'0812...", "Jabatan": "Security Guard", "Unit": "Pos Lobi Utama", "Tanggal Masuk": "2024-01-01", "Alamat": "Jl. Merdeka 1", "Rekening": "123456", "BPJS Kesehatan": "000111", "BPJS Ketenagakerjaan": "000222", "Ukuran Baju": "L", "Ukuran Sepatu": "42" }];
    const ws = XLSX.utils.json_to_sheet(headers);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "Template");
    XLSX.writeFile(wb, "Template_Pekerja_Sync.xlsx");
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant="outline" className="text-green-600 border-green-200 hover:bg-green-50">
          <FileSpreadsheet className="mr-2 h-4 w-4" /> Import / Update Excel
        </Button>
      </DialogTrigger>
      
      <DialogContent className="sm:max-w-[950px] max-h-[90vh] flex flex-col p-0 gap-0">
        <DialogHeader className="p-6 pb-4 border-b bg-slate-50">
          <DialogTitle className="flex items-center gap-2">
            <RefreshCw className="h-5 w-5 text-indigo-600" />
            Sinkronisasi & Update Data Pekerja
          </DialogTitle>
          <p className="text-xs text-slate-500 mt-1">Sistem akan membedah data Excel dan membandingkannya dengan database aktif. Anda dapat meninjau dan mencentang data lama yang ingin diperbarui.</p>
        </DialogHeader>
        
        <div className="flex-1 overflow-y-auto p-6">
            
          {/* ============================================== */}
          {/* STEP 1: UPLOAD                                 */}
          {/* ============================================== */}
          {step === 1 && (
              <div className="space-y-4">
                  <div className="flex justify-between items-center p-3 rounded-lg border bg-blue-50/50 border-blue-100">
                    <div>
                        <p className="text-sm font-bold text-blue-900">Upload Data Excel</p>
                        <p className="text-xs text-blue-700">Pastikan NIK terisi (digunakan sebagai ID Pencocokan).</p>
                    </div>
                    <Button variant="outline" size="sm" onClick={downloadTemplate} className="bg-white">
                        <Download className="mr-2 h-3 w-3" /> Template File Excel
                    </Button>
                  </div>

                  {isLoadingRef ? (
                      <div className="p-10 flex flex-col items-center justify-center text-slate-500 border-2 border-dashed rounded-xl">
                          <Loader2 className="h-8 w-8 animate-spin mb-2" />
                          <p className="text-sm">Menyiapkan Mesin Komparasi Database...</p>
                      </div>
                  ) : (
                      <label htmlFor="dropzone-file" className="flex flex-col items-center justify-center w-full h-40 border-2 border-indigo-200 border-dashed rounded-xl cursor-pointer bg-indigo-50/30 hover:bg-indigo-50 transition-colors">
                          <div className="flex flex-col items-center justify-center pt-5 pb-6">
                              <FileSpreadsheet className="w-10 h-10 mb-3 text-indigo-400" />
                              <p className="text-sm text-slate-700 font-bold">Klik atau Drag File Excel Kesini</p>
                              <p className="text-xs text-slate-400 mt-1">Format didukung: .xlsx, .csv</p>
                          </div>
                          <Input id="dropzone-file" type="file" className="hidden" accept=".xlsx, .xls, .csv" onChange={handleFileChange} />
                      </label>
                  )}
              </div>
          )}

          {/* ============================================== */}
          {/* STEP 2: KONFIGURASI KOLOM                      */}
          {/* ============================================== */}
          {step === 2 && (
              <div className="space-y-6 animate-in fade-in">
                  <div className="flex items-center gap-2 p-3 bg-green-50 text-green-800 rounded-lg border border-green-200">
                      <CheckCircle2 className="h-5 w-5" />
                      <div>
                          <p className="font-bold text-sm">File Berhasil Dibaca: {fileName}</p>
                          <p className="text-xs">Ditemukan {parsedData.length} baris data mentah dari dalam file Excel.</p>
                      </div>
                  </div>

                  <div className="border border-slate-200/90 rounded-xl p-4 bg-white shadow-xs">
                      <div className="flex justify-between items-center mb-4 border-b border-slate-200 pb-3">
                          <div>
                              <h4 className="text-sm font-bold text-slate-800 flex items-center gap-2"><Settings2 className="h-4 w-4" /> Filter Kolom Import</h4>
                              <p className="text-[10px] text-slate-500 mt-1">Tentukan kolom apa saja dari file Excel yang akan ditarik & diproses sistem.</p>
                          </div>
                          <div className="flex gap-2">
                              <Button 
                                variant="secondary" size="sm" 
                                onClick={() => {
                                  const o:any={}; 
                                  FIELD_CONFIG.forEach(f=>o[f.key]=true); 
                                  setSelectedFields(o);
                                }} 
                                className="h-7 text-xs"
                              >
                                Pilih Semua
                              </Button>
                              <Button variant="outline" size="sm" onClick={() => setSelectedFields({})} className="h-7 text-xs text-red-500">
                                Kosongkan
                              </Button>
                          </div>
                      </div>
                      
                      <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
                          {/* NIK Harus selalu wajib ada */}
                          <div className="flex items-center space-x-2 border border-slate-200 p-2.5 rounded-lg bg-slate-100 opacity-70 cursor-not-allowed">
                              <CheckSquare className="h-4 w-4 text-slate-500" />
                              <Label className="text-xs font-bold text-slate-500">NIK (Kunci Utama)</Label>
                          </div>
                          
                          {/* Render Konfigurasi Kolom Dinamis */}
                          {FIELD_CONFIG.map((field) => (
                              <div key={field.key} onClick={() => setSelectedFields(p => ({...p, [field.key]: !p[field.key]}))}
                                className={`flex items-center space-x-2 border p-2.5 rounded cursor-pointer transition-all ${selectedFields[field.key] ? 'border-indigo-400 bg-indigo-50/50' : 'border-slate-200 hover:bg-slate-50'}`}
                              >
                                  {selectedFields[field.key] ? <CheckSquare className="h-4 w-4 text-indigo-600" /> : <Square className="h-4 w-4 text-slate-400" />}
                                  <Label className={`text-xs cursor-pointer ${selectedFields[field.key] ? 'font-bold text-indigo-900' : 'text-slate-500'}`}>{field.label}</Label>
                              </div>
                          ))}
                      </div>
                  </div>

                  <div className="flex justify-end gap-2 pt-2">
                      <Button variant="ghost" onClick={() => setStep(1)}>Batal & Kembali</Button>
                      <Button onClick={analyzeData} className="bg-indigo-600 hover:bg-indigo-700">
                        <Search className="mr-2 h-4 w-4" /> Analisis Data
                      </Button>
                  </div>
              </div>
          )}

          {/* ============================================== */}
          {/* STEP 3: REVIEW & VALIDASI (DIFFING)            */}
          {/* ============================================== */}
          {step === 3 && (
              <div className="space-y-4 animate-in slide-in-from-right-4">
                 <Tabs defaultValue="updates">
                    <TabsList className="grid w-full grid-cols-2 h-12">
                        <TabsTrigger value="new" className="font-bold data-[state=active]:bg-green-600 data-[state=active]:text-white">
                            <UserPlus className="mr-2 h-4 w-4" /> Data Baru ({newWorkers.length})
                        </TabsTrigger>
                        <TabsTrigger value="updates" className="font-bold data-[state=active]:bg-orange-500 data-[state=active]:text-white">
                            <CheckCheck className="mr-2 h-4 w-4" /> Perlu Validasi Update ({conflictWorkers.length})
                        </TabsTrigger>
                    </TabsList>

                    {/* SUB-TAB 1: DATA BARU */}
                    <TabsContent value="new" className="mt-4 border border-slate-200/90 rounded-xl bg-white shadow-xs overflow-hidden">
                        {newWorkers.length === 0 ? (
                            <div className="p-10 text-center text-slate-500 text-sm italic">
                              Tidak ada pekerja baru yang ditemukan di file Excel.
                            </div>
                        ) : (
                            <div className="max-h-[400px] overflow-y-auto p-4">
                                <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
                                    {newWorkers.map(w => (
                                        <div key={w.nik} className="p-3 border border-green-200 rounded-xl bg-green-50/30 text-sm shadow-xs">
                                            <p className="font-bold text-slate-800 truncate">{w.fullName}</p>
                                            <p className="text-xs text-slate-500 mt-1 font-mono">NIK: {w.nik}</p>
                                        </div>
                                    ))}
                                </div>
                            </div>
                        )}
                    </TabsContent>

                    {/* SUB-TAB 2: VALIDASI KONFLIK (DIFFING) */}
                    <TabsContent value="updates" className="mt-4 border border-slate-200/90 rounded-xl bg-white shadow-xs overflow-hidden">
                         {conflictWorkers.length === 0 ? (
                            <div className="p-10 text-center text-slate-500 text-sm italic">
                              Data sudah identik 100%. Tidak ada perbedaan antara file Excel dengan Database.
                            </div>
                         ) : (
                            <div>
                                <div className="bg-orange-50/50 p-3 border-b border-orange-200 flex justify-between items-center">
                                    <p className="text-xs text-orange-800 font-medium px-2">Centang kotak persetujuan pada baris data untuk memperbarui nilai database yang lama.</p>
                                    <div className="flex gap-2">
                                        <Button variant="outline" size="sm" className="h-7 text-[10px]" onClick={() => toggleAllDiffs(true)}>Centang Semua</Button>
                                        <Button variant="outline" size="sm" className="h-7 text-[10px] text-red-500" onClick={() => toggleAllDiffs(false)}>Abaikan Semua</Button>
                                    </div>
                                </div>
                                <div className="max-h-[400px] overflow-y-auto">
                                    <Table>
                                        <TableHeader className="bg-slate-50 sticky top-0">
                                            <TableRow>
                                                <TableHead className="w-[50px] text-center">Setuju</TableHead>
                                                <TableHead>Identitas Pekerja (NIK)</TableHead>
                                                <TableHead>Field / Kolom</TableHead>
                                                <TableHead>Data Lama (Database)</TableHead>
                                                <TableHead>Data Baru (Excel)</TableHead>
                                            </TableRow>
                                        </TableHeader>
                                        <TableBody>
                                            {conflictWorkers.map((worker) => (
                                                worker.diffs.map((diff, dIdx) => (
                                                    <TableRow key={`${worker.id}-${diff.key}`} className={diff.selected ? 'bg-orange-50/20' : 'bg-slate-50/50 opacity-60'}>
                                                        <TableCell className="text-center border-r">
                                                            <Checkbox 
                                                                checked={diff.selected} 
                                                                onCheckedChange={(c: boolean) => toggleDiffSelection(worker.id, diff.key, c)}
                                                                className="data-[state=checked]:bg-orange-500 data-[state=checked]:border-orange-500"
                                                            />
                                                        </TableCell>
                                                        <TableCell className="border-r">
                                                            {dIdx === 0 ? (
                                                                <div>
                                                                  <p className="font-bold text-sm text-slate-800">{worker.name}</p>
                                                                  <p className="text-[10px] text-slate-500">{worker.nik}</p>
                                                                </div>
                                                            ) : <span className="text-slate-300">"</span>}
                                                        </TableCell>
                                                        <TableCell className="text-xs font-medium text-slate-700 bg-white/50">{diff.label}</TableCell>
                                                        <TableCell className="text-xs text-red-500 line-through decoration-red-300 bg-white/50">{diff.oldVal}</TableCell>
                                                        <TableCell className="text-xs text-green-700 font-bold flex items-center gap-2 bg-white/50">
                                                            <ArrowRight className="h-3 w-3 text-slate-300" /> {diff.newVal}
                                                        </TableCell>
                                                    </TableRow>
                                                ))
                                            ))}
                                        </TableBody>
                                    </Table>
                                </div>
                            </div>
                         )}
                    </TabsContent>
                 </Tabs>

                 {/* FOOTER & TOMBOL EKSEKUSI AKHIR */}
                 <div className="flex justify-end gap-3 pt-4 border-t mt-4">
                    <Button variant="ghost" onClick={() => setStep(2)}>Kembali</Button>
                    <Button onClick={handleFinalImport} disabled={isSubmitting} className="bg-indigo-600 hover:bg-indigo-700 min-w-[150px] shadow-md">
                        {isSubmitting ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <CheckCircle2 className="mr-2 h-4 w-4" />}
                        {isSubmitting ? "Menyimpan ke Database..." : "Eksekusi Update Database"}
                    </Button>
                 </div>
              </div>
          )}

        </div>
      </DialogContent>
    </Dialog>
  );
}