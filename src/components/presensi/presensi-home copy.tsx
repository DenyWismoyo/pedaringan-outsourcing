// LOKASI FILE: src/components/presensi/presensi-home.tsx
"use client";

import { useEffect, useState, useRef } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Loader2, Send, Camera, Calendar, Clock, MapPin, CheckCircle, AlertCircle, RefreshCw, XCircle, QrCode } from "lucide-react";
import { format } from "date-fns";
import { id as idLocale } from "date-fns/locale";
import { toast } from "sonner";

import { attendanceService } from "@/services/attendanceService";
import { spkService } from "@/services/spkService";
import { Worker } from "@/types/worker";
import { AttendanceLog } from "@/types/attendance";
import { SPK, AttendanceSchedule } from "@/types/spk";
import { PresensiLeaveDialog } from "./presensi-leave-dialog";
import { calculateDistance } from "@/lib/utils";
import { SwipeButton } from "@/components/ui/swipe-button";
import { CameraCapture } from "@/components/ui/camera-capture";
import { compressImage } from "@/lib/image-compression"; 
import { QRScannerDialog } from "@/components/presensi/qr-scanner-dialog";
import { PermissionGuideDialog } from "@/components/presensi/permission-guide-dialog";
import { SystemHealthCheck } from "@/components/presensi/system-health-check";

interface Props {
  worker: Worker;
  todayLog: AttendanceLog | null | undefined; 
  onRefresh: () => void;
}

interface ActiveLocationTarget {
  name: string;
  lat: number;
  lng: number;
  radius: number;
  type: "UNIT" | "GLOBAL_SPK";
}

type SessionState = "checkin" | "checkout" | "done" | "leave" | "loading";

const DRIFT_TOLERANCE = 150; 

