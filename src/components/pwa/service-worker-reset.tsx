"use client";

import { useEffect } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { RefreshCw } from "lucide-react";

export function ServiceWorkerReset() {
  
  useEffect(() => {
    if (typeof window !== "undefined" && "serviceWorker" in navigator) {
      
      let hadControllerOnLoad = !!navigator.serviceWorker.controller;

      // 1. Handler saat Service Worker baru mengambil alih (Update Selesai)
      const handleControllerChange = () => {
        // Jangan reload jika ini instalasi awal (mencegah flicker/reload ganda saat pertama buka aplikasi)
        if (!hadControllerOnLoad) {
          hadControllerOnLoad = true;
          return;
        }

        // Jangan reload jika pekerja sedang aktif menggunakan kamera
        try {
          const isBusy = document.querySelector('video') || document.querySelector('canvas');
          if (isBusy) {
            console.log("[SW] Pekerja sedang menggunakan kamera, tunda reload.");
            return;
          }
        } catch (e) {}

        console.log("[SW] Versi baru aktif, memuat ulang...");
        window.location.reload();
      };

      navigator.serviceWorker.addEventListener("controllerchange", handleControllerChange);

      // 2. Cek update secara berkala (opsional, misal setiap 1 jam atau saat fokus)
      const checkForUpdate = async () => {
          const registration = await navigator.serviceWorker.getRegistration();
          if (registration) {
              registration.update();
          }
      };
      
      window.addEventListener('focus', checkForUpdate);

      return () => {
        navigator.serviceWorker.removeEventListener("controllerchange", handleControllerChange);
        window.removeEventListener('focus', checkForUpdate);
      };
    }
  }, []);

  // Fungsi Reset Darurat (Bisa dipanggil user jika macet)
  const forceReset = async () => {
    if (!window.confirm("Aplikasi akan di-reset total untuk memperbaiki masalah loading. Lanjutkan?")) return;

    const toastId = toast.loading("Membersihkan cache aplikasi...");

    try {
      if ("serviceWorker" in navigator) {
        // 1. Unregister semua SW
        const registrations = await navigator.serviceWorker.getRegistrations();
        for (const registration of registrations) {
          await registration.unregister();
        }
      }

      // 2. Hapus semua Cache Storage
      if ("caches" in window) {
        const cacheNames = await caches.keys();
        await Promise.all(
          cacheNames.map((name) => caches.delete(name))
        );
      }

      // 3. Hapus Local Storage (Opsional, hati-hati jika ada data penting belum tersimpan)
      // localStorage.clear(); // Hati-hati, ini akan logout user juga.
      // Sebaiknya hanya hapus item spesifik PWA jika ada.

      toast.success("Reset berhasil. Memuat ulang...", { id: toastId });
      
      // 4. Force Reload dari Server (Bypass Cache Browser)
      window.location.href = window.location.href; // Hard navigation
      
    } catch (error) {
      console.error("Reset failed:", error);
      toast.error("Gagal melakukan reset otomatis.", { id: toastId });
      window.location.reload();
    }
  };

  // Render tombol kecil di pojok (hanya muncul jika ada indikasi error atau bisa ditaruh di footer/menu)
  // Untuk saat ini kita return null, tapi fungsi forceReset bisa di-expose atau dipanggil via tombol debug
  
  // Opsi: Tampilkan tombol kecil transparan di pojok kiri bawah untuk debug
  return (
    <div className="fixed bottom-1 left-1 z-[9999] opacity-30 hover:opacity-100 transition-opacity">
        <Button 
            variant="ghost" 
            size="icon" 
            className="h-6 w-6 rounded-full bg-slate-200 hover:bg-red-100 text-slate-500 hover:text-red-600"
            onClick={forceReset}
            title="Reset Cache & SW (Darurat)"
        >
            <RefreshCw className="h-3 w-3" />
        </Button>
    </div>
  );
}