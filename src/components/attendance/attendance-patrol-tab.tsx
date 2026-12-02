// LOKASI FILE: src/components/attendance/attendance-patrol-tab.tsx
"use client";

import { useEffect, useState } from "react";
import { SPK } from "@/types/spk";
import { PatrolLog } from "@/types/patrol";
import { patrolService } from "@/services/patrolService";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { ShieldCheck, RefreshCw, Loader2, CheckCircle2, AlertTriangle, MapPin, Clock } from "lucide-react";
import { format } from "date-fns";
import { id as idLocale } from "date-fns/locale";

interface Props {
  spkList: SPK[];
}

export function AttendancePatrolTab({ spkList }: Props) {
  const [logs, setLogs] = useState<PatrolLog[]>([]);
  const [loading, setLoading] = useState(true);
  const [spkFilter, setSpkFilter] = useState("all");

  const loadData = async () => {
    setLoading(true);
    try {
      const data = await patrolService.getRecentPatrols(spkFilter, 60);
      setLogs(data);
    } catch (e) {
      console.error("Gagal memuat patroli:", e);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, [spkFilter]);

  const totalTemuan = logs.filter((l) => l.condition === "perlu_tindak_lanjut").length;

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 bg-white p-4 rounded-2xl border border-slate-200">
        <div className="flex items-center gap-3">
          <div className="p-2.5 rounded-xl bg-emerald-100 text-emerald-700">
            <ShieldCheck className="h-5 w-5" />
          </div>
          <div>
            <h3 className="font-bold text-slate-800 text-sm">Log Patroli & Checklist Mutu Lapangan</h3>
            <p className="text-xs text-slate-500">
              Total {logs.length} log terekam •{" "}
              <span className={totalTemuan > 0 ? "text-amber-700 font-bold" : "text-emerald-700 font-semibold"}>
                {totalTemuan} temuan perlu tindak lanjut
              </span>
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 w-full sm:w-auto">
          <Select value={spkFilter} onValueChange={setSpkFilter}>
            <SelectTrigger className="w-full sm:w-64 h-9 rounded-xl text-xs">
              <SelectValue placeholder="Semua Proyek SPK" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Semua Proyek SPK</SelectItem>
              {spkList.map((s) => (
                <SelectItem key={s.id} value={s.id}>
                  {s.dinasName || s.title}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Button variant="outline" size="sm" onClick={loadData} className="h-9 rounded-xl">
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
          </Button>
        </div>
      </div>

      {loading ? (
        <div className="py-12 text-center bg-white rounded-2xl border border-slate-200">
          <Loader2 className="h-6 w-6 animate-spin text-emerald-700 mx-auto" />
        </div>
      ) : logs.length === 0 ? (
        <div className="py-12 text-center bg-white rounded-2xl border border-slate-200 text-slate-400 text-sm">
          Belum ada log patroli yang direkam dari PWA Pekerja.
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {logs.map((item) => (
            <div
              key={item.id}
              className={`bg-white rounded-2xl border p-4 space-y-3 shadow-xs ${
                item.condition === "perlu_tindak_lanjut" ? "border-amber-300 bg-amber-50/20" : "border-slate-200"
              }`}
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="font-bold text-slate-900 text-sm">{item.checkpointName}</p>
                  <p className="text-xs text-slate-500">
                    {item.workerName} • <span className="text-emerald-700 font-medium">{item.unitName}</span>
                  </p>
                </div>
                <Badge
                  variant="outline"
                  className={
                    item.condition === "aman"
                      ? "bg-emerald-50 text-emerald-700 border-emerald-200 text-[11px]"
                      : "bg-amber-100 text-amber-800 border-amber-300 text-[11px]"
                  }
                >
                  {item.condition === "aman" ? (
                    <span className="flex items-center gap-1"><CheckCircle2 className="h-3 w-3" /> Aman</span>
                  ) : (
                    <span className="flex items-center gap-1"><AlertTriangle className="h-3 w-3" /> Temuan</span>
                  )}
                </Badge>
              </div>

              {item.photoUrl && (
                <a href={item.photoUrl} target="_blank" rel="noreferrer" className="block aspect-video rounded-xl overflow-hidden bg-slate-100 border border-slate-200">
                  <img src={item.photoUrl} alt={item.checkpointName} className="w-full h-full object-cover hover:scale-105 transition-transform" />
                </a>
              )}

              <p className="text-xs text-slate-700 bg-slate-50 p-2.5 rounded-xl border border-slate-100">
                {item.notes}
              </p>

              <div className="flex items-center justify-between text-[11px] text-slate-500 pt-1">
                <span className="flex items-center gap-1">
                  <Clock className="h-3.5 w-3.5" />
                  {format(item.createdAt, "dd MMM yyyy, HH:mm", { locale: idLocale })} WIB
                </span>
                {item.coordinate && (
                  <a
                    href={`https://maps.google.com/?q=${item.coordinate.lat},${item.coordinate.lng}`}
                    target="_blank"
                    rel="noreferrer"
                    className="text-emerald-700 hover:underline flex items-center gap-0.5 font-medium"
                  >
                    <MapPin className="h-3 w-3" /> Peta
                  </a>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