export function PresensiHome({ worker, todayLog, onRefresh }: Props) {
  const [assignedSpk, setAssignedSpk] = useState<SPK | null>(null);
  const [activeSchedule, setActiveSchedule] = useState<AttendanceSchedule | null>(null);
  const [positionTitle, setPositionTitle] = useState<string>("");
  const [isLate, setIsLate] = useState(false);
  const [loadingConfig, setLoadingConfig] = useState(true);
  
  // STATE BARU: Manajemen Pilihan Sesi (Dual Shift)
  const [selectedSession, setSelectedSession] = useState<1 | 2>(1);
  const [sessionState, setSessionState] = useState<SessionState>("loading");

  // LOKASI & QR
  const [activeTarget, setActiveTarget] = useState<ActiveLocationTarget | null>(null);
  const [myLocation, setMyLocation] = useState<{lat: number, lng: number} | null>(null);
  const [distance, setDistance] = useState<number | null>(null);
  const [scannedUnitData, setScannedUnitData] = useState<{id: string, name: string} | null>(null);
  const [showQrScanner, setShowQrScanner] = useState(false);

  // LOGIKA STATUS GPS
  const [simpleStatus, setSimpleStatus] = useState<"mencari" | "siap" | "jauh" | "error">("mencari");
  const [statusMessage, setStatusMessage] = useState("Sedang mencari lokasi...");
  const watchIdRef = useRef<number | null>(null);

  // CAMERA & UPLOAD
  const [showCamera, setShowCamera] = useState(false);
  const [cameraPurpose, setCameraPurpose] = useState<"checkin" | "activity" | "checkout">("checkin");
  const [isUploading, setIsUploading] = useState(false);

  // PERMISSION GUIDE
  const [showPermissionGuide, setShowPermissionGuide] = useState(false);
  const [permissionType, setPermissionType] = useState<"location" | "camera">("location");

  // FORM KEGIATAN
  const [activityText, setActivityText] = useState("");
  const [tempActivityPhoto, setTempActivityPhoto] = useState<File | null>(null);
  const [tempCheckoutPhoto, setTempCheckoutPhoto] = useState<File | null>(null);
  const [activityPreview, setActivityPreview] = useState<string | null>(null);
  const [checkoutPreview, setCheckoutPreview] = useState<string | null>(null);

  const updateLateness = (schedule: AttendanceSchedule, isSesi2: boolean) => {
      if (!schedule) return;
      const now = new Date();
      const timeStr = isSesi2 ? (schedule.shift2CheckIn || "13:00") : schedule.checkIn;
      const [h, m] = timeStr.split(":").map(Number);
      const limit = new Date();
      limit.setHours(h, m + schedule.lateTolerance, 0, 0);
      setIsLate(now > limit);
  };

  // 1. Fetch Konfigurasi Awal
  useEffect(() => {
    const loadConfig = async () => {
      if (worker?.currentSpkId) {
        try {
          const spkDetail = await spkService.getSPKById(worker.currentSpkId);
          if (spkDetail && spkDetail.status === 'active') {
            setAssignedSpk(spkDetail);
            
            let scheduleToUse = spkDetail.defaultSchedule || { checkIn: "08:00", checkOut: "16:00", lateTolerance: 15 };
            if (worker.currentSpkRequirementId) {
                const req = spkDetail.requirements.find(r => r.id === worker.currentSpkRequirementId);
                if (req) {
                    setPositionTitle(req.title);
                    if (req.schedule) scheduleToUse = req.schedule;
                }
            } else {
                setPositionTitle(worker.position || "Staff");
            }
            setActiveSchedule(scheduleToUse);

            let finalTarget: ActiveLocationTarget | null = null;
            if (worker.assignedUnitId && spkDetail.workUnits) {
                const unit = spkDetail.workUnits.find(u => u.unitId === worker.assignedUnitId);
                if (unit) {
                    finalTarget = {
                        name: unit.name,
                        lat: unit.location.latitude,
                        lng: unit.location.longitude,
                        radius: unit.location.radius,
                        type: "UNIT"
                    };
                }
            }
            if (!finalTarget && spkDetail.location) {
                finalTarget = {
                    name: "Lokasi Proyek", 
                    lat: spkDetail.location.lat,
                    lng: spkDetail.location.lng,
                    radius: spkDetail.location.radiusMeter || 50,
                    type: "GLOBAL_SPK"
                };
            }
            setActiveTarget(finalTarget);
          }
        } catch (e) {
          console.error(e);
        }
      }
      setLoadingConfig(false);
    };
    loadConfig();
    return () => stopGps();
  }, [worker]);

  // AUTO-SELECT TAB CERDAS UNTUK SHIFT LINTAS HARI ATAU LANJUTAN
  useEffect(() => {
     if (todayLog && activeSchedule?.isDualShift) {
         if (todayLog.shift2CheckInTime && !todayLog.shift2CheckOutTime) {
             setSelectedSession(2);
         } else if (todayLog.checkOutTime && !todayLog.shift2CheckInTime) {
             setSelectedSession(2);
         }
     }
  }, [todayLog, activeSchedule]);

  // 2. Evaluasi Sesi Presensi
  useEffect(() => {
    if (loadingConfig || !activeSchedule) return;

    if (todayLog && (todayLog.status === 'sick' || todayLog.status === 'permission')) {
        setSessionState("leave");
        return;
    }

    if (selectedSession === 1) {
        if (!todayLog || !todayLog.checkInTime) {
            setSessionState("checkin");
            updateLateness(activeSchedule, false);
        } else if (!todayLog.checkOutTime) {
            setSessionState("checkout");
        } else {
            setSessionState("done");
        }
        
        setActivityText(todayLog?.activityLog && todayLog.activityLog !== "-" ? todayLog.activityLog : "");
        setActivityPreview(todayLog?.activityPhotoUrl || null);

    } else if (selectedSession === 2) {
        if (!todayLog || !todayLog.shift2CheckInTime) {
            setSessionState("checkin");
            updateLateness(activeSchedule, true);
        } else if (!todayLog.shift2CheckOutTime) {
            setSessionState("checkout");
        } else {
            setSessionState("done");
        }
        
        setActivityText(todayLog?.shift2ActivityLog && todayLog.shift2ActivityLog !== "-" ? todayLog.shift2ActivityLog : "");
        setActivityPreview(todayLog?.shift2ActivityPhotoUrl || null);
    }
    
    setCheckoutPreview(null);
    setTempCheckoutPhoto(null);

  }, [todayLog, activeSchedule, loadingConfig, selectedSession]);

  // 3. Manajemen GPS
  useEffect(() => {
    if (sessionState === "checkin") {
        if (activeTarget) {
            startSimpleGps(activeTarget);
        } else {
            setSimpleStatus("siap");
            setStatusMessage("Bebas Lokasi (Siap Absen)");
        }
    } else {
        stopGps();
    }
    return () => stopGps();
  }, [sessionState, activeTarget]);

  const stopGps = () => {
    if (watchIdRef.current !== null) navigator.geolocation.clearWatch(watchIdRef.current);
  };

  const startSimpleGps = (target: ActiveLocationTarget) => {
    if (!navigator.geolocation) {
        setSimpleStatus("error");
        setStatusMessage("HP tidak mendukung GPS");
        return;
    }
    setSimpleStatus("mencari");
    setStatusMessage("Mencari titik lokasi...");
    stopGps();

    const options = { enableHighAccuracy: true, timeout: 15000, maximumAge: 5000 };
    
    const handleUpdate = (pos: GeolocationPosition) => {
        const { latitude, longitude } = pos.coords;
        setMyLocation({ lat: latitude, lng: longitude });
        
        const dist = calculateDistance(latitude, longitude, target.lat, target.lng);
        setDistance(dist);
        
        const allowedDistance = target.radius + DRIFT_TOLERANCE;
        if (dist <= allowedDistance) {
            setSimpleStatus("siap");
            setStatusMessage("Lokasi Sesuai. Siap Absen.");
        } else {
            setSimpleStatus("jauh");
            setStatusMessage(`Kejauhan (${Math.round(dist)}m). Mendekat ke lokasi.`);
        }
    };

    navigator.geolocation.getCurrentPosition(handleUpdate, (err) => { 
        console.warn("Single fetch failed", err);
    }, options);

    watchIdRef.current = navigator.geolocation.watchPosition(
        handleUpdate,
        (error) => {
            if (error.code === 1) { 
                setSimpleStatus("error");
                setStatusMessage("Izin Lokasi Ditolak. (Klik 'Gembok' di atas)");
                setPermissionType("location");
                setShowPermissionGuide(true);
            } else if (error.code === 2 || error.code === 3) { 
                setStatusMessage("Sinyal GPS lemah. (Mode Bypass Aktif)");
            }
        },
        options
    );
  };

  const handleManualRefresh = () => {
     if (activeTarget && sessionState === 'checkin') {
         setScannedUnitData(null);
         setSimpleStatus("mencari");
         setStatusMessage("Memperbarui sinyal...");
         startSimpleGps(activeTarget);
         toast.info("Sedang memperbarui lokasi...");
     }
  };

  const handleQrSuccess = (data: { unitId: string; unitName: string }) => {
     stopGps();
     setScannedUnitData({ id: data.unitId, name: data.unitName });
     setSimpleStatus("siap");
     setStatusMessage(`Validasi QR Sukses: ${data.unitName}`);
  };

  const openCamera = async (purpose: "checkin" | "activity" | "checkout") => {
    try {
        const stream = await navigator.mediaDevices.getUserMedia({ video: true });
        stream.getTracks().forEach(track => track.stop());
        setCameraPurpose(purpose);
        setShowCamera(true);
    } catch (err: any) {
        if (err.name === "NotAllowedError" || err.name === "PermissionDeniedError") {
            setPermissionType("camera");
            setShowPermissionGuide(true);
            toast.error("Izin kamera diperlukan.");
        } else {
            toast.error("Gagal membuka kamera: " + err.message);
        }
    }
  };

  const handleCapture = async (file: File) => {
    setShowCamera(false);
    if (cameraPurpose === "checkin") await doCheckIn(file);
    else if (cameraPurpose === "activity") {
        setTempActivityPhoto(file);
        setActivityPreview(URL.createObjectURL(file));
    }
    else if (cameraPurpose === "checkout") {
        setTempCheckoutPhoto(file);
        setCheckoutPreview(URL.createObjectURL(file));
    }
  };

  const doCheckIn = async (photoFile: File) => {
    if (!assignedSpk) {
        toast.error("Jadwal kerja belum aktif.");
        return;
    }
    
    setIsUploading(true);
    let step = "Menyiapkan foto...";
    const toastId = toast.loading(step);

    try {
        step = "Mengompres foto...";
        toast.loading(step, { id: toastId });
        
        let compressedFile: File;
        try {
            compressedFile = await compressImage(photoFile, 'evidence'); 
        } catch (compError) {
            compressedFile = photoFile; 
        }

        step = "Mengupload data...";
        toast.loading(step, { id: toastId });
        
        const path = `attendance/${worker.id}/${format(new Date(), "yyyy-MM-dd")}_Sesi${selectedSession}_checkin.jpg`;
        const photoUrl = await attendanceService.uploadActivityPhoto(compressedFile, path);

        step = "Menyimpan absen...";
        toast.loading(step, { id: toastId });
        
        let method = "MANUAL";
        let targetName = activeTarget?.name || "Lokasi Proyek";

        if (scannedUnitData) {
            method = "QR_SCAN";
            targetName = scannedUnitData.name;
        } else if (simpleStatus === 'siap') {
            method = "GPS_TOLERANT";
        } else if (simpleStatus === 'jauh') {
            method = "GPS_FAR_BYPASS";
        } else if (simpleStatus === 'error' || simpleStatus === 'mencari') {
            method = "GPS_ERROR_BYPASS";
        }

        const cleanPayload = {
            workerId: worker.id, 
            workerName: worker.fullName,
            spkId: assignedSpk.id, 
            spkTitle: assignedSpk.title, 
            dinasName: assignedSpk.dinasName || "", 
            position: positionTitle, 
            isLate, 
            lateMinutes: 0, 
            coordinate: myLocation || { lat: 0, lng: 0 },
            distanceFromSite: distance || 0,
            checkInPhotoUrl: photoUrl, 
            validationMethod: method as any, 
            targetLocationName: targetName, 
            scannedUnitId: scannedUnitData?.id ? scannedUnitData.id : null 
        };

        // Mengirim data beserta ID existing dan sesi yang dipilih
        await attendanceService.checkIn(cleanPayload, todayLog?.id, selectedSession);
        
        toast.dismiss(toastId);
        toast.success(`Berhasil Absen Masuk Sesi ${selectedSession}!`, { duration: 3000 }); 
        onRefresh();
    } catch (e: any) {
        toast.dismiss(toastId);
        toast.error("Gagal absen: " + (e.message || "Error tidak diketahui"));
    } finally {
        setIsUploading(false);
    }
  };

  const submitActivityReport = async () => {
    if (!todayLog) {
        toast.error("Anda belum absen masuk!");
        return;
    }
    if (!tempActivityPhoto || !activityText) {
        toast.error("Foto dan keterangan wajib diisi!");
        return;
    }
    setIsUploading(true);
    const toastId = toast.loading("Mengirim laporan...");
    try {
        const compressedFile = await compressImage(tempActivityPhoto, 'evidence');
        const path = `attendance/${worker.id}/${format(new Date(), "yyyy-MM-dd")}_Sesi${selectedSession}_activity.jpg`;
        const photoUrl = await attendanceService.uploadActivityPhoto(compressedFile, path);
        
        // Mengirim sesi yang dipilih ke service
        await attendanceService.submitActivity(todayLog.id, activityText, photoUrl, selectedSession);
        
        toast.dismiss(toastId);
        toast.success(`Laporan Sesi ${selectedSession} terkirim!`);
        setTempActivityPhoto(null); 
        onRefresh();
    } catch (e: any) {
        toast.dismiss(toastId);
        toast.error("Gagal: " + e.message);
    } finally {
        setIsUploading(false);
    }
  };

  const doCheckOut = async () => {
    if (!todayLog) return;
    
    // Cek ketersediaan laporan kegiatan sesuai sesi
    const hasActivity = selectedSession === 1 ? todayLog.activityPhotoUrl : todayLog.shift2ActivityPhotoUrl;
    if (!hasActivity) {
        toast.error("Isi laporan kegiatan dulu.");
        return;
    }
    if (!tempCheckoutPhoto) {
        toast.error("Wajib foto selfie pulang!");
        return;
    }
    setIsUploading(true);
    const toastId = toast.loading("Absen pulang...");
    try {
        const compressedFile = await compressImage(tempCheckoutPhoto, 'evidence');
        const path = `attendance/${worker.id}/${format(new Date(), "yyyy-MM-dd")}_Sesi${selectedSession}_checkout.jpg`;
        const photoUrl = await attendanceService.uploadActivityPhoto(compressedFile, path);
        
        // Mengirim sesi yang dipilih ke service
        await attendanceService.checkOut(todayLog.id, photoUrl, selectedSession);
        
        toast.dismiss(toastId);
        toast.success(`Sesi ${selectedSession} Selesai, Hati-hati di jalan!`);
        onRefresh();
    } catch (e: any) {
        toast.dismiss(toastId);
        toast.error("Gagal: " + e.message);
    } finally {
        setIsUploading(false);
    }
  };

  // --- HELPER UNTUK JSX ---
  const getStatusColorClass = () => {
    if (scannedUnitData) return 'bg-indigo-600 text-white border-indigo-600';
    if (simpleStatus === 'siap') return 'bg-green-600 text-white border-green-600';
    if (simpleStatus === 'jauh') return 'bg-orange-500 text-white border-orange-500';
    if (simpleStatus === 'error') return 'bg-red-500 text-white border-red-500';
    return 'bg-blue-600 text-white border-blue-600';
  };

  const getStatusIcon = () => {
    if (scannedUnitData) return <QrCode className="h-6 w-6" />;
    if (simpleStatus === 'mencari') return <Loader2 className="h-6 w-6 animate-spin" />;
    if (simpleStatus === 'siap') return <CheckCircle className="h-6 w-6" />;
    if (simpleStatus === 'jauh') return <MapPin className="h-6 w-6" />;
    return <XCircle className="h-6 w-6" />;
  };

  const getStatusTitle = () => {
    if (scannedUnitData) return "QR Code Valid";
    if (simpleStatus === 'mencari') return "Mencari Sinyal...";
    if (simpleStatus === 'siap') return "Siap Absen";
    if (simpleStatus === 'jauh') return "Lokasi Jauh (Boleh Absen)";
    return "GPS Error (Boleh Absen)";
  };

  if (loadingConfig) return <div className="p-10 text-center"><Loader2 className="animate-spin mx-auto text-blue-600" /></div>;

  return (
    <div className="px-5 space-y-6 pb-32 pt-4">
      <PermissionGuideDialog 
         open={showPermissionGuide} 
         onOpenChange={setShowPermissionGuide}
        type={permissionType}
      />

      <div className="flex justify-between items-end border-b pb-4">
        <div>
            <p className="text-sm text-slate-500">Hari ini</p>
            <h2 className="text-xl font-bold text-slate-800">
                {format(new Date(), "EEEE, dd MMM", { locale: idLocale })}
            </h2>
        </div>
        <div className="text-right">
             <p className="text-xs text-slate-400">
                 Jam Masuk {activeSchedule?.isDualShift ? `(Sesi ${selectedSession})` : ''}
             </p>
             <p className="font-bold text-blue-600 text-lg">
                 {selectedSession === 1 ? activeSchedule?.checkIn : (activeSchedule?.shift2CheckIn || "--:--")}
             </p>
        </div>
      </div>

      {/* TABS PEMILIHAN SESI JIKA DUAL SHIFT AKTIF (TERBUKA SEPENUHNYA BEBAS DIPILIH) */}
      {activeSchedule?.isDualShift && (
          <Tabs defaultValue="1" value={selectedSession.toString()} onValueChange={(v) => setSelectedSession(Number(v) as 1 | 2)}>
              <TabsList className="grid w-full grid-cols-2">
                  <TabsTrigger value="1">Shift Sesi 1</TabsTrigger>
                  <TabsTrigger value="2">Shift Sesi 2</TabsTrigger>
              </TabsList>
          </Tabs>
      )}

      <SystemHealthCheck />

      {showCamera && (
        <CameraCapture 
             onCapture={handleCapture} 
             onClose={() => setShowCamera(false)}
            mode={cameraPurpose === 'activity' ? 'environment' : 'user'} 
             title={cameraPurpose === 'checkin' ? "Foto Masuk" : cameraPurpose === 'checkout' ? "Foto Pulang" : "Foto Kegiatan"}
        />
      )}

      {assignedSpk && (
          <QRScannerDialog 
              open={showQrScanner} 
              onOpenChange={setShowQrScanner}
             spkId={assignedSpk.id}
             onSuccess={handleQrSuccess}
          />
      )}

      {!assignedSpk ? (
        <div className="text-center py-10 bg-slate-50 rounded-xl border border-dashed border-slate-200">
            <p className="text-slate-500">Belum ada jadwal kerja.</p>
        </div>
      ) : sessionState === "leave" ? (
          <div className="bg-amber-50 border border-amber-200 p-6 rounded-xl text-center">
              <Calendar className="h-10 w-10 text-amber-500 mx-auto mb-2" />
              <h3 className="font-bold text-amber-800">Sedang Izin / Sakit</h3>
              <p className="text-sm text-amber-600 mt-1">Menunggu konfirmasi admin.</p>
          </div>
      ) : sessionState === "checkin" ? (
          <div className="space-y-6">
              <Card className={`${getStatusColorClass()} shadow-lg transition-colors duration-500`}>
                  <CardContent className="p-5">
                      <div className="flex items-start gap-4">
                          <div className="bg-white/20 p-3 rounded-full shrink-0">
                              {getStatusIcon()}
                          </div>
                          <div className="flex-1">
                              <h3 className="font-bold text-lg mb-1">
                                  {getStatusTitle()}
                              </h3>
                              <p className="text-white/90 text-sm leading-relaxed">
                                  {statusMessage}
                              </p>
                              
                              {!scannedUnitData && activeTarget && (
                                  <div className="mt-2 text-xs bg-black/20 inline-block px-2 py-1 rounded">
                                      Area: {activeTarget.name}
                                  </div>
                              )}
                          </div>
                      </div>
                      
                      <div className="grid grid-cols-2 gap-2 mt-4">
                          <Button 
                              onClick={handleManualRefresh}
                              variant="secondary" 
                              className="bg-white/90 text-slate-800 hover:bg-white border-none h-10 text-xs"
                              disabled={!!scannedUnitData} 
                          >
                              <RefreshCw className={`mr-2 h-3.5 w-3.5 ${simpleStatus === 'mencari' && !scannedUnitData ? 'animate-spin' : ''}`} />
                              Cek GPS
                          </Button>
                          <Button 
                              onClick={() => setShowQrScanner(true)}
                              variant="secondary" 
                              className="bg-indigo-900/50 text-white hover:bg-indigo-900/70 border-none h-10 text-xs"
                          >
                              <QrCode className="mr-2 h-3.5 w-3.5" />
                              Scan QR Unit
                          </Button>
                      </div>
                  </CardContent>
              </Card>

              <div className="space-y-4">
                  <SwipeButton 
                      onSuccess={async () => openCamera('checkin')} 
                      text={isLate ? "Geser (Terlambat)" : `Geser Untuk Masuk Sesi ${selectedSession}`}
                      color={isLate ? "orange" : "blue"}
                      disabled={
                          (!scannedUnitData && (simpleStatus === 'mencari' || simpleStatus === 'error' || simpleStatus === 'jauh')) ||
                          isUploading
                      }
                  />
                  {/* Dialog Pengajuan Izin hanya muncul di Sesi 1 */}
                  {selectedSession === 1 && (
                      <div className="text-center pt-2">
                          <PresensiLeaveDialog 
                               worker={worker}
                               assignedSpk={assignedSpk}
                               onSuccess={onRefresh} 
                          />
                      </div>
                  )}
              </div>
          </div>
      ) : sessionState === "checkout" ? (
          <div className="space-y-6 animate-in slide-in-from-bottom-2">
              <div className="bg-green-50 border border-green-200 rounded-xl p-4 flex items-center gap-3">
                  <div className="bg-green-100 p-2 rounded-full text-green-600">
                      <Clock className="h-6 w-6" />
                  </div>
                  <div>
                      <p className="text-xs text-green-600 font-bold uppercase">
                          Jam Masuk {activeSchedule?.isDualShift ? `(Sesi ${selectedSession})` : ''}
                      </p>
                      <p className="text-xl font-bold text-green-800">
                          {selectedSession === 1 
                              ? (todayLog?.checkInTime ? format(todayLog.checkInTime, "HH:mm") : "--:--") 
                              : (todayLog?.shift2CheckInTime ? format(todayLog.shift2CheckInTime, "HH:mm") : "--:--")}
                      </p>
                      {todayLog?.validationMethod === 'QR_SCAN' && (
                          <Badge className="mt-1 bg-indigo-100 text-indigo-700 border-none text-[10px]">
                              <QrCode className="h-3 w-3 mr-1" /> QR: {todayLog.targetLocationName}
                          </Badge>
                      )}
                      {todayLog && ['GPS_FAR_BYPASS', 'GPS_ERROR_BYPASS'].includes(todayLog.validationMethod as any) && (
                           <Badge className="mt-1 bg-orange-100 text-orange-700 border-none text-[10px] ml-1">
                                GPS Check
                           </Badge>
                      )}
                  </div>
              </div>
              
              <Card className="border-slate-200 shadow-sm">
                  <CardContent className="p-5 space-y-4">
                      <div className="flex items-center gap-2 border-b pb-3">
                          <Send className="h-4 w-4 text-blue-600" />
                          <h3 className="font-bold text-slate-700">Laporan Kegiatan Sesi {selectedSession}</h3>
                      </div>

                      {(selectedSession === 1 ? todayLog?.activityPhotoUrl : todayLog?.shift2ActivityPhotoUrl) ? (
                          <div className="flex gap-3 bg-slate-50 p-3 rounded-lg">
                              <img src={(selectedSession === 1 ? todayLog?.activityPhotoUrl : todayLog?.shift2ActivityPhotoUrl) || ""} className="w-16 h-16 rounded-md object-cover bg-slate-200" alt="Activity" loading="lazy" />
                              <p className="text-sm text-slate-600 italic line-clamp-3">"{selectedSession === 1 ? todayLog?.activityLog : todayLog?.shift2ActivityLog}"</p>
                          </div>
                      ) : (
                          <div className="space-y-3">
                              <textarea className="w-full bg-slate-50 border border-slate-200 rounded-lg p-3 text-sm focus:ring-2 focus:ring-blue-500 outline-none" placeholder="Tulis kegiatan pada sesi ini..." rows={3} value={activityText} onChange={e => setActivityText(e.target.value)} />
                              <div className="flex gap-2 h-14">
                                  <div onClick={() => openCamera('activity')} className="w-16 h-full bg-slate-100 rounded-lg flex items-center justify-center border border-dashed border-slate-300 cursor-pointer hover:bg-slate-200 transition-colors">
                                      {activityPreview ? <img src={activityPreview} className="w-full h-full object-cover rounded-lg" /> : <Camera className="h-5 w-5 text-slate-400" />}
                                  </div>
                                  <Button onClick={submitActivityReport} disabled={isUploading} className="flex-1 h-full bg-blue-600">
                                      {isUploading ? <Loader2 className="animate-spin" /> : "Kirim Laporan"}
                                  </Button>
                              </div>
                          </div>
                      )}
                  </CardContent>
              </Card>

              <div className="pt-2">
                  <Label className="text-slate-500 pl-1 text-xs uppercase font-bold mb-2 block">
                      Absen Pulang {activeSchedule?.isDualShift ? `(Sesi ${selectedSession})` : ''}
                  </Label>
                  
                  {(selectedSession === 1 ? todayLog?.activityPhotoUrl : todayLog?.shift2ActivityPhotoUrl) ? (
                      <div className="flex gap-3 h-16">
                          <div onClick={() => openCamera('checkout')} className="w-16 h-full bg-white border border-slate-200 rounded-lg flex items-center justify-center cursor-pointer shadow-sm hover:bg-slate-50 transition-colors">
                              {checkoutPreview ? <img src={checkoutPreview} className="w-full h-full object-cover rounded-lg" /> : <Camera className="h-6 w-6 text-slate-400" />}
                          </div>
                          <Button onClick={doCheckOut} disabled={isUploading} className="flex-1 h-full bg-slate-800 hover:bg-black text-white text-lg font-bold shadow-lg">
                              {isUploading ? <Loader2 className="animate-spin" /> : "PULANG SEKARANG"}
                          </Button>
                      </div>
                  ) : (
                      <div className="bg-slate-100 p-3 rounded-lg text-center text-xs text-slate-500">
                          <AlertCircle className="h-4 w-4 mx-auto mb-1 opacity-50" />
                          Isi laporan kegiatan dulu baru bisa pulang.
                      </div>
                  )}
              </div>
          </div>
      ) : (
          <div className="text-center py-10">
              <div className="bg-green-100 w-20 h-20 rounded-full flex items-center justify-center mx-auto mb-4">
                  <CheckCircle className="h-10 w-10 text-green-600" />
              </div>
              <h2 className="text-xl font-bold text-slate-800">Selesai!</h2>
              {selectedSession === 1 && activeSchedule?.isDualShift ? (
                  <p className="text-slate-500 mt-2 text-sm">Pindah ke Tab <b>Sesi 2</b> jika sudah waktunya masuk kembali.</p>
              ) : (
                  <p className="text-slate-500">Sampai jumpa besok.</p>
              )}
          </div>
      )}
    </div>
  );
}