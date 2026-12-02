// LOKASI FILE: src/components/attendance/attendance-exception-queue.tsx
"use client";

import { useEffect, useMemo, useState } from "react";
import {
  collection,
  doc,
  getDocs,
  orderBy,
  query,
  Timestamp,
  updateDoc,
  where,
} from "firebase/firestore";
import { auth, db } from "@/lib/firebase";
import { SPK } from "@/types/spk";
import { AttendanceLog } from "@/types/attendance";
import { AnomalyFlag } from "@/types/automation";
import { automationService } from "@/services/automationService";
import { workerService } from "@/services/workerService";
import { auditTrailService } from "@/services/auditTrailService";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { Label } from "@/components/ui/label";
import {
  ShieldAlert,
  CheckCircle2,
  Clock,
  MapPinOff,
  CameraOff,
  FileWarning,
  XCircle,
  MessageCircle,
  Loader2,
  RefreshCw,
  CheckCheck,
} from "lucide-react";
import { format, subDays, isBefore, startOfDay } from "date-fns";
import { id as idLocale } from "date-fns/locale";
import { toast } from "sonner";

interface Props {
  spkList: SPK[];
  onCountChange?: (count: number) => void;
}

interface DetectedAnomaly {
  log: AttendanceLog;
  flags: AnomalyFlag[];
  severity: "high" | "medium";
}

const FLAG_META: Record<AnomalyFlag, { label: string; color: string }> = {
  FORGOT_CHECKOUT: { label: "Lupa Check-Out", color: "bg-rose-100 text-rose-700 border-rose-200" },
  GPS_BYPASS: { label: "GPS Bypass", color: "bg-orange-100 text-orange-800 border-orange-200" },
  SUSPICIOUS_GPS: { label: "Indikasi Fake GPS / Akurasi Rendah", color: "bg-red-100 text-red-800 border-red-300" },
  OUT_OF_RADIUS: { label: "Di Luar Radius", color: "bg-amber-100 text-amber-800 border-amber-200" },
  MISSING_SELFIE: { label: "Tanpa Foto Masuk", color: "bg-rose-100 text-rose-700 border-rose-200" },
  MISSING_ACTIVITY: { label: "Tanpa Laporan/Foto", color: "bg-yellow-100 text-yellow-800 border-yellow-200" },
  LATE_CHECKIN: { label: "Terlambat >=15m", color: "bg-purple-100 text-purple-700 border-purple-200" },
  LEAVE_PENDING: { label: "Izin Pending", color: "bg-blue-100 text-blue-700 border-blue-200" },
};

function detectAnomalies(log: AttendanceLog): AnomalyFlag[] {
  const flags = new Set<AnomalyFlag>(
    Array.isArray(log.anomalyFlags) ? (log.anomalyFlags as AnomalyFlag[]) : []
  );

  const todayStart = startOfDay(new Date());
  const logDate = log.date instanceof Date ? log.date : new Date(log.date);
  const isPastDay = isBefore(startOfDay(logDate), todayStart);

  if (log.status === "present") {
    if ((!log.checkOutTime && isPastDay) || log.autoClosed) {
      flags.add("FORGOT_CHECKOUT");
    }
    if (log.validationMethod === "GPS_FAR_BYPASS" || log.validationMethod === "GPS_ERROR_BYPASS") {
      flags.add("GPS_BYPASS");
    }
    if (log.isSuspiciousLocation || (typeof log.gpsAccuracy === "number" && log.gpsAccuracy > 150)) {
      flags.add("SUSPICIOUS_GPS");
    }
    if (typeof log.distanceFromSite === "number" && log.distanceFromSite > 150) {
      flags.add("OUT_OF_RADIUS");
    }
    if (!log.checkInPhotoUrl && !log.photoUrl) {
      flags.add("MISSING_SELFIE");
    }
    const noActivity = !log.activityLog || log.activityLog.trim() === "" || log.activityLog.trim() === "-";
    if ((isPastDay || Boolean(log.checkOutTime)) && (noActivity || !log.activityPhotoUrl)) {
      flags.add("MISSING_ACTIVITY");
    }
    if (log.isLate && (log.lateMinutes || 0) >= 15) {
      flags.add("LATE_CHECKIN");
    }
  } else if ((log.status === "sick" || log.status === "permission") && log.approvalStatus === "pending") {
    flags.add("LEAVE_PENDING");
  }

  return Array.from(flags);
}

