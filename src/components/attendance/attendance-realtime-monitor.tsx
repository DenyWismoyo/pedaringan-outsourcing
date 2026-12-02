"use client";

import { useEffect, useState, useMemo } from "react";
import { 
  collection, query, where, orderBy, onSnapshot, Timestamp, getDocs, limit, startAfter, getDoc, doc, getCountFromServer, QueryConstraint
} from "firebase/firestore";
import { db } from "@/lib/firebase";
import { AttendanceLog } from "@/types/attendance";
import { Worker } from "@/types/worker";
import { SPK } from "@/types/spk"; 
import { Button } from "@/components/ui/button";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Switch } from "@/components/ui/switch"; 
import { Label } from "@/components/ui/label";   
import { Loader2, Clock, AlertTriangle, MessageCircle, MoreVertical, Filter, Users, Signal, ChevronDown, Building2, CheckCircle2, UserX, LayoutGrid, Wifi, WifiOff, MapPin } from "lucide-react";
import { format } from "date-fns";
import { toast } from "sonner";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
// IMPORT OPTIMASI
import { AttendanceImage } from "@/components/ui/attendance-image";

interface Props {
  spkId: string;
}

const PAGE_SIZE = 12;

export function AttendanceRealtimeMonitor({ spkId }: Props) {
  // ... (State Data & Fetch Logic SAMA SEPERTI SEBELUMNYA - tidak berubah)
  const [spkDetail, setSpkDetail] = useState<SPK | null>(null);
  const [workers, setWorkers] = useState<Worker[]>([]);
  const [logs, setLogs] = useState<AttendanceLog[]>([]);
  const [selectedUnit, setSelectedUnit] = useState<string>(""); 
  const [unitTotalCount, setUnitTotalCount] = useState<number>(0); 
  const [loadingConfig, setLoadingConfig] = useState(true);
  const [loadingWorkers, setLoadingWorkers] = useState(false);
  const [loadingLogs, setLoadingLogs] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [dataSaverMode, setDataSaverMode] = useState(true); // Default true agar hemat
  const [lastVisible, setLastVisible] = useState<any | null>(null);
  const [hasMore, setHasMore] = useState(false);

  useEffect(() => {
    if (!spkId) return;
    const loadSpkConfig = async () => {
        setLoadingConfig(true);
        try {
            const docRef = doc(db, "spk", spkId);
            const snap = await getDoc(docRef);
            if (snap.exists()) setSpkDetail({ id: snap.id, ...snap.data() } as SPK);
        } catch (e) { console.error(e); } finally { setLoadingConfig(false); }
    };
    loadSpkConfig();
  }, [spkId]);

  const fetchWorkers = async (isLoadMore = false) => {
    if (!spkId || !selectedUnit) return;
    setLoadingWorkers(true); setError(null);
    try {
        const constraints: QueryConstraint[] = [where("currentSpkId", "==", spkId), orderBy("fullName", "asc"), limit(PAGE_SIZE)];
        if (selectedUnit !== "all") constraints.splice(1, 0, where("unit", "==", selectedUnit));
        if (isLoadMore && lastVisible) constraints.push(startAfter(lastVisible));

        const q = query(collection(db, "workers"), ...constraints);
        const snapshot = await getDocs(q);
        const fetchedWorkers = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Worker));
        
        if (isLoadMore) setWorkers(prev => [...prev, ...fetchedWorkers]);
        else setWorkers(fetchedWorkers);
        
        setLastVisible(snapshot.docs[snapshot.docs.length - 1] || null);
        setHasMore(snapshot.docs.length === PAGE_SIZE);

        if (!isLoadMore) {
            const countConstraints: QueryConstraint[] = [where("currentSpkId", "==", spkId)];
            if (selectedUnit !== "all") countConstraints.push(where("unit", "==", selectedUnit));
            const snapCount = await getCountFromServer(query(collection(db, "workers"), ...countConstraints));
            setUnitTotalCount(snapCount.data().count);
        }
    } catch (err: any) { 
        if (err?.message?.includes("index")) setError("Index Firestore Diperlukan.");
        else setError("Gagal memuat data pekerja.");
    } finally { setLoadingWorkers(false); }
  };

  useEffect(() => { if (selectedUnit) { setLastVisible(null); setHasMore(false); setUnitTotalCount(0); fetchWorkers(false); } }, [selectedUnit, spkId]);

  useEffect(() => {
    if (!spkId || workers.length === 0) return;
    setLoadingLogs(true);
    const startOfDay = new Date(); startOfDay.setHours(0, 0, 0, 0);
    const q = query(collection(db, "attendance_logs"), where("spkId", "==", spkId), where("date", ">=", Timestamp.fromDate(startOfDay)));
    const unsubscribe = onSnapshot(q, (snapshot) => {
        const liveLogs = snapshot.docs.map(doc => {
            const data = doc.data();
            return { id: doc.id, ...data, date: (data.date as Timestamp)?.toDate(), checkInTime: (data.checkInTime as Timestamp)?.toDate(), checkOutTime: (data.checkOutTime as Timestamp)?.toDate() } as unknown as AttendanceLog;
        });
        setLogs(liveLogs); setLoadingLogs(false);
    });
    return () => unsubscribe();
  }, [spkId, workers.length > 0]); 

  const combinedData = useMemo(() => {
    const logMap = new Map(logs.map(log => [log.workerId, log]));
    return workers.map(worker => ({ worker, log: logMap.get(worker.id) || null }))
      .sort((a, b) => {
        if (!a.log && b.log) return -1;
        if (a.log && !b.log) return 1;
        return a.worker.fullName.localeCompare(b.worker.fullName);
    });
  }, [workers, logs]);

  const presentCount = combinedData.filter(d => d.log?.status === 'present').length;
  const permissionCount = combinedData.filter(d => d.log && d.log.status !== 'present').length;
  const missingCount = combinedData.filter(d => !d.log).length;

  const handleWhatsAppReminder = (worker: Worker) => {
    if (!worker.phone) {
      toast.error("No HP tidak tersedia untuk pekerja ini");
      return;
    }
    
    let phone = worker.phone.replace(/\D/g, '');
    if (phone.startsWith('0')) {
      phone = '62' + phone.substring(1);
    }

    const nikDisplay = worker.nik ? `*${worker.nik}*` : "(Hubungi Admin)";
    const message = `Halo *${worker.fullName}*,%0AIni pengingat dari Manajemen Pedaringan Kota Surakarta untuk melakukan *Presensi Harian*.%0A%0A*Langkah Presensi:*%0A1. Buka: https://pedaringan-outsourcing.web.app/presensi%0A2. Masukkan NIK: ${nikDisplay}%0A3. Lakukan Check-in / Laporan%0A%0AMohon segera melakukan presensi.%0ATerima kasih.`;
    
    const url = `https://wa.me/${phone}?text=${message}`;
    window.open(url, '_blank');
  };

  if (loadingConfig) return <div className="p-10 text-center"><Loader2 className="h-8 w-8 animate-spin mx-auto text-indigo-500" /></div>;

  if (!selectedUnit) {
      return (
          <div className="flex flex-col items-center justify-center py-20 bg-slate-50 border-2 border-dashed border-slate-200 rounded-xl">
              <div className="bg-white p-4 rounded-full shadow-sm mb-4"><Building2 className="h-10 w-10 text-indigo-500" /></div>
              <h3 className="text-lg font-semibold text-slate-700">Pilih Unit Kerja</h3>
              <p className="text-slate-500 text-sm max-w-sm text-center mb-6">Silakan pilih Unit Kerja terlebih dahulu.</p>
              <Select value={selectedUnit} onValueChange={setSelectedUnit}>
                <SelectTrigger className="w-[280px] bg-white border-indigo-200"><Filter className="mr-2 h-4 w-4 text-indigo-600" /><SelectValue placeholder="-- Pilih Unit Kerja --" /></SelectTrigger>
                <SelectContent><SelectItem value="all" className="font-semibold text-indigo-600">-- Tampilkan Semua Unit --</SelectItem>{spkDetail?.workUnits?.map((u: any) => (<SelectItem key={u.unitId} value={u.name}>{u.name}</SelectItem>))}</SelectContent>
            </Select>
          </div>
      );
  }

  return (
    <div className="space-y-5">
        {/* HEADER CONTROLS */}
        <div className="admin-card p-4 sm:p-5 space-y-4 w-full max-w-full min-w-0">
            <div className="flex flex-col md:flex-row flex-wrap justify-between items-start md:items-center gap-4 min-w-0">
                <div className="flex flex-col sm:flex-row flex-wrap items-stretch sm:items-center gap-3 w-full md:w-auto min-w-0">
                    <Select value={selectedUnit} onValueChange={setSelectedUnit}>
                        <SelectTrigger className="w-full sm:w-[240px] h-10 rounded-xl bg-indigo-50/60 border-indigo-200/80 text-indigo-700 font-semibold shadow-xs">
                            <Users className="mr-2 h-4 w-4 text-indigo-600 shrink-0" />
                            <SelectValue />
                        </SelectTrigger>
                        <SelectContent className="rounded-xl shadow-lg border-slate-200">
                            <SelectItem value="all" className="font-semibold text-indigo-600">Semua Unit Kerja</SelectItem>
                            {spkDetail?.workUnits?.map((u: any) => (<SelectItem key={u.unitId} value={u.name}>{u.name}</SelectItem>))}
                        </SelectContent>
                    </Select>
                    
                    {/* DATA SAVER TOGGLE */}
                    <div className="flex items-center justify-between sm:justify-start space-x-2 bg-slate-50 px-3.5 py-2 rounded-xl border border-slate-200/70">
                        <Switch id="data-saver" checked={dataSaverMode} onCheckedChange={setDataSaverMode} />
                        <Label htmlFor="data-saver" className="text-xs cursor-pointer flex items-center gap-1.5 font-medium text-slate-700 select-none">
                            {dataSaverMode ? (<><Wifi className="h-3.5 w-3.5 text-emerald-600" /> Mode Hemat</>) : (<><WifiOff className="h-3.5 w-3.5 text-amber-500" /> Tampil Foto Live</>)}
                        </Label>
                    </div>

                    <div className="flex items-center gap-2 text-xs font-medium text-slate-600 bg-slate-50 px-3.5 py-2 rounded-xl border border-slate-200/70">
                        <Users className="h-3.5 w-3.5 text-slate-400" />
                        <span>Total: <b className="text-slate-900 font-bold">{unitTotalCount}</b></span>
                    </div>
                </div>

                <div className="flex items-center gap-2 text-xs font-semibold text-emerald-700 bg-emerald-50 px-3 py-1.5 rounded-full border border-emerald-200/60 shadow-xs">
                    <span className="relative flex h-2 w-2">
                        <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
                        <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-500"></span>
                    </span>
                    Realtime {loadingLogs && "(Sync...)"}
                </div>
            </div>
            
            {/* STATS COUNT */}
            <div className="grid grid-cols-3 gap-2.5 sm:gap-4 pt-1">
                <div className="bg-emerald-50/70 border border-emerald-200/60 p-3 rounded-xl flex items-center justify-between">
                    <div className="flex items-center gap-2">
                        <div className="p-1.5 bg-emerald-100/80 rounded-lg text-emerald-700"><CheckCircle2 className="h-4 w-4" /></div>
                        <span className="text-xs font-semibold text-emerald-900 hidden sm:inline">Hadir</span>
                    </div>
                    <span className="text-base sm:text-xl font-bold text-emerald-800 tabular-nums">{presentCount}</span>
                </div>
                <div className="bg-rose-50/70 border border-rose-200/60 p-3 rounded-xl flex items-center justify-between">
                    <div className="flex items-center gap-2">
                        <div className="p-1.5 bg-rose-100/80 rounded-lg text-rose-700"><UserX className="h-4 w-4" /></div>
                        <span className="text-xs font-semibold text-rose-900 hidden sm:inline">Belum Absen</span>
                    </div>
                    <span className="text-base sm:text-xl font-bold text-rose-800 tabular-nums">{missingCount}</span>
                </div>
                <div className="bg-blue-50/70 border border-blue-200/60 p-3 rounded-xl flex items-center justify-between">
                    <div className="flex items-center gap-2">
                        <div className="p-1.5 bg-blue-100/80 rounded-lg text-blue-700"><AlertTriangle className="h-4 w-4" /></div>
                        <span className="text-xs font-semibold text-blue-900 hidden sm:inline">Izin/Sakit</span>
                    </div>
                    <span className="text-base sm:text-xl font-bold text-blue-800 tabular-nums">{permissionCount}</span>
                </div>
            </div>
        </div>

        {error && <div className="bg-rose-50 p-3.5 rounded-xl flex gap-2 text-rose-700 text-sm items-center border border-rose-200 shadow-xs"><AlertTriangle className="h-4 w-4 shrink-0" /> {error}</div>}

        {workers.length === 0 && !loadingWorkers ? (
            <div className="text-center py-16 text-slate-400 border border-dashed border-slate-200 rounded-2xl bg-white">
                <LayoutGrid className="h-10 w-10 mx-auto mb-2 opacity-20" />
                <p className="text-sm font-medium">Tidak ada data pekerja di unit ini.</p>
            </div>
        ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3.5 animate-in fade-in">
                {combinedData.map(({ worker, log }) => {
                    const isPresent = !!log;
                    let cardBorder = "border-l-rose-400", statusPillClass = "status-pill-alpha", statusLabel = "Belum Absen";
                    if (isPresent) {
                        if (log.status === 'present') {
                            if (log.checkOutTime) { 
                                cardBorder = "border-l-slate-400"; 
                                statusPillClass = "bg-slate-100 text-slate-600 border-slate-200"; 
                                statusLabel = "Sudah Pulang"; 
                            } else if (log.isLate) { 
                                cardBorder = "border-l-amber-500"; 
                                statusPillClass = "status-pill-late"; 
                                statusLabel = "Terlambat"; 
                            } else { 
                                cardBorder = "border-l-emerald-500"; 
                                statusPillClass = "status-pill-present"; 
                                statusLabel = "Hadir"; 
                            }
                        } else { 
                            cardBorder = "border-l-blue-500"; 
                            statusPillClass = log.status === 'sick' ? 'status-pill-sick' : 'status-pill-permission'; 
                            statusLabel = log.status === 'sick' ? 'Sakit' : 'Izin'; 
                        }
                    }

                    const liveEvidence = log?.checkInPhotoUrl;
                    
                    return (
                        <div key={worker.id} className={`admin-card-interactive border-l-4 ${cardBorder} p-3.5 flex flex-col justify-between`}>
                            <div>
                                <div className="flex justify-between items-start mb-2.5">
                                    <div className="flex items-center gap-3">
                                        <div className="relative shrink-0">
                                            {isPresent && !dataSaverMode ? (
                                                <div className="h-11 w-11 rounded-xl overflow-hidden border border-slate-200 bg-white shadow-xs">
                                                    <AttendanceImage src={liveEvidence} alt="Live" size="sm" variant="rounded" forceLoad={true} />
                                                </div>
                                            ) : (
                                                <div className="relative">
                                                    <Avatar className={`h-11 w-11 rounded-xl border border-slate-200 bg-white shadow-xs ${!isPresent ? "grayscale opacity-75" : ""}`}>
                                                        <AvatarImage src={worker.photoUrl} className="object-cover" /> 
                                                        <AvatarFallback className="text-xs font-bold text-slate-600">{worker.fullName.substring(0,2)}</AvatarFallback>
                                                    </Avatar>
                                                    {isPresent && liveEvidence && (
                                                        <div className="absolute -bottom-1 -right-1 z-10">
                                                            <AttendanceImage src={liveEvidence} alt="Bukti" size="sm" className="h-5 w-5 border-2 border-white shadow-sm" variant="rounded" />
                                                        </div>
                                                    )}
                                                </div>
                                            )}
                                        </div>

                                        <div className="overflow-hidden">
                                            <p className="font-bold text-sm text-slate-800 line-clamp-1" title={worker.fullName}>{worker.fullName}</p>
                                            <div className="flex items-center gap-1.5 mt-1">
                                                {isPresent ? (
                                                    <>
                                                        <Clock className="h-3 w-3 text-slate-400 shrink-0" />
                                                        <span className="text-[11px] font-mono font-medium text-slate-600 bg-slate-100 px-1.5 py-0.5 rounded border border-slate-200/60">{log.checkInTime ? format(log.checkInTime, "HH:mm") : "--:--"}</span>
                                                        <span className={`status-pill ${statusPillClass} text-[10px] py-0 px-2`}>{statusLabel}</span>
                                                    </>
                                                ) : (
                                                    <span className="text-[11px] font-medium text-rose-500 italic flex items-center gap-1">
                                                        <UserX className="h-3 w-3 shrink-0" /> Belum Presensi
                                                    </span>
                                                )}
                                            </div>
                                        </div>
                                    </div>
                                    <DropdownMenu>
                                        <DropdownMenuTrigger asChild>
                                            <Button variant="ghost" size="icon" className="h-7 w-7 -mr-1 text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded-lg">
                                                <MoreVertical className="h-3.5 w-3.5" />
                                            </Button>
                                        </DropdownMenuTrigger>
                                        <DropdownMenuContent align="end" className="rounded-xl shadow-lg border-slate-200">
                                            <DropdownMenuItem onClick={() => handleWhatsAppReminder(worker)} className="cursor-pointer text-xs font-medium py-2">
                                                <MessageCircle className="mr-2 h-4 w-4 text-emerald-600" /> WhatsApp Reminder
                                            </DropdownMenuItem>
                                        </DropdownMenuContent>
                                    </DropdownMenu>
                                </div>
                            </div>
                            
                            <div className="text-[11px] text-slate-500 flex justify-between items-center mt-2.5 pt-2.5 border-t border-slate-100">
                                <span className="bg-slate-100 text-slate-700 font-medium px-2 py-0.5 rounded-md border border-slate-200/50">{worker.unit || "Umum"}</span>
                                {!isPresent ? (
                                    <Button size="sm" variant="outline" className="h-7 text-[11px] px-2.5 rounded-lg border-rose-200 text-rose-600 hover:bg-rose-50 hover:text-rose-700 font-semibold" onClick={() => handleWhatsAppReminder(worker)}>
                                        <MessageCircle className="h-3 w-3 mr-1" /> Ingatkan
                                    </Button>
                                ) : (
                                    <div className="flex items-center gap-1.5">
                                        {log?.coordinate && (log.coordinate.lat !== 0 || log.coordinate.lng !== 0) && (
                                            <a
                                                href={`https://www.google.com/maps?q=${log.coordinate.lat},${log.coordinate.lng}`}
                                                target="_blank"
                                                rel="noreferrer"
                                                className="text-[10px] text-indigo-600 hover:underline flex items-center gap-0.5 font-mono"
                                                title={`Buka Google Maps (${log.coordinate.lat}, ${log.coordinate.lng})`}
                                            >
                                                <MapPin className="h-3 w-3 shrink-0" />
                                                <span>{log.coordinate.lat.toFixed(4)}, {log.coordinate.lng.toFixed(4)}</span>
                                            </a>
                                        )}
                                        <span className="text-emerald-700 font-semibold flex items-center gap-1 bg-emerald-50 px-2 py-0.5 rounded-md text-[11px]">
                                            <Signal className="h-3 w-3" /> Aktif
                                        </span>
                                    </div>
                                )}
                            </div>
                        </div>
                    );
                })}
            </div>
        )}
        
        {loadingWorkers && <div className="grid grid-cols-1 md:grid-cols-4 gap-4 pt-4">{[...Array(4)].map((_, i) => <div key={i} className="h-32 bg-slate-100 rounded-2xl animate-pulse" />)}</div>}
        {!loadingWorkers && hasMore && <div className="flex justify-center pt-6 pb-4"><Button variant="outline" onClick={() => fetchWorkers(true)} className="w-full md:w-auto min-w-[220px] rounded-xl h-10 border-indigo-200 text-indigo-600 hover:bg-indigo-50 font-semibold shadow-xs"><ChevronDown className="mr-2 h-4 w-4" /> Muat 12 Pekerja Berikutnya</Button></div>}
    </div>
  );
}