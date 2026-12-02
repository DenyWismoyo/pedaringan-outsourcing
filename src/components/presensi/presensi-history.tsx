// LOKASI FILE: src/components/presensi/presensi-history.tsx
"use client";

import { useEffect, useState } from "react";
import { attendanceService } from "@/services/attendanceService";
import { spkService } from "@/services/spkService";
import { AttendanceLog } from "@/types/attendance";
import { Worker } from "@/types/worker";
import { Button } from "@/components/ui/button";
import { format } from "date-fns";
import { id as idLocale } from "date-fns/locale";
import { Loader2, Clock, AlertTriangle, ArrowDown, StickyNote, Building, Briefcase, Timer, MapPin } from "lucide-react";
import { QueryDocumentSnapshot } from "firebase/firestore";
import { cn } from "@/lib/utils";

interface Props {
  workerId: string;
  worker?: Worker | null;
}

const ITEMS_PER_PAGE = 5;

// Komponen Kartu Riwayat Presensi dengan Tab Switcher Sesi untuk Dual-Shift
function HistoryCard({ 
  log, 
  isWorkerDualShift, 
  worker 
}: { 
  log: AttendanceLog; 
  isWorkerDualShift: boolean; 
  worker?: Worker | null;
}) {
  const isLeave = log.status === 'sick' || log.status === 'permission';
  
  // Cek apakah log ini merupakan jadwal dual shift atau 1 shift reguler
  const isDual = Boolean(
    log.shift2ScheduledCheckIn ||
    log.shift2CheckInTime ||
    log.shift2CheckOutTime ||
    log.shift2ActivityLog ||
    (isWorkerDualShift && (!log.spkId || log.spkId === worker?.currentSpkId))
  );

  // State tab sesi aktif untuk dual shift (default Sesi 1)
  const [activeSession, setActiveSession] = useState<1 | 2>(1);

  // Helper: Hitung Durasi Kerja
  const getWorkDuration = (start?: Date, end?: Date) => {
    if (!start || !end) return "-";
    const diff = end.getTime() - start.getTime();
    const hours = Math.floor(diff / (1000 * 60 * 60));
    const minutes = Math.floor((diff % (1000 * 60 * 60)) / (1000 * 60));
    return `${hours} Jam ${minutes} Menit`;
  };

  const renderStatusBadge = () => {
    if (log.status === 'sick' || log.status === 'permission') {
      const isApproved = log.approvalStatus === 'approved';
      const isRejected = log.approvalStatus === 'rejected';
      
      if (isApproved) {
        return <span className="bg-emerald-50 text-emerald-700 font-bold text-[11px] px-2.5 py-1 rounded-full">Disetujui</span>;
      } else if (isRejected) {
        return <span className="bg-rose-50 text-rose-700 font-bold text-[11px] px-2.5 py-1 rounded-full">Ditolak</span>;
      } else {
        return <span className="bg-amber-50 text-amber-700 font-bold text-[11px] px-2.5 py-1 rounded-full animate-pulse">Menunggu</span>;
      }
    } else if (log.status === 'present') {
      if (log.isLate || log.shift2IsLate) {
        return <span className="bg-rose-50 text-rose-700 font-bold text-[11px] px-2.5 py-1 rounded-full">Terlambat</span>;
      }
      return <span className="bg-emerald-50 text-emerald-700 font-bold text-[11px] px-2.5 py-1 rounded-full">Hadir</span>;
    }
    return <span className="bg-slate-100 text-slate-600 font-bold text-[11px] px-2.5 py-1 rounded-full">Alpha</span>;
  };

  const renderSessionLate = (isLate?: boolean, minutes?: number) => {
    if (!isLate) return null;
    return (
      <span className="text-[10px] font-bold text-rose-600 bg-rose-50 px-2 py-0.5 rounded-full">
        Telat{minutes ? ` ${minutes}m` : ""}
      </span>
    );
  };

  return (
    <div className="bg-white rounded-3xl p-4 shadow-sm shadow-slate-200/50 active:scale-[0.99] transition-all space-y-3">
      {/* Header Tanggal & Status */}
      <div className="flex justify-between items-start gap-2">
        <div className="min-w-0 flex-1">
          <p className="font-extrabold text-slate-800 text-sm tracking-tight">
            {format(log.date, "EEEE, dd MMMM", { locale: idLocale })}
          </p>
          <div className="flex flex-wrap items-center gap-1.5 mt-1">
            <div className="flex items-center gap-1 text-[10px] text-slate-400 bg-slate-50 px-2 py-0.5 rounded-md">
              <Building className="h-3 w-3 shrink-0" />
              <span className="truncate max-w-[130px] font-medium">{log.spkTitle}</span>
            </div>
            {(log.workerUnit || log.targetLocationName) && (log.workerUnit !== "Umum" && log.targetLocationName !== "Unknown") && (
              <div className="flex items-center gap-1 text-[10px] text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-md font-medium">
                <MapPin className="h-3 w-3 shrink-0" />
                <span className="truncate max-w-[120px]">{log.workerUnit || log.targetLocationName}</span>
              </div>
            )}
            {/* BADGE PEMBEDA SHIFT */}
            {isDual ? (
              <span className="text-[10px] font-bold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-md">
                Dual Shift
              </span>
            ) : (
              <span className="text-[10px] font-semibold text-slate-500 bg-slate-100 px-2 py-0.5 rounded-md">
                Shift Reguler
              </span>
            )}
          </div>
        </div>
        <div className="shrink-0">{renderStatusBadge()}</div>
      </div>

      {/* Konten Utama */}
      {isLeave ? (
        <div className="bg-amber-50/70 p-3.5 rounded-2xl">
          <div className="flex gap-2.5">
            <div className={`mt-0.5 p-1.5 rounded-xl shrink-0 ${log.status === 'sick' ? 'bg-rose-100 text-rose-600' : 'bg-blue-100 text-blue-600'}`}>
              {log.status === 'sick' ? <AlertTriangle className="h-3.5 w-3.5" /> : <StickyNote className="h-3.5 w-3.5" />}
            </div>
            <div>
              <p className="text-xs font-bold text-slate-700 uppercase tracking-tight">
                Pengajuan {log.status === 'sick' ? 'Sakit' : 'Izin/Cuti'}
              </p>
              <p className="text-xs text-slate-600 mt-1 italic line-clamp-2">
                {`"${log.activityLog}"`}
              </p>
              {log.approvalStatus === 'rejected' && log.rejectionReason && (
                <div className="mt-2 text-[10px] text-rose-600 bg-rose-50 p-2 rounded-xl">
                  <b>Admin:</b> {log.rejectionReason}
                </div>
              )}
            </div>
          </div>
        </div>
      ) : (
        <div className="space-y-3 pt-0.5">
          {/* TAB SWITCHER SESI 1 & SESI 2 (HANYA UNTUK DUAL SHIFT) */}
          {isDual && (
            <div className="flex bg-slate-100/80 p-1 rounded-2xl gap-1">
              <button
                type="button"
                onClick={() => setActiveSession(1)}
                className={cn(
                  "flex-1 py-1.5 px-3 rounded-xl text-xs font-extrabold transition-all duration-200 flex items-center justify-center gap-1.5",
                  activeSession === 1
                    ? "bg-white text-emerald-700 shadow-sm shadow-slate-200/50"
                    : "text-slate-400 hover:text-slate-600"
                )}
              >
                <span>Sesi 1</span>
                {log.isLate ? (
                  <span className="w-1.5 h-1.5 rounded-full bg-rose-500" />
                ) : log.checkInTime ? (
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                ) : null}
              </button>

              <button
                type="button"
                onClick={() => setActiveSession(2)}
                className={cn(
                  "flex-1 py-1.5 px-3 rounded-xl text-xs font-extrabold transition-all duration-200 flex items-center justify-center gap-1.5",
                  activeSession === 2
                    ? "bg-white text-emerald-700 shadow-sm shadow-slate-200/50"
                    : "text-slate-400 hover:text-slate-600"
                )}
              >
                <span>Sesi 2</span>
                {log.shift2IsLate ? (
                  <span className="w-1.5 h-1.5 rounded-full bg-rose-500" />
                ) : log.shift2CheckInTime ? (
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                ) : null}
              </button>
            </div>
          )}

          {/* DETAIL DATA SESI TERPILIH (ATAU SHIFT REGULER JIKA 1 SHIFT) */}
          {(!isDual || activeSession === 1) ? (
            /* KONTEN SESI 1 ATAU REGULER */
            <div className="space-y-2">
              <div className="flex justify-between items-center bg-slate-50/80 px-2.5 py-1.5 rounded-xl">
                <span className="text-[10px] font-extrabold text-slate-600 uppercase tracking-wider flex items-center gap-1.5">
                  {isDual ? "SHIFT SESI 1" : "JAM KERJA"} {renderSessionLate(log.isLate, log.lateMinutes)}
                </span>
                {log.checkOutTime && (
                  <span className="text-[10px] text-emerald-600 font-semibold flex items-center gap-1">
                    <Timer className="h-3 w-3" /> {getWorkDuration(log.checkInTime, log.checkOutTime)}
                  </span>
                )}
              </div>
              <div className="grid grid-cols-2 gap-2 text-center">
                <div className="bg-slate-50/70 p-2.5 rounded-2xl">
                  <p className="text-[10px] font-bold text-slate-400 mb-0.5 tracking-tight">JAM MASUK</p>
                  <p className={`font-mono font-extrabold text-base leading-none ${log.checkInTime ? 'text-slate-800' : 'text-slate-300'}`}>
                    {log.checkInTime ? format(log.checkInTime, "HH:mm") : "--:--"}
                  </p>
                </div>
                <div className="bg-slate-50/70 p-2.5 rounded-2xl">
                  <p className="text-[10px] font-bold text-slate-400 mb-0.5 tracking-tight">JAM PULANG</p>
                  <p className={`font-mono font-extrabold text-base leading-none ${log.checkOutTime ? 'text-slate-800' : 'text-slate-300'}`}>
                    {log.checkOutTime ? format(log.checkOutTime, "HH:mm") : "--:--"}
                  </p>
                </div>
              </div>
              {/* Laporan */}
              {log.activityLog && log.activityLog !== "-" && (
                <div className="flex gap-2 items-start bg-slate-50/50 p-2.5 rounded-2xl">
                  <Briefcase className="h-3 w-3 text-slate-400 mt-0.5 shrink-0" />
                  <div>
                    <p className="text-[10px] text-slate-400 font-bold uppercase tracking-tight mb-0.5">
                      {isDual ? "Laporan Sesi 1" : "Laporan Aktivitas"}
                    </p>
                    <p className="text-xs text-slate-600 italic line-clamp-2">{`"${log.activityLog}"`}</p>
                  </div>
                </div>
              )}

              {/* Log Titik Koordinat Presensi Sesi 1 */}
              {log.coordinate && (log.coordinate.lat !== 0 || log.coordinate.lng !== 0) ? (
                <div className="flex items-center justify-between bg-slate-50/70 px-2.5 py-1.5 rounded-2xl text-[10px] text-slate-500 font-medium border border-slate-100">
                  <div className="flex items-center gap-1.5 truncate">
                    <MapPin className="h-3 w-3 text-emerald-600 shrink-0" />
                    <span className="truncate">
                      {log.targetLocationName && log.targetLocationName !== "Unknown" ? `${log.targetLocationName} • ` : ""}
                      {log.coordinate.lat.toFixed(4)}, {log.coordinate.lng.toFixed(4)}
                    </span>
                    {log.distanceFromSite !== undefined && log.distanceFromSite > 0 && (
                      <span className="text-slate-400 font-sans">({Math.round(log.distanceFromSite)}m)</span>
                    )}
                  </div>
                  <a
                    href={`https://www.google.com/maps?q=${log.coordinate.lat},${log.coordinate.lng}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-emerald-700 font-bold hover:underline shrink-0 ml-1.5 flex items-center gap-0.5"
                  >
                    Peta ↗
                  </a>
                </div>
              ) : (
                log.checkInTime && (
                  <div className="flex items-center gap-1.5 bg-slate-50/70 px-2.5 py-1.5 rounded-2xl text-[10px] text-slate-400 italic border border-slate-100">
                    <MapPin className="h-3 w-3 text-slate-300 shrink-0" />
                    <span>Presensi tercatat (Mode No-GPS)</span>
                  </div>
                )
              )}
            </div>
          ) : (
            /* KONTEN SESI 2 (HANYA DITAMPILKAN JIKA DUAL & activeSession === 2) */
            (log.shift2CheckInTime || log.shift2CheckOutTime) ? (
              <div className="space-y-2">
                <div className="flex justify-between items-center bg-emerald-50/70 px-2.5 py-1.5 rounded-xl">
                  <span className="text-[10px] font-extrabold text-emerald-700 uppercase tracking-wider flex items-center gap-1.5">
                    SHIFT SESI 2 {renderSessionLate(log.shift2IsLate, log.shift2LateMinutes)}
                  </span>
                  {log.shift2CheckOutTime && (
                    <span className="text-[10px] text-emerald-700 font-semibold flex items-center gap-1">
                      <Timer className="h-3 w-3" /> {getWorkDuration(log.shift2CheckInTime, log.shift2CheckOutTime)}
                    </span>
                  )}
                </div>
                <div className="grid grid-cols-2 gap-2 text-center">
                  <div className="bg-emerald-50/40 p-2.5 rounded-2xl">
                    <p className="text-[10px] font-bold text-emerald-500 mb-0.5 tracking-tight">JAM MASUK</p>
                    <p className={`font-mono font-extrabold text-base leading-none ${log.shift2CheckInTime ? 'text-slate-800' : 'text-slate-300'}`}>
                      {log.shift2CheckInTime ? format(log.shift2CheckInTime, "HH:mm") : "--:--"}
                    </p>
                  </div>
                  <div className="bg-emerald-50/40 p-2.5 rounded-2xl">
                    <p className="text-[10px] font-bold text-emerald-500 mb-0.5 tracking-tight">JAM PULANG</p>
                    <p className={`font-mono font-extrabold text-base leading-none ${log.shift2CheckOutTime ? 'text-slate-800' : 'text-slate-300'}`}>
                      {log.shift2CheckOutTime ? format(log.shift2CheckOutTime, "HH:mm") : "--:--"}
                    </p>
                  </div>
                </div>
                {/* Laporan Sesi 2 */}
                {log.shift2ActivityLog && log.shift2ActivityLog !== "-" && (
                  <div className="flex gap-2 items-start bg-emerald-50/30 p-2.5 rounded-2xl">
                    <Briefcase className="h-3 w-3 text-emerald-500 mt-0.5 shrink-0" />
                    <div>
                      <p className="text-[10px] text-emerald-600 font-bold uppercase tracking-tight mb-0.5">Laporan Sesi 2</p>
                      <p className="text-xs text-slate-600 italic line-clamp-2">{`"${log.shift2ActivityLog}"`}</p>
                    </div>
                  </div>
                )}

                {/* Log Titik Koordinat Presensi Sesi 2 */}
                {(log.shift2Coordinate || log.coordinate) && ((log.shift2Coordinate?.lat || log.coordinate?.lat) !== 0) ? (
                  <div className="flex items-center justify-between bg-emerald-50/40 px-2.5 py-1.5 rounded-2xl text-[10px] text-emerald-700 font-medium border border-emerald-100/60">
                    <div className="flex items-center gap-1.5 truncate">
                      <MapPin className="h-3 w-3 text-emerald-600 shrink-0" />
                      <span className="truncate">
                        {(log.shift2TargetLocationName || log.targetLocationName) ? `${log.shift2TargetLocationName || log.targetLocationName} • ` : ""}
                        {(log.shift2Coordinate || log.coordinate)!.lat.toFixed(4)}, {(log.shift2Coordinate || log.coordinate)!.lng.toFixed(4)}
                      </span>
                      {((log.shift2DistanceFromSite !== undefined ? log.shift2DistanceFromSite : log.distanceFromSite) || 0) > 0 && (
                        <span className="text-emerald-500 font-sans">
                          ({Math.round((log.shift2DistanceFromSite !== undefined ? log.shift2DistanceFromSite : log.distanceFromSite) || 0)}m)
                        </span>
                      )}
                    </div>
                    <a
                      href={`https://www.google.com/maps?q=${(log.shift2Coordinate || log.coordinate)!.lat},${(log.shift2Coordinate || log.coordinate)!.lng}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-emerald-700 font-bold hover:underline shrink-0 ml-1.5 flex items-center gap-0.5"
                    >
                      Peta ↗
                    </a>
                  </div>
                ) : null}
              </div>
            ) : (
              <div className="bg-emerald-50/30 p-4 rounded-2xl text-center space-y-1">
                <p className="text-xs font-bold text-emerald-900 tracking-tight">Belum Ada Presensi Sesi 2</p>
                <p className="text-[10px] text-slate-400 italic">
                  {format(log.date, "yyyy-MM-dd") === format(new Date(), "yyyy-MM-dd")
                    ? "Jadwal Sesi 2 belum dimulai hari ini."
                    : "Tidak ada catatan kehadiran pada Sesi 2."}
                </p>
              </div>
            )
          )}
        </div>
      )}
    </div>
  );
}

