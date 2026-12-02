// LOKASI FILE: src/app/client/page.tsx
"use client";

import { Suspense, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { SPK } from "@/types/spk";
import { Worker } from "@/types/worker";
import { AttendanceLog } from "@/types/attendance";
import { PayrollUnitArchive } from "@/types/payroll-archive";
import {
  ClientBastApproval,
  ClientFeedback,
  ClientFeedbackCategory,
  clientPortalService,
} from "@/services/clientPortalService";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import {
  KeyRound,
  LogOut,
  Users,
  CheckCircle2,
  Clock,
  FileText,
  Download,
  Star,
  Send,
  Loader2,
  RefreshCw,
  ShieldCheck,
  AlertCircle,
  ExternalLink,
} from "lucide-react";
import { format } from "date-fns";
import { id as idLocale } from "date-fns/locale";
import { toast } from "sonner";

const MONTHS = [
  { v: "1", l: "Januari" }, { v: "2", l: "Februari" }, { v: "3", l: "Maret" },
  { v: "4", l: "April" }, { v: "5", l: "Mei" }, { v: "6", l: "Juni" },
  { v: "7", l: "Juli" }, { v: "8", l: "Agustus" }, { v: "9", l: "September" },
  { v: "10", l: "Oktober" }, { v: "11", l: "November" }, { v: "12", l: "Desember" },
];

function ClientPortalContent() {
  const searchParams = useSearchParams();
  const [codeInput, setCodeInput] = useState("");
  const [verifying, setVerifying] = useState(false);
  const [spk, setSpk] = useState<SPK | null>(null);

  // Dashboard data
  const [workers, setWorkers] = useState<Worker[]>([]);
  const [todayLogs, setTodayLogs] = useState<AttendanceLog[]>([]);
  const [loadingDash, setLoadingDash] = useState(false);

  // Archive & BAST state
  const now = new Date();
  const [month, setMonth] = useState(String(now.getMonth() + 1));
  const [year, setYear] = useState(String(now.getFullYear()));
  const [archives, setArchives] = useState<PayrollUnitArchive[]>([]);
  const [bastApproval, setBastApproval] = useState<ClientBastApproval | null>(null);
  const [picName, setPicName] = useState("");
  const [picPos, setPicPos] = useState("");
  const [bastNotes, setBastNotes] = useState("");
  const [submittingBast, setSubmittingBast] = useState(false);

  // Feedback / Ticket state
  const [feedbacks, setFeedbacks] = useState<ClientFeedback[]>([]);
  const [fbSender, setFbSender] = useState("");
  const [fbCategory, setFbCategory] = useState<ClientFeedbackCategory>("rating");
  const [fbRating, setFbRating] = useState(5);
  const [fbMessage, setFbMessage] = useState("");
  const [submittingFb, setSubmittingFb] = useState(false);

  const loginWithCode = async (rawCode: string, silent = false) => {
    if (!rawCode.trim()) return;
    setVerifying(true);
    try {
      const found = await clientPortalService.verifyAccessCode(rawCode);
      if (!found) {
        if (!silent) toast.error("Kode akses tidak valid atau Portal Klien sedang nonaktif.");
        return;
      }
      setSpk(found);
      setPicName(found.picName || "");
      setFbSender(found.picName || "");
      sessionStorage.setItem("pedaringan_client_code", rawCode.trim().toUpperCase());
      if (!silent) toast.success(`Selamat datang, ${found.dinasName}`);
    } catch {
      if (!silent) toast.error("Gagal memverifikasi kode akses.");
    } finally {
      setVerifying(false);
    }
  };

  useEffect(() => {
    const queryCode = searchParams.get("code");
    const savedCode = typeof window !== "undefined" ? sessionStorage.getItem("pedaringan_client_code") : null;
    const initial = queryCode || savedCode;
    if (initial) {
      setCodeInput(initial);
      loginWithCode(initial, true);
    }
  }, [searchParams]);

  const loadDashboard = async (activeSpk: SPK) => {
    setLoadingDash(true);
    try {
      const [overview, fbList] = await Promise.all([
        clientPortalService.getTodayOverview(activeSpk.id),
        clientPortalService.getFeedbacksBySpk(activeSpk.id),
      ]);
      setWorkers(overview.workers);
      setTodayLogs(overview.todayLogs);
      setFeedbacks(fbList);
    } catch (e) {
      console.error(e);
    } finally {
      setLoadingDash(false);
    }
  };

  const loadPeriodDocs = async (activeSpk: SPK, m: number, y: number) => {
    try {
      const [arch, bast] = await Promise.all([
        clientPortalService.getArchivesByPeriod(activeSpk.id, m, y),
        clientPortalService.getBastApproval(activeSpk.id, m, y),
      ]);
      setArchives(arch);
      setBastApproval(bast);
    } catch (e) {
      console.error(e);
    }
  };

  useEffect(() => {
    if (spk) {
      loadDashboard(spk);
    }
  }, [spk]);

  useEffect(() => {
    if (spk) {
      loadPeriodDocs(spk, Number(month), Number(year));
    }
  }, [spk, month, year]);

  const handleLogout = () => {
    sessionStorage.removeItem("pedaringan_client_code");
    setSpk(null);
    setCodeInput("");
  };

  const handleBastSubmit = async (status: "approved" | "revision_requested") => {
    if (!spk) return;
    if (!picName.trim()) return toast.error("Masukkan nama pejabat/PIC yang menyetujui.");
    setSubmittingBast(true);
    try {
      await clientPortalService.submitBastApproval({
        spkId: spk.id,
        dinasName: spk.dinasName,
        periodMonth: Number(month),
        periodYear: Number(year),
        status,
        approvedByName: picName.trim(),
        approvedByPosition: picPos.trim() || "PIC / Pejabat Pembuat Komitmen",
        notes: bastNotes.trim(),
      });
      toast.success(
        status === "approved"
          ? "Persetujuan BAST / Timesheet bulanan berhasil dikirim!"
          : "Permintaan revisi telah dikirim ke tim PAU Pedaringan."
      );
      loadPeriodDocs(spk, Number(month), Number(year));
    } catch {
      toast.error("Gagal menyimpan persetujuan BAST.");
    } finally {
      setSubmittingBast(false);
    }
  };

  const handleFeedbackSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!spk) return;
    if (!fbMessage.trim()) return toast.error("Tulis pesan penilaian atau permintaan Anda.");
    setSubmittingFb(true);
    try {
      await clientPortalService.submitFeedback({
        spkId: spk.id,
        dinasName: spk.dinasName,
        senderName: fbSender.trim() || spk.picName || "PIC Klien",
        category: fbCategory,
        rating: fbCategory === "rating" ? fbRating : undefined,
        message: fbMessage.trim(),
      });
      toast.success("Terima kasih! Masukan/tiket Anda telah diteruskan ke Manajemen PAU Pedaringan.");
      setFbMessage("");
      loadDashboard(spk);
    } catch {
      toast.error("Gagal mengirim tiket.");
    } finally {
      setSubmittingFb(false);
    }
  };

  // ================= LOGIN VIEW =================
  if (!spk) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-emerald-50 via-slate-50 to-white p-4">
        <Card className="w-full max-w-md shadow-xl border-emerald-100">
          <CardHeader className="text-center space-y-2">
            <div className="flex justify-center mb-1">
              <img
                src="/logo.png"
                alt="Logo Perumda PAU Pedaringan"
                className="h-20 w-20 rounded-full object-contain shadow-sm ring-2 ring-emerald-100 bg-white"
              />
            </div>
            <CardTitle className="text-xl font-extrabold text-[#0c5437]">
              Portal Klien PAU Pedaringan
            </CardTitle>
            <CardDescription>
              Monitoring kehadiran tenaga alih daya real-time, unduh arsip E-SPJ, dan persetujuan BAST digital.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                loginWithCode(codeInput);
              }}
              className="space-y-4"
            >
              <div className="space-y-1.5">
                <Label htmlFor="client-code" className="text-xs font-semibold text-slate-600">
                  Kode Akses Klien (SPK)
                </Label>
                <Input
                  id="client-code"
                  value={codeInput}
                  onChange={(e) => setCodeInput(e.target.value.toUpperCase())}
                  placeholder="Contoh: PDR-8X4K2M"
                  className="text-center font-mono text-lg tracking-widest h-12 uppercase"
                  autoFocus
                />
              </div>
              <Button
                type="submit"
                disabled={verifying || !codeInput.trim()}
                className="w-full h-11 bg-[#127a50] hover:bg-[#0c5437] text-white font-semibold"
              >
                {verifying ? <Loader2 className="h-4 w-4 animate-spin mr-2" /> : <KeyRound className="h-4 w-4 mr-2" />}
                Masuk Portal Klien
              </Button>
              <p className="text-[11px] text-center text-slate-400">
                Perumda PAU &ldquo;Pedaringan&rdquo; Kota Surakarta • Jl. Kentingan No. 1, Jebres, Surakarta
              </p>
            </form>
          </CardContent>
        </Card>
      </div>
    );
  }

  // ================= DASHBOARD VIEW =================
  const logByWorker = new Map<string, AttendanceLog>();
  todayLogs.forEach((l) => logByWorker.set(l.workerId, l));

  const presentCount = workers.filter((w) => logByWorker.get(w.id)?.status === "present").length;
  const leaveCount = workers.filter((w) => {
    const st = logByWorker.get(w.id)?.status;
    return st === "sick" || st === "permission";
  }).length;
  const missingCount = Math.max(0, workers.length - presentCount - leaveCount);
  const attendancePct = workers.length > 0 ? Math.round((presentCount / workers.length) * 100) : 0;

  return (
    <div className="min-h-screen bg-slate-50 pb-16">
      {/* TOP BAR */}
      <header className="sticky top-0 z-20 bg-white border-b border-emerald-100 shadow-xs">
        <div className="max-w-6xl mx-auto px-4 py-3 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <img
              src="/logo.png"
              alt="PAU Pedaringan"
              className="h-10 w-10 rounded-full object-contain border border-emerald-100 bg-white shrink-0"
            />
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h1 className="font-extrabold text-sm sm:text-base text-[#0c5437] truncate">
                  {spk.dinasName}
                </h1>
                <Badge className="hidden sm:inline-flex bg-emerald-50 text-[#127a50] border border-emerald-200 text-[10px]">
                  Portal Klien
                </Badge>
              </div>
              <p className="text-[11px] text-slate-500 truncate">
                SPK: {spk.spkNumber || "-"} • {spk.title}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <Button variant="outline" size="sm" onClick={() => loadDashboard(spk)} disabled={loadingDash}>
              <RefreshCw className={`h-3.5 w-3.5 mr-1 ${loadingDash ? "animate-spin" : ""}`} />
              <span className="hidden sm:inline">Refresh</span>
            </Button>
            <Button variant="outline" size="sm" onClick={handleLogout} className="text-rose-600 border-rose-200 hover:bg-rose-50">
              <LogOut className="h-3.5 w-3.5 mr-1" /> Keluar
            </Button>
          </div>
        </div>
      </header>

      <main className="max-w-6xl mx-auto px-4 pt-6 space-y-6">
        {/* 4 KPI KEHADIRAN HARI INI */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <Card>
            <CardContent className="pt-4 pb-4 flex items-center justify-between">
              <div>
                <p className="text-xs text-slate-500">Total Personil</p>
                <p className="text-2xl font-extrabold text-slate-900">{workers.length}</p>
              </div>
              <Users className="h-7 w-7 text-slate-300" />
            </CardContent>
          </Card>
          <Card className="border-emerald-200 bg-emerald-50/40">
            <CardContent className="pt-4 pb-4 flex items-center justify-between">
              <div>
                <p className="text-xs text-emerald-700 font-semibold">Hadir Hari Ini</p>
                <p className="text-2xl font-extrabold text-[#0c5437]">
                  {presentCount} <span className="text-xs font-semibold">({attendancePct}%)</span>
                </p>
              </div>
              <CheckCircle2 className="h-7 w-7 text-[#127a50]/60" />
            </CardContent>
          </Card>
          <Card>
            <CardContent className="pt-4 pb-4 flex items-center justify-between">
              <div>
                <p className="text-xs text-slate-500">Izin / Sakit</p>
                <p className="text-2xl font-extrabold text-blue-600">{leaveCount}</p>
              </div>
              <Clock className="h-7 w-7 text-blue-200" />
            </CardContent>
          </Card>
          <Card>
            <CardContent className="pt-4 pb-4 flex items-center justify-between">
              <div>
                <p className="text-xs text-slate-500">Belum Check-In</p>
                <p className="text-2xl font-extrabold text-rose-600">{missingCount}</p>
              </div>
              <AlertCircle className="h-7 w-7 text-rose-200" />
            </CardContent>
          </Card>
        </div>

        {/* MAIN TABS */}
        <Tabs defaultValue="realtime" className="space-y-4">
          <TabsList className="bg-white border border-slate-200 p-1 rounded-xl w-full sm:w-auto justify-start overflow-x-auto">
            <TabsTrigger value="realtime">Kehadiran Hari Ini</TabsTrigger>
            <TabsTrigger value="espj">Arsip E-SPJ & Persetujuan BAST</TabsTrigger>
            <TabsTrigger value="feedback">Penilaian & Layanan</TabsTrigger>
          </TabsList>

          {/* TAB 1: KEHADIRAN REAL-TIME */}
          <TabsContent value="realtime">
            <Card>
              <CardHeader>
                <CardTitle className="text-base">
                  Daftar Personil — {format(new Date(), "EEEE, dd MMMM yyyy", { locale: idLocale })}
                </CardTitle>
                <CardDescription>Data real-time dari aplikasi Presensi Perumda PAU Pedaringan.</CardDescription>
              </CardHeader>
              <CardContent>
                {workers.length === 0 ? (
                  <p className="text-sm text-slate-400 text-center py-10">Belum ada personil aktif pada SPK ini.</p>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-xs">
                      <thead>
                        <tr className="border-b text-left text-slate-500">
                          <th className="py-2 pr-3">Nama Personil</th>
                          <th className="py-2 pr-3">Jabatan / Unit</th>
                          <th className="py-2 pr-3">Status</th>
                          <th className="py-2 pr-3">Masuk / Pulang</th>
                          <th className="py-2">Laporan Kegiatan</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {workers.map((w) => {
                          const log = logByWorker.get(w.id);
                          return (
                            <tr key={w.id}>
                              <td className="py-2.5 pr-3 font-semibold text-slate-800">{w.fullName}</td>
                              <td className="py-2.5 pr-3 text-slate-600">
                                {w.position} • <span className="text-slate-400">{w.assignedUnitName || w.unit || "-"}</span>
                              </td>
                              <td className="py-2.5 pr-3">
                                {!log ? (
                                  <Badge variant="outline" className="text-rose-600 border-rose-200 bg-rose-50 text-[10px]">
                                    Belum Absen
                                  </Badge>
                                ) : log.status === "present" ? (
                                  <Badge className="bg-emerald-100 text-emerald-800 text-[10px]">
                                    Hadir {log.isLate ? `(Telat ${log.lateMinutes || 0}m)` : ""}
                                  </Badge>
                                ) : (
                                  <Badge className="bg-blue-100 text-blue-800 text-[10px]">{log.status}</Badge>
                                )}
                              </td>
                              <td className="py-2.5 pr-3 whitespace-nowrap text-slate-600">
                                {log?.status === "present"
                                  ? `${format(log.checkInTime, "HH:mm")} — ${
                                      log.checkOutTime ? format(log.checkOutTime, "HH:mm") : "Bertugas"
                                    }`
                                  : "-"}
                              </td>
                              <td className="py-2.5 text-slate-600">
                                <div className="flex items-center gap-2">
                                  <span className="truncate max-w-[220px]">{log?.activityLog || "-"}</span>
                                  {log?.activityPhotoUrl && (
                                    <a
                                      href={log.activityPhotoUrl}
                                      target="_blank"
                                      rel="noreferrer"
                                      className="text-[#127a50] hover:underline inline-flex items-center gap-0.5 shrink-0 font-semibold"
                                    >
                                      Foto <ExternalLink className="h-3 w-3" />
                                    </a>
                                  )}
                                </div>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
              </CardContent>
            </Card>
          </TabsContent>

          {/* TAB 2: ARSIP E-SPJ & PERSETUJUAN BAST DIGITAL */}
          <TabsContent value="espj" className="space-y-4">
            <div className="flex flex-wrap items-center gap-2 bg-white p-3 rounded-xl border border-slate-200">
              <span className="text-xs font-semibold text-slate-600 mr-2">Pilih Periode:</span>
              <Select value={month} onValueChange={setMonth}>
                <SelectTrigger className="w-[140px] h-9 text-xs">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {MONTHS.map((m) => (
                    <SelectItem key={m.v} value={m.v}>
                      {m.l}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <Select value={year} onValueChange={setYear}>
                <SelectTrigger className="w-[100px] h-9 text-xs">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {[now.getFullYear() - 1, now.getFullYear(), now.getFullYear() + 1].map((y) => (
                    <SelectItem key={y} value={String(y)}>
                      {y}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              {/* ARSIP PDF MANDIRI */}
              <Card>
                <CardHeader>
                  <CardTitle className="text-base flex items-center gap-2">
                    <FileText className="h-4 w-4 text-[#127a50]" /> Arsip E-SPJ & Laporan Resmi
                  </CardTitle>
                  <CardDescription>Unduh langsung dokumen rekap presensi dan kegiatan yang telah diterbitkan.</CardDescription>
                </CardHeader>
                <CardContent>
                  {archives.length === 0 ? (
                    <p className="text-xs text-slate-400 text-center py-8 border border-dashed rounded-xl">
                      Belum ada dokumen E-SPJ terarsip untuk periode ini.
                    </p>
                  ) : (
                    <div className="space-y-2.5">
                      {archives.map((a) => (
                        <div
                          key={a.id}
                          className="p-3 rounded-xl border border-slate-200 flex items-center justify-between gap-3"
                        >
                          <div className="min-w-0">
                            <p className="text-xs font-bold text-slate-800 truncate">{a.fileName}</p>
                            <p className="text-[11px] text-slate-500">
                              Unit: {a.unitName} • Tipe: {a.reportType}
                            </p>
                          </div>
                          <a href={a.fileUrl} target="_blank" rel="noreferrer">
                            <Button size="sm" variant="outline" className="h-8 text-xs border-emerald-300 text-[#127a50]">
                              <Download className="h-3.5 w-3.5 mr-1" /> Unduh
                            </Button>
                          </a>
                        </div>
                      ))}
                    </div>
                  )}
                </CardContent>
              </Card>

              {/* PERSETUJUAN BAST DIGITAL */}
              <Card className="border-emerald-200/80">
                <CardHeader>
                  <CardTitle className="text-base flex items-center gap-2 text-[#0c5437]">
                    <ShieldCheck className="h-4 w-4" /> Persetujuan BAST / Timesheet Bulanan
                  </CardTitle>
                  <CardDescription>
                    Konfirmasi penerimaan pekerjaan bulan ini secara digital untuk mempercepat proses administrasi.
                  </CardDescription>
                </CardHeader>
                <CardContent className="space-y-3">
                  {bastApproval && (
                    <div
                      className={`p-3 rounded-xl text-xs border ${
                        bastApproval.status === "approved"
                          ? "bg-emerald-50 border-emerald-200 text-emerald-900"
                          : "bg-amber-50 border-amber-200 text-amber-900"
                      }`}
                    >
                      <p className="font-bold">
                        Status:{" "}
                        {bastApproval.status === "approved" ? "✅ SUDAH DISETUJUI" : "⚠️ PERMINTAAN REVISI"}
                      </p>
                      <p>
                        Oleh {bastApproval.approvedByName} ({bastApproval.approvedByPosition}) pada{" "}
                        {format(bastApproval.approvedAt, "dd MMM yyyy HH:mm", { locale: idLocale })}
                      </p>
                    </div>
                  )}

                  <div className="grid gap-1.5">
                    <Label className="text-xs">Nama Pejabat / PIC Penyetuju</Label>
                    <Input
                      value={picName}
                      onChange={(e) => setPicName(e.target.value)}
                      placeholder="Nama lengkap PIC"
                      className="h-9 text-xs"
                    />
                  </div>
                  <div className="grid gap-1.5">
                    <Label className="text-xs">Jabatan</Label>
                    <Input
                      value={picPos}
                      onChange={(e) => setPicPos(e.target.value)}
                      placeholder="Contoh: PPK / Kepala Subbag Umum"
                      className="h-9 text-xs"
                    />
                  </div>
                  <div className="grid gap-1.5">
                    <Label className="text-xs">Catatan (Opsional)</Label>
                    <Textarea
                      value={bastNotes}
                      onChange={(e) => setBastNotes(e.target.value)}
                      placeholder="Catatan evaluasi atau permintaan revisi..."
                      rows={2}
                      className="text-xs"
                    />
                  </div>

                  <div className="flex gap-2 pt-1">
                    <Button
                      onClick={() => handleBastSubmit("approved")}
                      disabled={submittingBast}
                      className="flex-1 bg-[#127a50] hover:bg-[#0c5437] text-white text-xs h-9"
                    >
                      {submittingBast ? <Loader2 className="h-3.5 w-3.5 animate-spin mr-1" /> : <CheckCircle2 className="h-3.5 w-3.5 mr-1" />}
                      Setujui Rekap & BAST
                    </Button>
                    <Button
                      variant="outline"
                      onClick={() => handleBastSubmit("revision_requested")}
                      disabled={submittingBast}
                      className="text-xs h-9 border-amber-300 text-amber-800 hover:bg-amber-50"
                    >
                      Minta Revisi
                    </Button>
                  </div>
                </CardContent>
              </Card>
            </div>
          </TabsContent>

          {/* TAB 3: PENILAIAN & TIKET LAYANAN */}
          <TabsContent value="feedback">
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              <Card>
                <CardHeader>
                  <CardTitle className="text-base">Kirim Penilaian atau Permintaan Layanan</CardTitle>
                  <CardDescription>
                    Sampaikan rating kinerja tim lapangan, permintaan tambahan personil, atau keluhan langsung ke PAU Pedaringan.
                  </CardDescription>
                </CardHeader>
                <CardContent>
                  <form onSubmit={handleFeedbackSubmit} className="space-y-3">
                    <div className="grid gap-1.5">
                      <Label className="text-xs">Nama Pengirim</Label>
                      <Input
                        value={fbSender}
                        onChange={(e) => setFbSender(e.target.value)}
                        placeholder="Nama PIC"
                        className="h-9 text-xs"
                      />
                    </div>
                    <div className="grid gap-1.5">
                      <Label className="text-xs">Kategori</Label>
                      <Select value={fbCategory} onValueChange={(v) => setFbCategory(v as ClientFeedbackCategory)}>
                        <SelectTrigger className="h-9 text-xs">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="rating">Penilaian Kinerja Bulanan</SelectItem>
                          <SelectItem value="request_manpower">Permintaan Tambahan / Penggantian Personil</SelectItem>
                          <SelectItem value="complaint">Keluhan / Insiden Lapangan</SelectItem>
                          <SelectItem value="other">Lainnya</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                    {fbCategory === "rating" && (
                      <div className="space-y-1">
                        <Label className="text-xs">Rating Kinerja (1–5 Bintang)</Label>
                        <div className="flex gap-1">
                          {[1, 2, 3, 4, 5].map((star) => (
                            <button
                              key={star}
                              type="button"
                              onClick={() => setFbRating(star)}
                              className="p-1"
                            >
                              <Star
                                className={`h-6 w-6 ${
                                  star <= fbRating ? "fill-amber-400 text-amber-500" : "text-slate-300"
                                }`}
                              />
                            </button>
                          ))}
                        </div>
                      </div>
                    )}
                    <div className="grid gap-1.5">
                      <Label className="text-xs">Detail Pesan</Label>
                      <Textarea
                        value={fbMessage}
                        onChange={(e) => setFbMessage(e.target.value)}
                        placeholder="Tuliskan masukan atau kebutuhan layanan Anda..."
                        rows={3}
                        className="text-xs"
                      />
                    </div>
                    <Button
                      type="submit"
                      disabled={submittingFb}
                      className="w-full bg-[#127a50] hover:bg-[#0c5437] text-white text-xs h-9"
                    >
                      {submittingFb ? <Loader2 className="h-3.5 w-3.5 animate-spin mr-1.5" /> : <Send className="h-3.5 w-3.5 mr-1.5" />}
                      Kirim ke Manajemen PAU Pedaringan
                    </Button>
                  </form>
                </CardContent>
              </Card>

              <Card>
                <CardHeader>
                  <CardTitle className="text-base">Riwayat Tiket & Tindak Lanjut</CardTitle>
                </CardHeader>
                <CardContent>
                  {feedbacks.length === 0 ? (
                    <p className="text-xs text-slate-400 text-center py-8">Belum ada riwayat tiket.</p>
                  ) : (
                    <div className="space-y-3">
                      {feedbacks.map((fb) => (
                        <div key={fb.id} className="p-3 rounded-xl border border-slate-200 text-xs space-y-1.5">
                          <div className="flex items-center justify-between">
                            <Badge variant="outline" className="text-[10px]">
                              {fb.category}
                            </Badge>
                            <Badge className={fb.status === "resolved" ? "bg-emerald-100 text-emerald-700" : "bg-amber-100 text-amber-800"}>
                              {fb.status === "resolved" ? "Ditindaklanjuti" : "Menunggu Respon"}
                            </Badge>
                          </div>
                          <p className="text-slate-700">{fb.message}</p>
                          {fb.adminReply && (
                            <p className="text-[11px] bg-emerald-50 text-emerald-800 p-2 rounded">
                              <strong>Respon PAU Pedaringan:</strong> {fb.adminReply}
                            </p>
                          )}
                          <p className="text-[10px] text-slate-400">
                            {format(fb.createdAt, "dd MMM yyyy HH:mm", { locale: idLocale })}
                          </p>
                        </div>
                      ))}
                    </div>
                  )}
                </CardContent>
              </Card>
            </div>
          </TabsContent>
        </Tabs>
      </main>
    </div>
  );
}

export default function ClientPortalPage() {
  return (
    <Suspense
      fallback={
        <div className="h-screen flex items-center justify-center bg-slate-50">
          <Loader2 className="h-8 w-8 animate-spin text-[#127a50]" />
        </div>
      }
    >
      <ClientPortalContent />
    </Suspense>
  );
}
