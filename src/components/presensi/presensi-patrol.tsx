// LOKASI FILE: src/components/presensi/presensi-patrol.tsx
"use client";

import { useEffect, useState } from "react";
import { Worker } from "@/types/worker";
import { PatrolCategory, PatrolCondition, PatrolLog } from "@/types/patrol";
import { patrolService } from "@/services/patrolService";
import { spkService } from "@/services/spkService";
import { CameraCapture } from "@/components/ui/camera-capture";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import {
  ShieldCheck,
  Camera,
  MapPin,
  CheckCircle2,
  AlertTriangle,
  Loader2,
  Sparkles,
  Wrench,
  Clock,
} from "lucide-react";
import { format } from "date-fns";
import { id as idLocale } from "date-fns/locale";
import { toast } from "sonner";

interface Props {
  worker: Worker;
}

const PRESET_CHECKPOINTS: Record<PatrolCategory, string[]> = {
  security: ["Pos Gerbang Utama", "Area Parkir", "Gedung Belakang", "Ruang Panel / Genset"],
  cleaning: ["Lobi Utama", "Toilet Lt. 1", "Koridor Pelayanan", "Ruang Rapat / Kantor"],
  maintenance: ["Panel Listrik", "AC / Chiller", "Pompa Air", "Area Gudang"],
};

