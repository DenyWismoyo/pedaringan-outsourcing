// LOKASI FILE: src/app/verify/page.tsx
"use client";

import { Suspense, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import {
  documentVerificationService,
  DynamicVerificationRecord,
} from "@/services/documentVerificationService";
import { format } from "date-fns";
import { id as idLocale } from "date-fns/locale";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  ShieldCheck,
  CheckCircle2,
  XCircle,
  FileCheck2,
  Download,
  Upload,
  Copy,
  MessageCircle,
  Building2,
  Calendar,
  Hash,
  UserCheck,
  Loader2,
} from "lucide-react";
import { toast } from "sonner";

interface VerifiedDocumentRecord {
  docId: string;
  letterNumber: string;
  subject: string;
  issuerName: string;
  issuerLegal: string;
  issuerAddress: string;
  signerName: string;
  signerRole: string;
  recipient: string;
  signedAt: string;
  validUntil: string;
  pricingSummary: string[];
  sha256: string;
  pdfPath: string;
  picWhatsapp: string;
}

const VERIFIED_DOCUMENTS: Record<string, VerifiedDocumentRecord> = {
  "SCH-PAU-2026-001": {
    docId: "SCH-PAU-2026-001",
    letterNumber: "001/SPH-SCH/PAU-OC/XII/2026",
    subject:
      "Penawaran Resmi Layanan Terkelola Sistem Manajemen Outsourcing Autopilot & Presensi Lapangan (Paket Lengkap & Paket Bundle Flat-Rate Tahun ke-1)",
    issuerName: "PT SOSO CREATIVE HUB",
    issuerLegal: "Perseroan Perorangan • NIB: 0107260076594 • KBLI: 62191 • NPWP: 3501020111930001 (Non-PKP)",
    issuerAddress: "Jl. Mentawai, RT 004 / RW 013, Kel. Gilingan, Kec. Banjarsari, Kota Surakarta, Jawa Tengah 57134",
    signerName: "Deny Wismoyo",
    signerRole: "Direktur — PT SOSO CREATIVE HUB",
    recipient: 'Direktur Utama & Jajaran Manajemen — Perumda PAU "Pedaringan" Kota Surakarta',
    signedAt: "2 Desember 2026 (WIB)",
    validUntil: "1 Januari 2027 (30 Hari Kalender)",
    pricingSummary: [
      "Opsi A (Paket Reguler All-In): Setting Awal Rp 40.000.000,- + Manpower Rp 10.000,-/personil/bulan (Min. Rp 1.000.000,-/bulan)",
      "Opsi B (Paket Bundle Flat-Rate Tahun ke-1): Rp 50.000.000,- (Bebas tagihan bulanan 12 bulan s.d. 500 personil aktif; Tahun ke-2 dst. Rp 10.000,-/personil/bulan, Min. Rp 1.000.000,-/bulan)",
      "Status Pajak: Non-PKP (nilai penawaran final tanpa tambahan PPN 11%)",
    ],
    sha256: "dc129c479cc5fba48a88c41e661bddcb92cade9a0394129980838dd78c512ffc",
    pdfPath: "/SURAT_PENAWARAN_RESMI_SOSO_CREATIVE_HUB_PEDARINGAN.pdf",
    picWhatsapp: "6282257847647",
  },
};

