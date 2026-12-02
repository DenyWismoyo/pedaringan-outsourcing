// LOKASI FILE: src/components/presensi/system-health-check.tsx
"use client";

import { useState, useEffect, useCallback } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { 
    Camera, 
    MapPin, 
    Bell, 
    CheckCircle2, 
    AlertTriangle, 
    RefreshCw,
    Lock,
    HelpCircle,
    ChevronRight,
    Sparkles
} from "lucide-react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";

export function SystemHealthCheck() {
  // Status: 'granted' | 'denied' | 'prompt' | 'unknown' | 'unsupported'
  const [cameraStatus, setCameraStatus] = useState<string>("unknown");
  const [gpsStatus, setGpsStatus] = useState<string>("unknown");
  const [notifStatus, setNotifStatus] = useState<string>("unknown");
  const [loading, setLoading] = useState(true);

  // State Modal
  const [showDetailsModal, setShowDetailsModal] = useState(false);
  const [showGuideModal, setShowGuideModal] = useState(false);
  const [guideType, setGuideType] = useState<"location" | "camera">("location");

  // Fungsi Cek Otomatis Kesiapan Perangkat
  const checkPermissions = useCallback(async () => {
    setLoading(true);
    
    // 1. Cek Kamera
    try {
      const camPerm = await navigator.permissions.query({ name: 'camera' as PermissionName });
      setCameraStatus(camPerm.state);
      camPerm.onchange = () => setCameraStatus(camPerm.state);
    } catch {
      // Browser seperti Safari iOS belum mendukung query camera permissions
      setCameraStatus("prompt");
    }

    // 2. Cek GPS
    try {
      const gpsPerm = await navigator.permissions.query({ name: 'geolocation' });
      setGpsStatus(gpsPerm.state);
      gpsPerm.onchange = () => setGpsStatus(gpsPerm.state);
    } catch {
      setGpsStatus("prompt");
    }

    // 3. Cek Notifikasi
    if (typeof window !== 'undefined' && 'Notification' in window) {
      setNotifStatus(Notification.permission);
    } else {
      setNotifStatus("unsupported");
    }

    setLoading(false);
  }, []);

  useEffect(() => {
    checkPermissions();
  }, [checkPermissions]);

  // Evaluasi Masalah Kritis untuk Pengguna Awam:
  // GPS WAJIB 'granted' agar presensi tidak gagal radius.
  // Kamera TIDAK BOLEH 'denied' (jika prompt masih oke).
  const isGpsIssue = gpsStatus !== 'granted';
  const isCameraIssue = cameraStatus === 'denied';
  const hasCriticalIssue = !loading && (isGpsIssue || isCameraIssue);

  // --- AKSI PINTAS PENGGUNA AWAM ---
  const requestGPS = () => {
    if (!navigator.geolocation) {
      toast.error("HP Anda tidak mendukung GPS");
      return;
    }
    
    const toastId = toast.loading("Mendeteksi lokasi Anda...");
    navigator.geolocation.getCurrentPosition(
      () => {
        setGpsStatus("granted");
        toast.dismiss(toastId);
        toast.success("Lokasi GPS berhasil aktif!");
      },
      () => {
        toast.dismiss(toastId);
        setGpsStatus("denied");
        setGuideType("location");
        setShowGuideModal(true);
        toast.error("GPS belum aktif atau diblokir.");
      },
      { timeout: 10000, enableHighAccuracy: true }
    );
  };

  const requestCamera = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "user" } });
      stream.getTracks().forEach(track => track.stop());
      setCameraStatus("granted");
      toast.success("Kamera siap digunakan!");
    } catch {
      setCameraStatus("denied");
      setGuideType("camera");
      setShowGuideModal(true);
      toast.error("Kamera diblokir oleh browser.");
    }
  };

  const requestNotif = async () => {
    if (!('Notification' in window)) return;
    try {
      const perm = await Notification.requestPermission();
      setNotifStatus(perm);
      if (perm === 'granted') toast.success("Pengingat notifikasi aktif!");
    } catch {
      // Ignore
    }
  };

  const openGuide = (type: "location" | "camera") => {
    setGuideType(type);
    setShowGuideModal(true);
  };

  return (
    <>
      {/* 
        TAMPILAN 1: SAAT ADA MASALAH (ISSUE STATE)
        Banner solutif yang sangat ramah pengguna awam dengan tombol aksi langsung
      */}
      {hasCriticalIssue ? (
        <div className="bg-gradient-to-br from-amber-500/10 via-orange-500/10 to-amber-500/5 rounded-3xl p-4 shadow-sm shadow-amber-500/5 space-y-3 transition-all animate-in fade-in duration-300">
          <div className="flex items-start gap-3">
            <div className="p-2.5 bg-gradient-to-br from-amber-500 to-orange-600 text-white rounded-2xl shrink-0 shadow-md shadow-orange-500/25">
              {isGpsIssue ? <MapPin className="h-5 w-5" /> : <Camera className="h-5 w-5" />}
            </div>
            
            <div className="flex-1 min-w-0">
              <div className="flex items-center justify-between gap-1">
                <h4 className="font-extrabold text-xs text-amber-950 uppercase tracking-tight flex items-center gap-1.5">
                  <AlertTriangle className="h-3.5 w-3.5 text-amber-600" />
                  {isGpsIssue ? "Akses Lokasi (GPS) Belum Aktif" : "Izin Kamera Terblokir"}
                </h4>
                <button
                  type="button"
                  onClick={checkPermissions}
                  className="p-1 text-amber-700 hover:text-amber-950 rounded-lg active:scale-95 transition-all"
                  title="Segarkan status"
                >
                  <RefreshCw className={cn("h-3.5 w-3.5", loading && "animate-spin")} />
                </button>
              </div>
              <p className="text-[11px] text-amber-900/80 leading-relaxed mt-0.5 font-medium">
                {isGpsIssue 
                  ? "Presensi membutuhkan GPS untuk memastikan Anda berada di lokasi kerja."
                  : "Browser memblokir kamera. Izinkan kamera agar Anda dapat mengambil foto selfie absen."}
              </p>
            </div>
          </div>

          {/* Tombol Aksi Cepat untuk Pengguna Awam */}
          <div className="flex gap-2 pt-0.5">
            {isGpsIssue ? (
              gpsStatus === 'denied' ? (
                <Button
                  type="button"
                  onClick={() => openGuide("location")}
                  className="flex-1 h-10 rounded-2xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold shadow-md shadow-amber-600/20 active:scale-98 transition-all"
                >
                  <Lock className="h-3.5 w-3.5 mr-1.5" />
                  Buka Blokir Lokasi
                </Button>
              ) : (
                <Button
                  type="button"
                  onClick={requestGPS}
                  className="flex-1 h-10 rounded-2xl bg-gradient-to-r from-amber-600 to-orange-600 hover:brightness-105 text-white text-xs font-bold shadow-md shadow-orange-600/20 active:scale-98 transition-all"
                >
                  <MapPin className="h-3.5 w-3.5 mr-1.5" />
                  Nyalakan GPS Sekarang
                </Button>
              )
            ) : isCameraIssue ? (
              <Button
                type="button"
                onClick={requestCamera}
                className="flex-1 h-10 rounded-2xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold shadow-md shadow-amber-600/20 active:scale-98 transition-all"
              >
                <Camera className="h-3.5 w-3.5 mr-1.5" />
                Aktifkan Kamera
              </Button>
            ) : null}

            <Button
              type="button"
              variant="ghost"
              onClick={() => openGuide(isGpsIssue ? "location" : "camera")}
              className="h-10 px-3 rounded-2xl text-amber-900 hover:bg-amber-200/50 text-xs font-bold active:scale-95 transition-all"
            >
              <HelpCircle className="h-3.5 w-3.5 mr-1" />
              Bantuan
            </Button>
          </div>
        </div>
      ) : (
        /* 
          TAMPILAN 2: SAAT SEMUA SIAP (NORMAL STATE)
          Pill capsule borderless super minimalis, elegan, dan hemat ruang
        */
        <div 
          onClick={() => setShowDetailsModal(true)}
          className="bg-emerald-500/10 hover:bg-emerald-500/15 backdrop-blur-md rounded-2xl px-3.5 py-2 flex items-center justify-between cursor-pointer transition-all active:scale-[0.99] select-none"
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-5 h-5 rounded-full bg-emerald-500 text-white flex items-center justify-center shrink-0 shadow-sm shadow-emerald-500/30">
              <CheckCircle2 className="h-3.5 w-3.5 stroke-[2.5]" />
            </div>
            
            <div className="flex items-center gap-2">
              <span className="text-xs font-extrabold text-emerald-900 tracking-tight">
                Sistem Siap Absen
              </span>
              
              <div className="flex items-center gap-1">
                <span className="inline-flex items-center gap-0.5 text-[9px] font-bold text-emerald-700 bg-white/80 px-1.5 py-0.5 rounded-md">
                  <MapPin className="h-2.5 w-2.5 text-emerald-600" /> GPS
                </span>
                <span className="inline-flex items-center gap-0.5 text-[9px] font-bold text-emerald-700 bg-white/80 px-1.5 py-0.5 rounded-md">
                  <Camera className="h-2.5 w-2.5 text-emerald-600" /> Kamera
                </span>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                checkPermissions();
              }}
              className="p-1 text-emerald-700 hover:text-emerald-950 rounded-lg active:scale-90 transition-all"
              title="Periksa ulang"
            >
              <RefreshCw className={cn("h-3.5 w-3.5", loading && "animate-spin")} />
            </button>
            <ChevronRight className="h-4 w-4 text-emerald-600/70" />
          </div>
        </div>
      )}

      {/* 
        MODAL 1: DETAIL KESIAPAN ALAT (Untuk Pekerja / Admin yang ingin cek detail)
      */}
      <Dialog open={showDetailsModal} onOpenChange={setShowDetailsModal}>
        <DialogContent className="max-w-xs sm:max-w-sm rounded-3xl p-5 border-none shadow-2xl bg-white space-y-4">
          <DialogHeader className="text-left space-y-1">
            <div className="flex items-center gap-2">
              <div className="w-7 h-7 rounded-full bg-emerald-100 text-emerald-600 flex items-center justify-center">
                <Sparkles className="h-4 w-4" />
              </div>
              <DialogTitle className="text-base font-extrabold text-slate-800 tracking-tight">
                Status Kesiapan HP
              </DialogTitle>
            </div>
            <p className="text-xs text-slate-500">
              Berikut kesiapan perangkat Anda untuk melakukan presensi.
            </p>
          </DialogHeader>

          <div className="space-y-2.5">
            {/* ITEM 1: GPS */}
            <div className="flex items-center justify-between p-3 rounded-2xl bg-slate-50">
              <div className="flex items-center gap-2.5">
                <div className={cn(
                  "p-2 rounded-xl",
                  gpsStatus === 'granted' ? "bg-emerald-100 text-emerald-600" : "bg-amber-100 text-amber-600"
                )}>
                  <MapPin className="h-4 w-4" />
                </div>
                <div>
                  <p className="text-xs font-bold text-slate-700">Lokasi (GPS)</p>
                  <p className="text-[10px] text-slate-400">
                    {gpsStatus === 'granted' ? "Akurat & Siap" : "Perlu diaktifkan"}
                  </p>
                </div>
              </div>
              {gpsStatus === 'granted' ? (
                <CheckCircle2 className="h-4 w-4 text-emerald-600" />
              ) : (
                <Button size="sm" onClick={requestGPS} className="h-7 text-[11px] rounded-xl px-2.5 bg-emerald-700">
                  Aktifkan
                </Button>
              )}
            </div>

            {/* ITEM 2: KAMERA */}
            <div className="flex items-center justify-between p-3 rounded-2xl bg-slate-50">
              <div className="flex items-center gap-2.5">
                <div className={cn(
                  "p-2 rounded-xl",
                  cameraStatus !== 'denied' ? "bg-emerald-100 text-emerald-600" : "bg-rose-100 text-rose-600"
                )}>
                  <Camera className="h-4 w-4" />
                </div>
                <div>
                  <p className="text-xs font-bold text-slate-700">Kamera Selfie</p>
                  <p className="text-[10px] text-slate-400">
                    {cameraStatus !== 'denied' ? "Siap mengambil foto" : "Terblokir browser"}
                  </p>
                </div>
              </div>
              {cameraStatus !== 'denied' ? (
                <CheckCircle2 className="h-4 w-4 text-emerald-600" />
              ) : (
                <Button size="sm" onClick={() => { setShowDetailsModal(false); openGuide("camera"); }} className="h-7 text-[11px] rounded-xl px-2.5 bg-rose-600">
                  Buka Izin
                </Button>
              )}
            </div>

            {/* ITEM 3: NOTIFIKASI (OPSIONAL) */}
            <div className="flex items-center justify-between p-3 rounded-2xl bg-slate-50">
              <div className="flex items-center gap-2.5">
                <div className={cn(
                  "p-2 rounded-xl",
                  notifStatus === 'granted' ? "bg-emerald-100 text-emerald-600" : "bg-slate-200 text-slate-600"
                )}>
                  <Bell className="h-4 w-4" />
                </div>
                <div>
                  <p className="text-xs font-bold text-slate-700">Notifikasi Jadwal</p>
                  <p className="text-[10px] text-slate-400">
                    {notifStatus === 'granted' ? "Pengingat aktif" : "Opsional"}
                  </p>
                </div>
              </div>
              {notifStatus === 'granted' ? (
                <CheckCircle2 className="h-4 w-4 text-emerald-600" />
              ) : (
                <Button size="sm" variant="ghost" onClick={requestNotif} className="h-7 text-[11px] rounded-xl px-2.5 text-emerald-700 hover:bg-emerald-50">
                  Nyalakan
                </Button>
              )}
            </div>
          </div>

          <Button 
            className="w-full h-10 rounded-2xl bg-slate-900 hover:bg-black text-white text-xs font-bold"
            onClick={() => setShowDetailsModal(false)}
          >
            Tutup
          </Button>
        </DialogContent>
      </Dialog>

      {/* 
        MODAL 2: PANDUAN BANTUAN UNTUK PENGGUNA AWAM (GEMBOK BROWSER)
      */}
      <Dialog open={showGuideModal} onOpenChange={setShowGuideModal}>
        <DialogContent className="max-w-xs sm:max-w-sm rounded-3xl p-5 border-none shadow-2xl bg-white space-y-4">
          <DialogHeader className="text-left space-y-1">
            <div className="flex items-center gap-2">
              <div className="w-8 h-8 rounded-full bg-amber-100 text-amber-700 flex items-center justify-center">
                <HelpCircle className="h-5 w-5" />
              </div>
              <DialogTitle className="text-base font-extrabold text-slate-800 tracking-tight">
                Cara Mengaktifkan {guideType === "location" ? "GPS / Lokasi" : "Kamera"}
              </DialogTitle>
            </div>
            <p className="text-xs text-slate-500">
              Ikuti 3 langkah mudah berikut di browser HP Anda:
            </p>
          </DialogHeader>

          <div className="space-y-3 bg-slate-50 p-3.5 rounded-2xl text-xs text-slate-700">
            <div className="flex items-start gap-2.5">
              <div className="w-6 h-6 rounded-xl bg-white shadow-xs flex items-center justify-center shrink-0 font-bold text-emerald-700 text-[11px]">
                1
              </div>
              <p className="leading-snug">
                Ketuk ikon <b>Gembok 🔒</b> atau <b>Pengaturan ⚙️</b> di baris alamat web paling atas.
              </p>
            </div>

            <div className="flex items-start gap-2.5">
              <div className="w-6 h-6 rounded-xl bg-white shadow-xs flex items-center justify-center shrink-0 font-bold text-emerald-700 text-[11px]">
                2
              </div>
              <p className="leading-snug">
                Pilih menu <b>Izin Situs (Permissions)</b>, lalu ubah <b>{guideType === "location" ? "Lokasi" : "Kamera"}</b> menjadi <b>Izinkan</b>.
              </p>
            </div>

            <div className="flex items-start gap-2.5">
              <div className="w-6 h-6 rounded-xl bg-white shadow-xs flex items-center justify-center shrink-0 font-bold text-emerald-700 text-[11px]">
                3
              </div>
              <p className="leading-snug">
                Setelah diubah, tekan tombol <b>Segarkan Halaman</b> di bawah ini.
              </p>
            </div>
          </div>

          <div className="space-y-2">
            <Button
              className="w-full h-11 rounded-2xl bg-emerald-700 hover:bg-emerald-700 text-white text-xs font-bold shadow-md shadow-emerald-700/20"
              onClick={() => {
                setShowGuideModal(false);
                checkPermissions();
              }}
            >
              <RefreshCw className="h-3.5 w-3.5 mr-1.5" />
              Sudah Saya Aktifkan (Cek Ulang)
            </Button>
            
            <Button
              variant="ghost"
              className="w-full h-9 rounded-2xl text-slate-400 hover:text-slate-600 text-xs font-medium"
              onClick={() => setShowGuideModal(false)}
            >
              Kembali
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}