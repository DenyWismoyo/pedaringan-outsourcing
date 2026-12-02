"use client";

import { useState, useEffect, useMemo } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter, DialogTrigger } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Loader2, Download, FileSpreadsheet, Filter } from "lucide-react";
import { workerService } from "@/services/workerService";
import { spkService } from "@/services/spkService";
import { SPK } from "@/types/spk";
import { Worker } from "@/types/worker";
import { toast } from "sonner";
import * as XLSX from "xlsx";
import { format } from "date-fns";
import { id as idLocale } from "date-fns/locale";

interface Props {
  trigger?: React.ReactNode; // Opsional custom trigger
}

export function WorkerExportDialog({ trigger }: Props) {
  const [open, setOpen] = useState(false);
  const [isExporting, setIsExporting] = useState(false);
  const [isLoadingInit, setIsLoadingInit] = useState(false);

  // State Filter
  const [spkList, setSpkList] = useState<SPK[]>([]);
  const [filterSpk, setFilterSpk] = useState<string>("all");
  const [filterUnit, setFilterUnit] = useState<string>("all");
  const [filterStatus, setFilterStatus] = useState<string>("all");

  // State Data Mentah untuk Pilihan Unit
  const [allWorkers, setAllWorkers] = useState<Worker[]>([]);

  // Load Data Awal saat Dialog Dibuka
  useEffect(() => {
    if (open) {
      const initData = async () => {
        setIsLoadingInit(true);
        try {
          const [spks, workers] = await Promise.all([
            spkService.getSPK(),
            workerService.getWorkers() // Ambil semua untuk mapping unit
          ]);
          setSpkList(spks.filter(s => s.status === 'active'));
          setAllWorkers(workers);
        } catch (error) {
          console.error(error);
          toast.error("Gagal memuat data referensi export");
        } finally {
          setIsLoadingInit(false);
        }
      };
      initData();
    }
  }, [open]);

  // Generate Unit List berdasarkan SPK yang dipilih
  const availableUnits = useMemo(() => {
    let source = allWorkers;
    
    // Filter worker berdasarkan SPK dulu
    if (filterSpk !== "all") {
        if (filterSpk === "unassigned") {
            source = allWorkers.filter(w => !w.currentSpkId);
        } else {
            source = allWorkers.filter(w => w.currentSpkId === filterSpk);
        }
    }

    // Ambil unit unik
    const units = Array.from(new Set(source.map(w => w.unit).filter(Boolean))).sort();
    return units;
  }, [allWorkers, filterSpk]);

  // Reset Unit jika SPK berubah
  const handleSpkChange = (val: string) => {
    setFilterSpk(val);
    setFilterUnit("all");
  };

  const handleExport = async () => {
    setIsExporting(true);
    try {
      // 1. Filter Data
      let dataToExport = allWorkers.filter(w => {
        const matchStatus = filterStatus === "all" || w.status === filterStatus;
        
        const matchSpk = filterSpk === "all" 
            ? true 
            : filterSpk === "unassigned" 
                ? !w.currentSpkId 
                : w.currentSpkId === filterSpk;

        const matchUnit = filterUnit === "all"
            ? true
            : (w.unit === filterUnit);

        return matchStatus && matchSpk && matchUnit;
      });

      if (dataToExport.length === 0) {
        toast.warning("Tidak ada data pekerja dengan filter tersebut.");
        setIsExporting(false);
        return;
      }

      // 2. Format Data untuk Excel (Analisa Lengkap)
      const excelRows = dataToExport.map((w, index) => {
         // Cari nama SPK
         const spkName = spkList.find(s => s.id === w.currentSpkId)?.dinasName || "-";

         return {
            "No": index + 1,
            "NIK": w.nik ? `'${w.nik}` : "-", // Tambah kutip agar tidak jadi scientific number
            "Nama Lengkap": w.fullName,
            "Jabatan": w.position,
            "Unit Kerja": w.unit || "-",
            "Lokasi SPK": w.currentSpkId ? spkName : "Belum Penempatan",
            "Status": w.status === 'active' ? "Aktif" : "Non-Aktif",
            "Ketersediaan": w.availability === 'on_duty' ? "Bertugas" : "Available",
            
            // Kontak & Alamat
            "No HP": w.phone ? `'${w.phone}` : "-",
            "Alamat Domisili": w.address,
            
            // Administrasi
            "Bank & Rekening": w.bankAccount || "-",
            "BPJS Kesehatan": w.bpjsKesehatan ? `'${w.bpjsKesehatan}` : "-",
            "BPJS TK": w.bpjsKetenagakerjaan ? `'${w.bpjsKetenagakerjaan}` : "-",
            "Tanggal Gabung": w.joinDate ? format(new Date(w.joinDate), "dd/MM/yyyy") : "-",
            
            // Ukuran
            "Ukuran Baju": w.shirtSize,
            "Ukuran Sepatu": w.shoeSize,
            
            // Kontak Darurat
            "Nama Kontak Darurat": w.emergencyContact?.name || "-",
            "Hubungan": w.emergencyContact?.relationship || "-",
            "No HP Darurat": w.emergencyContact?.phone ? `'${w.emergencyContact.phone}` : "-",
            
            "Keahlian": w.skills.join(", ")
         };
      });

      // 3. Generate Excel File
      const worksheet = XLSX.utils.json_to_sheet(excelRows);
      
      // Auto-width cols (Simple estimation)
      const wscols = Object.keys(excelRows[0]).map(() => ({ wch: 20 }));
      worksheet['!cols'] = wscols;

      const workbook = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(workbook, worksheet, "Data Pekerja");
      
      const fileName = `Export_Pekerja_${format(new Date(), "dd-MM-yyyy_HHmm")}.xlsx`;
      
      XLSX.writeFile(workbook, fileName);
      
      toast.success(`Berhasil mengunduh ${dataToExport.length} data pekerja.`);
      setOpen(false);

    } catch (error) {
      console.error("Export error:", error);
      toast.error("Terjadi kesalahan saat membuat file Excel.");
    } finally {
      setIsExporting(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        {trigger || (
            <Button variant="outline" className="border-slate-300 text-slate-700 hover:bg-slate-50">
                <Download className="mr-2 h-4 w-4" /> Export Data
            </Button>
        )}
      </DialogTrigger>
      <DialogContent className="sm:max-w-[450px]">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <FileSpreadsheet className="h-5 w-5 text-green-600" />
            Export Data Pekerja
          </DialogTitle>
          <DialogDescription>
            Pilih filter data yang ingin dianalisa. File akan diunduh dalam format Excel (.xlsx).
          </DialogDescription>
        </DialogHeader>

        {isLoadingInit ? (
            <div className="py-8 flex justify-center items-center text-slate-500 gap-2">
                <Loader2 className="animate-spin h-5 w-5" /> Memuat referensi...
            </div>
        ) : (
            <div className="grid gap-4 py-4">
                {/* FILTER STATUS */}
                <div className="space-y-2">
                    <Label>Status Kepegawaian</Label>
                    <Select value={filterStatus} onValueChange={setFilterStatus}>
                        <SelectTrigger>
                            <SelectValue placeholder="Semua Status" />
                        </SelectTrigger>
                        <SelectContent>
                            <SelectItem value="all">Semua Status</SelectItem>
                            <SelectItem value="active">Hanya Aktif</SelectItem>
                            <SelectItem value="inactive">Non-Aktif / Resign</SelectItem>
                        </SelectContent>
                    </Select>
                </div>

                {/* FILTER SPK */}
                <div className="space-y-2">
                    <Label>Lokasi Penempatan (SPK)</Label>
                    <Select value={filterSpk} onValueChange={handleSpkChange}>
                        <SelectTrigger>
                            <SelectValue placeholder="Semua Lokasi" />
                        </SelectTrigger>
                        <SelectContent>
                            <SelectItem value="all">Semua Lokasi</SelectItem>
                            <SelectItem value="unassigned">Belum Ada Penempatan</SelectItem>
                            {spkList.map((s) => (
                                <SelectItem key={s.id} value={s.id}>{s.dinasName}</SelectItem>
                            ))}
                        </SelectContent>
                    </Select>
                </div>

                {/* FILTER UNIT */}
                <div className="space-y-2">
                    <Label>Unit Kerja</Label>
                    <Select value={filterUnit} onValueChange={setFilterUnit} disabled={availableUnits.length === 0}>
                        <SelectTrigger>
                            <SelectValue placeholder="Semua Unit" />
                        </SelectTrigger>
                        <SelectContent>
                            <SelectItem value="all">Semua Unit</SelectItem>
                            {availableUnits.map((u, i) => (
                                <SelectItem key={i} value={u}>{u}</SelectItem>
                            ))}
                        </SelectContent>
                    </Select>
                    {availableUnits.length === 0 && filterSpk !== "all" && (
                        <p className="text-[10px] text-orange-500">Tidak ada unit terdaftar di lokasi ini.</p>
                    )}
                </div>
            </div>
        )}

        <DialogFooter>
            <Button variant="ghost" onClick={() => setOpen(false)}>Batal</Button>
            <Button onClick={handleExport} disabled={isExporting || isLoadingInit} className="bg-green-600 hover:bg-green-700">
                {isExporting ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Download className="mr-2 h-4 w-4" />}
                Download Excel
            </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}