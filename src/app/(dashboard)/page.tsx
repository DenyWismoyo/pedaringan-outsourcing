"use client";

import { useEffect, useState, useMemo } from "react";
import { 
  Users, 
  Briefcase, 
  Clock, 
  AlertTriangle,
  FileText,
  TrendingUp,
  MapPin,
  CheckCircle2,
  Building2,
  Wallet,
  Loader2
} from "lucide-react";
import { 
  Card, 
  CardContent, 
  CardHeader, 
  CardTitle, 
  CardDescription 
} from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { Button } from "@/components/ui/button";
import { ScrollArea } from "@/components/ui/scroll-area";
import { toast } from "sonner";
import { useRouter } from "next/navigation";
import { format, isValid } from "date-fns"; 
import { id as idLocale } from "date-fns/locale";

// Services
import { workerService } from "@/services/workerService";
import { spkService } from "@/services/spkService";
import { attendanceService } from "@/services/attendanceService";
import { documentService } from "@/services/documentService";

// Types
import { CompanyDocument } from "@/types/company-document";
import { AttendanceLog } from "@/types/attendance"; 
import { SPK } from "@/types/spk";

interface DashboardStats {
  workers: {
    active: number;
    onDuty: number;
    available: number;
  };
  attendance: {
    present: number;
    late: number;
    permission: number; 
    alpha: number; 
    percentage: number;
  };
  spk: {
    active: number;
    expiring: number; 
    totalValue: number; 
  };
  manpower: {
    totalQuota: number;
    filledQuota: number;
    gap: number; 
  };
  legal: {
    expiringDocs: CompanyDocument[]; 
  };
  todayLogs: AttendanceLog[]; 
}

