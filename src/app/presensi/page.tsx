// LOKASI FILE: src/app/presensi/page.tsx
"use client";

import { useEffect, useState } from "react";
import { useWorkerAuth } from "@/components/providers/worker-auth-provider";
import { attendanceService } from "@/services/attendanceService";
import { Home, History, User, Loader2, Banknote, ShieldCheck } from "lucide-react";
import { AttendanceLog } from "@/types/attendance";
import { cn } from "@/lib/utils";

// Import Components
import { PresensiHeader } from "@/components/presensi/presensi-header";
import { PresensiHome } from "@/components/presensi/presensi-home";
import { PresensiHistory } from "@/components/presensi/presensi-history";
import { PresensiProfile } from "@/components/presensi/presensi-profile";
import { InstallPrompt } from "@/components/presensi/install-prompt";
import { PresensiSalary } from "@/components/presensi/presensi-salary"; // Import Component Baru
import { PresensiPatrol } from "@/components/presensi/presensi-patrol";

export default function PresensiPage() {
  const { worker, logout, loading: authLoading } = useWorkerAuth();
  const [todayLog, setTodayLog] = useState<AttendanceLog | null>(null);
  const [loadingData, setLoadingData] = useState(true);
  
  // Menambahkan tab 'patrol' dan 'salary'
  const [activeTab, setActiveTab] = useState<"home" | "patrol" | "history" | "salary" | "profile">("home");

  const refreshData = async () => {
    if (!worker) return;
    try {
        const log = await attendanceService.getTodayLog(worker.id);
        setTodayLog(log);
    } catch (err) {
        console.error("Gagal memperbarui data absensi:", err);
    }
  };

  useEffect(() => {
    if (worker) {
        refreshData().finally(() => setLoadingData(false));
    } else if (!authLoading) {
        setLoadingData(false);
    }
  }, [worker, authLoading]);

  if (authLoading || loadingData) {
    return <div className="h-screen flex items-center justify-center bg-slate-50"><Loader2 className="animate-spin text-emerald-700 h-8 w-8" /></div>;
  }

  if (!worker) return null;

  return (
    <div className="min-h-screen bg-slate-100/60 flex justify-center">
      <div className="w-full max-w-md bg-slate-50 min-h-screen flex flex-col relative shadow-[0_0_50px_rgba(0,0,0,0.03)]">
      
        {/* PWA Installer Prompt */}
        <InstallPrompt />

        {/* HEADER (Hanya muncul di Home & Profile) */}
        {(activeTab === 'home' || activeTab === 'profile') && (
            <PresensiHeader worker={worker} onLogout={logout} />
        )}

        {/* MAIN CONTENT AREA */}
        <main className="flex-1 w-full pt-2 pb-28">
          <div className={cn(activeTab === 'home' ? 'block' : 'hidden')}>
              <PresensiHome worker={worker} todayLog={todayLog} onRefresh={refreshData} />
          </div>

          <div className={cn(activeTab === 'patrol' ? 'block' : 'hidden')}>
              <PresensiPatrol worker={worker} />
          </div>
          
          <div className={cn(activeTab === 'history' ? 'block' : 'hidden', "px-5 pt-4")}>
              <h2 className="text-xl font-extrabold text-slate-800 tracking-tight mb-4">Riwayat Aktivitas</h2>
              <PresensiHistory workerId={worker.id} worker={worker} />
          </div>

          {/* TAB GAJI */}
          <div className={cn(activeTab === 'salary' ? 'block' : 'hidden')}>
              <PresensiSalary workerId={worker.id} />
          </div>

          <div className={cn(activeTab === 'profile' ? 'block' : 'hidden', "px-5 pt-2")}>
              <PresensiProfile worker={worker} onLogout={logout} />
          </div>
        </main>

        {/* BORDERLESS BOTTOM NAVIGATION BAR (FLOATING DOCK) */}
        <div className="fixed bottom-0 left-0 right-0 z-40 flex justify-center pointer-events-none">
          <div className="w-full max-w-md pointer-events-auto px-4 pb-3">
            <div className="bg-white/90 backdrop-blur-2xl rounded-3xl shadow-[0_12px_40px_rgba(15,23,42,0.12)] p-2">
              <div className="grid grid-cols-5 items-center">
                  
                  <button 
                      onClick={() => setActiveTab('home')}
                      className={cn(
                          "flex flex-col items-center justify-center py-2 rounded-2xl transition-all duration-300 relative",
                          activeTab === 'home' ? "text-emerald-700 font-semibold" : "text-slate-400 hover:text-slate-600"
                      )}
                  >
                      <Home className={cn("h-5 w-5 transition-transform duration-200", activeTab === 'home' && "scale-110 fill-current")} />
                      <span className="text-[10px] mt-1 tracking-tight">Beranda</span>
                      {activeTab === 'home' && (
                        <span className="w-1 h-1 rounded-full bg-emerald-700 absolute bottom-1" />
                      )}
                  </button>

                  <button 
                      onClick={() => setActiveTab('patrol')}
                      className={cn(
                          "flex flex-col items-center justify-center py-2 rounded-2xl transition-all duration-300 relative",
                          activeTab === 'patrol' ? "text-emerald-700 font-semibold" : "text-slate-400 hover:text-slate-600"
                      )}
                  >
                      <ShieldCheck className={cn("h-5 w-5 transition-transform duration-200", activeTab === 'patrol' && "scale-110 stroke-[2.5]")} />
                      <span className="text-[10px] mt-1 tracking-tight">Patroli</span>
                      {activeTab === 'patrol' && (
                        <span className="w-1 h-1 rounded-full bg-emerald-700 absolute bottom-1" />
                      )}
                  </button>

                  <button 
                      onClick={() => setActiveTab('history')}
                      className={cn(
                          "flex flex-col items-center justify-center py-2 rounded-2xl transition-all duration-300 relative",
                          activeTab === 'history' ? "text-emerald-700 font-semibold" : "text-slate-400 hover:text-slate-600"
                      )}
                  >
                      <History className={cn("h-5 w-5 transition-transform duration-200", activeTab === 'history' && "scale-110 stroke-[2.5]")} />
                      <span className="text-[10px] mt-1 tracking-tight">Riwayat</span>
                      {activeTab === 'history' && (
                        <span className="w-1 h-1 rounded-full bg-emerald-700 absolute bottom-1" />
                      )}
                  </button>

                  <button 
                      onClick={() => setActiveTab('salary')}
                      className={cn(
                          "flex flex-col items-center justify-center py-2 rounded-2xl transition-all duration-300 relative",
                          activeTab === 'salary' ? "text-emerald-700 font-semibold" : "text-slate-400 hover:text-slate-600"
                      )}
                  >
                      <Banknote className={cn("h-5 w-5 transition-transform duration-200", activeTab === 'salary' && "scale-110 fill-current")} />
                      <span className="text-[10px] mt-1 tracking-tight">Gaji</span>
                      {activeTab === 'salary' && (
                        <span className="w-1 h-1 rounded-full bg-emerald-700 absolute bottom-1" />
                      )}
                  </button>

                  <button 
                      onClick={() => setActiveTab('profile')}
                      className={cn(
                          "flex flex-col items-center justify-center py-2 rounded-2xl transition-all duration-300 relative",
                          activeTab === 'profile' ? "text-emerald-700 font-semibold" : "text-slate-400 hover:text-slate-600"
                      )}
                  >
                      <User className={cn("h-5 w-5 transition-transform duration-200", activeTab === 'profile' && "scale-110 fill-current")} />
                      <span className="text-[10px] mt-1 tracking-tight">Profil</span>
                      {activeTab === 'profile' && (
                        <span className="w-1 h-1 rounded-full bg-emerald-700 absolute bottom-1" />
                      )}
                  </button>

              </div>
            </div>
          </div>
        </div>

      </div>
    </div>
  );
}