export function PresensiHistory({ workerId, worker }: Props) {
  const [logs, setLogs] = useState<AttendanceLog[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [isWorkerDualShift, setIsWorkerDualShift] = useState(false);

  // Pagination State
  const [lastDoc, setLastDoc] = useState<QueryDocumentSnapshot | null>(null);
  const [hasMore, setHasMore] = useState(false);

  // Deteksi jadwal aktif worker (apakah dual shift atau reguler)
  useEffect(() => {
    let isMounted = true;
    const detectWorkerSchedule = async () => {
      if (!worker?.currentSpkId) {
        setIsWorkerDualShift(false);
        return;
      }
      try {
        const spkDetail = await spkService.getSPKById(worker.currentSpkId);
        if (spkDetail && isMounted) {
          let schedule = spkDetail.defaultSchedule;
          if (worker.currentSpkRequirementId) {
            const req = spkDetail.requirements?.find(r => r.id === worker.currentSpkRequirementId);
            if (req?.schedule) schedule = req.schedule;
          }
          setIsWorkerDualShift(Boolean(schedule?.isDualShift));
        }
      } catch (e) {
        console.error("Gagal mendeteksi jadwal worker:", e);
      }
    };
    detectWorkerSchedule();
    return () => { isMounted = false; };
  }, [worker]);

  // Initial Load
  useEffect(() => {
    loadData(true);
  }, [workerId]);

  const loadData = async (isReset = false) => {
    if (isReset) {
      setLoading(true);
      setLogs([]);
      setLastDoc(null);
    } else {
      setLoadingMore(true);
    }

    try {
      const currentCursor = isReset ? null : lastDoc;
      
      const result = await attendanceService.getWorkerHistoryPaginated(
        workerId, 
        ITEMS_PER_PAGE, 
        currentCursor
      );

      if (isReset) {
        setLogs(result.data);
      } else {
        setLogs(prev => [...prev, ...result.data]);
      }
      setLastDoc(result.lastDoc);
      setHasMore(result.hasMore);
    } catch (e) {
      console.error("Failed load history", e);
    } finally {
      setLoading(false);
      setLoadingMore(false);
    }
  };

  if (loading) return <div className="p-10 flex justify-center"><Loader2 className="animate-spin text-emerald-600 h-7 w-7" /></div>;

  return (
    <div className="space-y-4 pb-20">
      {logs.length === 0 ? (
        <div className="text-center py-14 text-slate-400 rounded-3xl bg-white shadow-sm shadow-slate-200/50">
          <Clock className="h-10 w-10 mx-auto mb-2 opacity-30 text-emerald-500" />
          <p className="text-xs font-medium">Belum ada riwayat aktivitas.</p>
        </div>
      ) : (
        <div className="space-y-3.5">
          {logs.map((log) => (
            <HistoryCard 
              key={log.id} 
              log={log} 
              isWorkerDualShift={isWorkerDualShift} 
              worker={worker} 
            />
          ))}

          {/* Load More Button */}
          {hasMore && (
            <Button 
              variant="ghost" 
              className="w-full text-xs font-bold text-slate-500 hover:text-emerald-700 bg-white hover:bg-emerald-50/60 rounded-2xl h-11 shadow-sm shadow-slate-200/50 mt-4 active:scale-95 transition-all"
              onClick={() => loadData(false)}
              disabled={loadingMore}
            >
              {loadingMore ? (
                <Loader2 className="h-4 w-4 animate-spin mr-2" />
              ) : (
                <ArrowDown className="h-4 w-4 mr-2" />
              )}
              {loadingMore ? "Memuat..." : "Muat Riwayat Lebih Banyak"}
            </Button>
          )}
          
          {!hasMore && logs.length > 0 && (
            <p className="text-[10px] text-center text-slate-400 font-medium pt-2 pb-6">
              - Seluruh riwayat aktivitas telah ditampilkan -
            </p>
          )}
        </div>
      )}
    </div>
  );
}