export default function DashboardPage() {
  const router = useRouter();
  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let isMounted = true;

    const loadDashboardData = async () => {
      try {
        // EFISIENSI 1: Menggunakan Promise.allSettled agar parallel
        const results = await Promise.allSettled([
            workerService.getWorkerDashboardStats(), // Menggunakan count server-side (Hemat)
            attendanceService.getDashboardStats(),   // Hanya fetch log hari ini
            spkService.getActiveSPK(),               // EFISIENSI 2: Hanya ambil SPK Aktif (Bukan semua)
            documentService.getDocuments()           // Dokumen biasanya tidak terlalu banyak, jadi aman fetch all
        ]);

        if (!isMounted) return;

        // Helper safe extract
        const getResult = <T,>(res: PromiseSettledResult<T>, defaultVal: T): T => {
            return res.status === 'fulfilled' ? res.value : defaultVal;
        };

        const workerStats = getResult(results[0], { totalActive: 0, onDuty: 0, available: 0 });
        const attendanceStats = getResult(results[1], { present: 0, late: 0, permission: 0, recentLogs: [] });
        const activeSpks = getResult<SPK[]>(results[2], []); // Data ini sekarang sudah pasti status 'active' saja
        const documents = getResult<CompanyDocument[]>(results[3], []);

        // 2. Analisa SPK & Manpower (Kalkulasi Client Side sekarang lebih ringan karena data filtered)
        let totalContractValue = 0;
        let totalQuota = 0;
        let expiringSpkCount = 0;

        const now = new Date();

        activeSpks.forEach(spk => {
          // Hitung Nilai Kontrak
          if (spk.contractValue) totalContractValue += spk.contractValue;
          
          // Hitung Quota Manpower
          if (spk.requirements) {
             spk.requirements.forEach(req => totalQuota += req.quota || 0);
          }

          // Cek Expiring (30 Hari)
          if (spk.endDate) {
            const endDate = new Date(spk.endDate as any); 
            if (isValid(endDate)) {
               const diffTime = endDate.getTime() - now.getTime();
               const daysLeft = Math.ceil(diffTime / (1000 * 3600 * 24));
               if (daysLeft <= 30 && daysLeft >= 0) expiringSpkCount++;
            }
          }
        });
        
        // 3. Kalkulasi Persentase
        const filledQuota = workerStats.onDuty; 
        const totalOnDuty = workerStats.onDuty; // Base untuk persentase kehadiran

        // Hitung Alpha: Mereka yang bertugas (OnDuty) tapi belum absen (Present/Sick/Permission)
        // Note: Logic ini estimasi kasar, realnya harus cek jadwal shift
        const recordedAttendance = attendanceStats.present + attendanceStats.permission;
        const alphaCount = Math.max(0, totalOnDuty - recordedAttendance);
        
        const attendanceRate = totalOnDuty > 0 
          ? Math.round((attendanceStats.present / totalOnDuty) * 100) 
          : 0;

        // 4. Analisa Dokumen Legal
        const expiringDocs = documents.filter(doc => doc.status === 'warning' || doc.status === 'expired');

        setStats({
          workers: {
            active: workerStats.totalActive,
            onDuty: workerStats.onDuty,
            available: workerStats.available
          },
          attendance: {
            present: attendanceStats.present,
            late: attendanceStats.late,
            permission: attendanceStats.permission,
            alpha: alphaCount,
            percentage: Math.min(100, attendanceRate) // Cap at 100%
          },
          spk: {
            active: activeSpks.length,
            expiring: expiringSpkCount,
            totalValue: totalContractValue
          },
          manpower: {
            totalQuota,
            filledQuota,
            gap: Math.max(0, totalQuota - filledQuota)
          },
          legal: {
            expiringDocs
          },
          todayLogs: attendanceStats.recentLogs 
        });

      } catch (error) {
        console.error("Dashboard Error:", error);
        toast.error("Gagal memuat data dashboard");
      } finally {
        if (isMounted) setLoading(false);
      }
    };

    loadDashboardData();

    return () => { isMounted = false; };
  }, []);

  if (loading) {
    return (
      <div className="flex h-[80vh] items-center justify-center flex-col gap-4">
        <Loader2 className="h-10 w-10 animate-spin text-indigo-600" />
        <p className="text-slate-500 font-medium">Mengambil ringkasan data...</p>
      </div>
    );
  }

  if (!stats) return null;

  return (
    <div className="space-y-6 pb-12 animate-in fade-in duration-500">
      {/* 1. HEADER */}
      <div className="admin-page-header">
        <div>
          <h1 className="admin-page-title">Executive Dashboard</h1>
          <p className="admin-page-subtitle">Ringkasan analitik operasional, manpower terisi, dan stabilitas proyek dinas.</p>
        </div>
        <div className="flex items-center gap-2 bg-white dark:bg-slate-900 px-3.5 py-2 rounded-xl border border-slate-200/80 dark:border-slate-800 shadow-sm">
          <Clock className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />
          <span className="text-xs md:text-sm font-semibold text-slate-700 dark:text-slate-200">
            {format(new Date(), "EEEE, dd MMMM yyyy", { locale: idLocale })}
          </span>
        </div>
      </div>

      {/* 2. QUICK ACTION SHORTCUTS (Mobile & Desktop) */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
        <Button 
          variant="outline" 
          className="admin-card justify-start h-11 px-3 text-xs font-semibold text-slate-700 hover:text-indigo-600 hover:border-indigo-200 hover:bg-indigo-50/50"
          onClick={() => router.push('/attendance?tab=monitor')}
        >
          <CheckCircle2 className="h-4 w-4 text-emerald-600 mr-2 shrink-0" />
          <span className="truncate">Monitoring Presensi</span>
        </Button>
        <Button 
          variant="outline" 
          className="admin-card justify-start h-11 px-3 text-xs font-semibold text-slate-700 hover:text-indigo-600 hover:border-indigo-200 hover:bg-indigo-50/50"
          onClick={() => router.push('/workers')}
        >
          <Users className="h-4 w-4 text-blue-600 mr-2 shrink-0" />
          <span className="truncate">Data Personil</span>
        </Button>
        <Button 
          variant="outline" 
          className="admin-card justify-start h-11 px-3 text-xs font-semibold text-slate-700 hover:text-indigo-600 hover:border-indigo-200 hover:bg-indigo-50/50"
          onClick={() => router.push('/spk')}
        >
          <Briefcase className="h-4 w-4 text-purple-600 mr-2 shrink-0" />
          <span className="truncate">Kontrak SPK</span>
        </Button>
        <Button 
          variant="outline" 
          className="admin-card justify-start h-11 px-3 text-xs font-semibold text-slate-700 hover:text-indigo-600 hover:border-indigo-200 hover:bg-indigo-50/50"
          onClick={() => router.push('/espj')}
        >
          <Wallet className="h-4 w-4 text-amber-600 mr-2 shrink-0" />
          <span className="truncate">Payroll & E-SPJ</span>
        </Button>
      </div>

      {/* 3. MODERN KEY METRICS CARDS */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {/* Total Pegawai Aktif */}
        <div className="admin-stat-card group">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold uppercase tracking-wider text-slate-400">Personil Aktif</span>
            <div className="p-2.5 bg-blue-50 dark:bg-blue-950/40 text-blue-600 rounded-xl group-hover:scale-110 transition-transform">
              <Users className="h-5 w-5" />
            </div>
          </div>
          <div className="mt-3">
            <div className="text-3xl font-black tracking-tight text-slate-900 dark:text-white tabular-nums">
              {stats.workers.active}
            </div>
            <div className="flex items-center justify-between text-xs font-medium mt-2 pt-2 border-t border-slate-100 dark:border-slate-800">
              <span className="text-emerald-600 flex items-center gap-1">
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" /> {stats.workers.onDuty} Bertugas
              </span>
              <span className="text-slate-400 font-mono">
                {stats.workers.available} Ready
              </span>
            </div>
          </div>
        </div>

        {/* Kehadiran Hari Ini */}
        <div className="admin-stat-card group">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold uppercase tracking-wider text-slate-400">Kehadiran Hari Ini</span>
            <div className="p-2.5 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-600 rounded-xl group-hover:scale-110 transition-transform">
              <CheckCircle2 className="h-5 w-5" />
            </div>
          </div>
          <div className="mt-3">
            <div className="flex items-baseline gap-2">
              <span className="text-3xl font-black tracking-tight text-slate-900 dark:text-white tabular-nums">
                {stats.attendance.percentage}%
              </span>
              <span className="text-xs text-slate-400 font-medium">
                ({stats.attendance.present}/{stats.workers.onDuty})
              </span>
            </div>
            <Progress 
              value={stats.attendance.percentage} 
              className="h-1.5 mt-3 bg-emerald-100 dark:bg-emerald-950 [&>*]:bg-emerald-600 rounded-full" 
            />
          </div>
        </div>

        {/* Kontrak SPK Aktif */}
        <div className="admin-stat-card group">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold uppercase tracking-wider text-slate-400">Proyek SPK Aktif</span>
            <div className="p-2.5 bg-purple-50 dark:bg-purple-950/40 text-purple-600 rounded-xl group-hover:scale-110 transition-transform">
              <Briefcase className="h-5 w-5" />
            </div>
          </div>
          <div className="mt-3">
            <div className="text-3xl font-black tracking-tight text-slate-900 dark:text-white tabular-nums">
              {stats.spk.active} <span className="text-xs font-normal text-slate-400">SPK</span>
            </div>
            <div className="flex items-center gap-1.5 text-xs text-slate-500 font-medium mt-2 pt-2 border-t border-slate-100 dark:border-slate-800">
              <Wallet className="h-3.5 w-3.5 text-purple-500" />
              <span>Rp {(stats.spk.totalValue / 1000000).toFixed(0)} Juta Nilai Kontrak</span>
            </div>
          </div>
        </div>

        {/* Dokumen Warning */}
        <div className={`admin-stat-card group ${stats.legal.expiringDocs.length > 0 ? 'bg-amber-50/30 border-amber-200/80' : ''}`}>
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold uppercase tracking-wider text-slate-400">Legalitas & Arsip</span>
            <div className={`p-2.5 rounded-xl group-hover:scale-110 transition-transform ${stats.legal.expiringDocs.length > 0 ? 'bg-amber-100 text-amber-700' : 'bg-slate-100 text-slate-500'}`}>
              <AlertTriangle className="h-5 w-5" />
            </div>
          </div>
          <div className="mt-3">
            <div className="text-3xl font-black tracking-tight text-slate-900 dark:text-white tabular-nums">
              {stats.legal.expiringDocs.length}
            </div>
            <div className="flex items-center justify-between text-xs mt-2 pt-2 border-t border-slate-100 dark:border-slate-800">
              <span className="text-slate-500 truncate">
                {stats.legal.expiringDocs.length > 0 ? 'Perlu perpanjangan' : 'Semua dokumen valid'}
              </span>
              {stats.legal.expiringDocs.length > 0 && (
                <button 
                  className="text-amber-700 font-bold hover:underline"
                  onClick={() => router.push('/legal-documents')}
                >
                  Cek &rarr;
                </button>
              )}
            </div>
          </div>
        </div>
      </div>

      <div className="grid gap-6 md:grid-cols-7">
        
        {/* 2. OPERATIONAL STATUS (LEFT COLUMN) */}
        <div className="md:col-span-4 space-y-6">
          {/* Manpower Health */}
          <div className="admin-card p-5">
            <div className="flex items-center justify-between mb-4">
              <div>
                <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
                  <Users className="h-5 w-5 text-indigo-600" /> Manpower Health
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">Pemenuhan kuota personil pada proyek berjalan.</p>
              </div>
            </div>
            
            <div className="grid grid-cols-3 gap-3 text-center mb-5">
              <div className="p-3 bg-slate-50 dark:bg-slate-800/50 rounded-xl border border-slate-100">
                <p className="text-[11px] text-slate-500 font-bold uppercase tracking-wider">Kebutuhan</p>
                <p className="text-2xl font-black text-slate-800 dark:text-white tabular-nums mt-0.5">{stats.manpower.totalQuota}</p>
              </div>
              <div className="p-3 bg-emerald-50/80 dark:bg-emerald-950/30 rounded-xl border border-emerald-100">
                <p className="text-[11px] text-emerald-600 font-bold uppercase tracking-wider">Terisi</p>
                <p className="text-2xl font-black text-emerald-700 dark:text-emerald-400 tabular-nums mt-0.5">{stats.manpower.filledQuota}</p>
              </div>
              <div className="p-3 bg-rose-50/80 dark:bg-rose-950/30 rounded-xl border border-rose-100">
                <p className="text-[11px] text-rose-600 font-bold uppercase tracking-wider">Kurang (Gap)</p>
                <p className="text-2xl font-black text-rose-700 dark:text-rose-400 tabular-nums mt-0.5">{stats.manpower.gap}</p>
              </div>
            </div>
            
            <div className="space-y-2">
              <div className="flex justify-between text-xs font-semibold">
                <span className="text-slate-600">Fulfillment Rate</span>
                <span className="text-indigo-600 font-bold">
                  {stats.manpower.totalQuota > 0 ? Math.round((stats.manpower.filledQuota / stats.manpower.totalQuota) * 100) : 0}%
                </span>
              </div>
              <Progress 
                value={stats.manpower.totalQuota > 0 ? (stats.manpower.filledQuota / stats.manpower.totalQuota) * 100 : 0} 
                className="h-2 rounded-full bg-slate-100 [&>*]:bg-indigo-600" 
              />
              {stats.manpower.gap > 0 && (
                 <p className="text-xs text-amber-700 bg-amber-50 p-2.5 rounded-xl border border-amber-200/60 flex items-center gap-1.5 mt-3">
                   <TrendingUp className="h-4 w-4 shrink-0 text-amber-600" /> 
                   Segera lakukan rekrutmen atau penugasan untuk {stats.manpower.gap} posisi kosong.
                 </p>
              )}
            </div>
          </div>

          {/* Activity Log Feed */}
          <div className="admin-card p-5">
            <div className="flex items-center justify-between mb-4">
              <div>
                <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
                  <MapPin className="h-5 w-5 text-blue-600" /> Live Presensi Feed
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">5 aktivitas presensi terakhir hari ini.</p>
              </div>
            </div>
            
            {stats.todayLogs.length === 0 ? (
              <div className="text-center py-10 text-slate-400 bg-slate-50/50 rounded-xl border border-dashed border-slate-200">
                <Clock className="h-8 w-8 mx-auto mb-2 opacity-40" />
                Belum ada presensi masuk hari ini.
              </div>
            ) : (
              <div className="space-y-3">
                {stats.todayLogs.map((log) => (
                  <div key={log.id} className="flex items-start gap-3 p-2.5 rounded-xl hover:bg-slate-50 transition-colors border border-transparent hover:border-slate-100">
                    <div className={`p-2 rounded-xl shrink-0 ${log.status === 'present' ? 'bg-emerald-50 text-emerald-600' : 'bg-amber-50 text-amber-600'}`}>
                       {log.status === 'present' ? <CheckCircle2 className="h-4 w-4" /> : <Clock className="h-4 w-4" />}
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-bold text-slate-800 truncate">{log.workerName}</p>
                      <p className="text-xs text-slate-500 flex items-center gap-1 truncate">
                        <Building2 className="h-3 w-3 shrink-0" /> {log.spkTitle || "Lokasi Umum"}
                      </p>
                    </div>
                    <div className="text-right shrink-0">
                      <p className="text-xs font-bold text-slate-700 font-mono">
                        {log.checkInTime && isValid(new Date(log.checkInTime)) 
                          ? format(new Date(log.checkInTime), "HH:mm") 
                          : "-"}
                      </p>
                      <span className={`text-[10px] px-2 py-0.5 rounded-full font-semibold ${log.isLate ? 'bg-rose-50 text-rose-600 border border-rose-200' : 'bg-emerald-50 text-emerald-600 border border-emerald-200'}`}>
                        {log.isLate ? 'Terlambat' : 'Tepat Waktu'}
                      </span>
                    </div>
                  </div>
                ))}
                <Button variant="outline" size="sm" className="w-full text-xs font-semibold h-10 rounded-xl border-slate-200 hover:bg-slate-50 text-slate-700 mt-2" onClick={() => router.push('/attendance')}>
                  Lihat Semua Aktivitas &rarr;
                </Button>
              </div>
            )}
          </div>
        </div>

        {/* 3. ALERTS & ACTIONS (RIGHT COLUMN) */}
        <div className="md:col-span-3 space-y-6">
           
           {/* Quick Stats Grid */}
           <div className="grid grid-cols-2 gap-3">
              <div className="admin-card p-4 text-center border-l-4 border-l-rose-500">
                 <p className="text-xs text-rose-600 font-bold uppercase tracking-wider mb-1">Terlambat</p>
                 <p className="text-3xl font-black text-rose-700 tabular-nums">{stats.attendance.late}</p>
              </div>
              <div className="admin-card p-4 text-center border-l-4 border-l-sky-500">
                 <p className="text-xs text-sky-600 font-bold uppercase tracking-wider mb-1">Izin / Sakit</p>
                 <p className="text-3xl font-black text-sky-700 tabular-nums">{stats.attendance.permission}</p>
              </div>
           </div>

           {/* Legalitas Expiring List */}
           <div className="admin-card p-5">
              <div className="pb-3 border-b border-slate-100 mb-3">
                 <h4 className="text-sm font-bold flex items-center gap-2 text-slate-800">
                    <AlertTriangle className="h-4 w-4 text-amber-500" />
                    Perlu Perhatian (Dokumen)
                 </h4>
              </div>
              <ScrollArea className="h-[200px]">
                 <div className="pr-3">
                    {stats.legal.expiringDocs.length === 0 ? (
                       <p className="text-sm text-green-600 flex items-center gap-2 py-4">
                          <CheckCircle2 className="h-4 w-4" /> Semua dokumen valid & aktif.
                       </p>
                    ) : (
                       <div className="space-y-2.5">
                          {stats.legal.expiringDocs.map(doc => (
                             <div key={doc.id} className="flex items-center gap-3 bg-slate-50 border border-slate-100 p-2.5 rounded-xl">
                                <FileText className="h-7 w-7 text-amber-600 bg-amber-50 p-1 rounded-lg shrink-0" />
                                <div className="flex-1 overflow-hidden">
                                   <p className="text-xs font-bold text-slate-800 truncate" title={doc.title}>{doc.title}</p>
                                   <p className="text-[11px] text-rose-600 font-medium">
                                      Exp: {doc.expiryDate ? format(new Date(doc.expiryDate), "dd MMM yyyy") : "-"}
                                   </p>
                                </div>
                             </div>
                          ))}
                       </div>
                    )}
                 </div>
              </ScrollArea>
           </div>

           {/* Kontrak Akan Habis */}
           {stats.spk.expiring > 0 && (
              <div className="bg-orange-50 border border-orange-200 rounded-lg p-4 flex items-start gap-3">
                 <AlertTriangle className="h-5 w-5 text-orange-600 shrink-0 mt-0.5" />
                 <div>
                    <h4 className="font-bold text-orange-800 text-sm">Kontrak Proyek Segera Habis</h4>
                    <p className="text-xs text-orange-700 mt-1">
                       Terdapat {stats.spk.expiring} SPK yang akan berakhir dalam 30 hari ke depan. Segera siapkan adendum atau perpanjangan.
                    </p>
                    <Button 
                      size="sm" 
                      variant="outline" 
                      className="mt-2 h-7 text-xs border-orange-300 text-orange-700 hover:bg-orange-100"
                      onClick={() => router.push('/spk')}
                    >
                       Cek Manajemen SPK
                    </Button>
                 </div>
              </div>
           )}

        </div>
      </div>
    </div>
  );
}