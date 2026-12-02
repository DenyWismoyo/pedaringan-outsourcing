"use client";

import { useEffect, useState, useCallback } from "react";
import { useRouter } from "next/navigation";
import { monitoringService, UnitMonitoringStats, MonthlyAttendanceRecord } from "@/services/monitoringService";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { 
  Users, Clock, LogOut, RefreshCw, AlertTriangle, Building, 
  Search, CalendarDays, FileBarChart, ArrowLeft,
  Loader2, ScrollText, Image as ImageIcon, Database
} from "lucide-react";
import { format } from "date-fns";
import { id as idLocale } from "date-fns/locale";
import { Input } from "@/components/ui/input";
import { toast } from "sonner";

// --- UTILS: CACHE HELPER ---
// Fungsi untuk memulihkan Date object yang berubah jadi string saat JSON.stringify
const reviveDate = (key: string, value: any) => {
    // Regex standar ISO Date
    if (typeof value === "string" && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}/.test(value)) {
        return new Date(value);
    }
    return value;
};

export default function MonitoringDashboard() {
  const router = useRouter();
  const [loading, setLoading] = useState(true);
  const [unitId, setUnitId] = useState<string | null>(null);
  const [isCachedData, setIsCachedData] = useState(false); // Indikator UI
  
  // State Data Harian
  const [dailyData, setDailyData] = useState<UnitMonitoringStats | null>(null);
  const [searchDaily, setSearchDaily] = useState("");

  // State Data Bulanan
  const [monthlyData, setMonthlyData] = useState<MonthlyAttendanceRecord[]>([]);
  const [selectedMonth, setSelectedMonth] = useState(new Date().getMonth());
  const [selectedYear, setSelectedYear] = useState(new Date().getFullYear());
  const [loadingMonthly, setLoadingMonthly] = useState(false);

  // 1. FETCH HARIAN DENGAN STRICT CACHE
  const loadDailyData = useCallback(async (id: string, forceRefresh = false) => {
    setLoading(true);
    const todayStr = format(new Date(), "yyyy-MM-dd");
    const cacheKey = `cache_daily_${id}_${todayStr}`;

    try {
      // A. Cek Cache Dulu (Kecuali dipaksa refresh)
      if (!forceRefresh) {
          const cachedRaw = sessionStorage.getItem(cacheKey);
          if (cachedRaw) {
              const cachedData = JSON.parse(cachedRaw, reviveDate); // Revive Date Objects
              setDailyData(cachedData);
              setLoading(false);
              setIsCachedData(true);
              // toast.info("Data dimuat dari memori lokal (Hemat Kuota)"); // Opsional: Feedback ke user
              return; // Stop, jangan fetch ke DB
          }
      }

      // B. Fetch Database (Jika cache kosong atau forceRefresh)
      const stats = await monitoringService.getUnitDailyStats(id);
      setDailyData(stats);
      setIsCachedData(false);

      // C. Simpan ke Cache
      try {
          // Bersihkan cache lama (opsional, untuk hemat storage)
          Object.keys(sessionStorage).forEach(k => {
             if (k.startsWith("cache_daily_") && k !== cacheKey) sessionStorage.removeItem(k);
          });
          sessionStorage.setItem(cacheKey, JSON.stringify(stats));
      } catch (e) { console.warn("Cache storage full"); }

    } catch (e) {
      console.error(e);
      toast.error("Gagal memuat data harian");
    } finally {
      setLoading(false);
    }
  }, []);

  // 2. FETCH BULANAN DENGAN STRICT CACHE
  const loadMonthlyData = useCallback(async (forceRefresh = false) => {
    if (!unitId) return;
    setLoadingMonthly(true);
    
    const cacheKey = `cache_monthly_${unitId}_${selectedMonth}_${selectedYear}`;

    try {
      // A. Cek Cache
      if (!forceRefresh) {
          const cachedRaw = sessionStorage.getItem(cacheKey);
          if (cachedRaw) {
              const cachedData = JSON.parse(cachedRaw, reviveDate);
              setMonthlyData(cachedData);
              setLoadingMonthly(false);
              return;
          }
      }

      // B. Fetch Database
      const report = await monitoringService.getUnitMonthlyReport(unitId, selectedMonth, selectedYear);
      setMonthlyData(report);

      // C. Simpan Cache
      try {
        sessionStorage.setItem(cacheKey, JSON.stringify(report));
      } catch (e) { console.warn("Cache storage full"); }

    } catch (e) {
      console.error(e);
      toast.error("Gagal memuat rekap bulanan");
    } finally {
      setLoadingMonthly(false);
    }
  }, [unitId, selectedMonth, selectedYear]);

  // 3. Setup Awal
  useEffect(() => {
    const id = sessionStorage.getItem("monitoring_session_id");
    if (!id) {
      router.push("/monitoring");
    } else {
      setUnitId(id);
      loadDailyData(id); // Default: Cek cache dulu
    }
  }, [router, loadDailyData]);

  // --- HANDLER UI ---
  const handleLogout = () => {
    sessionStorage.clear(); // Hapus semua cache saat logout
    router.push("/monitoring");
  };

  const handleForceRefreshDaily = () => {
      if (unitId) {
          loadDailyData(unitId, true); // true = Bypass Cache
          toast.success("Data diperbarui dari server");
      }
  };

  const handleForceRefreshMonthly = () => {
      loadMonthlyData(true); // true = Bypass Cache
      toast.success("Data rekap diperbarui");
  };

  const daysInMonth = new Date(selectedYear, selectedMonth + 1, 0).getDate();
  const dateHeaders = Array.from({ length: daysInMonth }, (_, i) => i + 1);

  // Filter Search Harian
  const filteredDailyWorkers = dailyData?.workers.filter(w => 
    w.name.toLowerCase().includes(searchDaily.toLowerCase()) || 
    w.position.toLowerCase().includes(searchDaily.toLowerCase())
  ) || [];

  const presentWorkers = filteredDailyWorkers.filter(w => w.status === 'present');

  const galleryWorkers = presentWorkers
    .filter(w => w.checkInPhoto)
    .sort((a, b) => {
        const timeA = a.checkInTime ? new Date(a.checkInTime).getTime() : 0;
        const timeB = b.checkInTime ? new Date(b.checkInTime).getTime() : 0;
        return timeB - timeA;
    });

  if (loading && !dailyData) {
    return (
        <div className="flex h-screen items-center justify-center flex-col gap-2 bg-slate-50">
            <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600"></div>
            <p className="text-sm text-slate-500">Menghubungkan ke Unit Kerja...</p>
        </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50 pb-20">
      {/* Header */}
      <header className="bg-white border-b sticky top-0 z-20 shadow-sm">
        <div className="container mx-auto max-w-7xl px-4 h-16 flex items-center justify-between">
          <div className="flex items-center gap-3">
             <div className="bg-blue-600 p-2 rounded-lg">
                <Building className="h-5 w-5 text-white" />
             </div>
             <div>
                <h1 className="font-bold text-slate-800 text-sm md:text-base line-clamp-1">
                   {dailyData?.unitName || "Unit Monitoring"}
                </h1>
                <div className="flex items-center gap-2">
                    <p className="text-[10px] text-slate-500 flex items-center gap-1">
                        <div className={`w-2 h-2 rounded-full ${isCachedData ? 'bg-amber-500' : 'bg-green-500 animate-pulse'}`}></div>
                        {isCachedData ? "Offline Cache" : "Live Data"}
                    </p>
                    {isCachedData && (
                        <span className="text-[10px] bg-slate-100 px-1.5 py-0.5 rounded-md text-slate-500 border border-slate-200">Hemat Data</span>
                    )}
                </div>
             </div>
          </div>
          
          <Button variant="ghost" size="sm" onClick={handleLogout} className="text-red-500 hover:bg-red-50 hover:text-red-600">
            <LogOut className="h-4 w-4 md:mr-2" /> 
            <span className="hidden md:inline">Keluar</span>
          </Button>
        </div>
      </header>

      <main className="container mx-auto max-w-7xl px-4 py-6">
        
        <Tabs defaultValue="daily" className="space-y-6">
            <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
                <TabsList className="grid w-full md:w-[600px] grid-cols-4">
                    <TabsTrigger value="daily">
                        <CalendarDays className="h-4 w-4 mr-2" /> Monitoring
                    </TabsTrigger>
                    <TabsTrigger value="gallery">
                        <ImageIcon className="h-4 w-4 mr-2" /> Galeri
                    </TabsTrigger>
                    <TabsTrigger value="activities">
                        <ScrollText className="h-4 w-4 mr-2" /> Aktivitas
                    </TabsTrigger>
                    <TabsTrigger value="monthly">
                        <FileBarChart className="h-4 w-4 mr-2" /> Rekap
                    </TabsTrigger>
                </TabsList>

                <p className="text-xs text-slate-500 font-mono bg-white px-3 py-1.5 rounded-xl border border-slate-200/90 shadow-xs">
                    {format(new Date(), "EEEE, dd MMMM yyyy", { locale: idLocale })}
                </p>
            </div>

            {/* TAB 1: MONITORING HARIAN */}
            <TabsContent value="daily" className="space-y-6 animate-in fade-in-50">
                {/* Summary Cards */}
                <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                    <Card className="bg-blue-50 border-blue-100 shadow-sm">
                        <CardContent className="p-4 text-center">
                            <p className="text-[10px] text-blue-600 font-bold uppercase mb-1">Total Personil</p>
                            <p className="text-2xl font-bold text-blue-900">{dailyData?.totalWorkers || 0}</p>
                        </CardContent>
                    </Card>
                    <Card className="bg-green-50 border-green-100 shadow-sm">
                        <CardContent className="p-4 text-center">
                            <p className="text-[10px] text-green-600 font-bold uppercase mb-1">Hadir Hari Ini</p>
                            <p className="text-2xl font-bold text-green-900">{dailyData?.presentCount || 0}</p>
                        </CardContent>
                    </Card>
                    <Card className="bg-amber-50 border-amber-100 shadow-sm">
                        <CardContent className="p-4 text-center">
                            <p className="text-[10px] text-amber-600 font-bold uppercase mb-1">Izin / Sakit</p>
                            <p className="text-2xl font-bold text-amber-900">{dailyData?.leaveCount || 0}</p>
                        </CardContent>
                    </Card>
                    <Card className="bg-red-50 border-red-100 shadow-sm">
                        <CardContent className="p-4 text-center">
                            <p className="text-[10px] text-red-600 font-bold uppercase mb-1">Belum Absen</p>
                            <p className="text-2xl font-bold text-red-900">{dailyData?.absentCount || 0}</p>
                        </CardContent>
                    </Card>
                </div>

                {/* Toolbar Harian */}
                <div className="flex gap-2 items-center bg-white p-2 rounded-xl border border-slate-200/90 shadow-xs">
                    <div className="relative flex-1">
                        <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
                        <Input 
                            placeholder="Cari personil..." 
                            className="pl-9 border-none focus-visible:ring-0"
                            value={searchDaily}
                            onChange={(e) => setSearchDaily(e.target.value)}
                        />
                    </div>
                    <div className="h-6 w-px bg-slate-200 mx-2"></div>
                    
                    {/* TOMBOL UPDATE MANUAL */}
                    <Button 
                        size="sm" 
                        variant="ghost" 
                        onClick={handleForceRefreshDaily} 
                        disabled={loading}
                        className="text-blue-600 hover:bg-blue-50"
                        title="Klik untuk mengambil data terbaru dari server"
                    >
                        <RefreshCw className={`mr-2 h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
                        {loading ? "Memuat..." : "Update Data"}
                    </Button>
                </div>

                {/* Grid Workers */}
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                    {filteredDailyWorkers.map(worker => {
                        const isPresent = worker.status === 'present';
                        const isLeave = worker.status === 'sick' || worker.status === 'permission';
                        
                        return (
                            <Card key={worker.workerId} className={`overflow-hidden transition-all hover:shadow-md ${
                                isPresent ? 'border-l-4 border-l-green-500' : 
                                isLeave ? 'border-l-4 border-l-amber-500' : 'border-l-4 border-l-red-300'
                            }`}>
                                <div className="p-4 flex gap-4">
                                    <Avatar className="h-12 w-12 border-2 border-slate-100">
                                        <AvatarImage src={worker.photoUrl} />
                                        <AvatarFallback className="bg-slate-200 text-slate-600 font-bold">
                                            {worker.name.substring(0,2).toUpperCase()}
                                        </AvatarFallback>
                                    </Avatar>
                                    <div className="flex-1 min-w-0">
                                        <div className="flex justify-between items-start mb-1">
                                            <h3 className="font-bold text-slate-800 truncate pr-2 text-sm">{worker.name}</h3>
                                            {isPresent ? (
                                                <Badge className="bg-green-100 text-green-700 hover:bg-green-200 border-none shrink-0 text-[10px] px-1.5">Hadir</Badge>
                                            ) : isLeave ? (
                                                <Badge className="bg-amber-100 text-amber-700 hover:bg-amber-200 border-none shrink-0 text-[10px] px-1.5">Izin</Badge>
                                            ) : (
                                                <Badge className="bg-red-50 text-red-500 hover:bg-red-100 border-red-100 shrink-0 text-[10px] px-1.5">Absen</Badge>
                                            )}
                                        </div>
                                        <p className="text-xs text-slate-500 mb-2 truncate">{worker.position}</p>
                                        
                                        {isPresent && worker.checkInTime ? (
                                            <div className="bg-slate-50 p-2 rounded text-xs space-y-1">
                                                <div className="flex items-center justify-between">
                                                    <span className="text-slate-500 flex items-center gap-1"><Clock className="h-3 w-3" /> Masuk</span>
                                                    <span className="font-mono font-bold text-slate-700">{format(worker.checkInTime, "HH:mm")}</span>
                                                </div>
                                                {worker.checkOutTime && (
                                                    <div className="flex items-center justify-between">
                                                        <span className="text-slate-500 flex items-center gap-1"><LogOut className="h-3 w-3" /> Pulang</span>
                                                        <span className="font-mono font-bold text-slate-700">{format(worker.checkOutTime, "HH:mm")}</span>
                                                    </div>
                                                )}
                                                {worker.isLate && (
                                                    <div className="flex items-center gap-1 text-red-500 pt-1 border-t border-slate-200 mt-1">
                                                        <AlertTriangle className="h-3 w-3" />
                                                        <span className="italic">Terlambat</span>
                                                    </div>
                                                )}
                                            </div>
                                        ) : isLeave ? (
                                            <div className="bg-amber-50 p-2 rounded text-xs text-amber-700 italic border border-amber-100">
                                                "{worker.activityLog || "Sedang berhalangan hadir"}"
                                            </div>
                                        ) : (
                                            <div className="text-xs text-slate-400 italic pt-1 pl-1">
                                                Belum melakukan absensi hari ini.
                                            </div>
                                        )}
                                    </div>
                                </div>
                            </Card>
                        );
                    })}
                    {filteredDailyWorkers.length === 0 && (
                        <div className="col-span-full py-12 text-center text-slate-400 bg-white rounded-xl border border-dashed border-slate-200">
                            <Users className="h-10 w-10 mx-auto mb-2 opacity-20" />
                            <p>Tidak ada personil ditemukan.</p>
                        </div>
                    )}
                </div>
            </TabsContent>
            
            {/* TAB 2: GALERI VISUAL */}
            <TabsContent value="gallery" className="space-y-4 animate-in fade-in-50">
                <Card className="border-none shadow-sm bg-transparent">
                    <CardContent className="p-0">
                        <div className="flex justify-between items-center mb-4">
                            <div>
                                <h3 className="font-bold text-slate-700">Galeri Foto Masuk</h3>
                                <p className="text-xs text-slate-500">Validasi visual kehadiran personil hari ini.</p>
                            </div>
                            <div className="flex items-center gap-3">
                                {isCachedData && (
                                    <p className="text-[10px] text-amber-600 italic">Menampilkan foto dari cache</p>
                                )}
                                <Badge variant="outline" className="bg-white">
                                    {galleryWorkers.length} Foto
                                </Badge>
                            </div>
                        </div>

                        {galleryWorkers.length === 0 ? (
                            <div className="p-12 text-center bg-white rounded-xl border border-dashed border-slate-200 text-slate-400">
                                <ImageIcon className="h-12 w-12 mx-auto mb-3 opacity-20" />
                                <p>Belum ada foto check-in masuk hari ini.</p>
                            </div>
                        ) : (
                            <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-5 gap-4">
                                {galleryWorkers.map((worker) => (
                                    <div key={worker.workerId} className="group relative aspect-[3/4] rounded-xl overflow-hidden bg-slate-200 shadow-sm border border-slate-100 hover:shadow-lg transition-all">
                                        <img 
                                            src={worker.checkInPhoto} 
                                            alt={worker.name} 
                                            className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-110"
                                            loading="lazy" 
                                        />
                                        <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-transparent to-transparent opacity-80 group-hover:opacity-100 transition-opacity" />
                                        <div className="absolute bottom-0 left-0 right-0 p-3 text-white">
                                            <div className="flex justify-between items-end">
                                                <div className="flex-1 min-w-0">
                                                    <p className="font-bold text-xs truncate leading-tight">{worker.name}</p>
                                                    <p className="text-[10px] text-slate-300 truncate">{worker.position}</p>
                                                </div>
                                                {worker.checkInTime && (
                                                    <Badge className={`ml-2 text-[10px] h-5 border-none ${worker.isLate ? 'bg-red-500 text-white' : 'bg-green-500 text-white'}`}>
                                                        {format(worker.checkInTime, "HH:mm")}
                                                    </Badge>
                                                )}
                                            </div>
                                        </div>
                                    </div>
                                ))}
                            </div>
                        )}
                    </CardContent>
                </Card>
            </TabsContent>

            {/* TAB 3: JURNAL AKTIVITAS */}
            <TabsContent value="activities" className="space-y-4 animate-in fade-in-50">
                <Card className="border-none shadow-sm">
                    <CardContent className="p-0 bg-white rounded-xl border border-slate-200/90 overflow-hidden shadow-xs">
                        <div className="p-4 bg-slate-50 border-b border-slate-200 flex justify-between items-center">
                            <div>
                                <h3 className="font-bold text-slate-700">Jurnal Aktivitas Harian</h3>
                                <p className="text-xs text-slate-500">Log kegiatan personil yang hadir hari ini.</p>
                            </div>
                            <Badge variant="outline" className="bg-white">
                                {presentWorkers.length} Catatan
                            </Badge>
                        </div>
                        
                        <div className="overflow-x-auto">
                            <table className="w-full text-sm text-left">
                                <thead className="bg-slate-50 text-slate-500 border-b border-slate-200">
                                    <tr>
                                        <th className="px-4 py-3 font-medium w-[120px]">Waktu</th>
                                        <th className="px-4 py-3 font-medium w-[200px]">Personil</th>
                                        <th className="px-4 py-3 font-medium">Uraian Aktivitas</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-slate-100">
                                    {presentWorkers.length === 0 ? (
                                        <tr>
                                            <td colSpan={3} className="px-4 py-8 text-center text-slate-400 italic">
                                                Belum ada personil yang hadir atau mengisi aktivitas hari ini.
                                            </td>
                                        </tr>
                                    ) : (
                                        presentWorkers.map((worker) => (
                                            <tr key={worker.workerId} className="hover:bg-slate-50/50">
                                                <td className="px-4 py-3 align-top">
                                                    <div className="flex flex-col gap-1">
                                                        <span className="font-mono text-green-700 font-bold bg-green-50 px-2 py-0.5 rounded w-fit text-xs">
                                                            {worker.checkInTime ? format(worker.checkInTime, "HH:mm") : "-"}
                                                        </span>
                                                        {worker.checkOutTime && (
                                                             <span className="font-mono text-slate-500 bg-slate-100 px-2 py-0.5 rounded w-fit text-xs">
                                                                {format(worker.checkOutTime, "HH:mm")}
                                                             </span>
                                                        )}
                                                    </div>
                                                </td>
                                                <td className="px-4 py-3 align-top">
                                                    <div className="flex items-center gap-3">
                                                        <Avatar className="h-8 w-8 border border-slate-100">
                                                            <AvatarImage src={worker.photoUrl} />
                                                            <AvatarFallback className="text-xs bg-slate-200">
                                                                {worker.name.substring(0,2).toUpperCase()}
                                                            </AvatarFallback>
                                                        </Avatar>
                                                        <div>
                                                            <div className="font-medium text-slate-700">{worker.name}</div>
                                                            <div className="text-xs text-slate-400">{worker.position}</div>
                                                        </div>
                                                    </div>
                                                </td>
                                                <td className="px-4 py-3 align-top">
                                                    {(!worker.activityLog || worker.activityLog === "-" || worker.activityLog === "") ? (
                                                        <span className="text-slate-300 italic text-xs">Belum ada catatan aktivitas.</span>
                                                    ) : (
                                                        <p className="text-slate-600 leading-relaxed whitespace-pre-wrap">
                                                            {worker.activityLog}
                                                        </p>
                                                    )}
                                                </td>
                                            </tr>
                                        ))
                                    )}
                                </tbody>
                            </table>
                        </div>
                    </CardContent>
                </Card>
            </TabsContent>

            {/* TAB 4: REKAP BULANAN */}
            <TabsContent value="monthly" className="space-y-4 animate-in fade-in-50">
                
                {/* Filter Bulan */}
                <Card className="border-none shadow-sm">
                    <CardContent className="p-4 flex flex-col md:flex-row gap-4 items-center bg-white rounded-xl border border-slate-200/90 shadow-xs">
                        <div className="flex gap-2 w-full md:w-auto">
                            <Select value={selectedMonth.toString()} onValueChange={(v) => setSelectedMonth(Number(v))}>
                                <SelectTrigger className="w-[140px]">
                                    <SelectValue placeholder="Bulan" />
                                </SelectTrigger>
                                <SelectContent>
                                    {Array.from({length: 12}, (_, i) => (
                                        <SelectItem key={i} value={i.toString()}>
                                            {format(new Date(2024, i, 1), "MMMM", { locale: idLocale })}
                                        </SelectItem>
                                    ))}
                                </SelectContent>
                            </Select>
                            <Select value={selectedYear.toString()} onValueChange={(v) => setSelectedYear(Number(v))}>
                                <SelectTrigger className="w-[100px]">
                                    <SelectValue placeholder="Tahun" />
                                </SelectTrigger>
                                <SelectContent>
                                    {[new Date().getFullYear() - 1, new Date().getFullYear(), new Date().getFullYear() + 1].map(y => (
                                        <SelectItem key={y} value={y.toString()}>{y}</SelectItem>
                                    ))}
                                </SelectContent>
                            </Select>
                        </div>
                        
                        {/* BUTTON UPDATE BULANAN */}
                        <Button 
                            onClick={() => unitId && loadMonthlyData(true) /* Force Update */} 
                            disabled={loadingMonthly} 
                            className="w-full md:w-auto bg-blue-600 hover:bg-blue-700"
                        >
                            {loadingMonthly ? <Loader2 className="animate-spin mr-2 h-4 w-4" /> : <Database className="mr-2 h-4 w-4" />}
                            Ambil Data Server
                        </Button>
                        
                        <div className="flex-1 text-right hidden md:block">
                            <div className="inline-flex gap-4 text-[10px] text-slate-500">
                                <span className="flex items-center gap-1"><div className="w-2 h-2 rounded-full bg-green-500"></div> Hadir</span>
                                <span className="flex items-center gap-1"><div className="w-2 h-2 rounded-full bg-amber-500"></div> Sakit/Izin</span>
                                <span className="flex items-center gap-1"><div className="w-2 h-2 rounded-full bg-red-500"></div> Alpha</span>
                            </div>
                        </div>
                    </CardContent>
                </Card>

                {/* MATRIX TABLE */}
                <div className="bg-white rounded-xl border border-slate-200/90 shadow-xs overflow-hidden">
                    <div className="overflow-x-auto">
                        <table className="w-full text-xs text-left">
                            <thead className="bg-slate-100 text-slate-600 font-bold border-b border-slate-200">
                                <tr>
                                    <th className="p-3 min-w-[150px] sticky left-0 bg-slate-100 z-10">Nama Personil</th>
                                    {dateHeaders.map(d => (
                                        <th key={d} className="p-1 min-w-[28px] text-center border-l border-slate-200">{d}</th>
                                    ))}
                                    <th className="p-2 text-center border-l border-slate-200 min-w-[50px] bg-green-50 text-green-700">H</th>
                                    <th className="p-2 text-center min-w-[50px] bg-amber-50 text-amber-700">S/I</th>
                                    <th className="p-2 text-center min-w-[50px] bg-red-50 text-red-700">A</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100">
                                {loadingMonthly ? (
                                    <tr>
                                        <td colSpan={daysInMonth + 5} className="p-8 text-center text-slate-400">
                                            <Loader2 className="h-6 w-6 animate-spin mx-auto mb-2" />
                                            Sedang menyusun laporan bulanan...
                                        </td>
                                    </tr>
                                ) : monthlyData.length === 0 ? (
                                    <tr>
                                        <td colSpan={daysInMonth + 5} className="p-8 text-center text-slate-400 italic">
                                            Klik "Ambil Data Server" untuk melihat rekap terbaru.
                                        </td>
                                    </tr>
                                ) : (
                                    monthlyData.map((record) => (
                                        <tr key={record.workerId} className="hover:bg-slate-50">
                                            <td className="p-3 font-medium text-slate-700 sticky left-0 bg-white border-r z-10 shadow-[2px_0_5px_-2px_rgba(0,0,0,0.1)]">
                                                <div className="truncate w-[140px]">{record.workerName}</div>
                                                <div className="text-[10px] text-slate-400 truncate w-[140px]">{record.position}</div>
                                            </td>
                                            {dateHeaders.map(d => {
                                                const log = record.attendanceMap[d];
                                                let cellClass = "bg-slate-50/50 text-slate-300"; // Default Alpha/Empty
                                                let content = "•";

                                                if (log) {
                                                    if (log.status === 'present') {
                                                        cellClass = log.isLate ? "bg-yellow-100 text-yellow-700 font-bold" : "bg-green-100 text-green-700 font-bold";
                                                        content = "H";
                                                    } else if (log.status === 'sick') {
                                                        cellClass = "bg-blue-100 text-blue-700";
                                                        content = "S";
                                                    } else if (log.status === 'permission') {
                                                        cellClass = "bg-amber-100 text-amber-700";
                                                        content = "I";
                                                    }
                                                }

                                                return (
                                                    <td key={d} className={`p-1 text-center border-l border-slate-100 ${cellClass}`} title={log?.time || "Tidak Hadir"}>
                                                        {content}
                                                    </td>
                                                );
                                            })}
                                            <td className="p-2 text-center font-bold bg-green-50/50 text-green-700 border-l">{record.summary.hadir}</td>
                                            <td className="p-2 text-center font-bold bg-amber-50/50 text-amber-700">{record.summary.sakit + record.summary.izin}</td>
                                            <td className="p-2 text-center font-bold bg-red-50/50 text-red-700">{daysInMonth - (record.summary.hadir + record.summary.sakit + record.summary.izin)}</td>
                                        </tr>
                                    ))
                                )}
                            </tbody>
                        </table>
                    </div>
                </div>
            </TabsContent>
        </Tabs>
      </main>
    </div>
  );
}