function VerifyContent() {
  const searchParams = useSearchParams();
  const docParam = (searchParams.get("doc") || "SCH-PAU-2026-001").trim().toUpperCase();
  const record = VERIFIED_DOCUMENTS[docParam];

  const [dynamicRecord, setDynamicRecord] = useState<DynamicVerificationRecord | null>(null);
  const [loadingDynamic, setLoadingDynamic] = useState<boolean>(!record);

  const [checkingFile, setCheckingFile] = useState(false);
  const [fileCheckResult, setFileCheckResult] = useState<{
    fileName: string;
    computedHash: string;
    matched: boolean;
  } | null>(null);

  useEffect(() => {
    if (record) {
      setLoadingDynamic(false);
      return;
    }
    let mounted = true;
    setLoadingDynamic(true);
    documentVerificationService
      .getVerificationDoc(docParam)
      .then((res) => {
        if (mounted) setDynamicRecord(res);
      })
      .finally(() => {
        if (mounted) setLoadingDynamic(false);
      });
    return () => {
      mounted = false;
    };
  }, [docParam, record]);

  const handleCopyHash = () => {
    if (!record) return;
    navigator.clipboard.writeText(record.sha256);
    toast.success("Sidik jari SHA-256 disalin.");
  };

  const handleFileVerify = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !record) return;
    setCheckingFile(true);
    try {
      const arrayBuffer = await file.arrayBuffer();
      const hashBuffer = await crypto.subtle.digest("SHA-256", arrayBuffer);
      const hashHex = Array.from(new Uint8Array(hashBuffer))
        .map((b) => b.toString(16).padStart(2, "0"))
        .join("");
      const matched = hashHex.toLowerCase() === record.sha256.toLowerCase();
      setFileCheckResult({
        fileName: file.name,
        computedHash: hashHex,
        matched,
      });
      if (matched) {
        toast.success("File PDF 100% ASLI & IDENTIK dengan dokumen yang disahkan!");
      } else {
        toast.error("Hash SHA-256 tidak cocok — file berbeda atau telah dimodifikasi.");
      }
    } catch {
      toast.error("Gagal menghitung hash SHA-256 file.");
    } finally {
      setCheckingFile(false);
      e.target.value = "";
    }
  };

  if (!record && loadingDynamic) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center bg-slate-50 gap-2 p-4">
        <Loader2 className="h-8 w-8 animate-spin text-emerald-700" />
        <p className="text-sm text-slate-500">Memverifikasi keaslian dokumen {docParam}...</p>
      </div>
    );
  }

  if (!record && dynamicRecord) {
    const formatRp = (v: number) =>
      new Intl.NumberFormat("id-ID", { style: "currency", currency: "IDR", maximumFractionDigits: 0 }).format(v);
    return (
      <div className="min-h-screen bg-gradient-to-b from-emerald-50/70 via-slate-50 to-white py-8 px-4">
        <div className="max-w-2xl mx-auto space-y-5">
          <Card className="border-emerald-300 shadow-lg overflow-hidden">
            <div className="bg-gradient-to-r from-[#0c5437] to-[#127a50] text-white px-6 py-5 flex items-center gap-3.5">
              <div className="p-2.5 bg-white/15 rounded-2xl shrink-0">
                <ShieldCheck className="h-8 w-8 text-emerald-100" />
              </div>
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <Badge className="bg-emerald-300 text-[#0c5437] font-extrabold hover:bg-emerald-300">
                    DOKUMEN RESMI TERVERIFIKASI
                  </Badge>
                  <span className="text-xs font-mono bg-white/15 px-2 py-0.5 rounded">
                    {dynamicRecord.docId}
                  </span>
                </div>
                <h1 className="text-lg sm:text-xl font-extrabold mt-1">
                  {dynamicRecord.companyName}
                </h1>
                <p className="text-xs text-emerald-100">
                  Verifikasi Keaslian Invoice, BAST & E-SPJ Digital
                </p>
              </div>
            </div>
            <CardContent className="p-6 space-y-4 text-sm">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 bg-slate-50 p-4 rounded-2xl border border-slate-200">
                <div>
                  <p className="text-[11px] uppercase font-bold text-slate-400">Nomor Dokumen</p>
                  <p className="font-bold text-slate-900">{dynamicRecord.letterNumber}</p>
                </div>
                <div>
                  <p className="text-[11px] uppercase font-bold text-slate-400">Periode Layanan</p>
                  <p className="font-bold text-slate-900">{dynamicRecord.periodLabel}</p>
                </div>
                <div>
                  <p className="text-[11px] uppercase font-bold text-slate-400">Klien / OPD</p>
                  <p className="font-semibold text-slate-800">{dynamicRecord.clientName}</p>
                </div>
                <div>
                  <p className="text-[11px] uppercase font-bold text-slate-400">Proyek SPK</p>
                  <p className="font-semibold text-slate-800">{dynamicRecord.spkName}</p>
                </div>
                <div>
                  <p className="text-[11px] uppercase font-bold text-slate-400">Jumlah Personil</p>
                  <p className="font-bold text-emerald-800">{dynamicRecord.workerCount} Personil</p>
                </div>
                <div>
                  <p className="text-[11px] uppercase font-bold text-slate-400">Total Nilai Tagihan</p>
                  <p className="font-extrabold text-emerald-800">{formatRp(dynamicRecord.totalAmount)}</p>
                </div>
                <div>
                  <p className="text-[11px] uppercase font-bold text-slate-400">Diterbitkan Oleh</p>
                  <p className="text-xs font-medium text-slate-700">{dynamicRecord.issuedBy}</p>
                </div>
                <div>
                  <p className="text-[11px] uppercase font-bold text-slate-400">Waktu Penerbitan</p>
                  <p className="text-xs font-medium text-slate-700">
                    {format(dynamicRecord.issuedAt, "dd MMMM yyyy, HH:mm WIB", { locale: idLocale })}
                  </p>
                </div>
              </div>
              <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-900 flex items-center gap-2.5">
                <CheckCircle2 className="h-4 w-4 text-emerald-700 shrink-0" />
                <span>
                  Dokumen ini tercatat resmi pada database sistem <strong>Perumda PAU &quot;Pedaringan&quot; Kota Surakarta</strong>.
                </span>
              </div>
            </CardContent>
          </Card>
        </div>
      </div>
    );
  }

  if (!record) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50 p-4">
        <Card className="w-full max-w-md border-rose-200 shadow-lg">
          <CardHeader className="text-center">
            <XCircle className="h-12 w-12 text-rose-500 mx-auto mb-2" />
            <CardTitle className="text-rose-700">Dokumen Tidak Ditemukan</CardTitle>
            <CardDescription>
              Kode dokumen <strong>{docParam}</strong> tidak terdaftar pada sistem verifikasi elektronik.
            </CardDescription>
          </CardHeader>
        </Card>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gradient-to-b from-emerald-50/70 via-slate-50 to-white py-8 px-4">
      <div className="max-w-3xl mx-auto space-y-5">
        {/* BANNER VERIFIKASI SAH */}
        <Card className="border-emerald-300 shadow-lg overflow-hidden">
          <div className="bg-gradient-to-r from-[#0c5437] to-[#127a50] text-white px-6 py-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-center gap-3.5">
              <div className="p-2.5 bg-white/15 rounded-2xl backdrop-blur-xs shrink-0">
                <ShieldCheck className="h-8 w-8 text-emerald-100" />
              </div>
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <Badge className="bg-emerald-300 text-[#0c5437] font-extrabold hover:bg-emerald-300">
                    TERVERIFIKASI SAH
                  </Badge>
                  <span className="text-xs text-emerald-100 font-mono">{record.docId}</span>
                </div>
                <h1 className="text-lg sm:text-xl font-extrabold tracking-tight mt-1">
                  Pengesahan Dokumen Elektronik (TTE)
                </h1>
                <p className="text-xs text-emerald-100/90">
                  PT SOSO CREATIVE HUB • Pengesahan Elektronik sesuai Pasal 11 UU ITE
                </p>
              </div>
            </div>
          </div>

          <CardContent className="p-6 space-y-5">
            {/* DETAIL DOKUMEN */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
              <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200/80 space-y-1">
                <p className="text-[11px] font-semibold text-slate-400 uppercase flex items-center gap-1.5">
                  <FileCheck2 className="h-3.5 w-3.5 text-[#127a50]" /> Nomor Surat
                </p>
                <p className="font-bold text-slate-900 font-mono">{record.letterNumber}</p>
              </div>

              <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200/80 space-y-1">
                <p className="text-[11px] font-semibold text-slate-400 uppercase flex items-center gap-1.5">
                  <Calendar className="h-3.5 w-3.5 text-[#127a50]" /> Tanggal Pengesahan & Masa Berlaku
                </p>
                <p className="font-bold text-slate-900">{record.signedAt}</p>
                <p className="text-xs text-slate-500">Berlaku s.d. {record.validUntil}</p>
              </div>

              <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200/80 space-y-1">
                <p className="text-[11px] font-semibold text-slate-400 uppercase flex items-center gap-1.5">
                  <UserCheck className="h-3.5 w-3.5 text-[#127a50]" /> Penandatangan Resmi
                </p>
                <p className="font-bold text-slate-900">{record.signerName}</p>
                <p className="text-xs text-[#0c5437] font-medium">{record.signerRole}</p>
              </div>

              <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200/80 space-y-1">
                <p className="text-[11px] font-semibold text-slate-400 uppercase flex items-center gap-1.5">
                  <Building2 className="h-3.5 w-3.5 text-[#127a50]" /> Penerima / Tujuan Surat
                </p>
                <p className="font-semibold text-slate-900 text-xs leading-relaxed">{record.recipient}</p>
              </div>
            </div>

            {/* PERIHAL & RINGKASAN PENAWARAN */}
            <div className="p-4 rounded-xl bg-emerald-50/60 border border-emerald-200/80 space-y-2">
              <p className="text-xs font-bold text-[#0c5437] uppercase tracking-wider">Perihal & Ringkasan Nilai Penawaran</p>
              <p className="text-sm font-semibold text-slate-900">{record.subject}</p>
              <ul className="list-disc pl-5 space-y-1 text-xs text-slate-700 pt-1">
                {record.pricingSummary.map((line, i) => (
                  <li key={i}>{line}</li>
                ))}
              </ul>
            </div>

            {/* LEGALITAS PENERBIT */}
            <div className="text-xs text-slate-600 p-3.5 rounded-xl border border-slate-200/80 bg-white space-y-1">
              <p className="font-bold text-slate-800">Penerbit: {record.issuerName}</p>
              <p>{record.issuerLegal}</p>
              <p className="text-slate-500">{record.issuerAddress}</p>
            </div>

            {/* SIDIK JARI KRIPTOGRAFI SHA-256 + VERIFIKATOR FILE PDF */}
            <div className="p-4 rounded-xl bg-slate-900 text-slate-100 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-bold text-emerald-300 uppercase tracking-wider flex items-center gap-1.5">
                  <Hash className="h-3.5 w-3.5" /> Sidik Jari Integritas Dokumen (SHA-256 PDF)
                </p>
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={handleCopyHash}
                  className="h-7 text-xs text-slate-300 hover:text-white hover:bg-slate-800"
                >
                  <Copy className="h-3 w-3 mr-1" /> Salin
                </Button>
              </div>
              <code className="block text-[11px] font-mono break-all bg-slate-950/80 p-2.5 rounded-lg border border-slate-800 text-emerald-200">
                {record.sha256}
              </code>

              <div className="pt-2 border-t border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <p className="text-[11px] text-slate-300">
                  Ingin memastikan file PDF yang Anda terima belum dimodifikasi? Uji keasliannya secara instan di browser:
                </p>
                <label className="shrink-0">
                  <input
                    type="file"
                    accept="application/pdf"
                    onChange={handleFileVerify}
                    className="hidden"
                  />
                  <span className="inline-flex items-center justify-center px-3 py-2 rounded-lg bg-[#127a50] hover:bg-emerald-600 text-white text-xs font-semibold cursor-pointer transition-colors">
                    {checkingFile ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin mr-1.5" />
                    ) : (
                      <Upload className="h-3.5 w-3.5 mr-1.5" />
                    )}
                    Uji Keaslian File PDF
                  </span>
                </label>
              </div>

              {fileCheckResult && (
                <div
                  className={`p-3 rounded-lg text-xs border ${
                    fileCheckResult.matched
                      ? "bg-emerald-950/80 border-emerald-500/60 text-emerald-200"
                      : "bg-rose-950/80 border-rose-500/60 text-rose-200"
                  }`}
                >
                  <div className="flex items-center gap-1.5 font-bold">
                    {fileCheckResult.matched ? (
                      <>
                        <CheckCircle2 className="h-4 w-4 text-emerald-400 shrink-0" />
                        100% IDENTIK & ASLI — File &ldquo;{fileCheckResult.fileName}&rdquo; cocok persis dengan dokumen resmi!
                      </>
                    ) : (
                      <>
                        <XCircle className="h-4 w-4 text-rose-400 shrink-0" />
                        TIDAK COCOK — File &ldquo;{fileCheckResult.fileName}&rdquo; berbeda atau telah diubah!
                      </>
                    )}
                  </div>
                  <p className="font-mono text-[10px] mt-1 break-all opacity-80">
                    SHA-256 File Diuji: {fileCheckResult.computedHash}
                  </p>
                </div>
              )}
            </div>

            {/* AKSI UNDUH & KONTAK */}
            <div className="flex flex-wrap gap-3 pt-1">
              <a href={record.pdfPath} target="_blank" rel="noreferrer" className="flex-1 min-w-[200px]">
                <Button className="w-full bg-[#127a50] hover:bg-[#0c5437] text-white">
                  <Download className="h-4 w-4 mr-2" /> Unduh Salinan Resmi PDF
                </Button>
              </a>
              <a
                href={`https://wa.me/${record.picWhatsapp}?text=${encodeURIComponent(
                  `Halo Pak Deny Wismoyo (PT SOSO CREATIVE HUB), kami telah memverifikasi Surat Penawaran ${record.letterNumber} dan ingin menjadwalkan sesi demo.`
                )}`}
                target="_blank"
                rel="noreferrer"
                className="flex-1 min-w-[200px]"
              >
                <Button variant="outline" className="w-full border-emerald-300 text-[#0c5437] hover:bg-emerald-50">
                  <MessageCircle className="h-4 w-4 mr-2" /> Konfirmasi via WA (0822-5784-7647)
                </Button>
              </a>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

export default function VerifyDocumentPage() {
  return (
    <Suspense
      fallback={
        <div className="h-screen flex items-center justify-center bg-slate-50">
          <Loader2 className="h-8 w-8 animate-spin text-[#127a50]" />
        </div>
      }
    >
      <VerifyContent />
    </Suspense>
  );
}
