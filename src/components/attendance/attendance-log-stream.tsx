"use client";

import { useState, useEffect, useMemo, useCallback } from "react";
import { attendanceService } from "@/services/attendanceService";
import { spkService } from "@/services/spkService";
import { AttendanceLog } from "@/types/attendance";
import { SPK } from "@/types/spk";
import { Worker } from "@/types/worker";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Checkbox } from "@/components/ui/checkbox"; // Checkbox Import
import { 
  Search, CheckCircle2, RefreshCw, 
  Loader2, MapPin, Calendar as CalendarIcon, 
  Building2, Pencil, ChevronLeft, ChevronRight,
  Smartphone, QrCode, Globe, AlertCircle, User, Eye,
  CheckSquare, XSquare,
  Filter, ExternalLink
} from "lucide-react";
import { format } from "date-fns";
import { id as idLocale } from "date-fns/locale";
import { toast } from "sonner";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { AttendanceRevisionDialog } from "@/components/attendance/attendance-revision-dialog";
import { QueryDocumentSnapshot } from "firebase/firestore";
// IMPORT KOMPONEN OPTIMASI
import { AttendanceImage } from "@/components/ui/attendance-image";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog"; 

interface Props {
  spkList: SPK[];
}

export function AttendanceLogStream({ spkList }: Props) {
  const [logs, setLogs] = useState<AttendanceLog[]>([]);
  const [loading, setLoading] = useState(false);
  
  // Filter State
  const [startDate, setStartDate] = useState<string>(format(new Date(), "yyyy-MM-dd"));
  const [endDate, setEndDate] = useState<string>(format(new Date(), "yyyy-MM-dd"));
  const [spkFilter, setSpkFilter] = useState<string>(""); 
  const [unitFilter, setUnitFilter] = useState<string>("all"); 
  const [searchTerm, setSearchTerm] = useState("");

  const [workersMap, setWorkersMap] = useState<Record<string, Worker>>({});
  const [loadingWorkers, setLoadingWorkers] = useState(false);

  // Pagination State
  const ITEMS_PER_PAGE = 20;
  const [lastDoc, setLastDoc] = useState<QueryDocumentSnapshot | null>(null);
  const [hasMore, setHasMore] = useState(false);
  const [pageHistory, setPageHistory] = useState<(QueryDocumentSnapshot | null)[]>([]); 
  const [currentPage, setCurrentPage] = useState(1);

  // --- PREFETCHING STATE (NEW) ---
  const [prefetchedLogs, setPrefetchedLogs] = useState<{data: AttendanceLog[], lastDoc: QueryDocumentSnapshot | null, hasMore: boolean} | null>(null);

  // --- BATCH SELECTION STATE (NEW) ---
  const [selectedLogIds, setSelectedLogIds] = useState<Set<string>>(new Set());
  const [isBatchProcessing, setIsBatchProcessing] = useState(false);

  // Dialog State
  const [selectedLog, setSelectedLog] = useState<AttendanceLog | null>(null);
  const [isDetailOpen, setIsDetailOpen] = useState(false);
  const [isRevisionOpen, setIsRevisionOpen] = useState(false);
  const [revisionMode, setRevisionMode] = useState<"create" | "edit">("create");
  const [logToRevise, setLogToRevise] = useState<AttendanceLog | null>(null);

  useEffect(() => {
     if (spkFilter && spkFilter !== 'all') {
         const loadWorkers = async () => {
             setLoadingWorkers(true);
             try {
                 const workers = await spkService.getWorkersBySPK(spkFilter);
                 const wMap: Record<string, Worker> = {};
                 workers.forEach(w => wMap[w.id] = w);
                 setWorkersMap(wMap);
             } catch(e) { console.error(e); }
             finally { setLoadingWorkers(false); }
         };
         loadWorkers();
     } else {
         setWorkersMap({});
         setUnitFilter("all"); 
     }
  }, [spkFilter]);

  const fetchData = useCallback(async (targetCursor: QueryDocumentSnapshot | null = null, resetPage: boolean = false) => {
    if (!spkFilter || spkFilter === "all") {
        setLogs([]); setHasMore(false); return;
    }
    setLoading(true);
    setPrefetchedLogs(null); // Clear prefetch
    setSelectedLogIds(new Set()); // Reset selection

    try {
      const logsFilters = {
        startDate: startDate ? new Date(startDate) : undefined,
        endDate: endDate ? new Date(endDate) : undefined,
        spkId: spkFilter,
        unit: unitFilter, 
        limitCount: ITEMS_PER_PAGE,
        lastDoc: targetCursor
      };
      const result = await attendanceService.getLogs(logsFilters);
      setLogs(result.data);
      setLastDoc(result.lastDoc);
      setHasMore(result.hasMore);
      if (resetPage) { setPageHistory([]); setCurrentPage(1); }
    } catch (error) { toast.error("Gagal mengambil data presensi"); } 
    finally { setLoading(false); }
  }, [spkFilter, unitFilter, startDate, endDate]);

  useEffect(() => { fetchData(null, true); }, [fetchData]);

  // --- SMART PREFETCHING HANDLER ---
  const prefetchNextPage = async () => {
    if (!hasMore || !lastDoc || prefetchedLogs) return; // Prevent double prefetch
    
    try {
       const logsFilters = {
        startDate: startDate ? new Date(startDate) : undefined,
        endDate: endDate ? new Date(endDate) : undefined,
        spkId: spkFilter,
        unit: unitFilter, 
        limitCount: ITEMS_PER_PAGE,
        lastDoc: lastDoc
      };
      const result = await attendanceService.getLogs(logsFilters);
      setPrefetchedLogs(result);
    } catch (e) { /* silent fail */ }
  };

  const handleNextPage = () => {
      // Jika data prefetch sudah ada, pakai langsung!
      if (prefetchedLogs) {
          setPageHistory(prev => [...prev, lastDoc]); 
          setCurrentPage(prev => prev + 1);
          setLogs(prefetchedLogs.data);
          setLastDoc(prefetchedLogs.lastDoc);
          setHasMore(prefetchedLogs.hasMore);
          setPrefetchedLogs(null); // Clear cache
          setSelectedLogIds(new Set()); // Clear selection
      } else if (hasMore && lastDoc) {
          // Fallback fetch normal
          setPageHistory(prev => [...prev, lastDoc]); 
          setCurrentPage(prev => prev + 1);
          fetchData(lastDoc, false); 
      }
  };

  const handlePrevPage = () => {
      if (currentPage > 1) {
          const newHistory = [...pageHistory];
          newHistory.pop(); 
          const cursorForPrevPage = newHistory.length > 0 ? newHistory[newHistory.length - 1] : null; 
          setPageHistory(newHistory);
          setCurrentPage(prev => prev - 1);
          fetchData(cursorForPrevPage || null, false);
      }
  };

  // --- BATCH SELECTION HANDLERS ---
  const handleSelectAll = (checked: boolean) => {
      if (checked) {
          const allIds = new Set(filteredLogs.map(l => l.id));
          setSelectedLogIds(allIds);
      } else {
          setSelectedLogIds(new Set());
      }
  };

  const handleSelectOne = (id: string, checked: boolean) => {
      const newSet = new Set(selectedLogIds);
      if (checked) newSet.add(id);
      else newSet.delete(id);
      setSelectedLogIds(newSet);
  };

  const handleBatchValidate = async (isValid: boolean) => {
      if (selectedLogIds.size === 0) return;
      
      const confirmMsg = isValid ? 
        `Validasi masal ${selectedLogIds.size} data kehadiran?` : 
        `Batalkan validasi ${selectedLogIds.size} data?`;
      
      if (!confirm(confirmMsg)) return;

      setIsBatchProcessing(true);
      try {
          const idsToProcess = Array.from(selectedLogIds);
          await attendanceService.batchValidate(idsToProcess, isValid);
          
          // Optimistic UI Update
          setLogs(prev => prev.map(log => {
              if (selectedLogIds.has(log.id)) {
                  return { ...log, isValid: isValid };
              }
              return log;
          }));
          
          toast.success("Aksi masal berhasil disimpan");
          setSelectedLogIds(new Set()); // Clear selection
      } catch (e) {
          toast.error("Gagal melakukan aksi masal");
      } finally {
          setIsBatchProcessing(false);
      }
  };

  const uniqueUnits = useMemo(() => {
    const units = new Set<string>();
    Object.values(workersMap).forEach(w => { if (w.unit) units.add(w.unit); });
    return Array.from(units).sort();
  }, [workersMap]);

  const renderValidationMethod = (method?: string) => {
    if (!method || method === 'MANUAL') return null;
    const badges = {
        'QR_SCAN': { color: 'bg-indigo-50 text-indigo-700 border-indigo-200', icon: QrCode, label: 'QR Scan' },
        'GPS_VALID': { color: 'bg-green-50 text-green-700 border-green-200', icon: Globe, label: 'GPS Valid' },
        'GPS_TOLERANT': { color: 'bg-emerald-50 text-emerald-700 border-emerald-200', icon: Globe, label: 'GPS Toleran' },
        'GPS_FAR_BYPASS': { color: 'bg-amber-100 text-amber-800 border-amber-300 font-semibold', icon: AlertCircle, label: 'GPS Jauh' },
        'GPS_ERROR_BYPASS': { color: 'bg-rose-100 text-rose-800 border-rose-300 font-semibold', icon: Smartphone, label: 'No GPS' },
    };
    const cfg = badges[method as keyof typeof badges];
    if (!cfg) return null;
    const Icon = cfg.icon;
    return <Badge variant="outline" className={`text-[10px] ${cfg.color}`}><Icon className="h-3 w-3 mr-1"/> {cfg.label}</Badge>;
  };

  const filteredLogs = logs.filter(log => log.workerName.toLowerCase().includes(searchTerm.toLowerCase()));
  const openDetail = (log: AttendanceLog) => { setSelectedLog(log); setIsDetailOpen(true); };
  const openEditRevision = (log: AttendanceLog, e: React.MouseEvent) => { e.stopPropagation(); setRevisionMode("edit"); setLogToRevise(log); setIsRevisionOpen(true); };

  return (
    <div className="space-y-4 relative pb-20">
      {/* FILTER BAR */}
      <div className="admin-filter-bar">
          <div className="flex flex-wrap gap-2.5 items-center">
              <div className="flex items-center gap-2 bg-slate-50 dark:bg-slate-800 p-1.5 rounded-xl border border-slate-200 dark:border-slate-700 shadow-sm w-full sm:w-auto justify-between sm:justify-start">
                  <span className="text-slate-400 px-2 border-r"><CalendarIcon className="h-4 w-4" /></span>
                  <input type="date" className="bg-transparent text-xs outline-none w-24 text-slate-700 dark:text-slate-200 font-medium" value={startDate} onChange={(e) => setStartDate(e.target.value)} />
                  <span className="text-slate-300">-</span>
                  <input type="date" className="bg-transparent text-xs outline-none w-24 text-slate-700 dark:text-slate-200 font-medium" value={endDate} onChange={(e) => setEndDate(e.target.value)} />
              </div>
              <Select value={spkFilter} onValueChange={(val) => { setSpkFilter(val); }}>
                  <SelectTrigger className="w-full sm:w-[220px] h-[40px] bg-slate-50 dark:bg-slate-800 border-slate-200 rounded-xl text-xs font-medium">
                      <Building2 className="mr-2 h-3.5 w-3.5 text-indigo-600 shrink-0" />
                      <SelectValue placeholder="Pilih Lokasi / SPK..." />
                  </SelectTrigger>
                  <SelectContent>{spkList.map(spk => <SelectItem key={spk.id} value={spk.id}>{spk.dinasName}</SelectItem>)}</SelectContent>
              </Select>
              <Select value={unitFilter} onValueChange={setUnitFilter} disabled={!spkFilter || loadingWorkers}>
                  <SelectTrigger className="w-full sm:w-[150px] h-[40px] bg-slate-50 dark:bg-slate-800 border-slate-200 rounded-xl text-xs">
                      {loadingWorkers ? <Loader2 className="mr-2 h-3.5 w-3.5 animate-spin" /> : <User className="mr-2 h-3.5 w-3.5 text-slate-400 shrink-0" />}
                      <SelectValue placeholder="Semua Unit" />
                  </SelectTrigger>
                  <SelectContent>
                      <SelectItem value="all">Semua Unit</SelectItem>
                      {uniqueUnits.map(unit => (<SelectItem key={unit} value={unit}>{unit}</SelectItem>))}
                  </SelectContent>
              </Select>
              <div className="relative flex-1 min-w-[160px] sm:min-w-[200px] w-full">
                  <Search className="absolute left-3 top-3 h-4 w-4 text-slate-400" />
                  <Input placeholder="Filter nama pekerja..." className="pl-9 bg-slate-50 dark:bg-slate-800 h-[40px] rounded-xl text-xs border-slate-200 w-full" value={searchTerm} onChange={(e) => setSearchTerm(e.target.value)} />
              </div>
              <Button variant="outline" size="icon" className="h-[40px] w-[40px] shrink-0 rounded-xl border-slate-200 hover:bg-slate-100" onClick={() => fetchData(null, true)} title="Refresh Data">
                  <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
              </Button>
          </div>
      </div>

      {/* FLOATING BATCH ACTION BAR */}
      {selectedLogIds.size > 0 && (
        <div className="fixed bottom-6 left-1/2 transform -translate-x-1/2 z-50 bg-slate-950/90 backdrop-blur-md text-white px-4 py-3 rounded-2xl shadow-2xl flex items-center gap-4 animate-in slide-in-from-bottom-10 fade-in duration-300 border border-slate-800 w-[92%] md:w-auto">
            <div className="flex items-center gap-2 border-r border-slate-800 pr-4">
                <span className="bg-indigo-600 text-white text-xs font-bold px-2.5 py-0.5 rounded-full shadow-sm">
                    {selectedLogIds.size}
                </span>
                <span className="text-sm font-semibold">Terpilih</span>
            </div>
            
            <div className="flex items-center gap-2">
                <Button 
                    size="sm" variant="ghost" className="text-emerald-400 hover:text-white hover:bg-emerald-950/40 rounded-xl"
                    onClick={() => handleBatchValidate(true)}
                    disabled={isBatchProcessing}
                >
                    {isBatchProcessing ? <Loader2 className="h-4 w-4 animate-spin" /> : <CheckCircle2 className="h-4 w-4 mr-2" />} 
                    Validasi Semua
                </Button>
                <Button 
                    size="sm" variant="ghost" className="text-rose-400 hover:text-white hover:bg-rose-950/40 rounded-xl"
                    onClick={() => handleBatchValidate(false)}
                    disabled={isBatchProcessing}
                >
                    <XSquare className="h-4 w-4 mr-2" /> 
                    Batalkan Validasi
                </Button>
            </div>
            <button onClick={() => setSelectedLogIds(new Set())} className="ml-auto md:ml-2 text-slate-500 hover:text-white"><XSquare className="h-5 w-5" /></button>
        </div>
      )}

      {/* TABLE CONTENT */}
      <div className="min-h-[400px]">
        {!spkFilter ? (
            <div className="flex flex-col items-center justify-center py-20 bg-slate-50/70 border border-dashed border-slate-200 rounded-2xl">
                <div className="p-4 bg-white rounded-2xl shadow-sm mb-4"><Building2 className="h-10 w-10 text-indigo-500" /></div>
                <h3 className="text-lg font-bold text-slate-700">Pilih Lokasi Terlebih Dahulu</h3>
                <p className="text-xs text-slate-400 mt-1">Pilih SPK proyek untuk memuat log kehadiran personil.</p>
            </div>
        ) : (
            loading ? (
                <div className="flex justify-center py-20"><Loader2 className="animate-spin text-slate-400 h-8 w-8" /></div>
            ) : filteredLogs.length === 0 ? (
                <div className="text-center py-20 text-slate-400 border border-dashed border-slate-200 rounded-2xl bg-white">
                    <Filter className="h-10 w-10 mx-auto mb-2 opacity-20" />
                    <p>Tidak ada data ditemukan.</p>
                </div>
            ) : (
                <div className="admin-table-container admin-table-zebra">
                    <Table>
                        <TableHeader>
                            <TableRow className="bg-slate-50 border-b border-slate-200">
                            {/* CHECKBOX COLUMN HEADER */}
                            <TableHead className="w-[40px]">
                                <Checkbox 
                                    checked={filteredLogs.length > 0 && selectedLogIds.size === filteredLogs.length}
                                    onCheckedChange={handleSelectAll}
                                />
                            </TableHead>
                            <TableHead className="w-[120px]">Waktu</TableHead>
                            <TableHead>Pekerja</TableHead>
                            <TableHead>Lokasi / Metode</TableHead>
                            <TableHead>Status</TableHead>
                            <TableHead><div className="flex items-center gap-1">Bukti <span className="text-[10px] bg-slate-100 px-1.5 py-0.5 rounded border border-slate-200 text-slate-500 font-normal">Click to View</span></div></TableHead>
                            <TableHead className="text-right">Aksi</TableHead>
                            </TableRow>
                        </TableHeader>
                        <TableBody>
                            {filteredLogs.map((log) => {
                                const displayUnit = (log as any).workerUnit || workersMap[log.workerId]?.unit || "Umum";
                                const isSelected = selectedLogIds.has(log.id);

                                return (
                                <TableRow 
                                    key={log.id} 
                                    className={`cursor-pointer transition-colors ${isSelected ? 'bg-indigo-50 hover:bg-indigo-100' : 'hover:bg-slate-50'}`}
                                    onClick={() => openDetail(log)}
                                >
                                    {/* CHECKBOX CELL */}
                                    <TableCell onClick={(e) => e.stopPropagation()}>
                                        <Checkbox 
                                            checked={isSelected}
                                            onCheckedChange={(checked) => handleSelectOne(log.id, checked as boolean)}
                                        />
                                    </TableCell>
                                    <TableCell>
                                        <div className="flex flex-col gap-1">
                                            <span className="font-medium text-slate-700 font-mono text-xs bg-slate-100 px-2 py-1 rounded w-fit">
                                                {log.checkInTime ? format(log.checkInTime as Date, "HH:mm") : "--:--"}
                                            </span>
                                            {log.shift2CheckInTime && (
                                                <span className="text-[10px] font-mono bg-indigo-50 text-indigo-700 border border-indigo-200 px-1.5 py-0.5 rounded w-fit">
                                                    S2: {format(log.shift2CheckInTime as Date, "HH:mm")}
                                                </span>
                                            )}
                                            <span className="text-xs text-slate-500">
                                            {log.date && format(log.date as Date, "dd MMM", { locale: idLocale })}
                                            </span>
                                        </div>
                                    </TableCell>
                                    <TableCell>
                                        <div className="flex items-center gap-3">
                                            <Avatar className="h-8 w-8">
                                                <AvatarFallback className="bg-slate-100 text-slate-600 text-xs font-bold">
                                                    {log.workerName.substring(0,2).toUpperCase()}
                                                </AvatarFallback>
                                            </Avatar>
                                            <div>
                                                <div className="font-medium text-sm text-slate-800 uppercase">{log.workerName}</div>
                                                {log.isManualEntry && <span className="text-[9px] bg-yellow-100 text-yellow-700 px-1.5 py-0.5 rounded font-bold">REVISI MANUAL</span>}
                                                <div className="text-[10px] text-slate-500">{displayUnit}</div>
                                            </div>
                                        </div>
                                    </TableCell>
                                    <TableCell>
                                        <div className="flex flex-col gap-1">
                                            <div className="flex items-center gap-1.5 text-xs text-slate-600 font-medium">
                                                <MapPin className="h-3 w-3 text-slate-400 shrink-0" />
                                                <span className="truncate max-w-[150px]" title={log.spkTitle}>{log.spkTitle}</span>
                                            </div>
                                            <div className="flex flex-wrap items-center gap-1">
                                                {renderValidationMethod(log.validationMethod)}
                                                {log.targetLocationName && log.targetLocationName !== "Unknown" && log.targetLocationName !== "Lokasi Proyek" && (
                                                    <span className="text-[9px] bg-slate-100 text-slate-600 px-1.5 py-0.5 rounded font-medium truncate max-w-[110px]" title={log.targetLocationName}>
                                                        {log.targetLocationName}
                                                    </span>
                                                )}
                                            </div>
                                            {/* LOG TITIK KOORDINAT PRESENSI */}
                                            {log.coordinate && (log.coordinate.lat !== 0 || log.coordinate.lng !== 0) ? (
                                                <a
                                                    href={`https://www.google.com/maps?q=${log.coordinate.lat},${log.coordinate.lng}`}
                                                    target="_blank"
                                                    rel="noreferrer"
                                                    className="text-[10px] text-blue-600 hover:text-blue-800 hover:underline flex items-center gap-1 font-mono"
                                                    title={`Buka Google Maps (${log.coordinate.lat}, ${log.coordinate.lng})`}
                                                >
                                                    <Globe className="h-2.5 w-2.5 shrink-0" />
                                                    <span>{log.coordinate.lat.toFixed(4)}, {log.coordinate.lng.toFixed(4)}</span>
                                                    {log.distanceFromSite !== undefined && log.distanceFromSite > 0 && (
                                                        <span className="text-slate-400 font-sans">({Math.round(log.distanceFromSite)}m)</span>
                                                    )}
                                                </a>
                                            ) : (
                                                <span className="text-[10px] text-slate-400 italic">No GPS Coord</span>
                                            )}
                                        </div>
                                    </TableCell>
                                    <TableCell>
                                        <div className="flex flex-col gap-1 items-start">
                                            <Badge variant="outline" className={
                                                log.status === 'present' ? "bg-green-50 text-green-700 border-green-200" :
                                                log.status === 'sick' ? "bg-red-50 text-red-700 border-red-200" :
                                                "bg-blue-50 text-blue-700 border-blue-200"
                                            }>
                                                {log.status === 'present' ? 'Hadir' : log.status === 'sick' ? 'Sakit' : 'Izin'}
                                            </Badge>
                                            {log.isValid && <span className="text-[10px] text-green-600 font-bold flex items-center gap-1"><CheckCircle2 className="h-3 w-3" /> Valid</span>}
                                            {log.isLate && <span className="text-[10px] text-red-600 font-medium px-1">Terlambat{log.shift2CheckInTime ? " S1" : ""}{log.lateMinutes ? ` (${log.lateMinutes} mnt)` : ""}</span>}
                                            {log.shift2IsLate && <span className="text-[10px] text-red-600 font-medium px-1">Terlambat S2{log.shift2LateMinutes ? ` (${log.shift2LateMinutes} mnt)` : ""}</span>}
                                        </div>
                                    </TableCell>
                                    <TableCell onClick={(e) => e.stopPropagation()}>
                                        <div className="flex gap-2">
                                            <AttendanceImage src={log.checkInPhotoUrl} alt="IN" size="sm" />
                                            <AttendanceImage src={log.activityPhotoUrl} alt="ACT" size="sm" />
                                            <AttendanceImage src={log.checkOutPhotoUrl} alt="OUT" size="sm" />
                                        </div>
                                    </TableCell>
                                    <TableCell className="text-right">
                                        <div className="flex justify-end gap-1">
                                            <Button variant="ghost" size="sm" className="h-8 w-8 p-0 text-slate-400 hover:text-orange-600 hover:bg-orange-50" onClick={(e) => openEditRevision(log, e)}>
                                                <Pencil className="h-4 w-4" />
                                            </Button>
                                            <Button variant="ghost" size="sm" className="h-8 w-8 p-0 text-slate-400 hover:text-blue-600" onClick={() => openDetail(log)}>
                                                <Eye className="h-4 w-4" />
                                            </Button>
                                        </div>
                                    </TableCell>
                                </TableRow>
                                );
                            })}
                        </TableBody>
                        </Table>
                    
                    <div className="bg-white p-3 border-t border-slate-200 flex items-center justify-between">
                        <p className="text-xs text-slate-500">Halaman {currentPage}</p>
                        <div className="flex items-center gap-2">
                            <Button variant="outline" size="sm" className="h-8 text-xs" onClick={handlePrevPage} disabled={currentPage === 1 || loading}><ChevronLeft className="h-3 w-3 mr-1" /> Sebelumnya</Button>
                            
                            {/* TOMBOL PREFETCH NEXT */}
                            <Button 
                                variant="outline" 
                                size="sm" 
                                className="h-8 text-xs relative overflow-hidden" 
                                onClick={handleNextPage} 
                                onMouseEnter={prefetchNextPage} // TRIGGER PREFETCH
                                disabled={!hasMore || loading}
                            >
                                Selanjutnya <ChevronRight className="h-3 w-3 ml-1" />
                                {prefetchedLogs && <span className="absolute top-0 right-0 h-2 w-2 bg-green-500 rounded-full animate-pulse"></span>}
                            </Button>
                        </div>
                    </div>
                </div>
            )
        )}
      </div>

      <Dialog open={isDetailOpen} onOpenChange={setIsDetailOpen}>
        <DialogContent className="sm:max-w-[700px] max-h-[90vh] overflow-y-auto">
             {selectedLog && (
                <>
                    <DialogHeader><DialogTitle>Detail Presensi: {selectedLog.workerName}</DialogTitle></DialogHeader>
                    <div className="space-y-6 py-4">
                        <div className="grid grid-cols-2 md:grid-cols-4 gap-4 p-4 rounded-xl text-sm border bg-slate-50 border-slate-100">
                            <div><p className="text-xs text-slate-500">Lokasi</p><p className="font-semibold truncate">{selectedLog.spkTitle}</p></div>
                            <div><p className="text-xs text-slate-500">Masuk S1</p><p className="font-bold text-green-700">{selectedLog.checkInTime ? format(selectedLog.checkInTime, "HH:mm") : "-"}</p></div>
                            <div><p className="text-xs text-slate-500">Pulang S1</p><p className="font-bold text-slate-700">{selectedLog.checkOutTime ? format(selectedLog.checkOutTime, "HH:mm") : "-"}</p></div>
                            <div><p className="text-xs text-slate-500">Status</p>{selectedLog.isValid ? <span className="text-green-600 font-bold">Valid</span> : "Pending"}</div>
                        </div>

                        {selectedLog.shift2CheckInTime && (
                            <div className="grid grid-cols-2 md:grid-cols-4 gap-4 p-4 rounded-xl text-sm border bg-indigo-50/50 border-indigo-100">
                                <div><p className="text-xs text-indigo-600 font-bold">SHIFT SESI 2</p><p className="text-xs text-slate-600">Dual Shift</p></div>
                                <div><p className="text-xs text-slate-500">Masuk S2</p><p className="font-bold text-indigo-700">{selectedLog.shift2CheckInTime ? format(selectedLog.shift2CheckInTime, "HH:mm") : "-"}</p></div>
                                <div><p className="text-xs text-slate-500">Pulang S2</p><p className="font-bold text-slate-700">{selectedLog.shift2CheckOutTime ? format(selectedLog.shift2CheckOutTime, "HH:mm") : "-"}</p></div>
                                <div>
                                    <p className="text-xs text-slate-500">Laporan S2</p>
                                    <p className="text-xs text-slate-700 truncate" title={selectedLog.shift2ActivityLog || "-"}>
                                        {selectedLog.shift2ActivityLog || "-"}
                                    </p>
                                </div>
                            </div>
                        )}

                        {/* DETAIL LOG KOORDINAT & VALIDASI PRESENSI */}
                        <div className="p-4 rounded-xl text-xs border bg-slate-50/80 border-slate-200/80 space-y-2.5">
                            <div className="flex items-center justify-between">
                                <span className="font-bold text-slate-700 uppercase tracking-wider text-[11px] flex items-center gap-1.5">
                                    <Globe className="h-3.5 w-3.5 text-indigo-600" /> Log Validasi & Titik Koordinat Presensi
                                </span>
                                <div>{renderValidationMethod(selectedLog.validationMethod)}</div>
                            </div>
                            <div className="grid grid-cols-1 md:grid-cols-3 gap-3 pt-1">
                                <div>
                                    <p className="text-slate-400 text-[10px] uppercase font-bold">Area Target</p>
                                    <p className="font-semibold text-slate-700 truncate">{selectedLog.targetLocationName || selectedLog.spkTitle}</p>
                                </div>
                                <div>
                                    <p className="text-slate-400 text-[10px] uppercase font-bold">Jarak dari Titik Target</p>
                                    <p className="font-semibold text-slate-700">
                                        {selectedLog.distanceFromSite !== undefined ? `${Math.round(selectedLog.distanceFromSite)} meter` : "-"}
                                    </p>
                                </div>
                                <div>
                                    <p className="text-slate-400 text-[10px] uppercase font-bold">Koordinat GPS Aktual</p>
                                    {selectedLog.coordinate && (selectedLog.coordinate.lat !== 0 || selectedLog.coordinate.lng !== 0) ? (
                                        <a
                                            href={`https://www.google.com/maps?q=${selectedLog.coordinate.lat},${selectedLog.coordinate.lng}`}
                                            target="_blank"
                                            rel="noreferrer"
                                            className="text-blue-600 font-mono font-bold hover:underline flex items-center gap-1 mt-0.5"
                                        >
                                            <span>{selectedLog.coordinate.lat.toFixed(5)}, {selectedLog.coordinate.lng.toFixed(5)}</span>
                                            <ExternalLink className="h-3 w-3 shrink-0" />
                                        </a>
                                    ) : (
                                        <span className="text-slate-400 italic">No GPS recorded</span>
                                    )}
                                </div>
                            </div>
                        </div>

                        <div className="space-y-2">
                            <p className="text-slate-500 text-xs uppercase font-bold">Bukti Foto Sesi 1</p>
                            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                                {[
                                    { label: "Foto Masuk S1", url: selectedLog.checkInPhotoUrl },
                                    { label: "Foto Kegiatan S1", url: selectedLog.activityPhotoUrl },
                                    { label: "Foto Pulang S1", url: selectedLog.checkOutPhotoUrl }
                                ].map((img, idx) => (
                                    <div key={idx} className="space-y-2">
                                        <p className="text-xs font-medium text-center text-slate-600">{img.label}</p>
                                        <div className="aspect-video bg-slate-50 rounded-xl border border-slate-200 overflow-hidden shadow-xs">
                                            <AttendanceImage src={img.url} alt={img.label} size="lg" variant="square" forceLoad={true} />
                                        </div>
                                    </div>
                                ))}
                            </div>
                        </div>

                        {selectedLog.shift2CheckInTime && (
                            <div className="space-y-2 border-t border-slate-200 pt-4">
                                <p className="text-indigo-600 text-xs uppercase font-bold">Bukti Foto Sesi 2</p>
                                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                                    {[
                                        { label: "Foto Masuk S2", url: selectedLog.shift2CheckInPhotoUrl },
                                        { label: "Foto Kegiatan S2", url: selectedLog.shift2ActivityPhotoUrl },
                                        { label: "Foto Pulang S2", url: selectedLog.shift2CheckOutPhotoUrl }
                                    ].map((img, idx) => (
                                        <div key={idx} className="space-y-2">
                                            <p className="text-xs font-medium text-center text-indigo-700">{img.label}</p>
                                            <div className="aspect-video bg-slate-50 rounded-xl border border-slate-200 overflow-hidden shadow-xs">
                                                <AttendanceImage src={img.url} alt={img.label} size="lg" variant="square" forceLoad={true} />
                                            </div>
                                        </div>
                                    ))}
                                </div>
                            </div>
                        )}
                    </div>
                </>
             )}
        </DialogContent>
      </Dialog>

      <AttendanceRevisionDialog open={isRevisionOpen} onOpenChange={setIsRevisionOpen} mode={revisionMode} initialData={logToRevise} onSuccess={() => fetchData(null, false)} />
    </div>
  );
}