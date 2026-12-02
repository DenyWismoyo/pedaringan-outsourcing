// LOKASI FILE: src/components/espj/espj-autopilot-panel.tsx
"use client";

import { useState } from "react";
import { PayrollRow } from "@/types/payroll";
import { SPK } from "@/types/spk";
import { CompanyProfile } from "@/services/settingsService";
import { workerService } from "@/services/workerService";
import { automationService } from "@/services/automationService";
import { documentVerificationService } from "@/services/documentVerificationService";
import { auditTrailService } from "@/services/auditTrailService";
import {
  BankTransferFormat,
  exportBankBulkTransfer,
  generateInvoiceBastPDF,
} from "@/lib/bank-transfer-export";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import {
  Landmark,
  FileCheck2,
  Send,
  Loader2,
  Download,
  AlertTriangle,
  CheckCircle2,
} from "lucide-react";
import { toast } from "sonner";

interface Props {
  spk: SPK;
  rows: PayrollRow[];
  month: number;
  year: number;
  periodLabel: string;
  profile: CompanyProfile | null;
}

const formatRp = (val: number) =>
  new Intl.NumberFormat("id-ID", { style: "currency", currency: "IDR", maximumFractionDigits: 0 }).format(
    Math.round(val)
  );

export function ESPJAutopilotPanel({ spk, rows, month, year, periodLabel, profile }: Props) {
  // 1. Bank Export state
  const [bankFormat, setBankFormat] = useState<BankTransferFormat>("bank_jateng");

  // 2. Invoice & BAST state
  const [mgmtFee, setMgmtFee] = useState<string>("10");
  const [includePpn, setIncludePpn] = useState<boolean>(true);
  const [bankInfo, setBankInfo] = useState<string>(
    "Bank Jateng Cabang Surakarta — a.n. Perumda PAU Pedaringan Kota Surakarta"
  );

  // 3. WA Slip Broadcast state
  const [sendingWa, setSendingWa] = useState(false);

  const validAccounts = rows.filter(
    (r) => String(r.bankAccount || "").replace(/[^0-9]/g, "").length >= 5 && r.netSalary > 0
  ).length;
  const missingAccounts = rows.length - validAccounts;

  const handleBankExport = async () => {
    if (rows.length === 0) return toast.error("Tidak ada data personil.");
    if (validAccounts === 0) {
      return toast.error("Belum ada personil yang memiliki nomor rekening valid.");
    }
    const res = exportBankBulkTransfer(rows, bankFormat, periodLabel, spk.dinasName || spk.title);
    await auditTrailService.record({
      module: "espj_payroll",
      action: "EXPORT_CMS_BANK",
      targetId: spk.id,
      summary: `Ekspor CMS Bank (${bankFormat.toUpperCase()}) periode ${periodLabel} untuk ${spk.dinasName || spk.title} (${res.validCount} rekening, Total ${formatRp(res.totalAmount)})`,
    });
    toast.success(
      `File ${res.fileName} diunduh (${res.validCount} rekening valid, Total ${formatRp(res.totalAmount)}).`
    );
    if (res.missingAccountCount > 0) {
      toast.warning(`${res.missingAccountCount} personil dilewati karena rekening belum diisi.`);
    }
  };

  const handleDownloadInvoiceBast = async () => {
    if (rows.length === 0) return toast.error("Tidak ada data personil.");
    const safeProfile: CompanyProfile = profile || {
      companyName: "Perumda PAU Pedaringan Kota Surakarta",
      companyAddress: "Jl. Kentingan No. 1, Jebres, Kota Surakarta, Jawa Tengah 57126",
      city: "Surakarta",
      directorName: "-",
      directorNIP: "-",
      financeName: "-",
    };

    const totalGross = rows.reduce((s, r) => s + (r.totalPendapatan || r.salarySource || 0), 0);
    const feePct = Math.max(0, Number(mgmtFee) || 0);
    const feeAmt = Math.round((totalGross * feePct) / 100);
    const ppnAmt = includePpn ? Math.round(feeAmt * 0.11) : 0;
    const grandTotal = totalGross + feeAmt + ppnAmt;
    const invNo = `INV/PAU-OC/${year}/${String(month + 1).padStart(2, "0")}/${(spk.spkNumber || spk.id)
      .replace(/[^a-zA-Z0-9]/g, "")
      .slice(0, 8)
      .toUpperCase()}`;

    const toastId = toast.loading("Menerbitkan QR Verifikasi & Paket Invoice + BAST...");
    try {
      const verification = await documentVerificationService.registerVerificationDoc({
        docType: "INVOICE_BAST",
        letterNumber: invNo,
        title: `Paket Invoice & BAST — ${spk.title}`,
        spkId: spk.id,
        spkName: spk.title,
        clientName: spk.dinasName || spk.title,
        periodLabel,
        year,
        monthZeroBased: month,
        workerCount: rows.length,
        totalAmount: grandTotal,
        companyName: safeProfile.companyName,
      });

      const fileName = generateInvoiceBastPDF({
        spk,
        rows,
        periodLabel,
        month,
        year,
        profile: safeProfile,
        managementFeePercent: feePct,
        includePpnOnFee: includePpn,
        bankInfo,
        invoiceNumber: invNo,
        verification: {
          docId: verification.docId,
          qrDataUrl: verification.qrDataUrl,
        },
      });

      await auditTrailService.record({
        module: "espj_payroll",
        action: "GENERATE_INVOICE_BAST",
        targetId: verification.docId,
        summary: `Menerbitkan Invoice & BAST (${invNo}, QR ID: ${verification.docId}) periode ${periodLabel} senilai ${formatRp(grandTotal)}`,
      });

      toast.success(`Paket Invoice + BAST (${fileName}) dengan QR Verifikasi ${verification.docId} berhasil diunduh.`, {
        id: toastId,
      });
    } catch (e: any) {
      toast.error("Gagal mencetak Invoice + BAST: " + (e?.message || ""), { id: toastId });
    }
  };

  const handleBroadcastSlipWa = async () => {
    if (rows.length === 0) return;
    setSendingWa(true);
    try {
      const workers = await workerService.getWorkers();
      const phoneById = new Map<string, string>();
      workers.forEach((w) => {
        if (w.phone) phoneById.set(w.id, w.phone);
      });

      const recipients = rows
        .filter((r) => phoneById.has(r.id))
        .map((r) => ({
          phone: phoneById.get(r.id)!,
          targetName: r.name,
          workerId: r.id,
          spkId: spk.id,
          type: "payroll_broadcast" as const,
          message:
            `📄 *SLIP GAJI DIGITAL — PAU PEDARINGAN*\n` +
            `Halo *${r.name}*,\n` +
            `Periode: *${periodLabel}*\n` +
            `Unit: ${r.unit || spk.dinasName}\n` +
            `Total Hadir: *${r.totalHadir} Hari*\n` +
            `Gaji Bersih (THP): *${formatRp(r.netSalary)}*\n\n` +
            `Lihat rincian lengkap di aplikasi Presensi (Menu Gaji): https://pedaringan-outsourcing.web.app/presensi\n` +
            `Terima kasih atas dedikasi Anda.`,
        }));

      if (recipients.length === 0) {
        toast.error("Tidak ada pekerja yang memiliki nomor WhatsApp terdaftar.");
        return;
      }

      const res = await automationService.sendWhatsAppBatch(recipients);
      if (res.sent > 0) {
        toast.success(`Notifikasi slip gaji terkirim ke ${res.sent} pekerja via WA Bot!`);
      }
      if (res.failed > 0) {
        toast.warning(`${res.failed} pengiriman gagal: ${res.errors[0] || "Cek Log Autopilot"}`);
      }
    } catch (e: any) {
      toast.error(e.message || "Pastikan WA Gateway sudah dikonfigurasi di Pengaturan > Autopilot & WA Bot.");
    } finally {
      setSendingWa(false);
    }
  };

  return (
    <div className="pt-8 border-t border-slate-200/80 mt-8 space-y-4">
      <div>
        <h3 className="text-base font-bold text-slate-900">
          Otomasi Keuangan, CMS Bank & Penagihan Klien (Zero-Touch)
        </h3>
        <p className="text-xs text-slate-500">
          Ekspor file bulk transfer bank, cetak paket Invoice + BAST resmi, dan distribusikan slip gaji via WhatsApp otomatis.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        {/* CARD 1: EXPORT BULK TRANSFER BANK */}
        <Card className="border-emerald-200/70">
          <CardHeader className="pb-3">
            <CardTitle className="text-sm flex items-center gap-2 text-[#0c5437]">
              <Landmark className="h-4 w-4" /> Bulk Transfer Payroll (CMS Bank)
            </CardTitle>
            <CardDescription className="text-xs">
              Siap unggah ke CMS Bank tanpa mengetik rekening satu per satu.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="grid gap-1.5">
              <Label className="text-xs">Format Bank</Label>
              <Select value={bankFormat} onValueChange={(v) => setBankFormat(v as BankTransferFormat)}>
                <SelectTrigger className="h-9 text-xs">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="bank_jateng">Bank Jateng (Excel .xlsx)</SelectItem>
                  <SelectItem value="bri">BRI / MCM (CSV)</SelectItem>
                  <SelectItem value="mandiri">Bank Mandiri / Kopra (CSV)</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="text-xs p-2.5 rounded-lg bg-slate-50 border border-slate-100 space-y-1">
              <div className="flex items-center justify-between">
                <span className="text-slate-500">Rekening Valid:</span>
                <span className="font-bold text-emerald-700 inline-flex items-center gap-1">
                  <CheckCircle2 className="h-3.5 w-3.5" /> {validAccounts} personil
                </span>
              </div>
              {missingAccounts > 0 && (
                <div className="flex items-center justify-between text-amber-700">
                  <span>Rekening Kosong:</span>
                  <span className="font-bold inline-flex items-center gap-1">
                    <AlertTriangle className="h-3.5 w-3.5" /> {missingAccounts} personil
                  </span>
                </div>
              )}
            </div>

            <Button
              onClick={handleBankExport}
              className="w-full h-9 text-xs bg-[#127a50] hover:bg-[#0c5437] text-white"
            >
              <Download className="h-3.5 w-3.5 mr-1.5" /> Download File CMS Bank
            </Button>
          </CardContent>
        </Card>

        {/* CARD 2: GENERATOR INVOICE + BAST */}
        <Card className="border-emerald-200/70">
          <CardHeader className="pb-3">
            <CardTitle className="text-sm flex items-center gap-2 text-[#0c5437]">
              <FileCheck2 className="h-4 w-4" /> Paket Invoice & BAST Klien
            </CardTitle>
            <CardDescription className="text-xs">
              Cetak otomatis Invoice + Berita Acara Serah Terima ber-kop PAU Pedaringan.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="grid grid-cols-2 gap-2">
              <div className="grid gap-1">
                <Label className="text-xs">Management Fee (%)</Label>
                <Input
                  type="number"
                  min={0}
                  max={50}
                  step="0.5"
                  value={mgmtFee}
                  onChange={(e) => setMgmtFee(e.target.value)}
                  className="h-8 text-xs"
                />
              </div>
              <div className="flex items-end pb-1">
                <div className="flex items-center gap-2">
                  <Switch id="ppn-fee" checked={includePpn} onCheckedChange={setIncludePpn} />
                  <Label htmlFor="ppn-fee" className="text-xs cursor-pointer">
                    PPN 11% Fee
                  </Label>
                </div>
              </div>
            </div>

            <div className="grid gap-1">
              <Label className="text-xs">Info Rekening Pembayaran</Label>
              <Input
                value={bankInfo}
                onChange={(e) => setBankInfo(e.target.value)}
                className="h-8 text-xs"
              />
            </div>

            <Button
              onClick={handleDownloadInvoiceBast}
              variant="outline"
              className="w-full h-9 text-xs border-[#127a50] text-[#127a50] hover:bg-emerald-50 font-semibold"
            >
              <Download className="h-3.5 w-3.5 mr-1.5" /> Cetak Invoice + BAST (PDF)
            </Button>
          </CardContent>
        </Card>

        {/* CARD 3: BROADCAST SLIP GAJI VIA WA */}
        <Card className="border-emerald-200/70">
          <CardHeader className="pb-3">
            <CardTitle className="text-sm flex items-center gap-2 text-[#0c5437]">
              <Send className="h-4 w-4" /> Broadcast Slip Gaji via WA
            </CardTitle>
            <CardDescription className="text-xs">
              Kirim notifikasi THP & link slip gaji otomatis ke seluruh personil unit ini.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="text-xs p-2.5 rounded-lg bg-emerald-50/70 border border-emerald-100 text-emerald-900 space-y-1">
              <p>
                Target periode: <strong>{periodLabel}</strong>
              </p>
              <p>
                Total personil dalam rekap: <strong>{rows.length} orang</strong>
              </p>
              <p className="text-[11px] text-emerald-700">
                Pekerja tetap cukup login pakai <strong>NIK</strong> di aplikasi untuk melihat slip lengkap.
              </p>
            </div>

            <Button
              onClick={handleBroadcastSlipWa}
              disabled={sendingWa}
              className="w-full h-9 text-xs bg-slate-900 hover:bg-slate-800 text-white"
            >
              {sendingWa ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin mr-1.5" />
              ) : (
                <Send className="h-3.5 w-3.5 mr-1.5" />
              )}
              {sendingWa ? "Mengirim Broadcast WA..." : "Kirim Notifikasi Slip Gaji WA"}
            </Button>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
