"use client";

import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { FileText, Banknote, Image as ImageIcon, FileSpreadsheet } from "lucide-react";

// Definisi Tipe Laporan & Format
export type ReportType = 'payroll' | 'attendance' | 'activity' | 'documentation';
export type ReportFormat = 'pdf' | 'excel';

interface Props {
  onPrint: (type: ReportType, format: ReportFormat) => void;
}

export function ESPJPrint({ onPrint }: Props) {
  return (
    <div className="grid grid-cols-1 md:grid-cols-4 gap-6">
        
        {/* 1. REKAP GAJI (Payroll) - Dual Button */}
        <Card className="hover:border-blue-400 transition-colors group">
            <CardContent className="p-6 flex flex-col items-center text-center gap-4">
                <div className="p-4 bg-blue-100 text-blue-600 rounded-full group-hover:bg-blue-600 group-hover:text-white transition-colors">
                    <Banknote className="h-8 w-8" />
                </div>
                <div className="flex-1">
                    <h3 className="font-bold text-lg">Rekap Gaji</h3>
                    <p className="text-sm text-slate-500">Daftar penerimaan honorarium & potongan.</p>
                </div>
                <div className="flex gap-2 w-full mt-2">
                    <Button variant="outline" size="sm" className="flex-1 border-red-200 text-red-700 hover:bg-red-50" onClick={() => onPrint('payroll', 'pdf')}>
                        <FileText className="mr-2 h-3 w-3" /> PDF
                    </Button>
                    <Button variant="outline" size="sm" className="flex-1 border-green-200 text-green-700 hover:bg-green-50" onClick={() => onPrint('payroll', 'excel')}>
                        <FileSpreadsheet className="mr-2 h-3 w-3" /> Excel
                    </Button>
                </div>
            </CardContent>
        </Card>

        {/* 2. REKAP PRESENSI (Attendance) - Dual Button */}
        <Card className="hover:border-indigo-400 transition-colors group">
            <CardContent className="p-6 flex flex-col items-center text-center gap-4">
                <div className="p-4 bg-indigo-100 text-indigo-600 rounded-full group-hover:bg-indigo-600 group-hover:text-white transition-colors">
                    <FileText className="h-8 w-8" />
                </div>
                <div className="flex-1">
                    <h3 className="font-bold text-lg">Rekap Presensi</h3>
                    <p className="text-sm text-slate-500">Matriks kehadiran personil (H/S/I/A).</p>
                </div>
                <div className="flex gap-2 w-full mt-2">
                    <Button variant="outline" size="sm" className="flex-1 border-red-200 text-red-700 hover:bg-red-50" onClick={() => onPrint('attendance', 'pdf')}>
                        <FileText className="mr-2 h-3 w-3" /> PDF
                    </Button>
                    <Button variant="outline" size="sm" className="flex-1 border-green-200 text-green-700 hover:bg-green-50" onClick={() => onPrint('attendance', 'excel')}>
                        <FileSpreadsheet className="mr-2 h-3 w-3" /> Excel
                    </Button>
                </div>
            </CardContent>
        </Card>

        {/* 3. LAPORAN AKTIVITAS (Activity) - Dual Button */}
        <Card className="hover:border-emerald-400 transition-colors group">
            <CardContent className="p-6 flex flex-col items-center text-center gap-4">
                <div className="p-4 bg-emerald-100 text-emerald-600 rounded-full group-hover:bg-emerald-600 group-hover:text-white transition-colors">
                    <FileSpreadsheet className="h-8 w-8" />
                </div>
                <div className="flex-1">
                    <h3 className="font-bold text-lg">Laporan Harian</h3>
                    <p className="text-sm text-slate-500">Log aktivitas & detail jam kerja.</p>
                </div>
                <div className="flex gap-2 w-full mt-2">
                    <Button variant="outline" size="sm" className="flex-1 border-red-200 text-red-700 hover:bg-red-50" onClick={() => onPrint('activity', 'pdf')}>
                        <FileText className="mr-2 h-3 w-3" /> PDF
                    </Button>
                    <Button variant="outline" size="sm" className="flex-1 border-green-200 text-green-700 hover:bg-green-50" onClick={() => onPrint('activity', 'excel')}>
                        <FileSpreadsheet className="mr-2 h-3 w-3" /> Excel
                    </Button>
                </div>
            </CardContent>
        </Card>

        {/* 4. DOKUMENTASI (Documentation - PDF Only) */}
        <Card className="hover:border-orange-400 transition-colors group">
            <CardContent className="p-6 flex flex-col items-center text-center gap-4">
                <div className="p-4 bg-orange-100 text-orange-600 rounded-full group-hover:bg-orange-600 group-hover:text-white transition-colors">
                    <ImageIcon className="h-8 w-8" />
                </div>
                <div className="flex-1">
                    <h3 className="font-bold text-lg">Dokumentasi</h3>
                    <p className="text-sm text-slate-500">Lampiran foto kegiatan visual.</p>
                </div>
                <div className="w-full mt-2">
                    <Button variant="outline" size="sm" className="w-full" onClick={() => onPrint('documentation', 'pdf')}>
                        Download PDF
                    </Button>
                </div>
            </CardContent>
        </Card>

    </div>
  );
}