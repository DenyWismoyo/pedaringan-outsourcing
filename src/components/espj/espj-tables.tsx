"use client";

import { useState } from "react";
import { useQueryParams } from "@/hooks/use-query-params"; 
import { PaginationControls } from "@/components/ui/pagination-controls"; 
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { Banknote, CalendarDays, Search, Settings2, Lock, Eye, FileSpreadsheet, Building2, User } from "lucide-react";
import { getDate } from "date-fns";
import { PayrollRow } from "@/types/payroll";

interface Props {
  data: PayrollRow[];
  daysInMonth: Date[];
  onAdjustClick: (worker: PayrollRow) => void;
  isFinalized: boolean; 
}

export function ESPJTables({ data, daysInMonth, onAdjustClick, isFinalized }: Props) {
  const { page, get, setFilter, setQuery } = useQueryParams();
  const searchTerm = get("q") || "";
  const activeTab = get("view") || "payroll"; 

  // State untuk Modal Detail
  const [detailOpen, setDetailOpen] = useState(false);
  const [detailData, setDetailData] = useState<PayrollRow | null>(null);

  const itemsPerPage = 10;
  const filteredData = data.filter(row => 
    row.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
    row.unit.toLowerCase().includes(searchTerm.toLowerCase())
  );
  const totalPages = Math.ceil(filteredData.length / itemsPerPage);
  const startIndex = (page - 1) * itemsPerPage;
  const currentData = filteredData.slice(startIndex, startIndex + itemsPerPage);

  const handleViewDetail = (row: PayrollRow) => {
      setDetailData(row);
      setDetailOpen(true);
  };

  // Helper kalkulasi tanggungan perusahaan (seperti di Excel Template)
  const gapok = detailData?.salarySource || 0;
  const jkk = Math.round(gapok * 0.0024);
  const jkm = Math.round(gapok * 0.0030);
  const bpjsKes4 = Math.round(gapok * 0.04);
  const totalDibayarkanBPJS = (detailData?.bpjsKes || 0) + (detailData?.bpjsTk || 0) + jkk + jkm + bpjsKes4;

  return (
    <div className="space-y-4">
        <Tabs value={activeTab} onValueChange={(val) => setQuery("view", val)} className="w-full">
            <div className="flex flex-col md:flex-row justify-between items-stretch md:items-center mb-4 gap-4">
                 <TabsList className="admin-tabs-scrollable">
                    <TabsTrigger value="payroll" className="admin-tab-trigger"><Banknote className="mr-2 h-4 w-4" /> Daftar Honor & THP</TabsTrigger>
                    <TabsTrigger value="attendance" className="admin-tab-trigger"><CalendarDays className="mr-2 h-4 w-4" /> Rekap Absensi</TabsTrigger>
                </TabsList>
                <div className="relative w-full md:w-80">
                    <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
                    <Input placeholder="Cari nama personil..." className="admin-search-box pl-9.5 text-xs sm:text-sm font-medium" value={searchTerm} onChange={(e) => setFilter("q", e.target.value)} />
                </div>
            </div>

            {/* TAB 1: DAFTAR HONOR & THP */}
            <TabsContent value="payroll" className="mt-0">
                <div className="admin-table-container admin-table-zebra">
                    <Table className="min-w-[1200px]">
                        <TableHeader>
                            <TableRow className="bg-slate-50/80">
                                <TableHead className="w-[50px] text-center font-bold text-slate-700 py-3.5 px-3">No</TableHead>
                                <TableHead className="font-bold text-slate-800 sticky left-0 z-20 bg-slate-50 min-w-[220px] py-3.5 px-4 border-r border-slate-200">Nama Personil</TableHead>
                                
                                <TableHead className="text-center w-[75px] font-bold text-slate-700 py-3.5 px-2">Hadir</TableHead>
                                <TableHead className="text-center w-[75px] text-rose-600 font-bold py-3.5 px-2">Sakit</TableHead>
                                <TableHead className="text-center w-[75px] text-blue-600 font-bold py-3.5 px-2">Izin</TableHead>
                                
                                <TableHead className="text-right font-bold text-slate-700 py-3.5 px-3">Gaji Pokok</TableHead>
                                <TableHead className="text-right text-amber-600 font-bold py-3.5 px-3">Pot. BPJS</TableHead>
                                <TableHead className="text-right text-rose-600 font-bold py-3.5 px-3">Total Potongan</TableHead>
                                <TableHead className="text-right font-bold bg-indigo-50/70 text-indigo-950 py-3.5 px-4">Take Home Pay</TableHead>
                                
                                <TableHead className="w-[90px] text-center font-bold text-slate-700 py-3.5 px-3">Aksi</TableHead>
                            </TableRow>
                        </TableHeader>
                        <TableBody>
                            {currentData.length === 0 ? (
                                <TableRow><TableCell colSpan={10} className="text-center h-28 text-slate-400 font-medium">Data tidak ditemukan.</TableCell></TableRow>
                            ) : (
                                currentData.map((row: any, i) => (
                                    <TableRow key={row.id} className="hover:bg-slate-50/80 transition-colors">
                                        <TableCell className="text-center text-xs text-slate-500 font-mono py-3.5 px-3">{startIndex + i + 1}</TableCell>
                                        <TableCell className="sticky left-0 z-10 bg-white py-3.5 px-4 border-r border-slate-200">
                                            <p className="font-bold text-slate-800 flex items-center gap-1.5 text-sm">
                                                {row.name}
                                                {isFinalized && <Lock className="h-3 w-3 text-slate-400" />}
                                            </p>
                                            <p className="text-[11px] text-slate-500 font-medium mt-0.5">{row.position} • {row.unit}</p>
                                        </TableCell>
                                        
                                        <TableCell className="text-center font-bold text-slate-800 py-3.5 px-2">{row.totalHadir}</TableCell>
                                        <TableCell className="text-center font-semibold text-rose-600 bg-rose-50/40 py-3.5 px-2">{row.totalSakit || 0}</TableCell>
                                        <TableCell className="text-center font-semibold text-blue-600 bg-blue-50/40 py-3.5 px-2">{row.totalIzin || 0}</TableCell>

                                        <TableCell className="text-right text-xs font-mono font-medium text-slate-700 py-3.5 px-3">Rp {row.salarySource.toLocaleString("id-ID")}</TableCell>
                                        
                                        <TableCell className="text-right text-xs font-mono text-amber-600 font-semibold py-3.5 px-3">
                                            - Rp {(row.bpjsKes + row.bpjsTk).toLocaleString("id-ID")}
                                        </TableCell>
                                        
                                        <TableCell className="text-right text-xs font-mono text-rose-600 font-semibold py-3.5 px-3">
                                            - Rp {(row.totalPotonganVariabel + row.bpjsKes + row.bpjsTk).toLocaleString("id-ID")}
                                            <div className="text-[10px] text-slate-400 font-sans mt-0.5">Semua Potongan</div>
                                        </TableCell>
                                        
                                        <TableCell className="text-right font-bold text-indigo-700 bg-indigo-50/40 text-base tabular-nums py-3.5 px-4">
                                            Rp {row.netSalary.toLocaleString("id-ID")}
                                        </TableCell>
                                        
                                        <TableCell className="text-center py-3.5 px-3">
                                            <div className="flex items-center justify-center gap-1.5">
                                                <button onClick={() => handleViewDetail(row)} className="p-1.5 bg-indigo-50 hover:bg-indigo-100 text-indigo-600 rounded-lg transition-colors shadow-xs border border-indigo-100" title="Lihat Detail">
                                                    <Eye className="h-4 w-4" />
                                                </button>
                                                {!isFinalized && (
                                                    <button onClick={() => onAdjustClick(row)} className="p-1.5 bg-slate-100 hover:bg-slate-200 text-slate-600 rounded-lg transition-colors shadow-xs border border-slate-200" title="Penyesuaian">
                                                        <Settings2 className="h-4 w-4" />
                                                    </button>
                                                )}
                                            </div>
                                        </TableCell>
                                    </TableRow>
                                ))
                            )}
                        </TableBody>
                    </Table>
                </div>
            </TabsContent>

            {/* TAB 2: REKAP ABSENSI HARIAN */}
            <TabsContent value="attendance" className="mt-0">
                <div className="admin-table-container admin-table-zebra">
                    <Table className="min-w-[1000px]">
                        <TableHeader>
                            <TableRow className="bg-slate-50/80">
                                <TableHead className="w-[220px] font-bold text-slate-800 sticky left-0 z-20 bg-slate-50 py-3.5 px-4 border-r border-slate-200">Nama Personil</TableHead>
                                {daysInMonth.map(d => (
                                    <TableHead key={d.toString()} className="text-center w-8 p-0 text-[10px] font-bold text-slate-600 border-r border-slate-100 last:border-r-0">
                                        {getDate(d)}
                                    </TableHead>
                                ))}
                                <TableHead className="text-center font-bold bg-slate-100/70 text-slate-800 py-3.5 px-3">Total</TableHead>
                            </TableRow>
                        </TableHeader>
                        <TableBody>
                            {currentData.length === 0 ? (
                                <TableRow>
                                    <TableCell colSpan={daysInMonth.length + 2} className="text-center h-28 text-slate-400 font-medium">
                                        Data tidak ditemukan.
                                    </TableCell>
                                </TableRow>
                            ) : (
                                currentData.map((row: any) => (
                                    <TableRow key={row.id} className="hover:bg-slate-50/70 transition-colors">
                                        <TableCell className="font-semibold text-xs text-slate-800 sticky left-0 z-10 bg-white py-3 px-4 border-r border-slate-200">
                                            {row.name}
                                        </TableCell>
                                        {daysInMonth.map(d => (
                                            <TableCell key={d.toString()} className="text-center p-0 border-r border-slate-100 last:border-r-0">
                                                {row.attendance[getDate(d)] ? 
                                                    <div className={`w-full h-full font-bold text-xs py-2 ${
                                                        row.attendance[getDate(d)] === 'H' ? 'bg-emerald-100/80 text-emerald-800' :
                                                        row.attendance[getDate(d)] === 'S' ? 'bg-rose-100/80 text-rose-800' :
                                                        row.attendance[getDate(d)] === 'I' ? 'bg-blue-100/80 text-blue-800' : 
                                                        'text-slate-400'
                                                    }`}>
                                                        {row.attendance[getDate(d)]}
                                                    </div> 
                                                    : <span className="text-slate-200 text-[10px]">-</span>
                                                }
                                            </TableCell>
                                        ))}
                                        <TableCell className="text-center font-bold bg-slate-50/80 text-slate-800 py-3 px-3">
                                            {row.totalHadir}
                                        </TableCell>
                                    </TableRow>
                                ))
                            )}
                        </TableBody>
                    </Table>
                </div>
            </TabsContent>
        </Tabs>
        <div className="mt-4 admin-card p-3">
            <PaginationControls totalPages={totalPages} totalData={filteredData.length} />
        </div>

        {/* MODAL DETAIL PERHITUNGAN EXCEL */}
        <Dialog open={detailOpen} onOpenChange={setDetailOpen}>
            <DialogContent className="sm:max-w-[600px] bg-slate-50">
                <DialogHeader>
                    <DialogTitle className="flex items-center gap-2">
                        <FileSpreadsheet className="h-5 w-5 text-green-600" /> Detail Rincian Gaji
                    </DialogTitle>
                    <DialogDescription>
                        Rincian perhitungan sesuai dengan skema data import Excel.
                    </DialogDescription>
                </DialogHeader>

                {detailData && (
                    <div className="space-y-4 text-sm mt-2">
                        {/* 1. Info Profil */}
                        <div className="bg-white p-4 rounded-xl border border-slate-200/90 shadow-xs flex items-start gap-3">
                            <div className="p-3 bg-blue-50 text-blue-600 rounded-xl">
                                <User className="h-5 w-5" />
                            </div>
                            <div>
                                <h4 className="font-bold text-base text-slate-800">{detailData.name}</h4>
                                <p className="text-slate-500 text-xs mt-0.5">NIK: {detailData.nik || "-"}</p>
                                <p className="text-slate-500 text-xs">Posisi: {detailData.position} | Unit: {detailData.unit}</p>
                            </div>
                        </div>

                        {/* 2. Grid Kalkulasi */}
                        <div className="grid grid-cols-2 gap-4">
                            {/* PENDAPATAN & POTONGAN */}
                            <div className="bg-white p-4 rounded-xl border border-slate-200/90 shadow-xs space-y-3">
                                <h5 className="font-bold border-b border-slate-200 pb-2 text-slate-700">Rincian Pekerja</h5>
                                
                                <div className="flex justify-between items-center text-xs">
                                    <span className="text-slate-500">Gaji Pokok</span>
                                    <span className="font-medium">Rp {detailData.salarySource.toLocaleString('id-ID')}</span>
                                </div>
                                <div className="flex justify-between items-center text-xs">
                                    <span className="text-slate-500">Insentif</span>
                                    <span className="font-medium text-green-600">+ Rp {detailData.insentif?.toLocaleString('id-ID') || 0}</span>
                                </div>
                                
                                <div className="pt-2 border-t border-dashed border-slate-200 space-y-2">
                                    <div className="flex justify-between items-center text-xs">
                                        <span className="text-slate-500">BPJS Kesehatan (1%)</span>
                                        <span className="font-medium text-red-600">- Rp {detailData.bpjsKes.toLocaleString('id-ID')}</span>
                                    </div>
                                    <div className="flex justify-between items-center text-xs">
                                        <span className="text-slate-500">JHT / BPJS TK</span>
                                        <span className="font-medium text-red-600">- Rp {detailData.bpjsTk.toLocaleString('id-ID')}</span>
                                    </div>
                                    <div className="flex justify-between items-center text-xs">
                                        <span className="text-slate-500">Angsuran Kokarda</span>
                                        <span className="font-medium text-red-600">- Rp {(detailData.adjustments.angsuran || 0).toLocaleString('id-ID')}</span>
                                    </div>
                                </div>
                            </div>

                            {/* TANGGUNGAN PERUSAHAAN */}
                            <div className="bg-slate-50/70 p-4 rounded-xl border border-slate-200/90 shadow-xs space-y-3">
                                <h5 className="font-bold border-b border-slate-200 pb-2 text-slate-700 flex items-center gap-1.5">
                                    <Building2 className="h-4 w-4 text-slate-600" /> Beban Perusahaan
                                </h5>
                                
                                <div className="flex justify-between items-center text-xs">
                                    <span className="text-slate-500">JKK (0.24%)</span>
                                    <span className="font-medium text-slate-700">Rp {jkk.toLocaleString('id-ID')}</span>
                                </div>
                                <div className="flex justify-between items-center text-xs">
                                    <span className="text-slate-500">JKM (0.30%)</span>
                                    <span className="font-medium text-slate-700">Rp {jkm.toLocaleString('id-ID')}</span>
                                </div>
                                <div className="flex justify-between items-center text-xs">
                                    <span className="text-slate-500">BPJS Kes (4%)</span>
                                    <span className="font-medium text-slate-700">Rp {bpjsKes4.toLocaleString('id-ID')}</span>
                                </div>
                                <div className="pt-2 border-t border-slate-200">
                                    <div className="flex justify-between items-center text-xs font-bold text-slate-700">
                                        <span>Total Disetor BPJS</span>
                                        <span>Rp {totalDibayarkanBPJS.toLocaleString('id-ID')}</span>
                                    </div>
                                    <p className="text-[9px] text-slate-400 mt-1 leading-tight">*Total setoran ke BPJS mencakup potongan pekerja dan tanggungan perusahaan.</p>
                                </div>
                            </div>
                        </div>

                        {/* 3. TAKE HOME PAY */}
                        <div className="bg-slate-800 text-white p-4 rounded-lg flex justify-between items-center shadow-md">
                            <div>
                                <p className="text-xs text-slate-300">Total Diterima Pekerja</p>
                                <p className="text-sm font-semibold uppercase">Take Home Pay</p>
                            </div>
                            <span className="text-2xl font-bold text-green-400">Rp {detailData.netSalary.toLocaleString('id-ID')}</span>
                        </div>
                    </div>
                )}
            </DialogContent>
        </Dialog>

    </div>
  );
}