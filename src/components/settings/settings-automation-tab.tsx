// LOKASI FILE: src/components/settings/settings-automation-tab.tsx
"use client";

import { useEffect, useState } from "react";
import { automationService, DEFAULT_AUTOMATION_CONFIG } from "@/services/automationService";
import { AutomationConfig, AutomationLog, WhatsAppProvider } from "@/types/automation";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import {
  Bot,
  Send,
  Save,
  Loader2,
  Eye,
  EyeOff,
  CheckCircle2,
  XCircle,
  RefreshCw,
  Clock,
  ShieldAlert,
  MessageSquare,
} from "lucide-react";
import { toast } from "sonner";
import { format } from "date-fns";
import { id as idLocale } from "date-fns/locale";

const PROVIDER_DEFAULTS: Record<WhatsAppProvider, string> = {
  fonnte: "https://api.fonnte.com/send",
  wablas: "https://solo.wablas.com/api/send-message",
  custom: "",
};

export function SettingsAutomationTab() {
  const [config, setConfig] = useState<AutomationConfig>(DEFAULT_AUTOMATION_CONFIG);
  const [coordInput, setCoordInput] = useState("");
  const [execInput, setExecInput] = useState("");
  const [logs, setLogs] = useState<AutomationLog[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [showToken, setShowToken] = useState(false);

  // Test WA state
  const [testPhone, setTestPhone] = useState("");
  const [testingWa, setTestingWa] = useState(false);

  const loadAll = async () => {
    setLoading(true);
    try {
      const [cfg, recentLogs] = await Promise.all([
        automationService.getConfig(),
        automationService.getRecentLogs(20),
      ]);
      setConfig(cfg);
      setCoordInput(cfg.coordinatorPhones.join(", "));
      setExecInput(cfg.executivePhones.join(", "));
      setLogs(recentLogs);
    } catch (e) {
      toast.error("Gagal memuat konfigurasi Autopilot.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAll();
  }, []);

  const parsePhones = (raw: string) =>
    raw
      .split(/[,;\n]+/)
      .map((p) => p.trim())
      .filter((p) => p.length >= 8);

  const handleProviderChange = (provider: WhatsAppProvider) => {
    setConfig((prev) => ({
      ...prev,
      waProvider: provider,
      waApiUrl: PROVIDER_DEFAULTS[provider] || prev.waApiUrl,
    }));
  };

  const handleSave = async () => {
    setSaving(true);
    try {
      const payload: AutomationConfig = {
        ...config,
        coordinatorPhones: parsePhones(coordInput),
        executivePhones: parsePhones(execInput),
      };
      await automationService.saveConfig(payload);
      setConfig(payload);
      toast.success("Konfigurasi Autopilot & WA Bot berhasil disimpan!");
    } catch (e: any) {
      toast.error(e.message || "Gagal menyimpan konfigurasi.");
    } finally {
      setSaving(false);
    }
  };

  const handleTestWhatsApp = async () => {
    if (!testPhone.trim()) {
      toast.error("Masukkan nomor WA tujuan pengujian terlebih dahulu.");
      return;
    }
    if (!config.waApiToken.trim()) {
      toast.error("Isi dan simpan API Token WA Gateway terlebih dahulu.");
      return;
    }
    setTestingWa(true);
    try {
      // Pastikan config tersimpan dulu sebelum test
      await automationService.saveConfig({
        ...config,
        coordinatorPhones: parsePhones(coordInput),
        executivePhones: parsePhones(execInput),
      });

      const res = await automationService.sendWhatsAppBatch([
        {
          phone: testPhone.trim(),
          targetName: "Uji Coba Admin",
          type: "test",
          message:
            "✅ *Uji Coba Autopilot PAU Pedaringan*\n\nBot WhatsApp operasional Perumda PAU Pedaringan Kota Surakarta aktif dan siap mengirim pengingat presensi, eskalasi, serta notifikasi slip gaji otomatis.",
        },
      ]);

      if (res.sent > 0) {
        toast.success(`Pesan uji coba berhasil dikirim ke ${testPhone}!`);
        loadAll();
      } else {
        toast.error(res.errors[0] || "Gagal mengirim pesan uji coba.");
      }
    } catch (e: any) {
      toast.error(e.message || "Gagal menghubungi layanan WA Bot.");
    } finally {
      setTestingWa(false);
    }
  };

  if (loading) {
    return (
      <div className="flex justify-center py-12">
        <Loader2 className="h-7 w-7 animate-spin text-[#127a50]" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* HEADER STATUS AUTOPILOT */}
      <Card className="border-emerald-200/80 bg-gradient-to-r from-emerald-50/70 to-white">
        <CardContent className="pt-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <div className="p-2.5 rounded-xl bg-[#127a50] text-white shadow-sm">
              <Bot className="h-6 w-6" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="font-bold text-slate-900">Mode Autopilot Operator (WA Bot & Auto-Close)</h3>
                <Badge className={config.enabled ? "bg-[#127a50] text-white" : "bg-slate-200 text-slate-600"}>
                  {config.enabled ? "AKTIF" : "NONAKTIF"}
                </Badge>
              </div>
              <p className="text-xs text-slate-600 mt-1">
                Menggantikan monitoring manual: bot mengirim pengingat check-in, eskalasi otomatis ke koordinator,
                pengingat pulang, dan menutup sesi lupa checkout agar masuk ke Antrean Anomali.
              </p>
            </div>
          </div>
          <div className="flex items-center gap-3 shrink-0">
            <Label htmlFor="autopilot-switch" className="text-xs font-semibold text-slate-700">
              {config.enabled ? "Autopilot ON" : "Autopilot OFF"}
            </Label>
            <Switch
              id="autopilot-switch"
              checked={config.enabled}
              onCheckedChange={(checked) => setConfig((prev) => ({ ...prev, enabled: checked }))}
            />
          </div>
        </CardContent>
      </Card>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* KONFIGURASI WHATSAPP GATEWAY */}
        <Card>
          <CardHeader>
            <CardTitle className="text-base flex items-center gap-2">
              <MessageSquare className="h-4 w-4 text-[#127a50]" /> Koneksi WhatsApp Gateway
            </CardTitle>
            <CardDescription>
              Gunakan Fonnte, Wablas, atau Custom Webhook. Token disimpan di server dan hanya dipanggil dari Cloud Functions.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid gap-2">
              <Label>Penyedia WA Gateway</Label>
              <Select
                value={config.waProvider}
                onValueChange={(v) => handleProviderChange(v as WhatsAppProvider)}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="fonnte">Fonnte (Direkomendasikan — Mudah & Ekonomis)</SelectItem>
                  <SelectItem value="wablas">Wablas</SelectItem>
                  <SelectItem value="custom">Custom HTTP JSON Webhook</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="grid gap-2">
              <Label>API Endpoint URL</Label>
              <Input
                value={config.waApiUrl}
                onChange={(e) => setConfig((prev) => ({ ...prev, waApiUrl: e.target.value }))}
                placeholder="https://api.fonnte.com/send"
              />
            </div>

            <div className="grid gap-2">
              <Label>API Token / Authorization Key</Label>
              <div className="relative">
                <Input
                  type={showToken ? "text" : "password"}
                  value={config.waApiToken}
                  onChange={(e) => setConfig((prev) => ({ ...prev, waApiToken: e.target.value }))}
                  placeholder="Masukkan token WA Gateway Anda"
                  className="pr-10"
                />
                <button
                  type="button"
                  onClick={() => setShowToken((s) => !s)}
                  className="absolute right-2.5 top-2.5 text-slate-400 hover:text-slate-600"
                >
                  {showToken ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>

            {/* UJI COBA KIRIM WA */}
            <div className="pt-3 border-t border-slate-100 space-y-2">
              <Label className="text-xs font-semibold text-slate-600">Uji Koneksi WA Gateway</Label>
              <div className="flex gap-2">
                <Input
                  value={testPhone}
                  onChange={(e) => setTestPhone(e.target.value)}
                  placeholder="No WA uji coba (mis. 0812xxxx)"
                />
                <Button
                  type="button"
                  variant="outline"
                  onClick={handleTestWhatsApp}
                  disabled={testingWa}
                  className="shrink-0 border-emerald-300 text-[#127a50] hover:bg-emerald-50"
                >
                  {testingWa ? <Loader2 className="h-4 w-4 animate-spin mr-1.5" /> : <Send className="h-4 w-4 mr-1.5" />}
                  Test WA
                </Button>
              </div>
            </div>
          </CardContent>
        </Card>

        {/* JADWAL & KONTAK ESKALASI */}
        <Card>
          <CardHeader>
            <CardTitle className="text-base flex items-center gap-2">
              <Clock className="h-4 w-4 text-[#127a50]" /> Jadwal Bot & Kontak Eskalasi
            </CardTitle>
            <CardDescription>
              Atur waktu pengiriman otomatis dan nomor penanggung jawab jika pekerja mangkir.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid grid-cols-2 gap-3">
              <div className="grid gap-1.5">
                <Label className="text-xs">Reminder Check-In (WIB)</Label>
                <Input
                  type="time"
                  value={config.checkInReminderTime}
                  onChange={(e) => setConfig((prev) => ({ ...prev, checkInReminderTime: e.target.value }))}
                />
              </div>
              <div className="grid gap-1.5">
                <Label className="text-xs">Reminder Check-Out (WIB)</Label>
                <Input
                  type="time"
                  value={config.checkoutReminderTime}
                  onChange={(e) => setConfig((prev) => ({ ...prev, checkoutReminderTime: e.target.value }))}
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="grid gap-1.5">
                <Label className="text-xs">Eskalasi Setelah (Menit)</Label>
                <Input
                  type="number"
                  min={10}
                  max={180}
                  value={config.escalationDelayMinutes}
                  onChange={(e) =>
                    setConfig((prev) => ({ ...prev, escalationDelayMinutes: Number(e.target.value) || 30 }))
                  }
                />
              </div>
              <div className="grid gap-1.5">
                <Label className="text-xs">Auto-Close Sesi (Jam)</Label>
                <Input
                  type="number"
                  min={8}
                  max={36}
                  value={config.autoCloseAfterHours}
                  onChange={(e) =>
                    setConfig((prev) => ({ ...prev, autoCloseAfterHours: Number(e.target.value) || 16 }))
                  }
                />
              </div>
            </div>

            <div className="grid gap-1.5">
              <Label className="text-xs">No WA Koordinator Lapangan / Danru (pisahkan koma)</Label>
              <Input
                value={coordInput}
                onChange={(e) => setCoordInput(e.target.value)}
                placeholder="08123456789, 08567890123"
              />
            </div>

            <div className="grid gap-1.5">
              <Label className="text-xs">No WA Manajer / Direksi (Digest Harian, pisahkan koma)</Label>
              <Input
                value={execInput}
                onChange={(e) => setExecInput(e.target.value)}
                placeholder="081122334455"
              />
            </div>

            <Button
              onClick={handleSave}
              disabled={saving}
              className="w-full bg-[#127a50] hover:bg-[#0c5437] text-white"
            >
              {saving ? <Loader2 className="h-4 w-4 animate-spin mr-2" /> : <Save className="h-4 w-4 mr-2" />}
              Simpan Pengaturan Autopilot
            </Button>
          </CardContent>
        </Card>
      </div>

      {/* LOG AKTIVITAS BOT */}
      <Card>
        <CardHeader className="flex flex-row items-center justify-between space-y-0">
          <div>
            <CardTitle className="text-base flex items-center gap-2">
              <ShieldAlert className="h-4 w-4 text-[#127a50]" /> Riwayat Eksekusi Bot Terbaru
            </CardTitle>
            <CardDescription>Audit pengiriman pengingat WA, eskalasi, broadcast slip gaji, dan auto-close.</CardDescription>
          </div>
          <Button variant="outline" size="sm" onClick={loadAll}>
            <RefreshCw className="h-3.5 w-3.5 mr-1.5" /> Muat Ulang
          </Button>
        </CardHeader>
        <CardContent>
          {logs.length === 0 ? (
            <div className="text-center py-8 text-sm text-slate-400 border border-dashed rounded-xl">
              Belum ada riwayat aktivitas bot. Aktifkan Autopilot atau coba tombol Test WA di atas.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr className="border-b text-left text-slate-500">
                    <th className="py-2 pr-3">Waktu</th>
                    <th className="py-2 pr-3">Tipe</th>
                    <th className="py-2 pr-3">Target</th>
                    <th className="py-2 pr-3">Status</th>
                    <th className="py-2">Ringkasan / Catatan</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {logs.map((log) => (
                    <tr key={log.id}>
                      <td className="py-2.5 pr-3 whitespace-nowrap text-slate-500">
                        {format(log.createdAt, "dd MMM HH:mm", { locale: idLocale })}
                      </td>
                      <td className="py-2.5 pr-3">
                        <Badge variant="outline" className="text-[10px]">
                          {log.type}
                        </Badge>
                      </td>
                      <td className="py-2.5 pr-3">
                        <div className="font-medium text-slate-800">{log.targetName}</div>
                        <div className="text-[10px] text-slate-400">{log.targetPhone}</div>
                      </td>
                      <td className="py-2.5 pr-3">
                        {log.status === "sent" ? (
                          <span className="inline-flex items-center gap-1 text-emerald-700 font-semibold">
                            <CheckCircle2 className="h-3.5 w-3.5" /> Terkirim
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-rose-600 font-semibold">
                            <XCircle className="h-3.5 w-3.5" /> Gagal
                          </span>
                        )}
                      </td>
                      <td className="py-2.5 text-slate-600 max-w-xs truncate">
                        {log.error ? <span className="text-rose-600">{log.error}</span> : log.messagePreview}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
