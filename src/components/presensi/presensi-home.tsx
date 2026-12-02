// LOKASI FILE: src/components/presensi/presensi-home.tsx
"use client";

import { useEffect, useState, useRef, useMemo } from "react";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import {
    Loader2,
    Send,
    Camera,
    Calendar,
    Clock,
    MapPin,
    CheckCircle,
    AlertCircle,
    RefreshCw,
    XCircle,
    QrCode,
    ArrowRight,
    WifiOff,
    CloudUpload
} from "lucide-react";
import {
    enqueueOfflineAttendance,
    getPendingOfflineQueue,
    removeOfflineQueueItem,
    isLikelyNetworkError
} from "@/lib/offline-attendance-queue";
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
import { calculateLateness, getSessionScheduleRef } from "@/lib/attendance-lateness";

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

    // STATE: Manajemen Pilihan Sesi & Popup
    const [sessionPicked, setSessionPicked] = useState(false);
    const [selectedSession, setSelectedSession] = useState<1 | 2>(1);
    const [sessionState, setSessionState] = useState<SessionState>("loading");

    // LOKASI & QR
    const [activeTarget, setActiveTarget] = useState<ActiveLocationTarget | null>(null);
    const [myLocation, setMyLocation] = useState<{ lat: number, lng: number } | null>(null);
    const [gpsAccuracy, setGpsAccuracy] = useState<number | null>(null);
    const [gpsSource, setGpsSource] = useState<string>("GPS");
    const [distance, setDistance] = useState<number | null>(null);
    const [scannedUnitData, setScannedUnitData] = useState<{ id: string, name: string } | null>(null);
    const [showQrScanner, setShowQrScanner] = useState(false);

    // OFFLINE-FIRST QUEUE STATE
    const [isOnline, setIsOnline] = useState<boolean>(true);
    const [offlineCount, setOfflineCount] = useState<number>(0);
    const [syncingOffline, setSyncingOffline] = useState<boolean>(false);

    // LOGIKA STATUS GPS
    const [simpleStatus, setSimpleStatus] = useState<"mencari" | "siap" | "jauh" | "error">("mencari");
    const [statusMessage, setStatusMessage] = useState("Menunggu pilihan sesi...");
    const watchIdRef = useRef<number | null>(null);
    const hasLocationRef = useRef(false);
    const watchdogTimerRef = useRef<NodeJS.Timeout | null>(null);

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

    // Derivasi effectiveLog untuk memutus kebocoran lintas hari di frontend
    const effectiveLog = useMemo(() => {
        if (!todayLog || !activeSchedule) return null;

        const logDate = todayLog.date instanceof Date ? todayLog.date : new Date(todayLog.date);
        const now = new Date();

        const isSameDay = logDate.getDate() === now.getDate() &&
            logDate.getMonth() === now.getMonth() &&
            logDate.getFullYear() === now.getFullYear();

        // Jika beda hari dan BUKAN pekerja dual shift, anggap null (reset lembaran baru)
        if (!isSameDay && !activeSchedule.isDualShift) {
            return null;
        }

        return todayLog;
    }, [todayLog, activeSchedule]);

    // Daftar seluruh kandidat target lokasi SPK (Unit assign + unit cabang lain + pusat SPK)
    const candidateTargets = useMemo<ActiveLocationTarget[]>(() => {
        if (!assignedSpk) return [];
        const targets: ActiveLocationTarget[] = [];

        // 1. Unit yang di-assign secara spesifik
        if (worker.assignedUnitId && assignedSpk.workUnits) {
            const unit = assignedSpk.workUnits.find(u => u.unitId === worker.assignedUnitId);
            if (unit?.location?.latitude && unit?.location?.longitude) {
                targets.push({
                    name: unit.name,
                    lat: unit.location.latitude,
                    lng: unit.location.longitude,
                    radius: unit.location.radius || 100,
                    type: "UNIT"
                });
            }
        }

        // 2. Unit kerja lain dalam SPK yang sama (Auto-detect lokasi alternatif)
        if (assignedSpk.workUnits && Array.isArray(assignedSpk.workUnits)) {
            for (const u of assignedSpk.workUnits) {
                if (u.unitId !== worker.assignedUnitId && u?.location?.latitude && u?.location?.longitude) {
                    targets.push({
                        name: u.name,
                        lat: u.location.latitude,
                        lng: u.location.longitude,
                        radius: u.location.radius || 100,
                        type: "UNIT"
                    });
                }
            }
        }

        // 3. Lokasi Pusat SPK (Fallback Global)
        if (assignedSpk.location?.lat && assignedSpk.location?.lng) {
            targets.push({
                name: assignedSpk.location.address || "Lokasi Proyek",
                lat: assignedSpk.location.lat,
                lng: assignedSpk.location.lng,
                radius: assignedSpk.location.radiusMeter || 100,
                type: "GLOBAL_SPK"
            });
        }

        return targets;
    }, [assignedSpk, worker.assignedUnitId]);

    // Hitung status telat memakai util terpusat (anchor jadwal terdekat, granularitas menit).
    // Logika lama salah: jadwal >= 12:00 yang diabsen sebelum jam 12 (mis. Sesi 2 13:00 diabsen 11:50)
    // dianggap jadwal "kemarin" sehingga selalu TERLAMBAT; shift 00:00 yang diabsen 23:50 juga TERLAMBAT.
    const updateLateness = (schedule: AttendanceSchedule, isSesi2: boolean) => {
        if (!schedule) return;
        const ref = getSessionScheduleRef(schedule, isSesi2 ? 2 : 1);
        if (!ref) {
            setIsLate(false);
            return;
        }
        setIsLate(calculateLateness(new Date(), ref.time, ref.tolerance).isLate);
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

                        // Bypass popup jika BUKAN dual shift
                        if (!scheduleToUse.isDualShift) {
                            setSessionPicked(true);
                        }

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

    // Cek sessionStorage saat inisialisasi agar popup tidak muncul kembali saat refresh, reset jika berganti hari (Bug #5)
    useEffect(() => {
        if (typeof window !== "undefined") {
            try {
                const todayStr = format(new Date(), "yyyy-MM-dd");
                const savedDate = sessionStorage.getItem("presensi_session_date");
                const savedSession = sessionStorage.getItem("presensi_selected_session");

                if (savedDate && savedDate !== todayStr) {
                    // Hari sudah berganti: hapus session kemarin agar pekerja dapat memilih sesi baru
                    sessionStorage.removeItem("presensi_selected_session");
                    sessionStorage.removeItem("presensi_session_date");
                } else if (savedSession === "1" || savedSession === "2") {
                    setSelectedSession(Number(savedSession) as 1 | 2);
                    setSessionPicked(true);
                }
            } catch (storageErr) {
                console.warn("SessionStorage access restricted:", storageErr);
            }
        }
    }, []);

    // Handler pergantian sesi dengan persistensi tanggal (Bug #5)
    const handleSelectSession = (s: 1 | 2) => {
        setSelectedSession(s);
        setSessionPicked(true);
        if (typeof window !== "undefined") {
            try {
                const todayStr = format(new Date(), "yyyy-MM-dd");
                sessionStorage.setItem("presensi_selected_session", s.toString());
                sessionStorage.setItem("presensi_session_date", todayStr);
            } catch (storageErr) {
                console.warn("SessionStorage write restricted:", storageErr);
            }
        }
    };

    // AUTO-SELECT TAB CERDAS UNTUK SHIFT LINTAS HARI
    useEffect(() => {
        if (effectiveLog && activeSchedule?.isDualShift) {
            if (effectiveLog.shift2CheckInTime && !effectiveLog.shift2CheckOutTime) {
                // Sesi 2 sedang berjalan
                handleSelectSession(2);
            } else if (effectiveLog.checkOutTime && !effectiveLog.shift2CheckInTime) {
                // Sesi 1 selesai, lanjut ke Sesi 2
                handleSelectSession(2);
            } else if (effectiveLog.shift2CheckOutTime) {
                // Sesi 2 selesai
                setSessionPicked(true);
            }
        }
    }, [effectiveLog, activeSchedule]);

    // Reset state lokal form setiap kali sesi berganti untuk mencegah kebocoran antar tab (Bug #2)
    useEffect(() => {
        setActivityText("");
        setActivityPreview(null);
        setCheckoutPreview(null);
        setTempActivityPhoto(null);
        setTempCheckoutPhoto(null);
    }, [selectedSession]);

    // 2. Evaluasi Sesi Presensi
    useEffect(() => {
        if (loadingConfig || !activeSchedule || !sessionPicked) return;

        if (effectiveLog && (effectiveLog.status === 'sick' || effectiveLog.status === 'permission')) {
            setSessionState("leave");
            return;
        }

        if (selectedSession === 1) {
            if (!effectiveLog || !effectiveLog.checkInTime) {
                setSessionState("checkin");
                updateLateness(activeSchedule, false);
            } else if (!effectiveLog.checkOutTime) {
                setSessionState("checkout");
            } else {
                setSessionState("done");
            }

            setActivityText(effectiveLog?.activityLog && effectiveLog.activityLog !== "-" ? effectiveLog.activityLog : "");
            setActivityPreview(effectiveLog?.activityPhotoUrl || null);
        } else if (selectedSession === 2) {

            if (!effectiveLog || !effectiveLog.shift2CheckInTime) {
                setSessionState("checkin");
                updateLateness(activeSchedule, true);
            } else if (!effectiveLog.shift2CheckOutTime) {
                setSessionState("checkout");
            } else {
                setSessionState("done");
            }

            setActivityText(effectiveLog?.shift2ActivityLog && effectiveLog.shift2ActivityLog !== "-" ? effectiveLog.shift2ActivityLog : "");
            setActivityPreview(effectiveLog?.shift2ActivityPhotoUrl || null);
        }

        setCheckoutPreview(null);
        setTempCheckoutPhoto(null);
    }, [effectiveLog, activeSchedule, loadingConfig, selectedSession, sessionPicked]);

    // Refresh label telat secara berkala selama layar check-in terbuka
    // (sebelumnya hanya dihitung sekali saat layar dimuat sehingga bisa basi)
    useEffect(() => {
        if (sessionState !== "checkin" || !activeSchedule) return;
        const intervalId = setInterval(() => updateLateness(activeSchedule, selectedSession === 2), 30000);
        return () => clearInterval(intervalId);
    }, [sessionState, activeSchedule, selectedSession]);

    // 3. Manajemen GPS (Diinisiasi sekali saat masuk checkin tanpa infinite restart)
    useEffect(() => {
        if (!sessionPicked) return;

        if (sessionState === "checkin") {
            startSimpleGps();
        } else {
            stopGps();
        }

        return () => stopGps();
    }, [sessionState, sessionPicked]);

    const stopGps = () => {
        if (watchdogTimerRef.current) {
            clearTimeout(watchdogTimerRef.current);
            watchdogTimerRef.current = null;
        }
        if (watchIdRef.current !== null) {
            navigator.geolocation.clearWatch(watchIdRef.current);
            watchIdRef.current = null;
        }
    };

    const startSimpleGps = (fallbackTarget?: ActiveLocationTarget | null) => {
        if (!navigator.geolocation) {
            setSimpleStatus("error");
            setStatusMessage("HP tidak mendukung GPS");
            return;
        }

        hasLocationRef.current = false;
        setSimpleStatus("mencari");
        setStatusMessage("Mencari titik lokasi...");
        stopGps();

        const processCoords = (latitude: number, longitude: number, accuracy?: number, source: string = "GPS") => {
            hasLocationRef.current = true;
            if (watchdogTimerRef.current) {
                clearTimeout(watchdogTimerRef.current);
                watchdogTimerRef.current = null;
            }

            setMyLocation({ lat: latitude, lng: longitude });
            if (typeof accuracy === "number") setGpsAccuracy(Math.round(accuracy));
            setGpsSource(source);

            // Buffer akurasi dinamis: menoleransi drift/jitter alami GPS HP terutama indoor (maks 100m)
            const accuracyBuffer = Math.min(Math.max(0, accuracy || 0), 100);
            const dynamicDriftTolerance = DRIFT_TOLERANCE + accuracyBuffer;

            const targets = candidateTargets.length > 0
                ? candidateTargets
                : (fallbackTarget ? [fallbackTarget] : (activeTarget ? [activeTarget] : []));

            if (targets.length === 0) {
                setSimpleStatus("siap");
                setStatusMessage("Bebas Lokasi (Siap Absen)");
                setDistance(0);
                return;
            }

            // Cari target yang valid (masuk radius) atau yang terdekat
            let matchedTarget: ActiveLocationTarget | null = null;
            let closestDist = Infinity;
            let closestTarget = targets[0];

            for (const t of targets) {
                const dist = calculateDistance(latitude, longitude, t.lat, t.lng);
                const allowed = t.radius + dynamicDriftTolerance;
                if (dist <= allowed) {
                    matchedTarget = t;
                    closestDist = dist;
                    break;
                }
                if (dist < closestDist) {
                    closestDist = dist;
                    closestTarget = t;
                }
            }

            const chosen = matchedTarget || closestTarget;
            // Hindari trigger re-render loop jika target sama
            setActiveTarget(prev => (prev?.name === chosen.name && prev?.lat === chosen.lat ? prev : chosen));
            setDistance(Math.round(closestDist));

            if (matchedTarget) {
                setSimpleStatus("siap");
                setStatusMessage(`Lokasi Sesuai (${matchedTarget.name}) • Jarak ${Math.round(closestDist)}m (Radius: ${matchedTarget.radius}m). Siap Absen.`);
            } else {
                setSimpleStatus("jauh");
                setStatusMessage(`Jarak ${Math.round(closestDist)}m dari ${closestTarget.name} (Radius: ${closestTarget.radius}m). (Mode Toleransi Aktif)`);
            }
        };

        // TAHAP 1: Fast Geolocation (enableHighAccuracy: false)
        // Memakai Wi-Fi BSSID / Cell tower / Cache browser - biasanya merespons instan < 1 detik
        navigator.geolocation.getCurrentPosition(
            (pos) => {
                processCoords(pos.coords.latitude, pos.coords.longitude, pos.coords.accuracy, "Wi-Fi/Network");
            },
            (err) => {
                console.warn("Fast geolocation info:", err.message);
            },
            { enableHighAccuracy: false, timeout: 5000, maximumAge: 60000 }
        );

        // TAHAP 2: High-Accuracy GPS (enableHighAccuracy: true)
        // Berjalan di latar belakang untuk memperhalus koordinat jika satelit GPS tersedia
        watchIdRef.current = navigator.geolocation.watchPosition(
            (pos) => {
                processCoords(pos.coords.latitude, pos.coords.longitude, pos.coords.accuracy, "Satellite GPS");
                // Optimisasi baterai HP: jika satelit GPS sudah presisi (<= 25m), hentikan polling satelit
                if (pos.coords.accuracy && pos.coords.accuracy <= 25) {
                    if (watchIdRef.current !== null) {
                        navigator.geolocation.clearWatch(watchIdRef.current);
                        watchIdRef.current = null;
                    }
                }
            },
            (error) => {
                if (error.code === 1) {
                    hasLocationRef.current = true;
                    if (watchdogTimerRef.current) {
                        clearTimeout(watchdogTimerRef.current);
                        watchdogTimerRef.current = null;
                    }
                    setSimpleStatus("error");
                    setStatusMessage("Izin Lokasi Nonaktif (Mode No-GPS Aktif - Tetap Boleh Absen)");
                    setPermissionType("location");
                    setShowPermissionGuide(true);
                } else if (!hasLocationRef.current) {
                    setSimpleStatus("jauh");
                    setStatusMessage("Sinyal GPS lemah (Mode Toleransi Aktif - Tetap Boleh Absen)");
                }
            },
            { enableHighAccuracy: true, timeout: 10000, maximumAge: 0 }
        );

        // TAHAP 3: Watchdog Timer (Maksimal 6 Detik)
        // Mencegah browser macet 5 menitan pada status "Mencari Sinyal..."
        watchdogTimerRef.current = setTimeout(async () => {
            if (!hasLocationRef.current) {
                console.warn("GPS watchdog 6s expired, mencoba backup IP/Wi-Fi geolocation...");
                setStatusMessage("Mencari titik via jaringan internet (Backup)...");
                
                let backupResolved = false;
                try {
                    const res = await fetch("https://api.bigdatacloud.net/data/reverse-geocode-client", {
                        signal: AbortSignal.timeout(3500)
                    });
                    if (res.ok) {
                        const data = await res.json();
                        if (data.latitude && data.longitude) {
                            processCoords(Number(data.latitude), Number(data.longitude), 1000, "IP Network");
                            backupResolved = true;
                        }
                    }
                } catch (e1) { }

                if (!backupResolved) {
                    try {
                        const res2 = await fetch("https://ipapi.co/json/", { signal: AbortSignal.timeout(3000) });
                        if (res2.ok) {
                            const data2 = await res2.json();
                            if (data2.latitude && data2.longitude) {
                                processCoords(Number(data2.latitude), Number(data2.longitude), 1000, "IP Network");
                                backupResolved = true;
                            }
                        }
                    } catch (e2) { }
                }

                if (!hasLocationRef.current && !backupResolved) {
                    hasLocationRef.current = true;
                    setSimpleStatus("jauh");
                    setStatusMessage("Sinyal GPS lambat (Mode Toleransi Aktif - Tetap Boleh Absen)");
                }
            }
        }, 6000);
    };

    const handleManualRefresh = () => {
        if (sessionState === 'checkin') {
            setScannedUnitData(null);
            setSimpleStatus("mencari");
            setStatusMessage("Memperbarui sinyal...");
            startSimpleGps();
        }
    };

    const handleQrSuccess = (data: { unitId: string; unitName: string }) => {
        stopGps();
        setScannedUnitData({ id: data.unitId, name: data.unitName });
        setSimpleStatus("siap");
        setStatusMessage(`Validasi QR Sukses: ${data.unitName}`);
    };

    const openCamera = (purpose: "checkin" | "activity" | "checkout") => {
        setCameraPurpose(purpose);
        setShowCamera(true);
    };

    const handleCapture = async (file: File) => {
        setShowCamera(false);

        if (cameraPurpose === "checkin") {
            await doCheckIn(file);
        } else if (cameraPurpose === "activity") {
            if (activityPreview) {
                try { URL.revokeObjectURL(activityPreview); } catch (e) {}
            }
            setTempActivityPhoto(file);
            setActivityPreview(URL.createObjectURL(file));
        } else if (cameraPurpose === "checkout") {
            if (checkoutPreview) {
                try { URL.revokeObjectURL(checkoutPreview); } catch (e) {}
            }
            setTempCheckoutPhoto(file);
            setCheckoutPreview(URL.createObjectURL(file));
        }
    };

    // OFFLINE-FIRST QUEUE: Deteksi status jaringan & auto-sync saat online kembali
    const refreshOfflineCount = async () => {
        const items = await getPendingOfflineQueue(worker.id);
        setOfflineCount(items.length);
    };

    const syncOfflineQueue = async (silent = false) => {
        if (typeof navigator !== "undefined" && !navigator.onLine) {
            if (!silent) toast.error("Perangkat masih offline. Coba lagi saat sinyal tersedia.");
            return;
        }
        const items = await getPendingOfflineQueue(worker.id);
        if (items.length === 0) {
            setOfflineCount(0);
            return;
        }
        setSyncingOffline(true);
        let synced = 0;
        for (const item of items) {
            try {
                const file = new File([item.photoBlob], `offline_${item.id}.jpg`, { type: "image/jpeg" });
                const photoUrl = await attendanceService.uploadActivityPhoto(file, item.photoPath);
                if (item.kind === "checkin") {
                    await attendanceService.checkIn(
                        {
                            ...item.payload,
                            checkInPhotoUrl: photoUrl,
                            isOfflineSync: true,
                            offlineCapturedAt: item.createdAtIso,
                        },
                        item.logId,
                        item.session
                    );
                }
                await removeOfflineQueueItem(item.id);
                synced++;
            } catch (err) {
                console.warn("Gagal sinkronisasi item offline:", item.id, err);
            }
        }
        await refreshOfflineCount();
        setSyncingOffline(false);
        if (synced > 0) {
            toast.success(`${synced} data presensi offline berhasil tersinkronisasi!`);
            onRefresh();
        }
    };

    useEffect(() => {
        if (typeof window === "undefined") return;
        setIsOnline(navigator.onLine);
        refreshOfflineCount();

        const handleOnline = () => {
            setIsOnline(true);
            syncOfflineQueue(true);
        };
        const handleOffline = () => setIsOnline(false);

        window.addEventListener("online", handleOnline);
        window.addEventListener("offline", handleOffline);
        return () => {
            window.removeEventListener("online", handleOnline);
            window.removeEventListener("offline", handleOffline);
        };
    }, [worker.id]);

    const doCheckIn = async (photoFile: File) => {
        if (!assignedSpk) return;

        setIsUploading(true);
        const toastId = toast.loading("Menyiapkan foto...");

        let compressedFile = photoFile;
        try {
            compressedFile = await compressImage(photoFile, 'evidence');
        } catch (compError) { }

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
            if (myLocation && (myLocation.lat !== 0 || myLocation.lng !== 0)) {
                method = distance && distance > (activeTarget?.radius || 100) + DRIFT_TOLERANCE
                    ? "GPS_FAR_BYPASS"
                    : "GPS_TOLERANT";
            } else {
                method = "GPS_ERROR_BYPASS";
            }
        }

        // Anti-Fraud GPS: cek akurasi buruk (>150m) atau loncatan koordinat tidak wajar (>120 km/jam)
        let isSuspiciousLocation = false;
        const suspiciousReasons: string[] = [];
        if (typeof gpsAccuracy === "number" && gpsAccuracy > 150) {
            isSuspiciousLocation = true;
            suspiciousReasons.push(`Akurasi GPS rendah (±${gpsAccuracy}m via ${gpsSource})`);
        }
        if (
            selectedSession === 2 &&
            myLocation &&
            effectiveLog?.coordinate?.lat &&
            effectiveLog?.coordinate?.lng &&
            effectiveLog?.checkInTime
        ) {
            const distJumpM = calculateDistance(
                effectiveLog.coordinate.lat,
                effectiveLog.coordinate.lng,
                myLocation.lat,
                myLocation.lng
            );
            const elapsedHrs = Math.max(
                0.01,
                (Date.now() - new Date(effectiveLog.checkInTime).getTime()) / 3600000
            );
            const speedKmh = (distJumpM / 1000) / elapsedHrs;
            if (distJumpM > 2000 && speedKmh > 120) {
                isSuspiciousLocation = true;
                suspiciousReasons.push(`Indikasi Fake GPS: lompatan ${(distJumpM / 1000).toFixed(1)} km (${Math.round(speedKmh)} km/jam)`);
            }
        }

        // Hitung ulang status telat TEPAT saat absen (bukan memakai state saat layar dibuka).
        // Service akan memverifikasi ulang memakai jam server setelah data tersimpan.
        const scheduleRef = getSessionScheduleRef(activeSchedule, selectedSession);
        const lateness = scheduleRef
            ? calculateLateness(new Date(), scheduleRef.time, scheduleRef.tolerance)
            : { isLate: false, lateMinutes: 0 };

        const photoPath = `attendance/${worker.id}/${format(new Date(), "yyyy-MM-dd")}_Sesi${selectedSession}_checkin.jpg`;
        const basePayload = {
            workerId: worker.id,
            workerName: worker.fullName,
            spkId: assignedSpk.id,
            spkTitle: assignedSpk.title,
            dinasName: assignedSpk.dinasName || "",
            position: positionTitle,
            isLate: lateness.isLate,
            lateMinutes: lateness.lateMinutes,
            coordinate: myLocation || { lat: 0, lng: 0 },
            distanceFromSite: distance || 0,
            gpsAccuracy: gpsAccuracy ?? undefined,
            gpsSource,
            isSuspiciousLocation,
            suspiciousReason: suspiciousReasons.length > 0 ? suspiciousReasons.join("; ") : undefined,
            validationMethod: method as AttendanceLog['validationMethod'],
            targetLocationName: targetName,
            scannedUnitId: scannedUnitData?.id ? scannedUnitData.id : null
        };

        try {
            if (typeof navigator !== "undefined" && !navigator.onLine) {
                throw new Error("network offline");
            }

            toast.loading("Mengupload data...", { id: toastId });
            const photoUrl = await attendanceService.uploadActivityPhoto(compressedFile, photoPath);

            const cleanPayload = {
                ...basePayload,
                checkInPhotoUrl: photoUrl,
            };

            toast.loading("Menyimpan absen...", { id: toastId });
            await attendanceService.checkIn(cleanPayload, effectiveLog?.id, selectedSession, scheduleRef);

            toast.success(
                activeSchedule?.isDualShift
                    ? `Berhasil Absen Masuk Sesi ${selectedSession}!`
                    : "Berhasil Absen Masuk!",
                { id: toastId }
            );
            onRefresh();

        } catch (e: unknown) {
            if (isLikelyNetworkError(e)) {
                try {
                    await enqueueOfflineAttendance({
                        id: `${worker.id}_${Date.now()}`,
                        kind: "checkin",
                        workerId: worker.id,
                        workerName: worker.fullName,
                        session: selectedSession,
                        logId: effectiveLog?.id,
                        payload: basePayload,
                        photoBlob: compressedFile,
                        photoPath,
                        createdAtIso: new Date().toISOString(),
                    });
                    await refreshOfflineCount();
                    toast.warning(
                        "Sinyal terputus — Presensi disimpan di antrean offline dan otomatis terkirim saat sinyal kembali.",
                        { id: toastId, duration: 5000 }
                    );
                } catch {
                    toast.error("Gagal menyimpan antrean offline.", { id: toastId });
                }
            } else {
                const msg = e instanceof Error ? e.message : "Error tidak diketahui";
                toast.error("Gagal absen: " + msg, { id: toastId });
            }
        } finally {
            setIsUploading(false);
        }
    };

    const submitActivityReport = async () => {
        if (!effectiveLog) {
            toast.error("Data absensi belum siap. Silakan coba sesaat lagi atau refresh.");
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

            await attendanceService.submitActivity(effectiveLog.id, activityText, photoUrl, selectedSession);

            toast.success(
                activeSchedule?.isDualShift
                    ? `Laporan Sesi ${selectedSession} terkirim!`
                    : "Laporan kegiatan terkirim!",
                { id: toastId }
            );

            if (activityPreview) {
                try { URL.revokeObjectURL(activityPreview); } catch {}
            }
            setActivityPreview(null);
            setTempActivityPhoto(null);
            onRefresh();

        } catch (e: unknown) {
            const msg = e instanceof Error ? e.message : "Error tidak diketahui";
            toast.error("Gagal: " + msg, { id: toastId });
        } finally {
            setIsUploading(false);
        }
    };

    const doCheckOut = async () => {
        if (!effectiveLog) {
            toast.error("Data absensi belum siap. Silakan coba sesaat lagi atau refresh.");
            return;
        }

        const hasActivity = selectedSession === 1 ? effectiveLog?.activityPhotoUrl : effectiveLog?.shift2ActivityPhotoUrl;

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

            await attendanceService.checkOut(effectiveLog.id, photoUrl, selectedSession);

            toast.success(
                activeSchedule?.isDualShift
                    ? `Sesi ${selectedSession} Selesai, Hati-hati di jalan!`
                    : "Presensi Pulang Selesai, Hati-hati di jalan!",
                { id: toastId }
            );

            if (checkoutPreview) {
                try { URL.revokeObjectURL(checkoutPreview); } catch {}
            }
            setCheckoutPreview(null);
            setTempCheckoutPhoto(null);

            // JIKA PEKERJA DUAL SHIFT & SELESAI SESI 1:
            // Otomatis transisi tab & sessionStorage ke Sesi 2
            if (activeSchedule?.isDualShift && selectedSession === 1) {
                handleSelectSession(2);
            }

            onRefresh();

        } catch (e: unknown) {
            const msg = e instanceof Error ? e.message : "Error tidak diketahui";
            toast.error("Gagal: " + msg, { id: toastId });
        } finally {
            setIsUploading(false);
        }
    };

    const getStatusColorClass = () => {
        if (scannedUnitData) return 'bg-gradient-to-br from-emerald-700 via-emerald-700 to-slate-900 text-white shadow-[0_16px_36px_rgba(79,70,229,0.25)] border-none';
        if (simpleStatus === 'siap') return 'bg-gradient-to-br from-emerald-600 via-teal-700 to-slate-900 text-white shadow-[0_16px_36px_rgba(16,185,129,0.25)] border-none';
        if (simpleStatus === 'jauh') return 'bg-gradient-to-br from-amber-500 via-orange-600 to-slate-900 text-white shadow-[0_16px_36px_rgba(245,158,11,0.25)] border-none';
        if (simpleStatus === 'error') return 'bg-gradient-to-br from-rose-600 via-red-700 to-slate-900 text-white shadow-[0_16px_36px_rgba(239,68,68,0.25)] border-none';
        return 'bg-gradient-to-br from-blue-600 via-emerald-700 to-slate-900 text-white shadow-[0_16px_36px_rgba(59,130,246,0.25)] border-none';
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
        if (simpleStatus === 'jauh') return "Toleransi Jarak";
        return "Mode No-GPS (Boleh Absen)";
    };

    if (loadingConfig) {
        return (
            <div className="p-10 text-center">
                <Loader2 className="animate-spin mx-auto text-blue-600" />
            </div>
        );
    }

    return (
        <div className="px-5 space-y-6 pb-32 pt-4">

            {/* POPUP PILIHAN SESI (BORDERLESS MODAL) */}
            <Dialog open={activeSchedule?.isDualShift && !sessionPicked} onOpenChange={() => { }}>
                <DialogContent
                    className="sm:max-w-[360px] p-6 [&>button]:hidden bg-white/95 backdrop-blur-2xl rounded-3xl border-none shadow-[0_25px_60px_rgba(0,0,0,0.18)]"
                    onPointerDownOutside={(e) => e.preventDefault()}
                    onEscapeKeyDown={(e) => e.preventDefault()}
                >
                    <DialogHeader>
                        <DialogTitle className="hidden">Pilihan Sesi</DialogTitle>
                        <div className="mx-auto w-14 h-14 bg-emerald-50 text-emerald-700 rounded-2xl flex items-center justify-center mb-3 shadow-inner">
                            <Clock className="h-7 w-7 stroke-[2.2]" />
                        </div>
                    </DialogHeader>
                    <div className="space-y-4 text-center">
                        <div>
                            <h3 className="font-extrabold text-slate-800 text-lg tracking-tight">Pilih Sesi Masuk</h3>
                            <p className="text-xs text-slate-400 mt-0.5">Jadwal Anda memiliki 2 sesi kerja hari ini</p>
                        </div>
                        <div className="grid gap-3 pt-1">
                                <Button
                                    className={`w-full h-16 rounded-2xl border-none ${effectiveLog?.checkOutTime ? 'bg-slate-600 hover:bg-slate-700 opacity-80' : 'bg-gradient-to-r from-blue-600 to-emerald-700 hover:from-blue-700 hover:to-emerald-700'} text-sm font-bold shadow-lg shadow-blue-500/20 flex flex-col items-center justify-center gap-0.5 active:scale-[0.98] transition-transform`}
                                    onClick={() => handleSelectSession(1)}
                                >
                                    <span className="tracking-tight">Absen Shift 1 {effectiveLog?.checkOutTime ? '(Selesai)' : ''}</span>
                                    <span className="text-xs font-normal opacity-90">
                                        ({activeSchedule?.checkIn || "08:00"} - {activeSchedule?.checkOut || "16:00"})
                                    </span>
                                </Button>
                                <Button
                                    className={`w-full h-16 rounded-2xl border-none ${effectiveLog?.checkOutTime && !effectiveLog?.shift2CheckInTime ? 'bg-gradient-to-r from-emerald-700 to-purple-600 ring-2 ring-emerald-500' : 'bg-gradient-to-r from-emerald-700 to-purple-600'} text-sm font-bold shadow-lg shadow-emerald-600/20 flex flex-col items-center justify-center gap-0.5 active:scale-[0.98] transition-transform`}
                                    onClick={() => handleSelectSession(2)}
                                >
                                    <span className="tracking-tight">Absen Shift 2 {effectiveLog?.checkOutTime && !effectiveLog?.shift2CheckInTime ? '(Lanjut Sesi 2)' : ''}</span>
                                    <span className="text-xs font-normal opacity-90">
                                        ({activeSchedule?.shift2CheckIn || "13:00"} - {activeSchedule?.shift2CheckOut || "17:00"})
                                    </span>
                                </Button>
                        </div>
                    </div>
                </DialogContent>
            </Dialog>

            <PermissionGuideDialog
                open={showPermissionGuide}
                onOpenChange={setShowPermissionGuide}
                type={permissionType}
            />

            {(!isOnline || offlineCount > 0) && (
                <div className={`rounded-2xl p-3.5 flex items-center justify-between gap-3 text-xs font-medium shadow-sm ${!isOnline ? "bg-amber-50 border border-amber-200 text-amber-900" : "bg-emerald-50 border border-emerald-200 text-emerald-900"}`}>
                    <div className="flex items-center gap-2.5">
                        {!isOnline ? <WifiOff className="h-4 w-4 text-amber-600 shrink-0" /> : <CloudUpload className="h-4 w-4 text-emerald-700 shrink-0" />}
                        <div>
                            <p className="font-bold">
                                {!isOnline ? "Mode Offline Aktif (Tahan Sinyal)" : `${offlineCount} Presensi Offline Siap Dikirim`}
                            </p>
                            <p className="text-[11px] opacity-80">
                                {!isOnline
                                    ? "Foto & GPS presensi tetap tersimpan di HP dan otomatis terkirim saat sinyal kembali."
                                    : "Klik sinkronkan untuk mengirim antrean presensi ke server."}
                            </p>
                        </div>
                    </div>
                    {isOnline && offlineCount > 0 && (
                        <Button size="sm" onClick={() => syncOfflineQueue(false)} disabled={syncingOffline} className="h-8 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-[11px] font-bold shrink-0">
                            {syncingOffline ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : "Sinkron"}
                        </Button>
                    )}
                </div>
            )}

            {/* INFO TANGGAL & JADWAL MASUK (BORDERLESS CHIP) */}
            <div className="bg-white/80 backdrop-blur-md rounded-3xl p-4 shadow-sm shadow-slate-200/50 flex justify-between items-center">
                <div>
                    <p className="text-[11px] font-medium text-slate-400">Hari ini</p>
                    <h2 className="text-base font-extrabold text-slate-800 tracking-tight">
                        {format(new Date(), "EEEE, dd MMMM", { locale: idLocale })}
                    </h2>
                </div>
                <div className="text-right bg-emerald-50/80 px-3 py-1.5 rounded-2xl">
                    <p className="text-[10px] font-semibold text-emerald-600 uppercase tracking-tight">
                        Masuk {activeSchedule?.isDualShift ? `Sesi ${selectedSession}` : ''}
                    </p>
                    <p className="font-extrabold text-emerald-700 text-base leading-tight">
                        {selectedSession === 1 ? activeSchedule?.checkIn : (activeSchedule?.shift2CheckIn || "--:--")}
                    </p>
                </div>
            </div>

            {/* TABS SEGMENTED CONTROL (BORDERLESS PILL) */}
            {activeSchedule?.isDualShift && sessionPicked && (
                <Tabs defaultValue="1" value={selectedSession.toString()} onValueChange={(v) => handleSelectSession(Number(v) as 1 | 2)}>
                    <TabsList className="grid w-full grid-cols-2 p-1 bg-slate-200/60 rounded-full h-11 border-none shadow-inner">
                        <TabsTrigger 
                            value="1" 
                            className="rounded-full font-bold text-xs data-[state=active]:bg-white data-[state=active]:text-emerald-700 data-[state=active]:shadow-sm transition-all"
                        >
                            Shift Sesi 1
                        </TabsTrigger>
                        <TabsTrigger 
                            value="2" 
                            className="rounded-full font-bold text-xs data-[state=active]:bg-white data-[state=active]:text-emerald-700 data-[state=active]:shadow-sm transition-all"
                        >
                            Shift Sesi 2
                        </TabsTrigger>
                    </TabsList>
                </Tabs>
            )}

            {sessionPicked && <SystemHealthCheck />}

            {showCamera && (
                <CameraCapture
                    onCapture={handleCapture}
                    onClose={() => setShowCamera(false)}
                    onError={(err: unknown) => {
                        const errorObj = err as { name?: string };
                        if (errorObj?.name === "NotAllowedError" || errorObj?.name === "PermissionDeniedError") {
                            setPermissionType("camera");
                            setShowPermissionGuide(true);
                        }
                    }}
                    mode={cameraPurpose === 'activity' ? 'environment' : 'user'}
                    title={cameraPurpose === 'checkin' ? "Foto Masuk" : cameraPurpose === 'checkout' ? "Foto Pulang" : "Foto Kegiatan"}
                    watermarkInfo={{
                        workerName: worker.fullName,
                        siteName: activeTarget?.name || assignedSpk?.title || "Unit PAU Pedaringan",
                        actionLabel:
                            cameraPurpose === "checkin"
                                ? `PRESENSI MASUK${activeSchedule?.isDualShift ? ` SESI ${selectedSession}` : ""}`
                                : cameraPurpose === "checkout"
                                ? `PRESENSI PULANG${activeSchedule?.isDualShift ? ` SESI ${selectedSession}` : ""}`
                                : "LAPORAN KEGIATAN",
                        coords: myLocation,
                        accuracy: gpsAccuracy,
                        distance,
                    }}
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
                    {/* HERO STATUS CARD (BORDERLESS) */}
                    <div className={`${getStatusColorClass()} rounded-3xl p-5 relative overflow-hidden transition-all duration-500`}>
                        <div className="flex items-start gap-3.5 relative z-10">
                            <div className="bg-white/20 backdrop-blur-md p-3 rounded-2xl shrink-0 shadow-inner">
                                {getStatusIcon()}
                            </div>
                            <div className="flex-1">
                                <h3 className="font-extrabold text-lg tracking-tight mb-0.5">{getStatusTitle()}</h3>
                                <p className="text-white/85 text-xs leading-relaxed font-medium">{statusMessage}</p>

                                {!scannedUnitData && activeTarget && (
                                    <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
                                        <div className="text-[11px] font-semibold bg-black/25 backdrop-blur-sm inline-flex items-center gap-1 px-2.5 py-1 rounded-xl">
                                            <MapPin className="h-3 w-3 shrink-0" />
                                            <span>Area: {activeTarget.name}</span>
                                        </div>
                                        {distance !== null && (
                                            <div className="text-[11px] font-semibold bg-black/25 backdrop-blur-sm inline-flex items-center gap-1 px-2.5 py-1 rounded-xl">
                                                <span>Jarak: {distance}m</span>
                                                <span className="opacity-70">(Radius: {activeTarget.radius}m)</span>
                                            </div>
                                        )}
                                    </div>
                                )}
                            </div>
                        </div>

                        <div className="grid grid-cols-2 gap-2 mt-4 relative z-10">
                            <Button
                                onClick={handleManualRefresh}
                                variant="secondary"
                                className="bg-white/20 hover:bg-white/30 backdrop-blur-md text-white border-none h-11 text-xs rounded-2xl font-bold shadow-none active:scale-95 transition-all"
                                disabled={!!scannedUnitData}
                            >
                                <RefreshCw className={`mr-2 h-3.5 w-3.5 ${simpleStatus === 'mencari' && !scannedUnitData ? 'animate-spin' : ''}`} />
                                Cek GPS
                            </Button>
                            <Button
                                onClick={() => setShowQrScanner(true)}
                                variant="secondary"
                                className="bg-black/30 hover:bg-black/40 backdrop-blur-md text-white border-none h-11 text-xs rounded-2xl font-bold shadow-none active:scale-95 transition-all"
                            >
                                <QrCode className="mr-2 h-3.5 w-3.5" />
                                Scan QR Unit
                            </Button>
                        </div>
                    </div>

                    <div className="space-y-4">
                        <SwipeButton
                            onSuccess={async () => openCamera('checkin')}
                            text={
                                scannedUnitData
                                    ? (isLate ? "Geser (Terlambat • QR)" : "Geser Masuk (QR Terverifikasi)")
                                    : simpleStatus === 'jauh'
                                    ? (isLate ? `Geser (Terlambat • Toleransi ${Math.round(distance || 0)}m)` : `Geser Masuk (Toleransi ${Math.round(distance || 0)}m)`)
                                    : simpleStatus === 'error'
                                    ? (isLate ? "Geser (Terlambat • No GPS)" : "Geser Masuk (No GPS)")
                                    : isLate
                                    ? "Geser (Terlambat)"
                                    : `Geser Masuk Sesi ${selectedSession}`
                            }
                            color={
                                scannedUnitData
                                    ? "green"
                                    : (simpleStatus === 'jauh' || simpleStatus === 'error' || isLate)
                                    ? "orange"
                                    : "blue"
                            }
                            disabled={isUploading}
                        />

                        {selectedSession === 1 && (
                            <div className="text-center pt-1">
                                <PresensiLeaveDialog worker={worker} assignedSpk={assignedSpk} onSuccess={onRefresh} />
                            </div>
                        )}
                    </div>
                </div>
            ) : sessionState === "checkout" ? (
                <div className="space-y-5 animate-in slide-in-from-bottom-2">
                    {/* BANNER JAM MASUK (BORDERLESS) */}
                    <div className="bg-emerald-500/10 rounded-3xl p-4 flex items-center gap-3.5 shadow-sm shadow-emerald-500/5">
                        <div className="bg-emerald-600 text-white p-2.5 rounded-2xl shadow-sm">
                            <Clock className="h-5 w-5" />
                        </div>
                        <div>
                            <p className="text-[10px] text-emerald-700 font-bold uppercase tracking-wider">Jam Masuk Sesi {selectedSession}</p>
                            <p className="text-2xl font-black text-emerald-800 tracking-tight">
                                {selectedSession === 1
                                    ? (effectiveLog?.checkInTime ? format(effectiveLog?.checkInTime, "HH:mm") : "--:--")
                                    : (effectiveLog?.shift2CheckInTime ? format(effectiveLog?.shift2CheckInTime, "HH:mm") : "--:--")}
                            </p>
                        </div>
                    </div>

                    {/* LAPORAN KEGIATAN CARD (BORDERLESS) */}
                    <div className="bg-white rounded-3xl p-5 space-y-4 shadow-sm shadow-slate-200/50">
                        <div className="flex items-center gap-2">
                            <Send className="h-4 w-4 text-emerald-700" />
                            <h3 className="font-extrabold text-sm text-slate-800 tracking-tight">
                                {activeSchedule?.isDualShift ? `Laporan Kegiatan Sesi ${selectedSession}` : "Laporan Kegiatan"}
                            </h3>
                        </div>

                        {(selectedSession === 1 ? effectiveLog?.activityPhotoUrl : effectiveLog?.shift2ActivityPhotoUrl) ? (
                            <div className="flex gap-3 bg-slate-50 p-3 rounded-2xl">
                                <img src={(selectedSession === 1 ? effectiveLog?.activityPhotoUrl : effectiveLog?.shift2ActivityPhotoUrl) || ""} className="w-16 h-16 rounded-2xl object-cover bg-slate-200 shrink-0" alt="Activity" />
                                <p className="text-xs text-slate-600 italic line-clamp-3 my-auto leading-relaxed">
                                    &ldquo;{selectedSession === 1 ? effectiveLog?.activityLog : effectiveLog?.shift2ActivityLog}&rdquo;
                                </p>
                            </div>
                        ) : (
                            <div className="space-y-3">
                                <textarea
                                    className="w-full bg-slate-100/70 rounded-2xl p-3.5 text-xs focus:ring-2 focus:ring-emerald-600 outline-none placeholder:text-slate-400 transition-all border-none resize-none"
                                    placeholder={activeSchedule?.isDualShift ? `Tulis ringkasan aktivitas kerja sesi ${selectedSession}...` : "Tulis ringkasan aktivitas kerja hari ini..."}
                                    rows={3}
                                    value={activityText}
                                    onChange={e => setActivityText(e.target.value)}
                                />
                                <div className="flex gap-2 h-14">
                                    <div
                                        onClick={() => openCamera('activity')}
                                        className="w-16 h-full bg-slate-100 rounded-2xl flex items-center justify-center cursor-pointer active:scale-95 transition-all overflow-hidden"
                                    >
                                        {activityPreview ? (
                                            <img src={activityPreview} alt="Preview Kegiatan" className="w-full h-full object-cover rounded-2xl" />
                                        ) : (
                                            <Camera className="h-5 w-5 text-slate-400" />
                                        )}
                                    </div>
                                    <Button onClick={submitActivityReport} disabled={isUploading} className="flex-1 h-full rounded-2xl bg-emerald-700 hover:bg-emerald-700 font-bold text-xs shadow-md shadow-emerald-600/20 active:scale-[0.98] transition-all">
                                        {isUploading ? <Loader2 className="animate-spin" /> : "Kirim Laporan"}
                                    </Button>
                                </div>
                            </div>
                        )}
                    </div>

                    {/* ABSEN PULANG CARD */}
                    <div className="bg-white rounded-3xl p-5 shadow-sm shadow-slate-200/50 space-y-3">
                        <Label className="text-slate-500 text-[11px] uppercase font-bold tracking-wider block">
                            {activeSchedule?.isDualShift ? `Absen Pulang Sesi ${selectedSession}` : "Absen Pulang"}
                        </Label>

                        {(selectedSession === 1 ? effectiveLog?.activityPhotoUrl : effectiveLog?.shift2ActivityPhotoUrl) ? (
                            <div className="flex gap-2.5 h-14">
                                <div
                                    onClick={() => openCamera('checkout')}
                                    className="w-16 h-full bg-slate-100 rounded-2xl flex items-center justify-center cursor-pointer active:scale-95 transition-all overflow-hidden"
                                >
                                    {checkoutPreview ? (
                                        <img src={checkoutPreview} alt="Preview Pulang" className="w-full h-full object-cover rounded-2xl" />
                                    ) : (
                                        <Camera className="h-5 w-5 text-slate-400" />
                                    )}
                                </div>
                                <Button onClick={doCheckOut} disabled={isUploading} className="flex-1 h-full rounded-2xl bg-slate-900 hover:bg-black text-white font-bold text-xs tracking-wider shadow-md shadow-slate-900/20 active:scale-[0.98] transition-all">
                                    {isUploading ? <Loader2 className="animate-spin" /> : "PULANG SEKARANG"}
                                </Button>
                            </div>
                        ) : (
                            <div className="bg-slate-50 p-3.5 rounded-2xl text-center text-xs text-slate-400 flex items-center justify-center gap-2">
                                <AlertCircle className="h-4 w-4 shrink-0 text-amber-500" />
                                <span>Kirim laporan kegiatan terlebih dahulu untuk absen pulang.</span>
                            </div>
                        )}
                    </div>
                </div>
            ) : (
                <div className="bg-white rounded-3xl p-6 text-center shadow-sm shadow-slate-200/50 space-y-3">
                    <div className="bg-emerald-500/10 w-16 h-16 rounded-2xl flex items-center justify-center mx-auto text-emerald-600 shadow-inner">
                        <CheckCircle className="h-8 w-8 stroke-[2.5]" />
                    </div>
                    <h2 className="text-lg font-extrabold text-slate-800 tracking-tight">
                        {activeSchedule?.isDualShift ? `Selesai Sesi ${selectedSession}!` : "Presensi Selesai!"}
                    </h2>
                    <p className="text-slate-400 text-xs leading-relaxed max-w-xs mx-auto">
                        {activeSchedule?.isDualShift
                            ? `Tugas Sesi ${selectedSession} telah tuntas direkam.`
                            : "Presensi hari ini telah lengkap. Terima kasih atas dedikasi dan kerja keras Anda."}
                    </p>

                    {activeSchedule?.isDualShift && selectedSession === 1 && !effectiveLog?.shift2CheckInTime && (
                        <div className="mt-5 p-4 bg-emerald-50/70 rounded-2xl text-left">
                            <div className="flex items-start gap-3">
                                <div className="p-2 bg-emerald-700 text-white rounded-xl mt-0.5 shadow-sm">
                                    <Clock className="h-4 w-4" />
                                </div>
                                <div className="flex-1">
                                    <p className="font-extrabold text-emerald-950 text-xs">Lanjut ke Shift Sesi 2?</p>
                                    <p className="text-[11px] text-emerald-700/80 mt-0.5">
                                        Jadwal Masuk: {activeSchedule.shift2CheckIn || "--:--"} - Pulang: {activeSchedule.shift2CheckOut || "--:--"}
                                    </p>
                                </div>
                            </div>
                            <Button 
                                onClick={() => handleSelectSession(2)} 
                                className="w-full mt-3 h-11 rounded-xl bg-emerald-700 hover:bg-emerald-700 text-white font-bold text-xs flex items-center justify-center gap-2 shadow-md shadow-emerald-600/20 active:scale-[0.98] transition-all"
                            >
                                Buka Sesi 2 Sekarang
                                <ArrowRight className="h-4 w-4" />
                            </Button>
                        </div>
                    )}

                    {activeSchedule?.isDualShift && selectedSession === 2 && (
                        <div className="mt-4 p-3.5 bg-emerald-50/80 rounded-2xl">
                            <p className="text-xs text-emerald-700 font-semibold leading-relaxed">
                                🎉 Seluruh rangkaian sesi kerja (Sesi 1 & 2) hari ini telah selesai!
                            </p>
                        </div>
                    )}
                </div>
            )}
        </div>
    );
}