export function AttendanceExceptionQueue({ spkList, onCountChange }: Props) {
  const [logs, setLogs] = useState<AttendanceLog[]>([]);
  const [workerPhones, setWorkerPhones] = useState<Record<string, { phone: string; nik: string }>>({});
  const [loading, setLoading] = useState(true);
  const [processingId, setProcessingId] = useState<string | null>(null);
  const [bulkProcessing, setBulkProcessing] = useState(false);

  // Filters
  const [daysRange, setDaysRange] = useState<string>("7");
  const [spkFilter, setSpkFilter] = useState<string>("all");
  const [flagFilter, setFlagFilter] = useState<string>("all");
  const [showResolved, setShowResolved] = useState<boolean>(false);

  const loadData = async () => {
    setLoading(true);
    try {
      const since = startOfDay(subDays(new Date(), Number(daysRange)));
      const q = query(
        collection(db, "attendance_logs"),
        where("date", ">=", Timestamp.fromDate(since)),
        orderBy("date", "desc")
      );
      const [snap, workers] = await Promise.all([getDocs(q), workerService.getWorkers()]);

      const phoneMap: Record<string, { phone: string; nik: string }> = {};
      workers.forEach((w) => {
        phoneMap[w.id] = { phone: w.phone || "", nik: w.nik || "" };
      });
      setWorkerPhones(phoneMap);

      const parsed: AttendanceLog[] = snap.docs.map((d) => {
        const data = d.data();
        return {
          id: d.id,
          ...data,
          date: data.date?.toDate ? data.date.toDate() : new Date(),
          checkInTime: data.checkInTime?.toDate ? data.checkInTime.toDate() : new Date(),
          checkOutTime: data.checkOutTime?.toDate ? data.checkOutTime.toDate() : undefined,
          autoClosedAt: data.autoClosedAt?.toDate ? data.autoClosedAt.toDate() : undefined,
        } as AttendanceLog;
      });
      setLogs(parsed);
    } catch (error) {
      console.error("Error loading exception queue:", error);
      toast.error("Gagal memuat Antrean Anomali.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, [daysRange]);

  const anomalies: DetectedAnomaly[] = useMemo(() => {
    const items: DetectedAnomaly[] = [];
    for (const log of logs) {
      if (spkFilter !== "all" && log.spkId !== spkFilter) continue;
      const flags = detectAnomalies(log);
      if (flags.length === 0) continue;

      const isDone = log.reviewStatus === "resolved" || log.reviewStatus === "marked_alpha";
      if (!showResolved && isDone) continue;

      if (flagFilter !== "all" && !flags.includes(flagFilter as AnomalyFlag)) continue;

      const high = flags.some((f) =>
        ["FORGOT_CHECKOUT", "GPS_BYPASS", "SUSPICIOUS_GPS", "MISSING_SELFIE", "OUT_OF_RADIUS"].includes(f)
      );
      items.push({ log, flags, severity: high ? "high" : "medium" });
    }
    return items;
  }, [logs, spkFilter, flagFilter, showResolved]);

  useEffect(() => {
    if (!showResolved && spkFilter === "all" && flagFilter === "all") {
      onCountChange?.(anomalies.length);
    }
  }, [anomalies.length, showResolved, spkFilter, flagFilter, onCountChange]);

  const adminName = auth.currentUser?.email || "Admin Pedaringan";

  const handleResolve = async (log: AttendanceLog, note = "Diverifikasi valid oleh Koordinator") => {
    setProcessingId(log.id);
    try {
      await updateDoc(doc(db, "attendance_logs", log.id), {
        reviewStatus: "resolved",
        isValid: true,
        reviewedBy: adminName,
        reviewNote: note,
      });
      await auditTrailService.record({
        module: "attendance",
        action: "RESOLVE_ANOMALY",
        targetId: log.id,
        summary: `Memvalidasi anomali presensi ${log.workerName} (${note})`,
      });
      setLogs((prev) =>
        prev.map((l) => (l.id === log.id ? { ...l, reviewStatus: "resolved", isValid: true } : l))
      );
      toast.success(`Anomali ${log.workerName} ditandai valid.`);
    } catch (e) {
      toast.error("Gagal memperbarui status anomali.");
    } finally {
      setProcessingId(null);
    }
  };

  const handleSetDefaultCheckout = async (log: AttendanceLog) => {
    setProcessingId(log.id);
    try {
      const coDate = new Date(log.date);
      coDate.setHours(16, 0, 0, 0);
      await updateDoc(doc(db, "attendance_logs", log.id), {
        checkOutTime: Timestamp.fromDate(coDate),
        autoClosed: true,
        reviewStatus: "resolved",
        isValid: true,
        reviewedBy: adminName,
        reviewNote: "Check-out ditutup otomatis 16:00 oleh Koordinator",
      });
      await auditTrailService.record({
        module: "attendance",
        action: "SET_DEFAULT_CHECKOUT",
        targetId: log.id,
        summary: `Menyetel check-out 16:00 & validasi presensi ${log.workerName}`,
      });
      setLogs((prev) =>
        prev.map((l) =>
          l.id === log.id ? { ...l, checkOutTime: coDate, reviewStatus: "resolved", isValid: true } : l
        )
      );
      toast.success(`Check-out ${log.workerName} disetel 16:00 & diselesaikan.`);
    } catch (e) {
      toast.error("Gagal menyetel check-out.");
    } finally {
      setProcessingId(null);
    }
  };

  const handleMarkAlpha = async (log: AttendanceLog) => {
    setProcessingId(log.id);
    try {
      await updateDoc(doc(db, "attendance_logs", log.id), {
        status: "alpha",
        reviewStatus: "marked_alpha",
        isValid: false,
        reviewedBy: adminName,
        reviewNote: "Ditandai Alpha dari Antrean Anomali",
      });
      await auditTrailService.record({
        module: "attendance",
        action: "MARK_ALPHA",
        targetId: log.id,
        summary: `Mengubah status presensi ${log.workerName} menjadi ALPHA dari Antrean Anomali`,
      });
      setLogs((prev) =>
        prev.map((l) =>
          l.id === log.id ? { ...l, status: "alpha", reviewStatus: "marked_alpha", isValid: false } : l
        )
      );
      toast.warning(`${log.workerName} ditandai Alpha.`);
    } catch (e) {
      toast.error("Gagal menandai Alpha.");
    } finally {
      setProcessingId(null);
    }
  };

  const handleSendWaReminder = async (item: DetectedAnomaly) => {
    const info = workerPhones[item.log.workerId];
    if (!info?.phone) {
      toast.error("Nomor HP pekerja tidak terdaftar.");
      return;
    }

    const flagLabels = item.flags.map((f) => FLAG_META[f].label).join(", ");
    const dateStr = format(item.log.date, "dd MMM yyyy", { locale: idLocale });
    const msg = `Halo *${item.log.workerName}*,\nTerdapat catatan presensi *Perumda PAU Pedaringan* pada ${dateStr}: *${flagLabels}*.\n\nMohon segera lengkapi/konfirmasi presensi Anda di https://pedaringan-outsourcing.web.app/presensi (NIK: ${info.nik || "-"}) atau hubungi Koordinator Lapangan.\nTerima kasih.`;

    setProcessingId(item.log.id);
    try {
      const res = await automationService.sendWhatsAppBatch([
        {
          phone: info.phone,
          message: msg,
          targetName: item.log.workerName,
          workerId: item.log.workerId,
          spkId: item.log.spkId,
          type: "manual_reminder",
        },
      ]);
      if (res.sent > 0) {
        toast.success(`Pengingat WA otomatis terkirim ke ${item.log.workerName}.`);
      } else {
        window.open(automationService.formatWaMeUrl(info.phone, msg), "_blank");
      }
    } catch {
      // Fallback ke wa.me jika gateway belum diisi token
      window.open(automationService.formatWaMeUrl(info.phone, msg), "_blank");
      toast.info("WA Gateway belum aktif — membuka WhatsApp manual.");
    } finally {
      setProcessingId(null);
    }
  };

  const handleBulkResolveMedium = async () => {
    const targets = anomalies.filter(
      (a) => a.severity === "medium" && a.log.reviewStatus !== "resolved"
    );
    if (targets.length === 0) {
      toast.info("Tidak ada anomali ringan yang perlu di-resolve massal.");
      return;
    }
    setBulkProcessing(true);
    try {
      await Promise.all(
        targets.map((t) =>
          updateDoc(doc(db, "attendance_logs", t.log.id), {
            reviewStatus: "resolved",
            isValid: true,
            reviewedBy: adminName,
            reviewNote: "Bulk resolve anomali ringan",
          })
        )
      );
      const ids = new Set(targets.map((t) => t.log.id));
      setLogs((prev) =>
        prev.map((l) => (ids.has(l.id) ? { ...l, reviewStatus: "resolved", isValid: true } : l))
      );
      toast.success(`${targets.length} anomali ringan berhasil diselesaikan sekaligus.`);
    } catch {
      toast.error("Gagal melakukan bulk resolve.");
    } finally {
      setBulkProcessing(false);
    }
  };

  const totalNormal = Math.max(0, logs.length - anomalies.length);

  return (
    <div className="space-y-4">
      {/* RINGKASAN MANAGEMENT BY EXCEPTION */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className="p-4 rounded-xl border border-emerald-200 bg-emerald-50/70 flex items-center justify-between">
          <div>
            <p className="text-xs font-semibold text-emerald-800">Log Normal (Auto-Valid)</p>
            <p className="text-2xl font-extrabold text-[#0c5437]">{totalNormal}</p>
            <p className="text-[11px] text-emerald-700/80">Tidak perlu dicek manual</p>
          </div>
          <CheckCircle2 className="h-8 w-8 text-[#127a50]/60" />
        </div>
        <div className="p-4 rounded-xl border border-rose-200 bg-rose-50/70 flex items-center justify-between">
          <div>
            <p className="text-xs font-semibold text-rose-800">Anomali Prioritas Tinggi</p>
            <p className="text-2xl font-extrabold text-rose-700">
              {anomalies.filter((a) => a.severity === "high").length}
            </p>
            <p className="text-[11px] text-rose-700/80">Lupa checkout / GPS / Tanpa selfie</p>
          </div>
          <ShieldAlert className="h-8 w-8 text-rose-500/60" />
        </div>
        <div className="p-4 rounded-xl border border-amber-200 bg-amber-50/70 flex items-center justify-between">
          <div>
            <p className="text-xs font-semibold text-amber-800">Anomali Ringan</p>
            <p className="text-2xl font-extrabold text-amber-700">
              {anomalies.filter((a) => a.severity === "medium").length}
            </p>
            <p className="text-[11px] text-amber-700/80">Telat &ge;15m / Laporan belum lengkap</p>
          </div>
          <FileWarning className="h-8 w-8 text-amber-500/60" />
        </div>
      </div>

      {/* FILTER BAR */}
      <div className="bg-white p-3.5 rounded-xl border border-slate-200 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <Select value={daysRange} onValueChange={setDaysRange}>
            <SelectTrigger className="w-[140px] h-9 text-xs">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="3">3 Hari Terakhir</SelectItem>
              <SelectItem value="7">7 Hari Terakhir</SelectItem>
              <SelectItem value="14">14 Hari Terakhir</SelectItem>
              <SelectItem value="30">30 Hari Terakhir</SelectItem>
            </SelectContent>
          </Select>

          <Select value={spkFilter} onValueChange={setSpkFilter}>
            <SelectTrigger className="w-[200px] h-9 text-xs">
              <SelectValue placeholder="Semua SPK" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Semua Lokasi SPK</SelectItem>
              {spkList.map((s) => (
                <SelectItem key={s.id} value={s.id}>
                  {s.dinasName}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

          <Select value={flagFilter} onValueChange={setFlagFilter}>
            <SelectTrigger className="w-[175px] h-9 text-xs">
              <SelectValue placeholder="Semua Anomali" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Semua Jenis Anomali</SelectItem>
              {Object.entries(FLAG_META).map(([k, v]) => (
                <SelectItem key={k} value={k}>
                  {v.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

          <div className="flex items-center gap-2 pl-2">
            <Switch id="show-resolved" checked={showResolved} onCheckedChange={setShowResolved} />
            <Label htmlFor="show-resolved" className="text-xs text-slate-600 cursor-pointer">
              Tampilkan selesai
            </Label>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <Button
            size="sm"
            variant="outline"
            onClick={handleBulkResolveMedium}
            disabled={bulkProcessing}
            className="h-9 text-xs border-emerald-300 text-[#127a50] hover:bg-emerald-50"
          >
            {bulkProcessing ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin mr-1.5" />
            ) : (
              <CheckCheck className="h-3.5 w-3.5 mr-1.5" />
            )}
            Selesaikan Anomali Ringan
          </Button>
          <Button size="sm" variant="outline" onClick={loadData} className="h-9 text-xs">
            <RefreshCw className="h-3.5 w-3.5 mr-1.5" /> Muat Ulang
          </Button>
        </div>
      </div>

      {/* DAFTAR ANTREAN ANOMALI */}
      {loading ? (
        <div className="py-16 flex justify-center">
          <Loader2 className="h-7 w-7 animate-spin text-[#127a50]" />
        </div>
      ) : anomalies.length === 0 ? (
        <div className="py-16 text-center bg-white rounded-xl border border-dashed border-emerald-200">
          <CheckCircle2 className="h-10 w-10 text-[#127a50] mx-auto mb-2 opacity-80" />
          <p className="font-bold text-slate-800">Antrean Anomali Bersih!</p>
          <p className="text-xs text-slate-500 mt-1">
            Seluruh presensi dalam {daysRange} hari terakhir berjalan normal atau sudah ditangani.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {anomalies.map((item) => {
            const { log, flags, severity } = item;
            const isBusy = processingId === log.id;
            const isDone = log.reviewStatus === "resolved" || log.reviewStatus === "marked_alpha";

            return (
              <div
                key={log.id}
                className={`p-4 rounded-xl border bg-white shadow-xs flex flex-col lg:flex-row lg:items-center justify-between gap-4 ${
                  severity === "high" ? "border-l-4 border-l-rose-500" : "border-l-4 border-l-amber-400"
                }`}
              >
                <div className="space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-bold text-slate-900 text-sm">{log.workerName}</span>
                    <span className="text-xs text-slate-500">
                      • {log.workerUnit || log.targetLocationName || "-"} ({log.dinasName || log.spkTitle})
                    </span>
                    {isDone && (
                      <Badge className="bg-slate-100 text-slate-700 text-[10px]">
                        {log.reviewStatus === "marked_alpha" ? "Ditandai Alpha" : "Selesai"}
                      </Badge>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-3 text-xs text-slate-600">
                    <span className="inline-flex items-center gap-1">
                      <Clock className="h-3.5 w-3.5 text-slate-400" />
                      {format(log.date, "dd MMM yyyy", { locale: idLocale })} • Masuk{" "}
                      <strong>{format(log.checkInTime, "HH:mm")}</strong>
                      {log.checkOutTime ? ` — Pulang ${format(log.checkOutTime, "HH:mm")}` : " — Belum Checkout"}
                    </span>
                    {typeof log.distanceFromSite === "number" && (
                      <span className="inline-flex items-center gap-1 text-slate-500">
                        <MapPinOff className="h-3.5 w-3.5" /> Jarak {Math.round(log.distanceFromSite)}m
                      </span>
                    )}
                    {!log.checkInPhotoUrl && !log.photoUrl && (
                      <span className="inline-flex items-center gap-1 text-rose-600">
                        <CameraOff className="h-3.5 w-3.5" /> Tidak ada foto masuk
                      </span>
                    )}
                  </div>

                  <div className="flex flex-wrap gap-1.5 pt-1">
                    {flags.map((flag) => (
                      <span
                        key={flag}
                        className={`text-[10px] font-semibold px-2 py-0.5 rounded-full border ${FLAG_META[flag].color}`}
                      >
                        {FLAG_META[flag].label}
                        {flag === "LATE_CHECKIN" && log.lateMinutes ? ` (${log.lateMinutes}m)` : ""}
                      </span>
                    ))}
                  </div>
                </div>

                {/* AKSI 1-KLIK */}
                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  {flags.includes("FORGOT_CHECKOUT") && !log.checkOutTime && (
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={isBusy}
                      onClick={() => handleSetDefaultCheckout(log)}
                      className="h-8 text-xs border-blue-200 text-blue-700 hover:bg-blue-50"
                    >
                      <Clock className="h-3.5 w-3.5 mr-1" /> Set Pulang 16:00
                    </Button>
                  )}

                  <Button
                    size="sm"
                    variant="outline"
                    disabled={isBusy}
                    onClick={() => handleSendWaReminder(item)}
                    className="h-8 text-xs border-emerald-200 text-[#127a50] hover:bg-emerald-50"
                  >
                    <MessageCircle className="h-3.5 w-3.5 mr-1" /> WA
                  </Button>

                  <Button
                    size="sm"
                    disabled={isBusy}
                    onClick={() => handleResolve(log)}
                    className="h-8 text-xs bg-[#127a50] hover:bg-[#0c5437] text-white"
                  >
                    {isBusy ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin mr-1" />
                    ) : (
                      <CheckCircle2 className="h-3.5 w-3.5 mr-1" />
                    )}
                    Valid
                  </Button>

                  <Button
                    size="sm"
                    variant="outline"
                    disabled={isBusy}
                    onClick={() => handleMarkAlpha(log)}
                    className="h-8 text-xs border-rose-200 text-rose-600 hover:bg-rose-50"
                  >
                    <XCircle className="h-3.5 w-3.5 mr-1" /> Alpha
                  </Button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