export function PresensiPatrol({ worker }: Props) {
  const [logs, setLogs] = useState<PatrolLog[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const [category, setCategory] = useState<PatrolCategory>("security");
  const [checkpointName, setCheckpointName] = useState("");
  const [condition, setCondition] = useState<PatrolCondition>("aman");
  const [notes, setNotes] = useState("");
  const [photoFile, setPhotoFile] = useState<File | null>(null);
  const [photoPreview, setPhotoPreview] = useState<string | null>(null);
  const [showCamera, setShowCamera] = useState(false);
  const [coords, setCoords] = useState<{ lat: number; lng: number } | null>(null);
  const [spkTitle, setSpkTitle] = useState<string>("Unit Layanan PAU Pedaringan");

  const loadPatrols = async () => {
    setLoading(true);
    try {
      const [todayLogs, spk] = await Promise.all([
        patrolService.getWorkerPatrolsToday(worker.id),
        worker.currentSpkId ? spkService.getSPKById(worker.currentSpkId) : Promise.resolve(null),
      ]);
      setLogs(todayLogs);
      if (spk?.title) setSpkTitle(spk.title);
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadPatrols();
    if (typeof navigator !== "undefined" && navigator.geolocation) {
      navigator.geolocation.getCurrentPosition(
        (pos) => setCoords({ lat: pos.coords.latitude, lng: pos.coords.longitude }),
        () => {},
        { enableHighAccuracy: false, timeout: 6000, maximumAge: 60000 }
      );
    }
  }, [worker.id]);

  const handleCapture = (file: File) => {
    setShowCamera(false);
    if (photoPreview) {
      try {
        URL.revokeObjectURL(photoPreview);
      } catch {}
    }
    setPhotoFile(file);
    setPhotoPreview(URL.createObjectURL(file));
  };

  const handleSubmit = async () => {
    if (!checkpointName.trim()) {
      toast.error("Pilih atau ketik nama titik patroli / lokasi cek.");
      return;
    }
    if (!photoFile) {
      toast.error("Ambil foto bukti patroli langsung dari kamera.");
      return;
    }
    setSaving(true);
    const toastId = toast.loading("Menyimpan log patroli...");
    try {
      const photoUrl = await patrolService.uploadPatrolPhoto(photoFile, worker.id);
      await patrolService.createPatrolLog({
        workerId: worker.id,
        workerName: worker.fullName,
        spkId: worker.currentSpkId || "",
        spkTitle,
        unitName: worker.unit || "Umum",
        checkpointName: checkpointName.trim(),
        category,
        condition,
        notes: notes.trim() || "Situasi aman dan terkendali.",
        photoUrl,
        coordinate: coords || undefined,
      });
      toast.success("Log patroli berhasil direkam!", { id: toastId });
      setCheckpointName("");
      setNotes("");
      setCondition("aman");
      setPhotoFile(null);
      setPhotoPreview(null);
      await loadPatrols();
    } catch (err: any) {
      toast.error("Gagal menyimpan patroli: " + (err?.message || "Coba lagi"), { id: toastId });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="px-5 pt-4 pb-28 space-y-5">
      <div>
        <h2 className="text-xl font-extrabold text-slate-800 tracking-tight flex items-center gap-2">
          <ShieldCheck className="h-5 w-5 text-emerald-700" />
          Patroli & Checklist Titik
        </h2>
        <p className="text-xs text-slate-500 mt-0.5">
          Rekam bukti keliling keamanan, kebersihan, atau pengecekan fasilitas dengan foto ber-watermark GPS.
        </p>
      </div>

      {showCamera && (
        <CameraCapture
          mode="environment"
          title="Foto Bukti Patroli"
          onCapture={handleCapture}
          onClose={() => setShowCamera(false)}
          watermarkInfo={{
            workerName: worker.fullName,
            siteName: checkpointName.trim() || spkTitle,
            actionLabel: `PATROLI ${category.toUpperCase()}`,
            coords,
          }}
        />
      )}

      {/* FORM PATROLI CEPAT */}
      <div className="bg-white rounded-3xl p-4 shadow-sm border border-slate-100 space-y-3.5">
        <div className="grid grid-cols-3 gap-2">
          {[
            { id: "security" as PatrolCategory, label: "Keamanan", icon: ShieldCheck },
            { id: "cleaning" as PatrolCategory, label: "Kebersihan", icon: Sparkles },
            { id: "maintenance" as PatrolCategory, label: "Teknis", icon: Wrench },
          ].map((item) => {
            const Icon = item.icon;
            const active = category === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setCategory(item.id)}
                className={`py-2 px-2 rounded-2xl text-xs font-bold flex items-center justify-center gap-1.5 border transition-all ${
                  active
                    ? "bg-emerald-700 text-white border-emerald-700 shadow-sm"
                    : "bg-slate-50 text-slate-600 border-slate-200 hover:bg-emerald-50"
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                {item.label}
              </button>
            );
          })}
        </div>

        <div className="space-y-1.5">
          <p className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">Titik Lokasi / Area</p>
          <div className="flex flex-wrap gap-1.5">
            {PRESET_CHECKPOINTS[category].map((cp) => (
              <button
                key={cp}
                type="button"
                onClick={() => setCheckpointName(cp)}
                className={`text-[11px] px-2.5 py-1 rounded-full border font-medium transition-colors ${
                  checkpointName === cp
                    ? "bg-emerald-100 text-emerald-800 border-emerald-400"
                    : "bg-slate-50 text-slate-600 border-slate-200"
                }`}
              >
                {cp}
              </button>
            ))}
          </div>
          <Input
            placeholder="Atau ketik nama titik (misal: Pos Belakang Lt. 2)..."
            value={checkpointName}
            onChange={(e) => setCheckpointName(e.target.value)}
            className="rounded-xl text-xs h-10"
          />
        </div>

        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => setCondition("aman")}
            className={`p-2.5 rounded-2xl border text-xs font-bold flex items-center justify-center gap-1.5 ${
              condition === "aman"
                ? "bg-emerald-50 border-emerald-500 text-emerald-800"
                : "bg-white border-slate-200 text-slate-500"
            }`}
          >
            <CheckCircle2 className="h-4 w-4" /> Aman / Bersih
          </button>
          <button
            type="button"
            onClick={() => setCondition("perlu_tindak_lanjut")}
            className={`p-2.5 rounded-2xl border text-xs font-bold flex items-center justify-center gap-1.5 ${
              condition === "perlu_tindak_lanjut"
                ? "bg-amber-50 border-amber-500 text-amber-800"
                : "bg-white border-slate-200 text-slate-500"
            }`}
          >
            <AlertTriangle className="h-4 w-4" /> Temuan / Tindak Lanjut
          </button>
        </div>

        <Textarea
          placeholder="Catatan kondisi lapangan (opsional)..."
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          className="rounded-xl text-xs min-h-[64px]"
        />

        <div className="flex gap-2.5 items-center">
          <button
            type="button"
            onClick={() => setShowCamera(true)}
            className="h-14 w-20 rounded-2xl bg-slate-100 border border-dashed border-slate-300 flex flex-col items-center justify-center overflow-hidden shrink-0 active:scale-95 transition-transform"
          >
            {photoPreview ? (
              <img src={photoPreview} alt="Bukti Patroli" className="w-full h-full object-cover" />
            ) : (
              <>
                <Camera className="h-5 w-5 text-emerald-700" />
                <span className="text-[10px] font-semibold text-slate-500 mt-0.5">Foto</span>
              </>
            )}
          </button>

          <Button
            onClick={handleSubmit}
            disabled={saving}
            className="flex-1 h-14 rounded-2xl bg-emerald-700 hover:bg-emerald-800 text-white font-bold text-xs shadow-md"
          >
            {saving ? <Loader2 className="h-4 w-4 animate-spin mr-1.5" /> : <ShieldCheck className="h-4 w-4 mr-1.5" />}
            SIMPAN LOG PATROLI
          </Button>
        </div>
      </div>

      {/* RIWAYAT PATROLI HARI INI */}
      <div className="space-y-2.5">
        <div className="flex items-center justify-between">
          <h3 className="text-xs font-extrabold text-slate-600 uppercase tracking-wider">
            Log Patroli Hari Ini ({logs.length})
          </h3>
          {coords && (
            <span className="text-[10px] text-emerald-700 flex items-center gap-1 font-medium">
              <MapPin className="h-3 w-3" /> GPS Aktif
            </span>
          )}
        </div>

        {loading ? (
          <div className="py-8 text-center">
            <Loader2 className="h-5 w-5 animate-spin text-emerald-700 mx-auto" />
          </div>
        ) : logs.length === 0 ? (
          <div className="bg-white rounded-2xl p-6 text-center text-xs text-slate-400 border border-slate-100">
            Belum ada log patroli hari ini.
          </div>
        ) : (
          logs.map((item) => (
            <div key={item.id} className="bg-white rounded-2xl p-3.5 border border-slate-100 shadow-xs flex gap-3">
              {item.photoUrl && (
                <a href={item.photoUrl} target="_blank" rel="noreferrer" className="w-16 h-16 rounded-xl overflow-hidden shrink-0 bg-slate-100">
                  <img src={item.photoUrl} alt={item.checkpointName} className="w-full h-full object-cover" />
                </a>
              )}
              <div className="flex-1 min-w-0">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-xs font-bold text-slate-800 truncate">{item.checkpointName}</p>
                  <Badge
                    variant="outline"
                    className={
                      item.condition === "aman"
                        ? "text-[10px] bg-emerald-50 text-emerald-700 border-emerald-200"
                        : "text-[10px] bg-amber-50 text-amber-800 border-amber-200"
                    }
                  >
                    {item.condition === "aman" ? "Aman" : "Temuan"}
                  </Badge>
                </div>
                <p className="text-[11px] text-slate-500 mt-0.5 line-clamp-2">{item.notes}</p>
                <p className="text-[10px] text-slate-400 mt-1 flex items-center gap-1">
                  <Clock className="h-3 w-3" />
                  {format(item.createdAt, "HH:mm", { locale: idLocale })} WIB • {format(item.createdAt, "dd MMM", { locale: idLocale })}
                </p>
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
}
