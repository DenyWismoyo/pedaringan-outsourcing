"use client";

import { useState } from "react";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { FileText, Banknote, Image as ImageIcon, FileSpreadsheet, Settings2, Stethoscope } from "lucide-react";
import { ESPJExportDialog, ReportType, ExportConfig } from "./espj-export-dialog";

interface Props {
  activeMonth: number; // Dari Filter
  activeYear: number;  // Dari Filter
  onExportProcess: (config: ExportConfig) => void; // Fungsi utama pemroses data
}

export function ESPJPrintManager({ activeMonth, activeYear, onExportProcess }: Props) {
  const [dialogOpen, setDialogOpen] = useState(false);
  const [selectedType, setSelectedType] = useState<ReportType | null>(null);

  // Handler saat user klik salah satu tombol di kartu
  const handleOpenDialog = (type: ReportType) => {
    setSelectedType(type);
    setDialogOpen(true);
  };

  return (
    <>
      <div className="grid grid-cols-1 md:grid-cols-3 lg:grid-cols-5 gap-6">
          
          {/* 1. REKAP GAJI */}
          <Card className="hover:border-blue-400 transition-all hover:shadow-md group cursor-pointer relative overflow-hidden" onClick={() => handleOpenDialog('payroll')}>
              <div className="absolute top-0 right-0 p-3 opacity-0 group-hover:opacity-100 transition-opacity">
                 <Settings2 className="h-4 w-4 text-slate-400" />
              </div>
              <CardContent className="p-6 flex flex-col items-center text-center gap-4">
                  <div className="p-4 bg-blue-100 text-blue-600 rounded-full group-hover:bg-blue-600 group-hover:text-white transition-colors">
                      <Banknote className="h-8 w-8" />
                  </div>
                  <div className="flex-1">
                      <h3 className="font-bold text-sm lg:text-base">Rekap Gaji</h3>
                      <p className="text-xs text-slate-500 line-clamp-2 mt-1">Penerimaan & potongan honorarium.</p>
                  </div>
                  <Button variant="outline" size="sm" className="w-full mt-2 group-hover:bg-blue-50 text-blue-700 border-blue-200">
                      Export Data
                  </Button>
              </CardContent>
          </Card>

          {/* 2. REKAP PRESENSI */}
          <Card className="hover:border-indigo-400 transition-all hover:shadow-md group cursor-pointer relative overflow-hidden" onClick={() => handleOpenDialog('attendance')}>
              <CardContent className="p-6 flex flex-col items-center text-center gap-4">
                  <div className="p-4 bg-indigo-100 text-indigo-600 rounded-full group-hover:bg-indigo-600 group-hover:text-white transition-colors">
                      <FileText className="h-8 w-8" />
                  </div>
                  <div className="flex-1">
                      <h3 className="font-bold text-sm lg:text-base">Rekap Presensi</h3>
                      <p className="text-xs text-slate-500 line-clamp-2 mt-1">Matriks kehadiran bulanan (H/S/I/A).</p>
                  </div>
                  <Button variant="outline" size="sm" className="w-full mt-2 group-hover:bg-indigo-50 text-indigo-700 border-indigo-200">
                      Export Data
                  </Button>
              </CardContent>
          </Card>

          {/* 3. LAPORAN IZIN (BARU) */}
          <Card className="hover:border-red-400 transition-all hover:shadow-md group cursor-pointer relative overflow-hidden" onClick={() => handleOpenDialog('leave_report')}>
              <CardContent className="p-6 flex flex-col items-center text-center gap-4">
                  <div className="p-4 bg-red-100 text-red-600 rounded-full group-hover:bg-red-600 group-hover:text-white transition-colors">
                      <Stethoscope className="h-8 w-8" />
                  </div>
                  <div className="flex-1">
                      <h3 className="font-bold text-sm lg:text-base">Laporan Izin</h3>
                      <p className="text-xs text-slate-500 line-clamp-2 mt-1">Rekap sakit/izin + lampiran surat.</p>
                  </div>
                  <Button variant="outline" size="sm" className="w-full mt-2 group-hover:bg-red-50 text-red-700 border-red-200">
                      Export PDF
                  </Button>
              </CardContent>
          </Card>

          {/* 4. LAPORAN AKTIVITAS */}
          <Card className="hover:border-emerald-400 transition-all hover:shadow-md group cursor-pointer relative overflow-hidden" onClick={() => handleOpenDialog('activity')}>
              <CardContent className="p-6 flex flex-col items-center text-center gap-4">
                  <div className="p-4 bg-emerald-100 text-emerald-600 rounded-full group-hover:bg-emerald-600 group-hover:text-white transition-colors">
                      <FileSpreadsheet className="h-8 w-8" />
                  </div>
                  <div className="flex-1">
                      <h3 className="font-bold text-sm lg:text-base">Jurnal Aktivitas</h3>
                      <p className="text-xs text-slate-500 line-clamp-2 mt-1">Log harian kegiatan lapangan.</p>
                  </div>
                  <Button variant="outline" size="sm" className="w-full mt-2 group-hover:bg-emerald-50 text-emerald-700 border-emerald-200">
                      Export Data
                  </Button>
              </CardContent>
          </Card>

          {/* 5. DOKUMENTASI */}
          <Card className="hover:border-orange-400 transition-all hover:shadow-md group cursor-pointer relative overflow-hidden" onClick={() => handleOpenDialog('documentation')}>
              <CardContent className="p-6 flex flex-col items-center text-center gap-4">
                  <div className="p-4 bg-orange-100 text-orange-600 rounded-full group-hover:bg-orange-600 group-hover:text-white transition-colors">
                      <ImageIcon className="h-8 w-8" />
                  </div>
                  <div className="flex-1">
                      <h3 className="font-bold text-sm lg:text-base">Dokumentasi</h3>
                      <p className="text-xs text-slate-500 line-clamp-2 mt-1">Grid foto visual kegiatan.</p>
                  </div>
                  <Button variant="outline" size="sm" className="w-full mt-2 group-hover:bg-orange-50 text-orange-700 border-orange-200">
                      Export Data
                  </Button>
              </CardContent>
          </Card>

      </div>

      {/* DIALOG TERPUSAT */}
      <ESPJExportDialog 
        open={dialogOpen} 
        onOpenChange={setDialogOpen}
        reportType={selectedType}
        activeMonth={activeMonth}
        activeYear={activeYear}
        onExport={onExportProcess}
      />
    </>
  );
}