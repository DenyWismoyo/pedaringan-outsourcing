// LOKASI FILE: src/components/presensi/install-prompt.tsx
"use client";

import { useState, useEffect } from "react";
import { Button } from "@/components/ui/button";
import { Download, X, RefreshCw, Rocket } from "lucide-react";

export function InstallPrompt() {
  const [deferredPrompt, setDeferredPrompt] = useState<any>(null);
  const [showPwaPrompt, setShowPwaPrompt] = useState(false);
  const [showMigrationModal, setShowMigrationModal] = useState(false);

  useEffect(() => {
    // 1. CEK MIGRASI DOMAIN (Prioritas Utama)
    // Mendeteksi jika user masih di domain App Hosting yang mahal
    const currentUrl = window.location.href;
    const oldDomain = "portal-oc--dashboardpocket.asia-southeast1.hosted.app";
    
    // Jika URL mengandung domain lama, munculkan modal migrasi
    if (currentUrl.includes(oldDomain)) {
      setShowMigrationModal(true);
    }

    // 2. Event listener untuk menangkap prompt install browser (PWA)
    const handler = (e: any) => {
      e.preventDefault(); 
      setDeferredPrompt(e);
      
      const dismissedData = localStorage.getItem("pwa_dismissed_date");
      let shouldShow = true;

      if (dismissedData) {
          const dismissedDate = new Date(parseInt(dismissedData));
          const now = new Date();
          const diffTime = Math.abs(now.getTime() - dismissedDate.getTime());
          const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24)); 
          
          // Jika belum lewat 7 hari sejak mereka menutup prompt, jangan tampilkan
          if (diffDays <= 7) {
              shouldShow = false;
          } else {
              // Hapus lock jika sudah lewat 7 hari
              localStorage.removeItem("pwa_dismissed_date"); 
          }
      }

      if (shouldShow) {
          setShowPwaPrompt(true);
      }
    };

    window.addEventListener("beforeinstallprompt", handler);
    return () => window.removeEventListener("beforeinstallprompt", handler);
  }, []);

  const handleInstallClick = async () => {
    if (!deferredPrompt) return;
    deferredPrompt.prompt();
    const { outcome } = await deferredPrompt.userChoice;
    
    if (outcome === "accepted") {
      setDeferredPrompt(null);
      setShowPwaPrompt(false);
    }
  };

  const handleDismissPwa = () => {
      setShowPwaPrompt(false);
      localStorage.setItem("pwa_dismissed_date", Date.now().toString()); 
  };

  const handleMigration = () => {
      // Gunakan window.open dengan target _blank untuk mencoba "keluar" dari Webview PWA lama
      window.open("https://pedaringan-outsourcing.web.app/presensi", "_blank", "noopener,noreferrer");
      
      // Fallback jika window.open diblokir popup blocker di HP jadul
      setTimeout(() => {
          window.location.href = "https://pedaringan-outsourcing.web.app/presensi";
      }, 500);
  };

  // --- TAMPILAN 1: MODAL UPDATE / MIGRASI (BLOCKING) ---
  // Ini akan muncul di tengah layar dan memblokir aktivitas sampai user pindah
  if (showMigrationModal) {
    return (
      <div className="fixed inset-0 z-[9999] flex items-center justify-center bg-black/80 backdrop-blur-sm p-6">
        <div className="bg-white p-6 rounded-3xl shadow-2xl max-w-sm w-full text-center space-y-6 animate-in zoom-in-95 duration-300 border-4 border-blue-50">
           
           <div className="relative">
             <div className="w-20 h-20 bg-blue-100 rounded-full flex items-center justify-center mx-auto animate-pulse">
                <Rocket className="h-10 w-10 text-blue-600" />
             </div>
             <div className="absolute -bottom-2 -right-2 bg-green-500 text-white text-[10px] font-bold px-2 py-0.5 rounded-full border-2 border-white">
                NEW
             </div>
           </div>
           
           <div className="space-y-2">
             <h2 className="text-2xl font-black text-slate-900">Update Tersedia!</h2>
             <p className="text-sm text-slate-500 leading-relaxed px-2">
               Versi aplikasi Presensi Pedaringan Kota Surakarta terbaru kini lebih cepat dan ringan. Mohon instal update sekarang untuk melanjutkan absen.
             </p>
           </div>

           <div className="space-y-3">
               <Button 
                  onClick={handleMigration} 
                  className="w-full bg-blue-600 hover:bg-blue-700 text-white font-bold h-14 rounded-2xl shadow-xl shadow-blue-200 text-lg transition-transform active:scale-95"
               >
                 <RefreshCw className="mr-2 h-5 w-5 animate-spin" />
                 Instal Update Sekarang
               </Button>
               <p className="text-[11px] text-slate-500 leading-tight">
                  *Jika tombol di atas tidak berfungsi, buka browser Google Chrome, ketik manual: <br/>
                  <span className="font-bold text-blue-600 select-all">pedaringan-outsourcing.web.app/presensi</span>
               </p>
           </div>
           
           <div className="bg-slate-50 p-3 rounded-xl">
             <p className="text-[10px] text-slate-400 font-mono">
               System: Presensi Pedaringan Kota Surakarta
             </p>
           </div>
        </div>
      </div>
    );
  }

  // --- TAMPILAN 2: PROMPT INSTALL PWA (NON-BLOCKING) ---
  // Hanya muncul jika user sudah di domain yang benar tapi belum install app
  if (!showPwaPrompt) return null;

  return (
    <div className="fixed bottom-24 left-4 right-4 z-50 animate-in slide-in-from-bottom-4">
      <div className="bg-slate-900 text-white p-4 rounded-xl shadow-2xl flex items-center justify-between border border-slate-700">
        <div className="flex items-center gap-3">
            <div className="bg-emerald-700 p-2 rounded-lg">
                <Download className="h-5 w-5 text-white" />
            </div>
            <div>
                <p className="font-bold text-sm">Install Presensi Pedaringan</p>
                <p className="text-xs text-slate-300">Akses lebih cepat & mudah.</p>
            </div>
        </div>
        <div className="flex items-center gap-2">
            <Button size="sm" variant="secondary" onClick={handleInstallClick} className="text-xs h-8 bg-white text-slate-900 hover:bg-slate-200">
                Install
            </Button>
            <button onClick={handleDismissPwa} className="text-slate-400 hover:text-white p-1">
                <X className="h-5 w-5" />
            </button>
        </div>
      </div>
    </div>
  );
}