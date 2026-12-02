// LOKASI FILE: src/components/spk/spk-client-portal-tab.tsx
"use client";

import { useEffect, useState } from "react";
import { SPK } from "@/types/spk";
import {
  ClientBastApproval,
  ClientFeedback,
  clientPortalService,
} from "@/services/clientPortalService";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import {
  KeyRound,
  Copy,
  RefreshCw,
  ExternalLink,
  CheckCircle2,
  Star,
  MessageSquare,
  FileCheck2,
  Loader2,
} from "lucide-react";
import { toast } from "sonner";
import { format } from "date-fns";
import { id as idLocale } from "date-fns/locale";

interface Props {
  spk: SPK;
  onUpdate: () => void;
}

const MONTH_NAMES = [
  "", "Januari", "Februari", "Maret", "April", "Mei", "Juni",
  "Juli", "Agustus", "September", "Oktober", "November", "Desember",
];

export function SPKClientPortalTab({ spk, onUpdate }: Props) {
  const [accessCode, setAccessCode] = useState(spk.clientAccessCode || "");
  const [enabled, setEnabled] = useState(spk.clientPortalEnabled ?? Boolean(spk.clientAccessCode));
  const [generating, setGenerating] = useState(false);

  const [approvals, setApprovals] = useState<ClientBastApproval[]>([]);
  const [feedbacks, setFeedbacks] = useState<ClientFeedback[]>([]);
  const [loadingList, setLoadingList] = useState(true);
  const [replyMap, setReplyMap] = useState<Record<string, string>>({});

  const loadPortalData = async () => {
    setLoadingList(true);
    try {
      const [bastList, fbList] = await Promise.all([
        clientPortalService.getBastApprovalsBySpk(spk.id),
        clientPortalService.getFeedbacksBySpk(spk.id),
      ]);
      setApprovals(bastList);
      setFeedbacks(fbList);
    } catch (e) {
      console.error(e);
    } finally {
      setLoadingList(false);
    }
  };

  useEffect(() => {
    loadPortalData();
  }, [spk.id]);

  const portalLink = accessCode
    ? `https://pedaringan-outsourcing.web.app/client?code=${accessCode}`
    : "https://pedaringan-outsourcing.web.app/client";

  const handleGenerate = async () => {
    setGenerating(true);
    try {
      const newCode = await clientPortalService.generateAccessCode(spk.id);
      setAccessCode(newCode);
      setEnabled(true);
      toast.success(`Kode akses Portal Klien berhasil dibuat: ${newCode}`);
      onUpdate();
    } catch {
      toast.error("Gagal membuat kode akses.");
    } finally {
      setGenerating(false);
    }
  };

  const handleToggle = async (val: boolean) => {
    setEnabled(val);
    try {
      await clientPortalService.togglePortalEnabled(spk.id, val);
      toast.success(val ? "Portal Klien diaktifkan." : "Portal Klien dinonaktifkan.");
      onUpdate();
    } catch {
      toast.error("Gagal mengubah status portal.");
    }
  };

  const handleCopyInvite = () => {
    const text =
      `Yth. Bapak/Ibu PIC ${spk.dinasName},\n\n` +
      `Berikut akses *Portal Klien Mandiri Perumda PAU Pedaringan Kota Surakarta* untuk memantau kehadiran personil real-time, mengunduh arsip E-SPJ, dan menyetujui BAST bulanan:\n\n` +
      `🔗 Link: ${portalLink}\n` +
      `🔑 Kode Akses: ${accessCode}\n\n` +
      `Terima kasih atas kerja sama Anda.`;
    navigator.clipboard.writeText(text);
    toast.success("Undangan & Kode Akses Portal Klien disalin — siap tempel ke WhatsApp!");
  };

  const handleResolveFeedback = async (id: string) => {
    const reply = replyMap[id]?.trim() || "Sudah ditindaklanjuti oleh Tim Operasional PAU Pedaringan.";
    try {
      await clientPortalService.resolveFeedback(id, reply);
      toast.success("Tiket klien ditandai selesai.");
      loadPortalData();
    } catch {
      toast.error("Gagal memperbarui tiket.");
    }
  };

  return (
    <div className="space-y-6">
      {/* CARD AKSES PORTAL KLIEN */}
      <Card className="border-emerald-200/80">
        <CardHeader className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <CardTitle className="text-base flex items-center gap-2 text-[#0c5437]">
              <KeyRound className="h-4 w-4" /> Akses Portal Klien Mandiri (Self-Service)
            </CardTitle>
            <CardDescription>
              Berikan link & kode akses ini ke PIC {spk.dinasName} agar klien dapat melihat absen real-time dan unduh E-SPJ mandiri.
            </CardDescription>
          </div>
          {accessCode && (
            <div className="flex items-center gap-2">
              <Label htmlFor="portal-toggle" className="text-xs font-semibold">
                {enabled ? "Aktif" : "Nonaktif"}
              </Label>
              <Switch id="portal-toggle" checked={enabled} onCheckedChange={handleToggle} />
            </div>
          )}
        </CardHeader>
        <CardContent className="space-y-4">
          {accessCode ? (
            <div className="p-4 rounded-xl bg-emerald-50/70 border border-emerald-200 flex flex-col md:flex-row md:items-center justify-between gap-4">
              <div className="space-y-1">
                <p className="text-xs font-semibold text-emerald-800 uppercase tracking-wider">Kode Akses Klien</p>
                <p className="text-2xl font-mono font-extrabold tracking-widest text-[#0c5437]">{accessCode}</p>
                <p className="text-xs text-slate-600 break-all">{portalLink}</p>
              </div>
              <div className="flex flex-wrap gap-2 shrink-0">
                <Button size="sm" onClick={handleCopyInvite} className="bg-[#127a50] hover:bg-[#0c5437] text-white">
                  <Copy className="h-3.5 w-3.5 mr-1.5" /> Salin Undangan WA
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => window.open(portalLink, "_blank")}
                >
                  <ExternalLink className="h-3.5 w-3.5 mr-1.5" /> Buka Portal
                </Button>
                <Button size="sm" variant="outline" onClick={handleGenerate} disabled={generating}>
                  <RefreshCw className={`h-3.5 w-3.5 mr-1.5 ${generating ? "animate-spin" : ""}`} /> Ganti Kode
                </Button>
              </div>
            </div>
          ) : (
            <div className="p-6 text-center rounded-xl border border-dashed border-slate-300 space-y-3">
              <p className="text-sm text-slate-600">
                Portal Klien belum diaktifkan untuk <strong>{spk.dinasName}</strong>.
              </p>
              <Button onClick={handleGenerate} disabled={generating} className="bg-[#127a50] hover:bg-[#0c5437] text-white">
                {generating ? <Loader2 className="h-4 w-4 animate-spin mr-2" /> : <KeyRound className="h-4 w-4 mr-2" />}
                Aktifkan & Buat Kode Akses Klien
              </Button>
            </div>
          )}
        </CardContent>
      </Card>

      {/* RIWAYAT PERSETUJUAN BAST DIGITAL & TIKET KLIEN */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <Card>
          <CardHeader>
            <CardTitle className="text-sm flex items-center gap-2">
              <FileCheck2 className="h-4 w-4 text-[#127a50]" /> Persetujuan BAST / Timesheet Digital
            </CardTitle>
            <CardDescription className="text-xs">
              Riwayat approval bulanan yang dikirim langsung oleh PIC Klien dari Portal Klien.
            </CardDescription>
          </CardHeader>
          <CardContent>
            {loadingList ? (
              <Loader2 className="h-5 w-5 animate-spin mx-auto text-slate-400" />
            ) : approvals.length === 0 ? (
              <p className="text-xs text-slate-400 text-center py-6">Belum ada persetujuan BAST dari klien.</p>
            ) : (
              <div className="space-y-3">
                {approvals.map((a) => (
                  <div key={a.id} className="p-3 rounded-lg border border-slate-200 text-xs space-y-1">
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-slate-800">
                        Periode {MONTH_NAMES[a.periodMonth]} {a.periodYear}
                      </span>
                      <Badge
                        className={
                          a.status === "approved"
                            ? "bg-emerald-100 text-emerald-800"
                            : "bg-amber-100 text-amber-800"
                        }
                      >
                        {a.status === "approved" ? "Disetujui Klien" : "Minta Revisi"}
                      </Badge>
                    </div>
                    <p className="text-slate-600">
                      Oleh: <strong>{a.approvedByName}</strong> ({a.approvedByPosition})
                    </p>
                    {a.notes && <p className="text-slate-500 italic">&ldquo;{a.notes}&rdquo;</p>}
                    <p className="text-[10px] text-slate-400">
                      {format(a.approvedAt, "dd MMM yyyy HH:mm", { locale: idLocale })}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-sm flex items-center gap-2">
              <MessageSquare className="h-4 w-4 text-[#127a50]" /> Penilaian & Tiket Permintaan Klien
            </CardTitle>
            <CardDescription className="text-xs">
              Feedback, keluhan, atau permintaan personel baru dari PIC Klien.
            </CardDescription>
          </CardHeader>
          <CardContent>
            {loadingList ? (
              <Loader2 className="h-5 w-5 animate-spin mx-auto text-slate-400" />
            ) : feedbacks.length === 0 ? (
              <p className="text-xs text-slate-400 text-center py-6">Belum ada tiket atau penilaian dari klien.</p>
            ) : (
              <div className="space-y-3">
                {feedbacks.map((fb) => (
                  <div key={fb.id} className="p-3 rounded-lg border border-slate-200 text-xs space-y-2">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-1.5">
                        <Badge variant="outline" className="text-[10px]">
                          {fb.category}
                        </Badge>
                        <span className="font-semibold text-slate-800">{fb.senderName}</span>
                      </div>
                      <Badge className={fb.status === "resolved" ? "bg-emerald-100 text-emerald-700" : "bg-rose-100 text-rose-700"}>
                        {fb.status === "resolved" ? "Selesai" : "Open"}
                      </Badge>
                    </div>
                    {fb.rating && (
                      <div className="flex items-center gap-0.5 text-amber-500">
                        {Array.from({ length: fb.rating }).map((_, i) => (
                          <Star key={i} className="h-3.5 w-3.5 fill-amber-400" />
                        ))}
                      </div>
                    )}
                    <p className="text-slate-700">{fb.message}</p>
                    {fb.status === "open" ? (
                      <div className="flex gap-2 pt-1">
                        <Input
                          placeholder="Tulis balasan tindak lanjut..."
                          value={replyMap[fb.id] || ""}
                          onChange={(e) => setReplyMap((m) => ({ ...m, [fb.id]: e.target.value }))}
                          className="h-8 text-xs"
                        />
                        <Button size="sm" onClick={() => handleResolveFeedback(fb.id)} className="h-8 text-xs bg-[#127a50] text-white">
                          <CheckCircle2 className="h-3.5 w-3.5 mr-1" /> Selesai
                        </Button>
                      </div>
                    ) : (
                      fb.adminReply && (
                        <p className="text-[11px] text-emerald-700 bg-emerald-50 p-2 rounded">
                          Balasan Admin: {fb.adminReply}
                        </p>
                      )
                    )}
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
