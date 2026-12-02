"use client";

import { useState, useEffect } from "react";
import { spkService } from "@/services/spkService";
import { useQueryParams } from "@/hooks/use-query-params";
import { SPK } from "@/types/spk";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { 
  Plus, UserX, LayoutGrid, List, Building2, FileText, CheckSquare, ShieldAlert, ShieldCheck
} from "lucide-react";
import { AttendanceApproval } from "@/components/attendance/attendance-approval";
import { AttendanceRevisionDialog } from "@/components/attendance/attendance-revision-dialog";
import { AttendanceRealtimeMonitor } from "@/components/attendance/attendance-realtime-monitor"; 
import { AttendanceMissingMonitor } from "@/components/attendance/attendance-missing-monitor"; 
import { AttendanceLogStream } from "@/components/attendance/attendance-log-stream";
import { AttendanceLeaveReport } from "@/components/attendance/attendance-leave-report";
import { AttendanceExceptionQueue } from "@/components/attendance/attendance-exception-queue";
import { AttendancePatrolTab } from "@/components/attendance/attendance-patrol-tab";
import { collection, query, where, onSnapshot } from "firebase/firestore"; 
import { db } from "@/lib/firebase";

export default function AttendancePage() {
  const [spkList, setSpkList] = useState<SPK[]>([]);
  const { get, setQuery } = useQueryParams();
  const activeTab = get("tab") || 'monitor';

  // State untuk Filter & View
  const [spkFilter, setSpkFilter] = useState<string>(""); 
  const [monitorView, setMonitorView] = useState<"stream" | "realtime">("stream");
  const [isRevisionOpen, setIsRevisionOpen] = useState(false);
  
  // State untuk Badge Notifikasi
  const [pendingCount, setPendingCount] = useState(0);
  const [anomalyCount, setAnomalyCount] = useState(0);

  useEffect(() => {
    const loadSpk = async () => {
        const data = await spkService.getSPK();
        setSpkList(data);
    };
    loadSpk();
  }, []);

  // LISTENER: Hitung Jumlah Pending Approval Real-time
  useEffect(() => {
    let q;
    if (spkFilter) {
        q = query(
            collection(db, "attendance_logs"),
            where("spkId", "==", spkFilter),
            where("approvalStatus", "==", "pending")
        );
    } else {
        q = query(
            collection(db, "attendance_logs"),
            where("approvalStatus", "==", "pending")
        );
    }

    const unsubscribe = onSnapshot(q, (snapshot) => {
        setPendingCount(snapshot.size);
    }, (error) => {
        console.error("Error fetching pending count:", error);
    });

    return () => unsubscribe();
  }, [spkFilter]);

  const openCreateManual = () => { setIsRevisionOpen(true); };

  return (
    <div className="space-y-6 pb-12">
      {/* HEADER */}
      <div className="admin-page-header">
        <div>
          <h1 className="admin-page-title">Monitoring Lapangan</h1>
          <p className="admin-page-subtitle">Pusat kendali kehadiran, validasi koordinat GPS, dan laporan real-time personil.</p>
        </div>
        <div className="flex items-center gap-2">
            <Button onClick={openCreateManual} className="btn-touch bg-indigo-600 hover:bg-indigo-700 text-white shadow-md shadow-indigo-500/20">
                <Plus className="mr-2 h-4 w-4" /> Input Manual
            </Button>
        </div>
      </div>

      <Tabs value={activeTab} onValueChange={(val) => setQuery("tab", val)} className="w-full">
        <div className="overflow-x-auto scrollbar-none pb-1">
          <TabsList className="admin-tabs-scrollable w-auto inline-flex min-w-full sm:min-w-0">
            <TabsTrigger value="monitor" className="admin-tab-trigger">Monitoring Harian</TabsTrigger>
            <TabsTrigger value="anomalies" className="admin-tab-trigger gap-1.5 relative">
                <ShieldAlert className="h-4 w-4 text-rose-500" />
                Antrean Anomali
                {anomalyCount > 0 && (
                    <span className="ml-1 px-2 py-0.5 rounded-full bg-rose-500 text-[10px] font-bold text-white shadow-sm">
                        {anomalyCount > 99 ? '99+' : anomalyCount}
                    </span>
                )}
            </TabsTrigger>
            <TabsTrigger value="missing" className="admin-tab-trigger gap-1.5"><UserX className="h-4 w-4" /> Belum Absen</TabsTrigger>
            <TabsTrigger value="approval" className="admin-tab-trigger gap-1.5 relative">
                <CheckSquare className="h-4 w-4" /> 
                Persetujuan Izin
                {pendingCount > 0 && (
                    <span className="ml-1.5 px-2 py-0.5 rounded-full bg-rose-500 text-[10px] font-bold text-white shadow-sm animate-in zoom-in">
                        {pendingCount > 99 ? '99+' : pendingCount}
                    </span>
                )}
            </TabsTrigger>
            <TabsTrigger value="leave_report" className="admin-tab-trigger gap-1.5"><FileText className="h-4 w-4" /> Laporan Izin</TabsTrigger>
            <TabsTrigger value="patrol" className="admin-tab-trigger gap-1.5"><ShieldCheck className="h-4 w-4 text-emerald-700" /> Log Patroli</TabsTrigger>
          </TabsList>
        </div>

        {/* TAB 1: MONITORING (Log Stream / Realtime) */}
        <TabsContent value="monitor" className="mt-4 space-y-4">
            
            <div className="flex justify-between items-center flex-wrap gap-3 bg-white dark:bg-slate-900 p-2 rounded-2xl border border-slate-200/80 shadow-sm">
                <div className="bg-slate-100 dark:bg-slate-800/60 p-1 rounded-xl flex shrink-0">
                    <button onClick={() => setMonitorView('stream')} className={`px-3.5 py-2 text-xs font-bold rounded-lg flex items-center gap-2 transition-all ${monitorView === 'stream' ? 'bg-white dark:bg-slate-700 shadow-sm text-indigo-600 dark:text-indigo-400' : 'text-slate-500 hover:text-slate-800'}`}>
                        <List className="h-4 w-4" /> Log Stream (History)
                    </button>
                    <button onClick={() => setMonitorView('realtime')} className={`px-3.5 py-2 text-xs font-bold rounded-lg flex items-center gap-2 transition-all ${monitorView === 'realtime' ? 'bg-white dark:bg-slate-700 shadow-sm text-indigo-600 dark:text-indigo-400' : 'text-slate-500 hover:text-slate-800'}`}>
                        <LayoutGrid className="h-4 w-4" /> Live Status (Hari Ini)
                    </button>
                </div>

                {monitorView === 'realtime' && (
                   <div className="w-[300px]">
                        <Select value={spkFilter} onValueChange={setSpkFilter}>
                            <SelectTrigger className="bg-white border-blue-200">
                                <Building2 className="mr-2 h-4 w-4 text-blue-600" />
                                <SelectValue placeholder="Pilih Lokasi Proyek (SPK)" />
                            </SelectTrigger>
                            <SelectContent>
                                {spkList.map(spk => <SelectItem key={spk.id} value={spk.id}>{spk.dinasName}</SelectItem>)}
                            </SelectContent>
                        </Select>
                   </div>
                )}
            </div>

            {monitorView === 'stream' ? (
                <AttendanceLogStream spkList={spkList} />
            ) : (
                <AttendanceRealtimeMonitor spkId={spkFilter} />
            )}
        </TabsContent>

        {/* TAB 1B: ANTREAN ANOMALI (EXCEPTION QUEUE - FASE 1) */}
        <TabsContent value="anomalies" className="mt-4">
            <AttendanceExceptionQueue spkList={spkList} onCountChange={setAnomalyCount} />
        </TabsContent>

        {/* TAB 2: BELUM ABSEN */}
        <TabsContent value="missing" className="mt-4">
             <div className="bg-white p-4 rounded-xl border border-slate-200/90 shadow-xs">
                <AttendanceMissingMonitor />
             </div>
        </TabsContent>

        {/* TAB 3: APPROVAL */}
        <TabsContent value="approval" className="mt-4">
             <div className="bg-white p-6 rounded-xl border border-slate-200/90 shadow-xs min-h-[500px]">
                 <div className="mb-6 flex items-center justify-between">
                    <h3 className="text-lg font-semibold text-slate-800">Manajemen Izin & Sakit</h3>
                    <div className="w-[300px]">
                        <Select value={spkFilter} onValueChange={setSpkFilter}>
                            <SelectTrigger className="bg-slate-50 border-slate-200"><SelectValue placeholder="Filter Lokasi SPK" /></SelectTrigger>
                            <SelectContent>{spkList.map(s => <SelectItem key={s.id} value={s.id}>{s.dinasName}</SelectItem>)}</SelectContent>
                        </Select>
                    </div>
                 </div>
                 
                 {spkFilter ? (
                    <AttendanceApproval spkId={spkFilter} />
                 ) : (
                    <div className="text-center py-20 text-slate-400 border-2 border-dashed border-slate-200 rounded-xl">
                        <Building2 className="h-10 w-10 mx-auto mb-2 opacity-20" />
                        <p>Silakan pilih Lokasi SPK terlebih dahulu.</p>
                    </div>
                 )}
             </div>
        </TabsContent>

        {/* TAB 4: LAPORAN IZIN */}
        <TabsContent value="leave_report" className="mt-4">
            <div className="bg-white p-6 rounded-xl border border-slate-200/90 shadow-xs min-h-[500px]">
                 <div className="mb-6 flex items-center justify-between">
                     <div>
                        <h3 className="text-lg font-semibold text-slate-800">Rekapitulasi Izin</h3>
                        <p className="text-sm text-slate-500">Laporan detail ketidakhadiran.</p>
                     </div>
                     <div className="w-[300px]">
                        <Select value={spkFilter} onValueChange={setSpkFilter}>
                            <SelectTrigger className="bg-slate-50 border-slate-200"><SelectValue placeholder="Pilih Lokasi SPK" /></SelectTrigger>
                            <SelectContent>{spkList.map(s => <SelectItem key={s.id} value={s.id}>{s.dinasName}</SelectItem>)}</SelectContent>
                        </Select>
                     </div>
                 </div>
                 
                 <AttendanceLeaveReport 
                    spkId={spkFilter} 
                    spkName={spkList.find(s => s.id === spkFilter)?.dinasName} 
                 />
            </div>
        </TabsContent>

        {/* TAB 5: LOG PATROLI LAPANGAN */}
        <TabsContent value="patrol" className="mt-4">
            <AttendancePatrolTab spkList={spkList} />
        </TabsContent>
      </Tabs>

      {/* DIALOG INPUT MANUAL (Global Access) */}
      <AttendanceRevisionDialog 
        open={isRevisionOpen}
        onOpenChange={setIsRevisionOpen}
        mode="create"
        initialData={null}
        onSuccess={() => { /* Refresh logic handled inside components */ }} 
      />
    </div>
  );
}