"use client";

import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { RefreshCw, AlertTriangle } from "lucide-react";
import { toast } from "sonner";

export function PwaLifecycle() {
  const [showReload, setShowReload] = useState(false);

  useEffect(() => {
    // 1. DETEKSI CHUNK LOAD ERROR (Penyebab Blank/Crash Utama saat Deploy Baru)
    const isChunkError = (msg: string) => {
      return (
        /Loading chunk/i.test(msg) ||
        /ChunkLoadError/i.test(msg) ||
        /Failed to fetch dynamically imported module/i.test(msg) ||
        /Importing a module script failed/i.test(msg)
      );
    };

    const handleChunkReload = () => {
      try {
        const lastReload = Number(sessionStorage.getItem("last_chunk_reload") || 0);
        const now = Date.now();
        // Cegah reload berulang dalam 15 detik (anti reload-loop)
        if (now - lastReload > 15000) {
          sessionStorage.setItem("last_chunk_reload", now.toString());
          window.location.reload();
        }
      } catch (e) {
        window.location.reload();
      }
    };

    const originalError = console.error;
    console.error = (...args) => {
      if (args[0] && typeof args[0] === 'string' && isChunkError(args[0])) {
        handleChunkReload();
      }
      originalError.apply(console, args);
    };
    
    // Listener Global Error untuk script import
    window.addEventListener("error", (e) => {
      if (e.message && isChunkError(e.message)) {
        handleChunkReload();
      }
    });

    // 2. DETEKSI SERVICE WORKER UPDATE
    if (
      typeof window !== "undefined" &&
      "serviceWorker" in navigator &&
      // @ts-ignore
      window.workbox !== undefined
    ) {
      // @ts-ignore
      const wb = window.workbox;

      // Event saat ada versi baru ditemukan & sudah terinstall (waiting)
      wb.addEventListener("waiting", () => {
        setShowReload(true);
        toast.info("Update Tersedia", {
            description: "Versi aplikasi baru siap digunakan.",
            action: {
                label: "Update",
                onClick: () => {
                    wb.messageSkipWaiting();
                    window.location.reload();
                }
            },
            duration: 10000
        });
      });

      wb.register();
    }
  }, []);

  // UI Floating Button (Hanya muncul jika ada update tertunda)
  if (!showReload) return null;

  return (
    <div className="fixed bottom-20 left-1/2 -translate-x-1/2 z-[100] animate-in slide-in-from-bottom-5 fade-in">
      <Button 
        onClick={() => window.location.reload()} 
        className="shadow-xl bg-indigo-600 hover:bg-indigo-700 text-white rounded-full px-6 py-6 font-bold border-2 border-white/20"
      >
        <RefreshCw className="mr-2 h-5 w-5 animate-spin" />
        Tap Untuk Update Aplikasi
      </Button>
    </div>
  );
}